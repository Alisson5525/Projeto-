// Validador do addon: JSON, Molang (estrito) e referencias cruzadas entre BP, RP e scripts.
// Uso: node validate.mjs [--quiet]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { KNOWN_QUERIES, parse } from './lib/molang.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'packs');
const BP = path.join(ROOT, 'Solaris_BP');
const RP = path.join(ROOT, 'Solaris_RP');
const errors = [];
const warns = [];
const err = (f, m) => errors.push(`${path.relative(ROOT, f)}: ${m}`);
const warn = (f, m) => warns.push(`${path.relative(ROOT, f)}: ${m}`);

function walk(dir, ext) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p, ext));
    else if (!ext || p.endsWith(ext)) out.push(p);
  }
  return out;
}

const json = new Map();
for (const f of [...walk(BP, '.json'), ...walk(RP, '.json')]) {
  try {
    json.set(f, JSON.parse(fs.readFileSync(f, 'utf8')));
  } catch (e) {
    err(f, `JSON invalido: ${e.message}`);
  }
}
const files = (dir) => [...json.keys()].filter((f) => f.startsWith(dir + path.sep));

// ------------------------------------------------------------------ Molang
const allQueries = new Set();
const usedProps = new Map(); // propriedade -> arquivo
function molang(f, where, src, opts = {}) {
  if (typeof src === 'number' || typeof src === 'boolean') return null;
  if (typeof src !== 'string') { err(f, `${where}: valor nao e Molang (${JSON.stringify(src).slice(0, 60)})`); return null; }
  try {
    const r = parse(src, opts);
    for (const q of r.refs.queries) {
      allQueries.add(q);
      if (!KNOWN_QUERIES.has(q)) err(f, `${where}: consulta desconhecida q.${q}`);
    }
    for (const p of r.refs.properties) usedProps.set(p, f);
    return r;
  } catch (e) {
    err(f, `${where}: ${e.message}\n      -> ${src.slice(0, 160)}`);
    return null;
  }
}

// ------------------------------------------------------------------ animacoes
const animDefs = new Map(); // id -> {file, length, loop}
for (const f of files(path.join(RP, 'animations'))) {
  const d = json.get(f);
  for (const [id, a] of Object.entries(d.animations || {})) {
    if (animDefs.has(id)) err(f, `animacao duplicada ${id}`);
    animDefs.set(id, { f, a });
    if (a.anim_time_update !== undefined) molang(f, `${id}.anim_time_update`, a.anim_time_update);
    if (a.blend_weight !== undefined) molang(f, `${id}.blend_weight`, a.blend_weight);
    if (a.loop !== undefined && ![true, false, 'hold_on_last_frame'].includes(a.loop)) err(f, `${id}: loop invalido ${a.loop}`);
    let maxKey = 0;
    for (const [bone, chans] of Object.entries(a.bones || {})) {
      for (const [ch, val] of Object.entries(chans)) {
        if (!['rotation', 'position', 'scale', 'relative_to'].includes(ch)) { err(f, `${id}.${bone}: canal desconhecido ${ch}`); continue; }
        if (ch === 'relative_to') continue;
        const checkVec = (v, w) => {
          if (Array.isArray(v)) {
            if (v.length !== 3) err(f, `${w}: vetor precisa de 3 valores`);
            v.forEach((x, k) => molang(f, `${w}[${k}]`, x));
          } else molang(f, w, v);
        };
        if (Array.isArray(val) || typeof val !== 'object') { checkVec(val, `${id}.${bone}.${ch}`); continue; }
        for (const [t, kf] of Object.entries(val)) {
          const tt = Number(t);
          if (!Number.isFinite(tt)) { err(f, `${id}.${bone}.${ch}: tempo invalido "${t}"`); continue; }
          maxKey = Math.max(maxKey, tt);
          const w = `${id}.${bone}.${ch}@${t}`;
          if (Array.isArray(kf) || typeof kf !== 'object') checkVec(kf, w);
          else {
            if (!('post' in kf) && !('pre' in kf)) err(f, `${w}: quadro sem pre/post`);
            if (kf.pre !== undefined) checkVec(kf.pre, w + '.pre');
            if (kf.post !== undefined) checkVec(kf.post, w + '.post');
            if (kf.lerp_mode && !['linear', 'catmullrom', 'step', 'bezier'].includes(kf.lerp_mode)) err(f, `${w}: lerp_mode ${kf.lerp_mode}`);
          }
        }
      }
    }
    if (a.animation_length !== undefined && maxKey > a.animation_length + 1e-6) warn(f, `${id}: quadro em ${maxKey}s depois do fim (${a.animation_length}s)`);
  }
}

