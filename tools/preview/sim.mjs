// Simulador do cliente do Bedrock para preview: roda os scripts da entidade (initialize/pre_animation),
// os controladores de animacao (estados, transicoes, mistura) e avalia as animacoes (quadros-chave e Molang).
// Produz, a cada passo, os deslocamentos por osso: { bone: { r:[x,y,z], p:[x,y,z], s:[x,y,z] } }.
import fs from 'node:fs';
import path from 'node:path';
import { compile } from '../lib/molang.mjs';

const cache = new Map();
function fn(src) {
  if (typeof src === 'number') return () => src;
  if (typeof src === 'boolean') return () => (src ? 1 : 0);
  let f = cache.get(src);
  if (!f) { f = compile(String(src)); cache.set(src, f); }
  return f;
}

export function loadPack(rpDir, entityFile) {
  const read = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
  const anims = {};
  for (const f of fs.readdirSync(path.join(rpDir, 'animations'))) Object.assign(anims, read(path.join(rpDir, 'animations', f)).animations);
  const ctrls = {};
  for (const f of fs.readdirSync(path.join(rpDir, 'animation_controllers'))) Object.assign(ctrls, read(path.join(rpDir, 'animation_controllers', f)).animation_controllers);
  const ent = read(path.join(rpDir, 'entity', entityFile))['minecraft:client_entity'].description;
  return { anims, ctrls, ent };
}

// ---------------------------------------------------------------- avaliacao de canais
function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

function vec(v, ctx) {
  if (Array.isArray(v)) return v.map((x) => +fn(x)(ctx) || 0);
  const s = +fn(v)(ctx) || 0;
  return [s, s, s];
}

function channel(val, time, ctx) {
  if (Array.isArray(val) || typeof val !== 'object') return vec(val, ctx);
  const keys = Object.keys(val).map(Number).sort((a, b) => a - b);
  const kf = (i) => val[Object.keys(val).find((k) => Number(k) === keys[i])];
  const pre = (i) => { const k = kf(i); return Array.isArray(k) || typeof k !== 'object' ? k : (k.pre ?? k.post); };
  const post = (i) => { const k = kf(i); return Array.isArray(k) || typeof k !== 'object' ? k : (k.post ?? k.pre); };
  const mode = (i) => { const k = kf(i); return (k && !Array.isArray(k) && typeof k === 'object' && k.lerp_mode) || 'linear'; };
  if (time <= keys[0]) return vec(pre(0), ctx);
  if (time >= keys[keys.length - 1]) return vec(post(keys.length - 1), ctx);
  let i = 0;
  while (i < keys.length - 1 && !(time >= keys[i] && time < keys[i + 1])) i++;
  const t0 = keys[i], t1 = keys[i + 1];
  const a = vec(post(i), ctx), b = vec(pre(i + 1), ctx);
  const u = (time - t0) / (t1 - t0);
  const m = mode(i), m2 = mode(i + 1);
  if (m === 'step') return a;
  if (m === 'catmullrom' || m2 === 'catmullrom') {
    const before = i > 0 ? vec(post(i - 1), ctx) : a;
    const after = i + 2 < keys.length ? vec(pre(i + 2), ctx) : b;
    return a.map((_, k) => catmull(before[k], a[k], b[k], after[k], u));
  }
  return a.map((x, k) => x + (b[k] - x) * u);
}

function animLength(a) {
  if (a.animation_length !== undefined) return a.animation_length;
  let m = 0;
  for (const ch of Object.values(a.bones || {})) for (const v of Object.values(ch)) {
    if (v && typeof v === 'object' && !Array.isArray(v)) for (const k of Object.keys(v)) m = Math.max(m, Number(k));
  }
  return m;
}

