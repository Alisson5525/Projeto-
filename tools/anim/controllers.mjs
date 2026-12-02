// Gera os controladores de animacao do heroi (e do rival, que usa os mesmos estados).
// Cada estado de poder tem .upper (sempre) e .legs (no chao; no ar so quando legsInAir).

const UP = 'v.sm_full';
const LEGS = 'v.sm_full * (v.sm_air ? 0.0 : 1.0)';

// valor de v.sm_pow -> estado
export const POWER_STATES = [
  { v: 1, name: 'transform', blend: 0.2, extra: [{ 'sm.tremble': 'v.sm_full * 0.6' }] },
  { v: 2, name: 'detransform', blend: 0.2 },
  { v: 3, name: 'heat', seq: true, blend: 0.12, extra: [{ 'sm.tremble': '0.15 + v.sm_chg * 0.7' }] },
  { v: 4, name: 'freeze', seq: true, blend: 0.12, extra: [{ 'sm.tremble': '0.3' }] },
  { v: 5, name: 'punch_charge', blend: 0.12, extra: [{ 'sm.tremble': 'v.sm_chg * 1.6' }] },
  { v: 6, name: 'punch', blend: 0.08 },
  { v: 7, name: 'clap', blend: 0.12 },
  { v: 8, name: 'slam', blend: 0.12 },
  { v: 9, name: 'combo1', blend: 0.1 },
  { v: 10, name: 'combo2', blend: 0.1 },
  { v: 11, name: 'combo3', blend: 0.1 },
  { v: 12, name: 'combo4', blend: 0.1 },
  { v: 13, name: 'combo5', blend: 0.1 },
  { v: 14, name: 'combo6', blend: 0.1 },
  { v: 15, name: 'air1', blend: 0.1, air: true },
  { v: 16, name: 'air2', blend: 0.1, air: true },
  { v: 17, name: 'air3', blend: 0.1, air: true },
  { v: 18, name: 'nova_charge', blend: 0.25, air: true, extra: [{ 'sm.tremble': '0.8' }] },
  { v: 19, name: 'nova_release', state: 'nova', blend: 0.06, air: true },
  { v: 20, name: 'grab', blend: 0.1, extra: [{ 'sm.grab_hold': UP }, { 'sm.tremble': '0.35' }] },
  { v: 21, name: 'throw', blend: 0.06 },
  { v: 22, name: 'hurt', blend: 0.1 },
  { v: 23, name: 'hurt_heavy', blend: 0.1 },
  { v: 24, name: 'tumble', blend: 0.15, air: true },
  { v: 25, name: 'ko', blend: 0.2, air: true },
  { v: 26, name: 'getup', blend: 0.15 },
  { v: 27, name: 'block', blend: 0.1 },
  { v: 28, name: 'lift', blend: 0.1, extra: [{ 'sm.tremble': '0.5' }] },
  { v: 29, name: 'dash', blend: 0.08, air: true },
  { v: 30, name: 'taunt', blend: 0.2, air: true },
  { v: 31, name: 'catch', blend: 0.1, air: true, extra: [{ 'sm.tremble': '0.7' }] },
];

function anims(base, air, extra = []) {
  return [{ [`sm.${base}.upper`]: UP }, { [`sm.${base}.legs`]: air ? UP : LEGS }, ...extra];
}