// ------------------------------------------------------------------ controladores
const ctrlDefs = new Map();
for (const f of files(path.join(RP, 'animation_controllers'))) {
  const d = json.get(f);
  for (const [id, c] of Object.entries(d.animation_controllers || {})) {
    ctrlDefs.set(id, { f, c });
    const states = c.states || {};
    if (c.initial_state && !states[c.initial_state]) err(f, `${id}: initial_state ${c.initial_state} nao existe`);
    if (!c.initial_state && !states.default) err(f, `${id}: sem initial_state e sem estado "default"`);
    for (const [sn, s] of Object.entries(states)) {
      for (const a of s.animations || []) {
        if (typeof a === 'object') for (const [, w] of Object.entries(a)) molang(f, `${id}.${sn}.animations`, w);
      }
      for (const t of s.transitions || []) {
        for (const [to, cond] of Object.entries(t)) {
          if (!states[to]) err(f, `${id}.${sn}: transicao para estado inexistente ${to}`);
          molang(f, `${id}.${sn}->${to}`, cond);
        }
      }
      for (const k of ['on_entry', 'on_exit']) for (const e of s[k] || []) molang(f, `${id}.${sn}.${k}`, e, { allowAssign: true });
      if (s.blend_transition !== undefined && typeof s.blend_transition !== 'number' && typeof s.blend_transition !== 'object') err(f, `${id}.${sn}: blend_transition invalido`);
    }
  }
}

// ------------------------------------------------------------------ entidades cliente
const assignedVars = new Set(['is_first_person', 'is_paperdoll', 'map_face_icon', 'attack_time', 'gliding_speed_value', 'player_x_rotation',
  'is_holding_left', 'is_holding_right', 'swim_amount', 'is_using_vr', 'is_brandishing_spear', 'is_holding_spyglass', 'is_emoting',
  'short_arm_offset_right', 'short_arm_offset_left', 'is_horizontal_splitscreen', 'is_vertical_splitscreen', 'item_use_normalized',
  'particle_age', 'particle_lifetime', 'particle_random_1', 'particle_random_2', 'particle_random_3', 'particle_random_4',
  'emitter_age', 'emitter_lifetime', 'emitter_random_1', 'emitter_random_2', 'emitter_random_3', 'emitter_random_4',
  'tcos0', 'player_arm_height', 'is_tooting_goat_horn', 'is_sleeping']);
const usedVars = new Map();
function noteVars(r, f) {
  if (!r) return;
  for (const v of r.refs.variables) if (!usedVars.has(v)) usedVars.set(v, f);
}
function collectAssigned(src) {
  if (typeof src !== 'string') return;
  for (const m of src.matchAll(/\b(?:v|variable)\.([a-z_0-9]+)\s*=(?!=)/gi)) assignedVars.add(m[1].toLowerCase());
}

const clientEntities = [];
for (const f of files(path.join(RP, 'entity'))) {
  const d = json.get(f)['minecraft:client_entity'];
  if (!d) { err(f, 'sem minecraft:client_entity'); continue; }
  const desc = d.description;
  clientEntities.push({ f, desc });
  const s = desc.scripts || {};
  for (const k of ['initialize', 'pre_animation']) for (const e of s[k] || []) { collectAssigned(e); noteVars(molang(f, `scripts.${k}`, e, { allowAssign: true }), f); }
  for (const a of s.animate || []) {
    const name = typeof a === 'string' ? a : Object.keys(a)[0];
    if (!desc.animations?.[name]) err(f, `animate: "${name}" nao esta em animations`);
    if (typeof a === 'object') noteVars(molang(f, `animate.${name}`, a[name]), f);
  }
  if (s.scale !== undefined) molang(f, 'scripts.scale', s.scale);
  for (const rc of desc.render_controllers || []) {
    if (typeof rc === 'object') for (const [, cond] of Object.entries(rc)) noteVars(molang(f, 'render_controllers', cond), f);
  }
  for (const [short, full] of Object.entries(desc.animations || {})) {
    const vanilla = !full.includes('superman') && !full.includes('solaris');
    if (full.startsWith('controller.')) { if (!ctrlDefs.has(full) && !vanilla) err(f, `${short}: controlador ${full} nao existe`); } else if (!animDefs.has(full) && !vanilla) err(f, `${short}: animacao ${full} nao existe`);
  }
  // animacoes usadas pelos controladores precisam estar declaradas nesta entidade
  for (const [short, full] of Object.entries(desc.animations || {})) {
    if (!ctrlDefs.has(full)) continue;
    const { c } = ctrlDefs.get(full);
    for (const [sn, st] of Object.entries(c.states || {})) {
      for (const a of st.animations || []) {
        const n = typeof a === 'string' ? a : Object.keys(a)[0];
        if (!desc.animations[n]) err(f, `${full}.${sn} usa "${n}", que nao esta em animations de ${desc.identifier}`);
      }
      for (const e of [...(st.on_entry || []), ...(st.on_exit || [])]) collectAssigned(e);
    }
    void short;
  }
  // texturas proprias existem
  for (const [k, t] of Object.entries(desc.textures || {})) {
    if (!/superman|solaris|eclipse/.test(t)) continue;
    if (!fs.existsSync(path.join(RP, t + '.png')) && !fs.existsSync(path.join(RP, t + '.tga'))) err(f, `textura ${k}: ${t}.png nao existe`);
  }
}

