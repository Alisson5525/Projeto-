// Eclipse: o rival do heroi. Usa o mesmo rig e as mesmas animacoes (propriedades superman:*),
// e toda a luta e decidida aqui: rondar, investir com socos, visao de calor (com choque de raios),
// agarrar e arremessar, mergulho com onda de choque, cambalear, ser arremessado, derrota e fuga.
import { EntityDamageCause, system, world } from '@minecraft/server';
import { FLY, POW, getSettings } from './config.js';
import { blast, breakSphere, groundColor, isFragile } from './destruction.js';
import { flashArea, particle, q, ringBurst, shake, shakeArea, sound } from './fx.js';
import { getState } from './state.js';
import { heroHit } from './vigor.js';
import { isFrozen } from './combat.js';
import { V, clamp } from './vec.js';

export const ECLIPSE_ID = 'solaris:eclipse';
const R2D = 180 / Math.PI;
const brains = new Map();
export const _brains = brains; // para os testes
const PROPS = { fly: 'superman:fly', power: 'superman:power', charge: 'superman:charge', hit: 'superman:hit' };
const DARK = { r: 0.55, g: 0.1, b: 0.12 };

const say = (b, msg) => { try { b.target?.sendMessage(`§4§lEclipse§r§7: §f${msg}`); } catch (e) { /* */ } };

function prop(b, key, v) {
  if (b.sent[key] === v) return;
  try { b.e.setProperty(PROPS[key], v); b.sent[key] = v; } catch (e) { /* */ }
}
// o estado comeca a contar no proximo tick (t = 0 no primeiro tick em que ele roda)
function setState(b, s, tick) { b.state = s; b.since = tick + 1; }
function move(b, v) { b.vel = v; try { b.e.clearVelocity(); b.e.applyImpulse(v); } catch (e) { /* */ } }
function hp(b) { try { const h = b.e.getComponent('minecraft:health'); return [h.currentValue, h.effectiveMax]; } catch (e) { return [1, 1]; } }
function face(b, p) {
  try {
    const l = b.e.getHeadLocation();
    const d = V.sub(p, l);
    b.e.setRotation({ x: clamp(-Math.atan2(d.y, Math.hypot(d.x, d.z)) * R2D, -89, 89), y: Math.atan2(-d.x, d.z) * R2D });
  } catch (e) { /* */ }
}
const chest = (e) => V.add(e.location, { x: 0, y: 1.1, z: 0 });

// ---------------------------------------------------------------- invocacao
export function summonEclipse(player, quiet = false) {
  for (const b of brains.values()) if (b.target?.id === player.id && b.e.isValid) return b.e;
  const dim = player.dimension;
  const look = player.getViewDirection();
  const f = V.norm({ x: look.x, y: 0, z: look.z });
  let pos = V.add(player.location, V.add(V.mul(f, 18), { x: 0, y: 7, z: 0 }));
  try {
    const hit = dim.getBlockFromRay(player.getHeadLocation(), V.norm(V.sub(pos, player.getHeadLocation())), { maxDistance: 20, includeLiquidBlocks: false, includePassableBlocks: false });
    if (hit) pos = V.add(player.location, { x: 0, y: 10, z: 0 });
  } catch (e) { /* */ }
  let e;
  try { e = dim.spawnEntity(ECLIPSE_ID, pos); } catch (err) { return undefined; }
  try { e.nameTag = 'Eclipse'; } catch (err) { /* */ }
  const b = brain(e, player);
  b.quiet = quiet;
  return e;
}

function brain(e, target) {
  const b = {
    e, target, state: 'intro', since: system.currentTick + 1, sent: {}, vel: V.zero(), orbit: Math.random() * Math.PI * 2, orbitDir: Math.random() < 0.5 ? 1 : -1,
    next: 0, aim: undefined, hits: 0, clash: 0, bias: 0.5, kv: V.zero(), stuck: 0, lastPos: undefined, enraged: false, hitN: 0, recent: [],
  };
  brains.set(e.id, b);
  return b;
}

/** O heroi deste jogador esta numa luta com o Eclipse? */
export function fightingEclipse(player) {
  for (const b of brains.values()) if (b.target?.id === player.id && b.state !== 'leave') return b;
  return undefined;
}