// ---------------------------------------------------------------- simulador
export class Sim {
  constructor(pack, opts = {}) {
    this.p = pack;
    this.vars = Object.assign({ gliding_speed_value: 1, is_first_person: 0, is_paperdoll: 0, map_face_icon: 0, attack_time: 0, player_x_rotation: 0 }, opts.vars || {});
    this.t = 0;
    this.dt = 1 / 60;
    this.props = {};
    this.q = { ground_speed: 0, vertical_speed: 0, target_x_rotation: 0, target_y_rotation: 0, body_y_rotation: 0, is_on_ground: 1, is_in_water: 0, is_sneaking: 0, is_riding: 0, modified_distance_moved: 0, modified_move_speed: 0, item: '', ...opts.q };
    this.ctrlState = {}; // controller -> {state, t0, prev:{state, t0, until, dur}}
    this.animT = new Map(); // instance key -> {time, last}
    this.started = false;
    this.vanilla = opts.vanilla;
  }

  query(name, args, inst) {
    const q = this.q;
    switch (name) {
      case 'property': return this.props[args[0]] ?? 0;
      case 'has_property': return 1;
      case 'life_time': return this.t;
      case 'delta_time': return this.dt;
      case 'anim_time': return inst ? inst.time : 0;
      case 'all_animations_finished': return inst?.allDone ? 1 : 0;
      case 'any_animation_finished': return inst?.anyDone ? 1 : 0;
      case 'is_alive': return 1;
      case 'get_equipped_item_name': return q.item || '';
      case 'is_item_name_any': return args.slice(2).includes(q.item) ? 1 : 0;
      case 'position_delta': return 0;
      case 'is_spectator': case 'has_head_gear': case 'item_is_charged': case 'main_hand_item_use_duration': case 'player_level': case 'is_riding_any_entity_of_type': return 0;
      case 'main_hand_item_max_duration': return 1;
      default: return q[name] ?? 0;
    }
  }

  ctx(inst) {
    return { vars: this.vars, query: (n, a) => this.query(n, a, inst), undef: () => 0, random: (k, a, b) => a + (b - a) * 0.5 };
  }

  run(list) { const c = this.ctx(); for (const s of list || []) fn(s)(c); }

  // avalia uma animacao (instancia por chave) e acumula em out com peso w
  applyAnim(name, w, key, out, restart) {
    const full = this.p.ent.animations[name];
    if (!full) return { done: true };
    if (full.startsWith('controller.')) return this.applyCtrl(full, w, out);
    const a = this.p.anims[full];
    if (!a) return { done: true }; // animacao vanilla: ignorada (ou aproximada fora daqui)
    let inst = this.animT.get(key);
    if (!inst || restart) { inst = { time: 0, last: this.t }; this.animT.set(key, inst); }
    if (inst.last !== this.t) {
      const c = this.ctx(inst);
      inst.time = a.anim_time_update !== undefined ? +fn(a.anim_time_update)(c) : inst.time + this.dt;
      inst.last = this.t;
    }
    const len = animLength(a);
    let time = inst.time;
    let done = false;
    if (a.loop === true) { if (len > 0) time = time % len; } else if (time >= len) { done = true; time = len; if (a.loop !== 'hold_on_last_frame') { return { done }; } }
    if (w <= 0) return { done };
    const c = this.ctx({ time });
    for (const [bone, chans] of Object.entries(a.bones || {})) {
      const o = (out[bone] ||= { r: [0, 0, 0], p: [0, 0, 0], s: [1, 1, 1] });
      if (chans.rotation !== undefined) { const v = channel(chans.rotation, time, c); for (let k = 0; k < 3; k++) o.r[k] += v[k] * w; }
      if (chans.position !== undefined) { const v = channel(chans.position, time, c); for (let k = 0; k < 3; k++) o.p[k] += v[k] * w; }
      if (chans.scale !== undefined) { const v = channel(chans.scale, time, c); for (let k = 0; k < 3; k++) o.s[k] *= 1 + (v[k] - 1) * w; }
    }
    return { done };
  }

