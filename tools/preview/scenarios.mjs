// Cenarios de preview. timeline: [tempo, { props, q, vars }] (props = propriedades da entidade no servidor).
const P = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [`superman:${k}`, v]));
const on = { props: P({ on: true, fly: 0, power: 0, combat: false, charge: 0, input: 4 }), q: { item: 'superman:super_soco' } };

const power = (id, len, extra = {}, hitAt) => ({
  dur: len + 0.9, views: ['three', 'side'],
  timeline: [[0, { ...on, ...extra }], [0.3, { props: P({ power: id }) }], [0.3 + len, { props: P({ power: 0 }) }],
    ...(hitAt !== undefined ? [[0.3 + hitAt, { props: P({ hit: 5 }) }]] : [])],
});
const fight = { props: P({ on: true, combat: true }) };
const airFight = { props: P({ on: true, combat: true, fly: 3 }), q: { is_on_ground: 0 } };

const react = (id, len, extra = {}, group = 'react') => ({ ...power(id, len, extra), group, views: ['three', 'side'] });

const pw = (id, len, extra = on, more = []) => ({ dur: len + 0.9, views: ['three', 'side'], group: 'pow',
  timeline: [[0, extra], [0.3, { props: P({ power: id }) }], [0.3 + len, { props: P({ power: 0 }) }], ...more] });
const mv = (seq, dur, base = on) => ({ dur, views: ['three', 'side'], group: 'move', timeline: [[0, base], ...seq] });

const ECL = { geo: 'models/entity/superman.geo.json', id: 'geometry.superman', tex: 'textures/entity/eclipse/eclipse', glow: 'textures/entity/eclipse/eclipse_glow' };

const chain = (seq, end) => [[0, fight], ...seq.flatMap(([t, pw, hitAt]) => [[t, { props: P({ power: pw }) }], [t + hitAt, { props: P({ hit: 5 + Math.round(t * 10) * 4 }) }]]), [end, { props: P({ power: 0 }) }]];