// ---------------------------------------------------------------- golpes no heroi
function hitHero(b, amount, kind, dir, tick) {
  const h = b.target;
  const st = getState(h);
  if (st.heldBy && st.heldBy !== b) return;
  heroHit(h, st, amount * (b.enraged ? 1.2 : 1), dir, kind, tick, b.e);
  b.hitN = (b.hitN + 1) % 15;
  prop(b, 'hit', (b.hitN + 1) * 4 + (kind === 'fling' ? 3 : kind === 'heavy' ? 2 : 1));
  if (kind !== 'light') shakeArea(h.dimension, h.location, 24, 0.4, 0.4);
  if ((st.vigor ?? 100) <= 0) {
    setState(b, 'victory', tick);
    say(b, ['Levante-se. Ainda não terminei.', 'É só isso, herói?', 'O sol também se põe.'][Math.floor(Math.random() * 3)]);
  }
}

// ---------------------------------------------------------------- cerebro (um tick)
function think(b, tick) {
  const e = b.e;
  const h = b.target;
  let ok = false;
  try { ok = h && h.isValid && h.dimension.id === e.dimension.id && V.dist(h.location, e.location) < 160 && getState(h).on; } catch (err) { /* */ }
  if (!ok && b.state !== 'leave' && b.state !== 'defeat') { say(b, 'Covarde... voltarei.'); setState(b, 'leave', tick); }
  const t = tick - b.since;
  const me = chest(e);
  const hc = ok ? chest(h) : V.add(me, { x: 0, y: 30, z: 0 });
  const to = V.sub(hc, me);
  const dist = V.len(to);
  const dir = V.norm(to);
  const st = ok ? getState(h) : undefined;
  const [cur, max] = hp(b);
  if (!b.enraged && cur < max * 0.4 && b.state !== 'defeat') {
    b.enraged = true;
    say(b, 'Chega de brincadeira!');
    particle(e.dimension, 'superman:shockwave', me, { radius: 8, color: DARK });
    sound(e.dimension, 'mob.wither.spawn', me, 0.5, 1.6);
  }
  // congelado pelo sopro: fica preso no gelo
  if (isFrozen(e, tick) && !['defeat', 'leave'].includes(b.state)) {
    prop(b, 'power', 0);
    prop(b, 'fly', 3);
    move(b, V.zero());
    if (tick % 8 === 0) particle(e.dimension, 'superman:frost_hit', me);
    return;
  }
  // investidas e quedas atravessam o cenario; se ficar preso, teleporta perto do heroi
  if (b.lastPos && ['dash', 'stalk', 'grab', 'slam'].includes(b.state)) {
    b.stuck = V.dist(b.lastPos, e.location) < 0.05 && V.len(b.vel) > 0.3 ? b.stuck + 1 : 0;
    if (b.stuck > 12 && ok) blink(b, h, tick);
  }
  b.lastPos = e.location;

  switch (b.state) {
    case 'intro': {
      if (t === 0) {
        prop(b, 'fly', 3); prop(b, 'power', POW.TAUNT);
        const dim = e.dimension;
        particle(dim, 'superman:transform_burst', me);
        particle(dim, 'superman:shockwave', me, { radius: 9, color: DARK });
        particle(dim, 'superman:impact_flash', me, { radius: 5 });
        sound(dim, 'ambient.weather.thunder', me, 1.4, 0.6);
        sound(dim, 'mob.wither.spawn', me, 0.45, 1.3);
        flashArea(dim, me, 30, 0.5);
        if (!b.quiet) {
          try { h.onScreenDisplay.setTitle('§4§lECLIPSE', { subtitle: '§7o sol negro quer te enfrentar', fadeInDuration: 5, stayDuration: 50, fadeOutDuration: 20 }); } catch (err) { /* */ }
          say(b, ['Dois sóis neste céu? Só um vai brilhar.', 'Vamos ver do que você é feito.', 'Mostre a sua força, herói.'][Math.floor(Math.random() * 3)]);
        }
      }
      face(b, hc);
      move(b, { x: 0, y: Math.sin(t * 0.15) * 0.03, z: 0 });
      if (t > 48) { prop(b, 'power', 0); b.next = tick + 20; setState(b, 'stalk', tick); }
      break;
    }
    case 'stalk': {
      prop(b, 'power', 0);
      b.orbit += 0.018 * b.orbitDir;
      if (Math.random() < 0.004) b.orbitDir *= -1;
      const R = b.enraged ? 8 : 11;
      const want = V.add(h.location, { x: Math.cos(b.orbit) * R, y: 3.5 + Math.sin(tick * 0.05) * 1.2, z: Math.sin(b.orbit) * R });
      const d = V.sub(want, e.location);
      const maxSp = b.enraged ? 1.25 : 0.9;
      let v = V.mul(d, 0.14);
      if (V.len(v) > maxSp) v = V.mul(V.norm(v), maxSp);
      move(b, v);
      prop(b, 'fly', V.len(v) > 0.55 ? 4 : 3);
      face(b, hc);
      if (st?.ko) { setState(b, 'victory', tick); break; }
      if (tick >= b.next) chooseAttack(b, tick, dist, h);
      break;
    }
    case 'dash': {
      if (t === 0) {
        prop(b, 'fly', 5); prop(b, 'power', POW.DASH);
        particle(e.dimension, 'superman:sonic_boom', me, { dir, radius: 2.2 });
        sound(e.dimension, 'mob.phantom.swoop', me, 1.2, 0.8);
        sound(e.dimension, 'item.trident.riptide_2', me, 0.8, 0.9);
      }
      const sp = Math.min(b.enraged ? 2.5 : 2.0, Math.max(0.3, dist - 1.7));
      move(b, V.mul(dir, sp));
      face(b, hc);
      if (tick % 2 === 0) particle(e.dimension, 'superman:speed_trail', me, { dir });
      wreck(b, me, dir, 1.3);
      if (dist < 2.5) { b.hits = b.enraged ? 3 : 2; b.punch = 0; setState(b, 'strike', tick); } else if (t > 32) { b.next = tick + 20; setState(b, 'stalk', tick); }
      break;
    }
    case 'strike': {
      // sequencia de socos; o ultimo arremessa
      const last = b.hits <= 1;
      const pw = last ? (Math.random() < 0.5 ? POW.COMBO6 : POW.COMBO3) : [POW.COMBO1, POW.COMBO2, POW.COMBO4][b.punch % 3];
      const impact = pw === POW.COMBO6 ? 6 : 3;
      const len = pw === POW.COMBO6 ? 17 : pw === POW.COMBO3 ? 10 : 8;
      if (t === 0) { prop(b, 'fly', 3); prop(b, 'power', pw); sound(e.dimension, 'item.trident.throw', me, 0.5, 1.3); }
      face(b, hc);
      move(b, V.mul(dir, clamp(dist - 1.8, -0.4, 0.6)));
      if (t === impact && dist < 3.6) {
        const hd = V.norm({ x: dir.x, y: 0, z: dir.z });
        if (pw === POW.COMBO6) hitHero(b, 14, 'fling', V.add(hd, { x: 0, y: 0.25, z: 0 }), tick);
        else if (pw === POW.COMBO3) hitHero(b, 10, 'heavy', V.add(V.mul(hd, 0.3), { x: 0, y: 1, z: 0 }), tick);
        else hitHero(b, 7, 'light', hd, tick);
        particle(e.dimension, 'superman:impact_flash', V.lerp(me, hc, 0.6), { radius: 1.6 });
        particle(e.dimension, 'superman:sparks', V.lerp(me, hc, 0.6), { count: 8 });
      }
      if (t >= len) {
        b.hits--; b.punch++;
        if (b.hits > 0 && dist < 4) b.since = tick + 1; else { prop(b, 'power', 0); b.next = tick + cooldown(b); setState(b, 'stalk', tick); }
      }
      break;
    }
    case 'heat': heatState(b, tick, t, me, hc, dir, dist, h, st); break;
    case 'grab': {
      if (t === 0) { prop(b, 'fly', 4); prop(b, 'power', POW.GRAB); sound(e.dimension, 'mob.phantom.swoop', me, 1, 0.7); }
      face(b, hc);
      if (!b.holding) {
        move(b, V.mul(dir, Math.min(1.6, Math.max(0.2, dist - 1.6))));
        if (dist < 2.4 && st && !st.ko) {
          b.holding = true; b.holdFrom = tick; st.heldBy = b; st.escape = 0;
          sound(e.dimension, 'armor.equip_netherite', hc, 1, 0.6);
          shake(h, 0.4, 0.3);
          try { h.onScreenDisplay.setActionBar('§c§lAGARRADO! §fbata várias vezes para se soltar'); } catch (err) { /* */ }
        } else if (t > 14) { prop(b, 'power', 0); b.next = tick + cooldown(b); setState(b, 'stalk', tick); }
        break;
      }
      move(b, { x: 0, y: 0.02, z: 0 });
      const hold = V.add(e.location, { x: 0, y: 2.5, z: 0 });
      try { h.teleport(hold, { keepVelocity: false }); } catch (err) { /* */ }
      if (st.escape >= 5) {
        st.heldBy = undefined; b.holding = false;
        sound(e.dimension, 'random.break', me, 1, 0.6);
        particle(e.dimension, 'superman:impact_flash', hold, { radius: 2 });
        say(b, 'Hmpf!');
        stagger(b, tick, V.mul(V.norm({ x: -dir.x, y: 0, z: -dir.z }), 0.9), true);
        break;
      }
      if (tick - b.holdFrom === 14) prop(b, 'power', POW.THROW);
      if (tick - b.holdFrom === 18) {
        st.heldBy = undefined; b.holding = false;
        const look = V.norm({ x: Math.cos(b.orbit + Math.PI), y: 0, z: Math.sin(b.orbit + Math.PI) });
        hitHero(b, 16, 'fling', V.add(look, { x: 0, y: -0.5, z: 0 }), tick);
        sound(e.dimension, 'item.trident.throw', hold, 1, 0.5);
      }
      if (tick - b.holdFrom > 26) { prop(b, 'power', 0); b.next = tick + cooldown(b); setState(b, 'stalk', tick); }
      break;
    }
    case 'slam': {
      // sobe acima do heroi e mergulha; a onda de choque derruba quem estiver perto
      if (t === 0) { prop(b, 'fly', 4); prop(b, 'power', 0); }
      if (!b.diving) {
        const above = V.add(h.location, { x: 0, y: 13, z: 0 });
        const d = V.sub(above, e.location);
        move(b, V.len(d) > 1.4 ? V.mul(V.norm(d), 1.3) : V.zero());
        face(b, hc);
        if (V.len(d) < 2 || t > 26) { b.diving = true; prop(b, 'fly', 6); sound(e.dimension, 'mob.warden.sonic_charge', me, 1, 1.2); }
        break;
      }
      move(b, V.add(V.mul(V.norm({ x: dir.x, y: 0, z: dir.z }), Math.min(0.6, Math.hypot(to.x, to.z) * 0.2)), { x: 0, y: -2.4, z: 0 }));
      if (tick % 2 === 0) particle(e.dimension, 'superman:meteor_trail', me);
      let gd = 99;
      try {
        const g = e.dimension.getBlockFromRay(e.location, { x: 0, y: -1, z: 0 }, { maxDistance: 4, includeLiquidBlocks: true, includePassableBlocks: false });
        if (g) gd = e.location.y - (g.block.location.y + 1);
      } catch (err) { /* */ }
      if (gd < 2.6 || e.isOnGround || t > 60) {
        b.diving = false;
        prop(b, 'fly', 9);
        move(b, V.zero());
        groundSlam(b, tick, h, st);
        setState(b, 'grounded', tick);
      }
      break;
    }
    case 'grounded': {
      move(b, { x: 0, y: -0.2, z: 0 });
      if (t > 26) { prop(b, 'fly', 2); setState(b, 'rise', tick); }
      break;
    }
    case 'rise': {
      move(b, { x: 0, y: 1.0 - t * 0.06, z: 0 });
      if (t > 12) { prop(b, 'fly', 3); b.next = tick + cooldown(b); setState(b, 'stalk', tick); }
      break;
    }
    case 'stagger': {
      b.kv = V.mul(b.kv, 0.8);
      move(b, b.kv);
      if (t >= b.stagLen) {
        prop(b, 'power', 0);
        if (Math.random() < (b.enraged ? 0.5 : 0.25)) { b.next = tick; } else b.next = tick + 20;
        setState(b, 'stalk', tick);
      }
      break;
    }
    case 'flung': {
      b.kv = V.add(V.mul(b.kv, 0.93), { x: 0, y: -0.05, z: 0 });
      move(b, b.kv);
      if (tick % 2 === 0) particle(e.dimension, 'superman:speed_trail', me, { dir: V.norm(b.kv) });
      wreck(b, me, V.norm(b.kv), 1.5, true);
      if (t > 4 && (e.isOnGround || V.len(b.kv) < 0.3)) {
        prop(b, 'power', e.isOnGround ? POW.KO : 0);
        setState(b, e.isOnGround ? 'down' : 'stalk', tick);
        b.next = tick + 25;
        particle(e.dimension, 'superman:dust_wall', e.location, { radius: 3, color: groundColor(e.dimension, e.location) });
        sound(e.dimension, 'mace.heavy_smash_ground', e.location, 1.4, 0.7);
      }
      break;
    }
    case 'down': {
      move(b, { x: 0, y: -0.3, z: 0 });
      if (t === 26) prop(b, 'power', POW.GETUP);
      if (t > 46) { prop(b, 'power', 0); prop(b, 'fly', 2); setState(b, 'rise', tick); }
      break;
    }
    case 'victory': {
      prop(b, 'power', POW.TAUNT);
      const want = V.add(h.location, { x: Math.cos(b.orbit) * 6, y: 4, z: Math.sin(b.orbit) * 6 });
      move(b, V.mul(V.sub(want, e.location), 0.08));
      prop(b, 'fly', 3);
      face(b, hc);
      if (!st?.ko && t > 40) { prop(b, 'power', 0); b.next = tick + 30; setState(b, 'stalk', tick); }
      break;
    }
    case 'defeat': defeatState(b, tick, t, me); break;
    case 'leave': {
      prop(b, 'fly', 5); prop(b, 'power', 0);
      move(b, { x: 0, y: 2.2, z: 0 });
      if (tick % 2 === 0) particle(e.dimension, 'superman:speed_trail', me, { dir: { x: 0, y: 1, z: 0 } });
      if (t > 40) vanish(b);
      break;
    }
    default: setState(b, 'stalk', tick);
  }
  // aura escura (mais forte com raiva)
  if (tick % (b.enraged ? 3 : 6) === 0) particle(e.dimension, 'superman:aura', me, { radius: 0.9 });
}

