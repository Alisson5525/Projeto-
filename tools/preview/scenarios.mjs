// Cenarios de preview. timeline: [tempo, { props, q, vars }] (props = propriedades da entidade no servidor).
const P = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [`superman:${k}`, v]));
const on = { props: P({ on: true, fly: 0, power: 0, combat: false, charge: 0, input: 4 }), q: { item: 'superman:super_soco' } };

const power = (id, len, extra = {}) => ({
  dur: len + 0.9, views: ['three', 'side'],
  timeline: [[0, { ...on, ...extra }], [0.3, { props: P({ power: id }) }], [0.3 + len, { props: P({ power: 0 }) }]],
});

export default {
  rest: { dur: 0.05, views: ['front', 'side', 'back', 'three'], timeline: [[0, { props: P({ on: true }) }]] },
  idle: { dur: 2.0, views: ['three'], timeline: [[0, on]] },
  combo1: power(9, 0.35, { props: P({ on: true, combat: true }) }),
  combo2: power(10, 0.35, { props: P({ on: true, combat: true }) }),
  combo3: power(11, 0.5, { props: P({ on: true, combat: true }) }),
  combo6: power(14, 0.85, { props: P({ on: true, combat: true }) }),
  punch: { dur: 2.4, views: ['three', 'side'], timeline: [[0, on], [0.2, { props: P({ power: 5 }) }], [0.4, { props: P({ charge: 0.5 }) }], [0.9, { props: P({ charge: 1 }) }], [1.3, { props: P({ power: 6, charge: 0 }) }], [1.95, { props: P({ power: 0 }) }]] },
  fly: { dur: 1.5, views: ['side', 'three'], timeline: [[0, { ...on, q: { is_on_ground: 0, ground_speed: 19, target_x_rotation: 0 } }], [0.05, { props: P({ fly: 4 }) }]] },
  hover: { dur: 2.0, views: ['three', 'side'], timeline: [[0, { ...on, q: { is_on_ground: 0 } }], [0.05, { props: P({ fly: 3 }) }]] },
  landhero: { dur: 2.2, views: ['three', 'side'], timeline: [[0, { ...on, q: { is_on_ground: 0, vertical_speed: -30 } }], [0.02, { props: P({ fly: 6 }) }], [0.3, { props: P({ fly: 9 }), q: { is_on_ground: 1, vertical_speed: 0 } }], [2.1, { props: P({ fly: 0 }) }]] },
};