function powerController() {
  const states = {};
  const entries = []; // [estado, condicao de entrada]
  for (const s of POWER_STATES) {
    const st = s.state || s.name;
    entries.push([s.seq ? `${st}_in` : st, `v.sm_pow == ${s.v}`]);
  }
  const into = (except) => entries.filter(([n]) => n !== except).map(([n, c]) => ({ [n]: c }));
  states.none = { transitions: into('none'), blend_transition: 0.06, blend_via_shortest_path: true };
  for (const s of POWER_STATES) {
    const st = s.state || s.name;
    if (s.seq) {
      states[`${st}_in`] = {
        animations: anims(`${s.name}_in`, s.air),
        transitions: [{ [st]: `q.all_animations_finished && v.sm_pow == ${s.v}` }, { [`${st}_out`]: `v.sm_pow != ${s.v}` }],
        blend_transition: s.blend, blend_via_shortest_path: true,
      };
      states[st] = {
        animations: anims(s.name, s.air, s.extra),
        transitions: [{ [`${st}_out`]: `v.sm_pow != ${s.v}` }],
        blend_transition: s.blend, blend_via_shortest_path: true,
      };
      states[`${st}_out`] = {
        animations: anims(`${s.name}_out`, s.air),
        transitions: [...into(`${st}_out`).filter((t) => !(`${st}_out` in t)), { none: 'q.all_animations_finished' }],
        blend_transition: s.blend, blend_via_shortest_path: true,
      };
      continue;
    }
    states[st] = {
      animations: anims(s.name, s.air, s.extra),
      transitions: [{ none: 'v.sm_pow == 0' }, ...into(st)],
      blend_transition: s.blend, blend_via_shortest_path: true,
    };
  }
  return { initial_state: 'none', states };
}

// valor de v.sm_fly -> estado (voo/locomocao)
const MOVE = [
  ['ground', 0, null, 0.3], ['charge', 1, 'charge', 0.25, [{ 'sm.tremble': '0.3 + v.sm_chg' }]], ['launch', 2, 'launch', 0.08],
  ['hover', 3, null, 0.3], ['fly', 4, 'fly', 0.3], ['fast', 5, 'fast', 0.3, [{ 'sm.tremble': '0.35' }]], ['dive', 6, 'dive', 0.3, [{ 'sm.tremble': '0.5' }]],
  ['landprep', 7, 'landprep', 0.3], ['land_soft', 8, 'land_soft', 0.12], ['land_hero', 9, 'land_hero', 0.06],
  ['airstart', 10, 'airstart', 0.3], ['superspeed', 11, 'superspeed', 0.25],
];

function moveController() {
  const states = {};
  const enter = (name, v) => ({ [name]: `v.sm_fly == ${v}` });
  for (const [name, v, anim, blend, extra] of MOVE) {
    let animations = [];
    if (anim) animations = [`sm.${anim}.core`, { [`sm.${anim}.arms`]: 'v.sm_full * v.sm_arms' }, ...(extra || [])];
    if (name === 'hover') {
      animations = ['sm.hover.core',
        { 'sm.hover.arms': 'v.sm_full * v.sm_arms * (1.0 - v.sm_cross) * (1.0 - v.sm_cmbw)' },
        { 'sm.hover.combat': 'v.sm_full * v.sm_arms * v.sm_cmbw' },
        { 'sm.hover.crossed': 'v.sm_full * v.sm_arms * v.sm_cross' },
        { 'sm.hover.vert': 'v.sm_full' }];
    }
    const transitions = MOVE.filter(([n]) => n !== name).map(([n, vv]) => {
      // entradas especiais: do voo para o freio, da decolagem/voo para a arrancada
      if (n === 'hover' && (name === 'fly' || name === 'fast' || name === 'dive')) return { brake: `v.sm_fly == ${vv}` };
      if (n === 'fast' && (name === 'launch' || name === 'hover' || name === 'airstart' || name === 'fly')) return { boost: `v.sm_fly == ${vv}` };
      return enter(n, vv);
    });
    states[name] = { animations, transitions, blend_transition: blend, blend_via_shortest_path: true };
  }
  states.boost = {
    animations: ['sm.boost.core', { 'sm.boost.arms': 'v.sm_full * v.sm_arms' }],
    transitions: MOVE.filter(([n]) => n !== 'fast').map(([n, vv]) => enter(n, vv)).concat([{ fast: 'v.sm_fly == 5 && q.all_animations_finished' }]),
    blend_transition: 0.1, blend_via_shortest_path: true,
  };
  states.brake = {
    animations: ['sm.brake.core', { 'sm.brake.arms': 'v.sm_full * v.sm_arms' }],
    transitions: MOVE.filter(([n]) => n !== 'hover').map(([n, vv]) => enter(n, vv)).concat([{ hover: 'v.sm_fly == 3 && q.all_animations_finished' }]),
    blend_transition: 0.15, blend_via_shortest_path: true,
  };
  return { initial_state: 'ground', states };
}