function cooldown(b) {
  return Math.round((b.enraged ? 14 : 26) + Math.random() * (b.enraged ? 20 : 34));
}

function chooseAttack(b, tick, dist, h) {
  const ground = h.isOnGround;
  /** @type {{s: string, w: number}[]} */
  const opts = dist > 6
    ? [{ s: 'dash', w: 46 }, { s: 'heat', w: 34 }, { s: 'slam', w: ground ? 22 : 0 }]
    : [{ s: 'dash', w: 40 }, { s: 'grab', w: 26 }, { s: 'heat', w: 14 }, { s: 'slam', w: ground ? 14 : 0 }];
  const sum = opts.reduce((a, o) => a + o.w, 0);
  let r = Math.random() * sum;
  for (const o of opts) {
    r -= o.w;
    if (r <= 0) { b.diving = false; b.holding = false; setState(b, o.s, tick); return; }
  }
  setState(b, 'dash', tick);
}

/** Quebra o que estiver na frente durante investidas (sem destruicao: so passa por plantas e vidro). */
function wreck(b, me, dir, r, loud = false) {
  const s = getSettings();
  const n = breakSphere(b.e.dimension, V.add(me, V.mul(dir, 1.2)), r, { visible: 2, max: loud ? 24 : 12, filter: s.destruction ? undefined : isFragile, debrisEvery: 2 });
  if (n > 4 && loud) { sound(b.e.dimension, 'random.explode', me, 0.6, 1.2); shakeArea(b.e.dimension, me, 16, 0.3, 0.3); }
}