// variaveis usadas pelos controladores e animacoes
for (const [, { f, c }] of ctrlDefs) {
  for (const st of Object.values(c.states || {})) {
    for (const a of st.animations || []) if (typeof a === 'object') for (const w of Object.values(a)) noteVars(safeParse(w), f);
    for (const t of st.transitions || []) for (const cond of Object.values(t)) noteVars(safeParse(cond), f);
  }
}
for (const [, { f, a }] of animDefs) {
  const visit = (v) => {
    if (typeof v === 'string') noteVars(safeParse(v), f);
    else if (Array.isArray(v)) v.forEach(visit);
    else if (v && typeof v === 'object') Object.values(v).forEach(visit);
  };
  visit(a.bones);
  if (a.anim_time_update) visit(a.anim_time_update);
}
function safeParse(src) { try { return parse(String(src), { allowAssign: true }); } catch (e) { return null; } }

// ------------------------------------------------------------------ render controllers
for (const f of files(path.join(RP, 'render_controllers'))) {
  for (const [id, rc] of Object.entries(json.get(f).render_controllers || {})) {
    if (rc.geometry) molang(f, `${id}.geometry`, rc.geometry);
    for (const t of rc.textures || []) molang(f, `${id}.textures`, t);
    for (const m of rc.materials || []) for (const v of Object.values(m)) molang(f, `${id}.materials`, v);
    for (const pv of rc.part_visibility || []) for (const v of Object.values(pv)) noteVars(molang(f, `${id}.part_visibility`, v), f);
    for (const k of ['color', 'overlay_color', 'on_fire_color', 'is_hurt_color', 'uv_anim']) {
      if (!rc[k]) continue;
      for (const [ch, v] of Object.entries(rc[k])) noteVars(molang(f, `${id}.${k}.${ch}`, Array.isArray(v) ? String(v[0]) : v), f);
    }
  }
}

// ------------------------------------------------------------------ particulas
const particleIds = new Set();
const NON_MOLANG = new Set(['material', 'texture', 'identifier', 'facing_camera_mode', 'mode', 'type', 'event', 'events', 'expression_type', 'pre_effect_expression' /* tratado abaixo */]);
for (const f of files(path.join(RP, 'particles'))) {
  const pe = json.get(f).particle_effect;
  if (!pe) { err(f, 'sem particle_effect'); continue; }
  const id = pe.description?.identifier;
  particleIds.add(id);
  const tex = pe.description?.basic_render_parameters?.texture;
  if (tex && /superman|solaris/.test(tex) && !fs.existsSync(path.join(RP, tex + '.png'))) err(f, `textura ${tex}.png nao existe`);
  const visit = (v, w, key) => {
    if (NON_MOLANG.has(key)) return;
    if (typeof v === 'string') {
      if (key === 'direction' && ['inwards', 'outwards'].includes(v)) return;
      if (/^#[0-9a-fA-F]{6,8}$/.test(v)) return;
      molang(f, w, v, { allowAssign: /expression|creation|update|per_update|per_render/.test(key) });
    } else if (Array.isArray(v)) v.forEach((x, i) => visit(x, `${w}[${i}]`, key));
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) visit(x, `${w}.${k}`, k);
  };
  for (const [k, comp] of Object.entries(pe.components || {})) visit(comp, `${id}:${k}`, k);
  for (const [k, cv] of Object.entries(pe.curves || {})) visit(cv, `${id}:curve ${k}`, 'curve');
}