function baseController() {
  return {
    initial_state: 'default',
    states: {
      default: {
        animations: [
          'sm.cape', 'sm.breath', 'sm.stature', 'sm.roll',
          { 'sm.orient': 'v.sm_full' },
          { 'sm.look': 'v.sm_full' },
          { 'sm.walk_legs': 'v.sm_full * (v.sm_fly == 0 && q.is_on_ground ? 1.0 : 0.0) * (0.35 + 0.65 * v.sm_arms)' },
          { 'sm.walk_arms': 'v.sm_full * v.sm_arms * (1.0 - v.sm_cmbw) * (v.sm_fly == 0 && v.sm_pow == 0 && q.is_on_ground ? 1.0 : 0.0)' },
          { 'sm.hero_idle': 'v.sm_hero * (1.0 - v.sm_full)' },
          { 'sm.combat_stance': 'v.sm_full * v.sm_arms * v.sm_cmbw * (v.sm_fly == 0 ? 1.0 : 0.0)' },
          { 'sm.air_jump': 'v.sm_airw * (1.0 - v.sm_full)' },
          { 'sm.walk_style': 'v.sm_on * (1.0 - v.sm_full)' },
        ],
      },
    },
  };
}

// primeira pessoa: um estado por poder que mexe o braco
const FP = [
  ['charge', 'v.sm_pow == 5'], ['punch', 'v.sm_pow == 6'], ['clap', 'v.sm_pow == 7'], ['slam', 'v.sm_pow == 8'],
  ['combo1', 'v.sm_pow == 9'], ['combo2', 'v.sm_pow == 10'], ['combo3', 'v.sm_pow == 11'], ['combo4', 'v.sm_pow == 12'],
  ['combo5', 'v.sm_pow == 13'], ['combo6', 'v.sm_pow == 14'], ['air1', 'v.sm_pow == 15'], ['air2', 'v.sm_pow == 16'],
  ['air3', 'v.sm_pow == 17'], ['nova_charge', 'v.sm_pow == 18'], ['nova_release', 'v.sm_pow == 19'], ['grab', 'v.sm_pow == 20'],
  ['throw', 'v.sm_pow == 21'], ['hurt', 'v.sm_pow == 22 || v.sm_pow == 23'], ['block', 'v.sm_pow == 27'], ['lift', 'v.sm_pow == 28'],
  ['dash', 'v.sm_pow == 29'], ['catch', 'v.sm_pow == 31'], ['heat', 'v.sm_pow == 3'],
  ['fast', '(v.sm_fly == 5 || v.sm_fly == 6) && v.sm_pow == 0'],
];

function firstPersonController() {
  const states = { none: { transitions: FP.map(([n, c]) => ({ [n]: c })), blend_transition: 0.05 } };
  for (const [n, c] of FP) {
    states[n] = {
      animations: [`sm.fp.${n}`],
      transitions: [{ none: `!(${c})` }, ...FP.filter(([m]) => m !== n).map(([m, cc]) => ({ [m]: cc }))],
      blend_transition: n === 'punch' || n === 'throw' ? 0.06 : 0.12,
    };
  }
  return { initial_state: 'none', states };
}

export function buildControllers(existing) {
  const out = { ...existing };
  out['controller.animation.superman.base'] = baseController();
  out['controller.animation.superman.move'] = moveController();
  out['controller.animation.superman.power'] = powerController();
  out['controller.animation.superman.first_person'] = firstPersonController();
  return out;
}