function blink(b, h, tick) {
  const e = b.e;
  const look = h.getViewDirection();
  const p = V.add(h.location, V.add(V.mul(V.norm({ x: -look.x, y: 0, z: -look.z }), 5), { x: 0, y: 2.5, z: 0 }));
  particle(e.dimension, 'superman:transform_burst', chest(e));
  try { e.teleport(p, { keepVelocity: false }); } catch (err) { /* */ }
  particle(e.dimension, 'superman:transform_burst', chest(e));
  sound(e.dimension, 'mob.endermen.portal', p, 1, 0.6);
  b.stuck = 0;
  b.next = tick + 6;
  setState(b, 'stalk', tick);
}

function groundSlam(b, tick, h, st) {
  const e = b.e;
  const dim = e.dimension;
  const f = V.add(e.location, { x: 0, y: 0.05, z: 0 });
  const gc = groundColor(dim, f);
  ringBurst(dim, f, [6, 11, 16], { r: 0.8, g: 0.3, b: 0.3 }, 3);
  particle(dim, 'superman:dust_wall', f, { radius: 8, color: gc });
  particle(dim, 'superman:ground_crack', { x: f.x, y: Math.floor(f.y) + 0.06, z: f.z }, { radius: 6 });
  particle(dim, 'superman:impact_flash', V.add(f, { x: 0, y: 0.8, z: 0 }), { radius: 4 });
  for (let i = 0; i < q(3); i++) particle(dim, 'superman:debris_burst', f, { color: gc, scale: 1.5 });
  sound(dim, 'mace.heavy_smash_ground', f, 2, 0.6);
  sound(dim, 'mob.warden.sonic_boom', f, 1.2, 0.8);
  shakeArea(dim, f, 36, 1.2, 0.8);
  if (getSettings().destruction) blast(dim, { x: f.x, y: f.y - 0.8, z: f.z }, 4, e);
  const d = V.sub(h.location, e.location);
  if (V.len(d) < 7 && st && !st.ko) hitHero(b, 12, V.len(d) < 3 ? 'fling' : 'heavy', V.add(V.norm({ x: d.x, y: 0, z: d.z }), { x: 0, y: 0.5, z: 0 }), tick);
}