// ------------------------------------------------------------------ BP: propriedades, itens, scripts
const props = new Map(); // entidade -> Set
for (const f of files(path.join(BP, 'entities'))) {
  const e = json.get(f)['minecraft:entity'];
  const id = e?.description?.identifier;
  props.set(id, new Set(Object.keys(e?.description?.properties || {})));
}
const allProps = new Set([...props.values()].flatMap((s) => [...s]));
for (const [p, f] of usedProps) if (!allProps.has(p)) err(f, `q.property('${p}') nao existe em nenhuma entidade do BP`);

const itemIds = new Set();
for (const f of files(path.join(BP, 'items'))) itemIds.add(json.get(f)['minecraft:item']?.description?.identifier);
const itemTex = json.get(path.join(RP, 'textures', 'item_texture.json'))?.texture_data || {};
for (const f of files(path.join(BP, 'items'))) {
  const icon = json.get(f)['minecraft:item']?.components?.['minecraft:icon'];
  const key = typeof icon === 'string' ? icon : icon?.textures?.default;
  if (key && !itemTex[key]) err(f, `icone ${key} nao esta em item_texture.json`);
  else if (key) {
    const tp = itemTex[key].textures;
    if (!fs.existsSync(path.join(RP, (Array.isArray(tp) ? tp[0] : tp) + '.png'))) err(f, `icone ${key}: arquivo nao existe`);
  }
}

const scripts = walk(path.join(BP, 'scripts'), '.js');
const scriptText = scripts.map((f) => [f, fs.readFileSync(f, 'utf8')]);
for (const [f, src] of scriptText) {
  for (const m of src.matchAll(/'(superman:[a-z_0-9]+)'/g)) {
    const id = m[1];
    const isParticle = new RegExp(`particle\\(\\s*[^,]+,\\s*'${id}'|'${id}'`).test(src) && particleIds.has(id);
    if (particleIds.has(id) || itemIds.has(id) || allProps.has(id) || isParticle) continue;
    if (/superman:(settings|tutorial|got_emblem|on|emblema_receita)/.test(id)) continue;
    warn(f, `id "${id}" nao e particula, item nem propriedade conhecida`);
  }
  for (const m of src.matchAll(/particle\(\s*[a-zA-Z_.]+,\s*`superman:([a-z_]+)\$\{/g)) void m;
}
for (const id of particleIds) {
  const short = id;
  const used = scriptText.some(([, s]) => s.includes(`'${short}'`) || s.includes('`superman:heat_mark_') && short.startsWith('superman:heat_mark') || s.includes('`superman:heat_scorch_') && short.startsWith('superman:heat_scorch'));
  if (!used) warn(path.join(RP, 'particles'), `particula ${id} nunca usada nos scripts`);
}

// lang: nomes de itens
for (const lang of ['en_US', 'pt_BR', 'pt_PT']) {
  const lf = path.join(RP, 'texts', lang + '.lang');
  if (!fs.existsSync(lf)) { err(lf, 'arquivo de idioma ausente'); continue; }
  const txt = fs.readFileSync(lf, 'utf8');
  for (const id of itemIds) if (!txt.includes(`item.${id}.name=`)) err(lf, `falta item.${id}.name`);
}

// variaveis usadas mas nunca atribuidas
for (const [v, f] of usedVars) {
  if (!assignedVars.has(v) && !['dir', 'color', 'power', 'radius', 'len', 'scale', 'rad', 'count', 'den', 'boost', 'height'].includes(v.split('.')[0])) warn(f, `variavel v.${v} usada mas nunca atribuida`);
}

const quiet = process.argv.includes('--quiet');
if (!quiet) for (const w of warns) console.log('AVISO ', w);
for (const e of errors) console.log('ERRO  ', e);
console.log(`\n${json.size} JSON, ${animDefs.size} animacoes, ${ctrlDefs.size} controladores, ${particleIds.size} particulas, ${scripts.length} scripts`);
console.log(`consultas usadas: ${[...allQueries].sort().join(', ')}`);
console.log(errors.length ? `FALHOU: ${errors.length} erro(s), ${warns.length} aviso(s)` : `OK (${warns.length} aviso(s))`);
process.exit(errors.length ? 1 : 0);