  applyCtrl(id, w, out) {
    const c = this.p.ctrls[id];
    let st = this.ctrlState[id];
    if (!st) { st = this.ctrlState[id] = { state: c.initial_state || 'default', t0: this.t, prev: null, gen: 0 }; this.runState(c, st.state, 'on_entry'); }
    const cur = c.states[st.state];
    // transicoes (avaliadas com o estado atual)
    const done = st.lastDone || { all: false, any: false };
    for (const tr of cur.transitions || []) {
      const [to, cond] = Object.entries(tr)[0];
      if (+fn(cond)(this.ctx({ time: 0, allDone: done.all, anyDone: done.any }))) {
        this.runState(c, st.state, 'on_exit');
        const dur = typeof cur.blend_transition === 'number' ? cur.blend_transition : 0;
        st.prev = dur > 0 ? { state: st.state, gen: st.gen, t0: this.t, dur } : null;
        st.state = to; st.t0 = this.t; st.gen++;
        st.lastDone = { all: false, any: false };
        this.runState(c, to, 'on_entry');
        break;
      }
    }
    let fade = 1;
    if (st.prev) {
      const k = (this.t - st.prev.t0) / st.prev.dur;
      if (k >= 1) st.prev = null;
      else {
        fade = k;
        this.stateAnims(id, c, st.prev.state, st.prev.gen, w * (1 - k), out);
      }
    }
    const r = this.stateAnims(id, c, st.state, st.gen, w * fade, out);
    st.lastDone = r;
    return { done: false };
  }

  stateAnims(id, c, sn, gen, w, out) {
    const s = c.states[sn];
    let all = true, any = false, n = 0;
    for (const a of s.animations || []) {
      const name = typeof a === 'string' ? a : Object.keys(a)[0];
      const aw = typeof a === 'string' ? 1 : +fn(a[name])(this.ctx()) || 0;
      const key = `${id}|${sn}|${gen}|${name}`;
      const r = this.applyAnim(name, w * aw, key, out, false);
      n++;
      if (!r.done) all = false; else any = true;
    }
    return { all: n === 0 ? true : all, any };
  }

  runState(c, sn, k) { this.run(c.states[sn]?.[k]); }

  /** Avanca um passo e retorna a pose. inp: { props, q, vars } (valores novos que valem a partir de agora). */
  step(inp = {}) {
    if (inp.props) Object.assign(this.props, inp.props);
    if (inp.q) Object.assign(this.q, inp.q);
    if (inp.vars) Object.assign(this.vars, inp.vars);
    this.q.modified_distance_moved += this.q.ground_speed * this.dt;
    this.q.modified_move_speed = Math.min(1, this.q.ground_speed / 4.3);
    const s = this.p.ent.scripts || {};
    if (!this.started) { this.run(s.initialize); this.started = true; }
    this.run(s.pre_animation);
    const out = {};
    for (const a of s.animate || []) {
      const name = typeof a === 'string' ? a : Object.keys(a)[0];
      const w = typeof a === 'string' ? 1 : +fn(a[name])(this.ctx()) || 0;
      if (this.p.ent.animations[name]?.includes('player.root') || name === 'root') { if (w > 0 && this.vanilla) this.vanilla(this, w, out); continue; }
      this.applyAnim(name, w, `top|${name}`, out, false);
    }
    this.t += this.dt;
    return out;
  }
}

/** Aproximacao das animacoes vanilla do jogador (cabeca olhando + balanco de bracos/pernas). */
export function vanillaPlayer(sim, w, out) {
  const add = (b, r) => { const o = (out[b] ||= { r: [0, 0, 0], p: [0, 0, 0], s: [1, 1, 1] }); for (let k = 0; k < 3; k++) o.r[k] += r[k] * w; };
  const q = sim.q;
  const sw = Math.cos(q.modified_distance_moved * 38.17 * Math.PI / 180) * q.modified_move_speed * 57.3;
  add('head', [q.target_x_rotation, q.target_y_rotation, 0]);
  add('rightArm', [sw * 0.5, 0, 0]);
  add('leftArm', [-sw * 0.5, 0, 0]);
  add('rightLeg', [-sw * 0.7, 0, 0]);
  add('leftLeg', [sw * 0.7, 0, 0]);
}