// ---------------------------------------------------------------- visao de calor (com choque de raios)
function heatState(b, tick, t, me, hc, dir, dist, h, st) {
  const e = b.e;
  const dim = e.dimension;
  if (t === 0) {
    prop(b, 'fly', 3); prop(b, 'power', POW.HEAT); prop(b, 'charge', 0);
    b.aim = dir; b.clash = 0; b.bias = 0.5;
    sound(dim, 'beacon.ambient', me, 1.2, 1.4);
    sound(dim, 'mob.blaze.shoot', me, 1, 0.5);
  }
  move(b, { x: 0, y: 0, z: 0 });
  face(b, V.add(chest(e), V.mul(b.aim, 10)));
  if (t < 14) return;
  b.aim = V.norm(V.lerp(b.aim, dir, b.enraged ? 0.1 : 0.07));
  if (t === 14) prop(b, 'charge', 1);
  const head = e.getHeadLocation();
  let blockHit;
  try { blockHit = dim.getBlockFromRay(head, b.aim, { maxDistance: 60, includeLiquidBlocks: false, includePassableBlocks: true }); } catch (err) { /* */ }
  let end = blockHit ? V.add(blockHit.block.location, blockHit.faceLocation) : V.add(head, V.mul(b.aim, 60));
  // o heroi esta na linha do raio?
  const rel = V.sub(hc, head);
  const along = V.dot(rel, b.aim);
  const off = V.len(V.sub(rel, V.mul(b.aim, along)));
  const onHero = along > 0 && along < V.dist(head, end) + 1 && off < 1.0;
  // choque de raios: o heroi usando a visao de calor olhando para o Eclipse
  let clashing = false;
  if (st && st.power === POW.HEAT) {
    const hl = h.getViewDirection();
    clashing = V.dot(hl, V.mul(dir, -1)) > Math.cos((16 * Math.PI) / 180) && dist < 50;
  }
  if (clashing) {
    b.clash++;
    // cabo de guerra: com a visao de calor do heroi no maximo, o ponto de choque avanca ate o Eclipse
    b.bias = clamp(b.bias + ((st.heatPower || 0) >= 0.7 ? (b.enraged ? 0.009 : 0.012) : -0.004), 0.1, 0.95);
    end = V.lerp(h.getHeadLocation(), head, b.bias);
    if (tick % 2 === 0) {
      particle(dim, 'superman:impact_flash', end, { radius: 2.2 + Math.sin(tick) * 0.4 });
      particle(dim, 'superman:sparks', end, { count: 10 });
      particle(dim, 'superman:heat_impact', end);
    }
    if (tick % 6 === 0) { particle(dim, 'superman:shockwave', end, { radius: 5, color: { r: 1, g: 0.5, b: 0.2 } }); sound(dim, 'fire.fire', end, 1.6, 0.6); shakeArea(dim, end, 30, 0.35, 0.3); }
    if (b.clash === 1) {
      try { h.onScreenDisplay.setActionBar('§6§lCHOQUE DE RAIOS! §fmantenha a visão de calor no Eclipse'); } catch (err) { /* */ }
      sound(dim, 'beacon.power', end, 1.5, 0.6);
    }
    if (b.bias >= 0.9) {
      // o heroi venceu o choque: explosao em cima do Eclipse
      particle(dim, 'superman:nova_burst', me);
      particle(dim, 'superman:impact_flash', me, { radius: 6 });
      sound(dim, 'random.explode', me, 1.6, 0.7);
      flashArea(dim, me, 30, 0.6);
      try { e.applyDamage(60, { cause: EntityDamageCause.fire, damagingEntity: h }); } catch (err) { /* */ }
      prop(b, 'charge', 0);
      fling(b, tick, V.add(V.mul(dir, -1.8), { x: 0, y: 0.4, z: 0 }));
      return;
    }
  }
  // raios saindo dos dois olhos
  const side = V.norm(V.cross(b.aim, { x: 0, y: 1, z: 0 }));
  for (const sg of [1, -1]) {
    const eye = V.add(V.add(head, V.mul(side, 0.13 * sg)), V.mul(b.aim, 0.3));
    const seg = V.sub(end, eye);
    const len = Math.max(0.5, V.len(seg) - 0.1);
    particle(dim, 'superman:heat_beam', eye, { dir: V.norm(seg), len, den: q(4), power: 0.8 });
    particle(dim, 'superman:heat_core', eye, { dir: V.norm(seg), len, den: q(3), power: 0.8 });
  }
  if (!clashing) {
    particle(dim, 'superman:heat_impact', end);
    if (tick % 2 === 0) particle(dim, 'superman:sparks', end, { count: 4 });
    if (tick % 5 === 0) sound(dim, 'fire.fire', end, 1, 1.2);
    if (onHero && st && !st.ko) {
      const block = st.power === POW.BLOCK;
      st.vigor = Math.max(0, (st.vigor ?? 100) - (block ? 0.3 : 1.05) * (b.enraged ? 1.2 : 1));
      st.vigorHitTick = tick;
      try { h.setOnFire(1, true); } catch (err) { /* */ }
      if (t % 10 === 0) hitHero(b, 2, block ? 'light' : (st.vigor <= 0 ? 'fling' : 'light'), b.aim, tick);
    } else if (blockHit && getSettings().fire && Math.random() < 0.15) {
      try {
        const above = dim.getBlock(V.add(blockHit.block.location, { x: 0, y: 1, z: 0 }));
        if (above && above.isAir) above.setType('minecraft:fire');
      } catch (err) { /* */ }
    }
  }
  // choque de raios prolonga a disputa (ate ~7 s)
  if (t > (clashing ? 150 : 60) || (st && st.ko)) { prop(b, 'power', 0); prop(b, 'charge', 0); b.next = tick + cooldown(b); setState(b, 'stalk', tick); }
}