export default {
  show_combo: { dur: 4.2, views: ['three'], dist: 84, timeline: chain([[0.25, 9, 0.1], [0.7, 10, 0.12], [1.15, 12, 0.14], [1.65, 11, 0.16], [2.2, 13, 0.22], [2.85, 14, 0.27]], 3.75) },
  show_air: { dur: 2.2, views: ['side'], dist: 84, timeline: [[0, airFight], [0.2, { props: P({ power: 15 }) }], [0.33, { props: P({ hit: 9 }) }], [0.65, { props: P({ power: 16 }) }], [0.87, { props: P({ hit: 13 }) }], [1.25, { props: P({ power: 17 }) }], [1.46, { props: P({ hit: 18 }) }], [1.9, { props: P({ power: 0 }) }]] },
  show_eclipse: { dur: 3.4, views: ['three'], dist: 84, model: ECL, timeline: [[0, airFight], [0.1, { props: P({ power: 30 }) }], [2.3, { props: P({ power: 14 }) }], [2.57, { props: P({ hit: 7 }) }], [3.2, { props: P({ power: 0 }) }]] },
  show_ko: { dur: 3.6, views: ['three'], dist: 84, timeline: [[0, fight], [0.2, { props: P({ power: 23 }) }], [0.9, { props: P({ power: 24 }), q: { is_on_ground: 0 } }], [1.5, { props: P({ power: 25 }), q: { is_on_ground: 1 } }], [2.5, { props: P({ power: 26 }) }], [3.5, { props: P({ power: 0 }) }]] },
  show_heat: { dur: 2.6, views: ['three'], dist: 84, timeline: [[0, on], [0.2, { props: P({ power: 3 }) }], [0.8, { props: P({ charge: 0.5 }) }], [1.4, { props: P({ charge: 1 }) }], [2.3, { props: P({ power: 0, charge: 0 }) }]] },
  show_fly: { dur: 3.0, views: ['side'], dist: 90, timeline: [[0, { ...on, q: { is_on_ground: 0, ground_speed: 19 } }], [0.05, { props: P({ fly: 3 }) }], [0.6, { props: P({ fly: 4 }) }], [1.3, { props: P({ fly: 5 }), q: { ground_speed: 44 } }], [2.3, { props: P({ fly: 3 }), q: { ground_speed: 2 } }]] },
  eclipse_rest: { dur: 0.05, views: ['front', 'three', 'back'], model: ECL, timeline: [[0, { props: P({ on: true }) }]] },
  eclipse_taunt: { dur: 2.4, views: ['three'], model: ECL, timeline: [[0, airFight], [0.1, { props: P({ power: 30 }) }]] },
  heat: pw(3, 1.6, on, [[0.6, { props: P({ charge: 0.6 }) }], [1.2, { props: P({ charge: 1 }) }]]),
  freeze: pw(4, 1.6),
  charge_punch: { dur: 2.6, views: ['three', 'side'], group: 'pow', timeline: [[0, on], [0.2, { props: P({ power: 5 }) }], [0.6, { props: P({ charge: 0.5 }) }], [1.1, { props: P({ charge: 1 }) }], [1.5, { props: P({ power: 6, charge: 0 }) }], [2.2, { props: P({ power: 0 }) }]] },
  clap: pw(7, 1.0), slam: pw(8, 1.2),
  grab: { dur: 2.4, views: ['three', 'side'], group: 'pow', timeline: [[0, fight], [0.2, { props: P({ power: 20 }) }], [1.3, { props: P({ power: 21 }) }], [2.05, { props: P({ power: 0 }) }]] },
  nova: { dur: 3.6, views: ['three', 'side'], group: 'pow', timeline: [[0, airFight], [0.2, { props: P({ power: 18 }) }], [2.2, { props: P({ power: 19 }) }], [3.5, { props: P({ power: 0 }) }]] },
  transform: { dur: 2.6, views: ['three', 'side'], group: 'pow', timeline: [[0, { props: P({ on: false }) }], [0.2, { props: P({ power: 1 }) }], [1.2, { props: P({ on: true }) }], [2.2, { props: P({ power: 0 }) }]] },
  takeoff: mv([[0.2, { props: P({ fly: 1 }) }], [0.5, { props: P({ charge: 0.5 }) }], [0.9, { props: P({ charge: 1 }) }], [1.1, { props: P({ fly: 2, charge: 0 }), q: { is_on_ground: 0, vertical_speed: 40 } }], [1.8, { props: P({ fly: 3 }), q: { vertical_speed: 0 } }]], 2.6),
  superspeed: mv([[0.1, { props: P({ fly: 11 }), q: { ground_speed: 30 } }]], 1.4),
  landsoft: mv([[0, { props: P({ on: true, fly: 7 }), q: { is_on_ground: 0, vertical_speed: -8 } }], [0.4, { props: P({ fly: 8 }), q: { is_on_ground: 1, vertical_speed: 0 } }], [1.3, { props: P({ fly: 0 }) }]], 1.8),
  boostbrake: mv([[0, { props: P({ on: true, fly: 4 }), q: { is_on_ground: 0, ground_speed: 19 } }], [0.5, { props: P({ fly: 5 }), q: { ground_speed: 44 } }], [1.4, { props: P({ fly: 3 }), q: { ground_speed: 2 } }]], 2.4),
  hurt: react(22, 0.46, fight), hurt_heavy: react(23, 0.72, fight),
  tumble: { dur: 1.4, views: ['three', 'side'], group: 'react', timeline: [[0, fight], [0.2, { props: P({ power: 24 }), q: { is_on_ground: 0 } }]] },
  ko: { dur: 2.0, views: ['three', 'side'], group: 'react', timeline: [[0, fight], [0.2, { props: P({ power: 24 }), q: { is_on_ground: 0 } }], [0.6, { props: P({ power: 25 }), q: { is_on_ground: 1 } }]] },
  getup: { dur: 1.6, views: ['three', 'side'], group: 'react', timeline: [[0, { ...fight, props: P({ on: true, combat: true, power: 25 }) }], [0.3, { props: P({ power: 26 }) }], [1.3, { props: P({ power: 0 }) }]] },
  block: react(27, 0.6, fight), lift: react(28, 1.2, on), dash: react(29, 0.52, fight), taunt: react(30, 2.2, airFight), catch: react(31, 0.7, airFight),
  rest: { dur: 0.05, views: ['front', 'side', 'back', 'three'], timeline: [[0, { props: P({ on: true }) }]] },
  idle: { dur: 2.0, views: ['three'], timeline: [[0, on]] },
  combo1: { ...power(9, 0.38, fight, 0.1), group: 'combo', views: ['three', 'side', 'front'] },
  combo2: { ...power(10, 0.42, fight, 0.12), group: 'combo' },
  combo4: { ...power(12, 0.45, fight, 0.14), group: 'combo' },
  combo3: { ...power(11, 0.5, fight, 0.16), group: 'combo' },
  combo5: { ...power(13, 0.62, fight, 0.22), group: 'combo' },
  combo6: { ...power(14, 0.85, fight, 0.27), group: 'combo' },
  air1: { ...power(15, 0.42, airFight, 0.13), group: 'air' },
  air2: { ...power(16, 0.58, airFight, 0.22), group: 'air' },
  air3: { ...power(17, 0.6, airFight, 0.21), group: 'air' },
  punch: { dur: 2.4, views: ['three', 'side'], timeline: [[0, on], [0.2, { props: P({ power: 5 }) }], [0.4, { props: P({ charge: 0.5 }) }], [0.9, { props: P({ charge: 1 }) }], [1.3, { props: P({ power: 6, charge: 0 }) }], [1.95, { props: P({ power: 0 }) }]] },
  fly: { dur: 1.5, views: ['side', 'three'], timeline: [[0, { ...on, q: { is_on_ground: 0, ground_speed: 19, target_x_rotation: 0 } }], [0.05, { props: P({ fly: 4 }) }]] },
  hover: { dur: 2.0, views: ['three', 'side'], timeline: [[0, { ...on, q: { is_on_ground: 0 } }], [0.05, { props: P({ fly: 3 }) }]] },
  landhero: { dur: 2.2, views: ['three', 'side'], timeline: [[0, { ...on, q: { is_on_ground: 0, vertical_speed: -30 } }], [0.02, { props: P({ fly: 6 }) }], [0.3, { props: P({ fly: 9 }), q: { is_on_ground: 1, vertical_speed: 0 } }], [2.1, { props: P({ fly: 0 }) }]] },
};