// ---------------------------------------------------------------- reacoes
function stagger(b, tick, kv, heavy) {
  b.kv = kv;
  b.stagLen = heavy ? 14 : 9;
  prop(b, 'power', heavy ? POW.HURT_HEAVY : POW.HURT);
  setState(b, 'stagger', tick);
}

function fling(b, tick, kv) {
  b.kv = kv;
  prop(b, 'fly', 0);
  prop(b, 'power', POW.TUMBLE);
  setState(b, 'flung', tick);
}

const HEAVY = new Set([POW.COMBO6, POW.PUNCH, POW.AIR3, POW.THROW, POW.SLAM, POW.NOVA]);

world.afterEvents.entityHurt.subscribe((ev) => {
  const e = ev.hurtEntity;
  if (e?.typeId !== ECLIPSE_ID) return;
  const b = brains.get(e.id);
  if (!b || b.state === 'defeat' || b.state === 'leave') return;
  const tick = system.currentTick;
  const [cur, max] = hp(b);
  if (cur <= max * 0.08) { startDefeat(b, tick); return; }
  const src = ev.damageSource.damagingEntity;
  let heavyMove = ev.damage >= 22;
  try { if (src?.typeId === 'minecraft:player') heavyMove = heavyMove || HEAVY.has(getState(src).power); } catch (err) { /* */ }
  let d = { x: 0, y: 0, z: 1 };
  try { if (src) d = V.norm({ x: e.location.x - src.location.x, y: 0, z: e.location.z - src.location.z }); } catch (err) { /* */ }
  // tem "armadura" durante os proprios ataques: so golpes pesados interrompem
  const busy = ['dash', 'strike', 'grab', 'slam', 'heat'].includes(b.state);
  if (b.state === 'heat' && !(heavyMove && ev.damage >= 10)) return; // concentrado no raio: so golpe pesado interrompe
  if (heavyMove && ev.damage >= 10) {
    b.holding = false;
    try { if (b.target) getState(b.target).heldBy = undefined; } catch (err) { /* */ }
    fling(b, tick, V.add(V.mul(d, 1.6 + Math.min(1.2, ev.damage / 40)), { x: 0, y: 0.35, z: 0 }));
  } else if (!busy || Math.random() < 0.3) {
    stagger(b, tick, V.mul(d, 0.7), ev.damage >= 14);
  }
  b.hitN = (b.hitN + 1) % 15;
  prop(b, 'hit', (b.hitN + 1) * 4 + (heavyMove ? 2 : 1));
});

function startDefeat(b, tick) {
  try { b.e.triggerEvent('solaris:shield_on'); } catch (err) { /* */ }
  try { if (b.target) getState(b.target).heldBy = undefined; } catch (err) { /* */ }
  b.kv = V.zero();
  prop(b, 'fly', 0);
  prop(b, 'power', POW.TUMBLE);
  setState(b, 'defeat', tick);
  sound(b.e.dimension, 'mob.wither.death', chest(b.e), 0.4, 1.5);
}

function defeatState(b, tick, t, me) {
  const e = b.e;
  if (t < 60 && !e.isOnGround) { move(b, { x: 0, y: -0.9, z: 0 }); return; }
  if (!b.downAt) { b.downAt = tick; prop(b, 'power', POW.KO); particle(e.dimension, 'superman:dust_wall', e.location, { radius: 3, color: groundColor(e.dimension, e.location) }); sound(e.dimension, 'mace.heavy_smash_ground', e.location, 1.4, 0.7); }
  const d = tick - b.downAt;
  move(b, { x: 0, y: -0.2, z: 0 });
  if (d === 50) prop(b, 'power', POW.GETUP);
  if (d === 70) { prop(b, 'power', POW.TAUNT); say(b, ['Você venceu... desta vez.', 'Isso não acabou, herói.', 'Aproveite a luz enquanto dura.'][Math.floor(Math.random() * 3)]); }
  if (d === 110) {
    prop(b, 'power', 0); prop(b, 'fly', 2);
    try { b.target?.onScreenDisplay.setTitle('§6§lVITÓRIA', { subtitle: '§7o Eclipse recuou', fadeInDuration: 5, stayDuration: 50, fadeOutDuration: 20 }); } catch (err) { /* */ }
  }
  if (d > 110) {
    move(b, { x: 0, y: 2.4, z: 0 });
    if (tick % 2 === 0) particle(e.dimension, 'superman:speed_trail', me, { dir: { x: 0, y: 1, z: 0 } });
  }
  if (d > 140) vanish(b);
}

function vanish(b) {
  const e = b.e;
  try {
    particle(e.dimension, 'superman:transform_burst', chest(e));
    sound(e.dimension, 'ambient.weather.thunder', e.location, 0.8, 1.4);
  } catch (err) { /* */ }
  try { if (b.target) getState(b.target).heldBy = undefined; } catch (err) { /* */ }
  brains.delete(e.id);
  try { e.remove(); } catch (err) { /* */ }
}

/** Libera o heroi preso pelo Eclipse (o jogador bateu varias vezes). */
export function struggle(st) {
  if (st.heldBy) st.escape = (st.escape || 0) + 1;
}

// ---------------------------------------------------------------- ciclo
system.runInterval(() => {
  const tick = system.currentTick;
  for (const b of [...brains.values()]) {
    try {
      if (!b.e.isValid) { brains.delete(b.e.id); continue; }
      think(b, tick);
    } catch (err) {
      if (tick % 100 === 0) console.warn(`[Solaris] Eclipse: ${err}`);
    }
  }
}, 1);

// Eclipse que ja existia no mundo (recarregado) ou invocado por ovo/comando: adota o heroi mais proximo
function adopt(e) {
  if (e?.typeId !== ECLIPSE_ID || brains.has(e.id)) return;
  let best, bd = Infinity;
  for (const p of world.getAllPlayers()) {
    try {
      if (p.dimension.id !== e.dimension.id) continue;
      const d = V.dist(p.location, e.location);
      if (d < bd) { bd = d; best = p; }
    } catch (err) { /* */ }
  }
  if (!best) { try { e.remove(); } catch (err) { /* */ } return; }
  const b = brain(e, best);
  b.quiet = true;
}
world.afterEvents.entitySpawn.subscribe((ev) => { system.run(() => { try { adopt(ev.entity); } catch (err) { /* */ } }); });
world.afterEvents.entityLoad.subscribe((ev) => { system.run(() => { try { adopt(ev.entity); } catch (err) { /* */ } }); });

