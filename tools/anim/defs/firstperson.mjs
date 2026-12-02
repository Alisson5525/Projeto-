// Primeira pessoa: deslocamentos do braco direito sobre a pose de mao vazia do jogo
// (mesma convencao do soco carregado original: x<0 vai para o centro da tela, y>0 sobe, z<0 entra na tela).
import { makeAnim } from '../lib.mjs';

const N = { rArm: [0, 0, 0], rArmP: [0, 0, 0] };
const fp = (keys, opts = {}) => makeAnim([[0, N], ...keys], { bones: ['rArm'], hitstop: true, ...opts });

const anims = {
  // combo de chao
  'combo1': fp([[0.05, { rArmP: [0.6, -1, 2.2], rArm: [4, 0, 0] }, 'io'], [0.1, { rArmP: [-2.4, 0.8, -8], rArm: [-18, 0, 0] }, 'snap'], [0.16, { rArmP: [-2.6, 0.8, -8.4] }, 'lin'], [0.38, N, 'io3']]),
  'combo2': fp([[0.06, { rArmP: [1.2, -1.6, 3.2], rArm: [6, 0, -4] }, 'io'], [0.12, { rArmP: [-4.2, 1.2, -10], rArm: [-24, 0, 6] }, 'snap'], [0.19, { rArmP: [-4.4, 1.2, -10.4] }, 'lin'], [0.42, N, 'io3']]),
  'combo4': fp([[0.07, { rArmP: [3, -0.6, 1], rArm: [0, 0, -14] }, 'io'], [0.14, { rArmP: [-7, 0.6, -6], rArm: [-10, 0, 26] }, 'snap'], [0.21, { rArmP: [-7.6, 0.6, -6] }, 'lin'], [0.45, N, 'io3']]),
  'combo3': fp([[0.09, { rArmP: [0.6, -5, 1.4], rArm: [10, 0, 0] }, 'io'], [0.16, { rArmP: [-3, 4.2, -7], rArm: [-38, 0, 8] }, 'snap'], [0.24, { rArmP: [-3, 4.6, -7] }, 'lin'], [0.5, N, 'io3']]),
  'combo5': fp([[0.1, { rArmP: [2.4, -1, 0.5], rArm: [0, 0, -10] }, 'io'], [0.22, { rArmP: [-8, -2.2, -2], rArm: [0, 0, 30] }, 'whip'], [0.36, { rArmP: [-3, -3, 0] }, 'out'], [0.62, N, 'io3']]),
  'combo6': fp([[0.2, { rArmP: [2.2, -3.2, 5], rArm: [12, 0, -6] }, 'io3'], [0.27, { rArmP: [-4.4, 1.6, -11.5], rArm: [-26, 0, 4] }, 'snap'], [0.4, { rArmP: [-4.6, 1.6, -12] }, 'lin'], [0.85, N, 'io3']]),
  // combo aereo
  'air1': fp([[0.07, { rArmP: [1.4, -1.4, 3], rArm: [6, 0, -4] }, 'io'], [0.13, { rArmP: [-4, 1, -10], rArm: [-22, 0, 6] }, 'snap'], [0.2, { rArmP: [-4.2, 1, -10.4] }, 'lin'], [0.42, N, 'io3']]),
  'air2': fp([[0.1, { rArmP: [2.6, 0, 0.5], rArm: [0, 0, -12] }, 'io'], [0.22, { rArmP: [-8.4, -1.6, -2.4], rArm: [0, 0, 32] }, 'whip'], [0.4, { rArmP: [-3, -2.6, 0] }, 'out'], [0.58, N, 'io3']]),
  'air3': fp([[0.14, { rArmP: [-1.6, 6, -1.6], rArm: [-44, 0, 0] }, 'io3'], [0.21, { rArmP: [-3, -4.4, -8], rArm: [22, 0, 0] }, 'snap'], [0.3, { rArmP: [-3, -4.8, -8] }, 'lin'], [0.6, N, 'io3']]),
  // outros
  'dash': fp([[0.06, { rArmP: [1, -1.2, 3], rArm: [6, 0, 0] }, 'io'], [0.14, { rArmP: [-3, 1, -10.5], rArm: [-24, 0, 0] }, 'snap'], [0.3, { rArmP: [-3.2, 1, -11] }, 'lin'], [0.52, N, 'io3']]),
  'clap': fp([[0.45, { rArmP: [3, 2, 2], rArm: [-10, 0, -20] }, 'io3'], [0.5, { rArmP: [-8, 0.6, -6], rArm: [-10, 0, 22] }, 'snap'], [0.62, { rArmP: [-8.2, 0.6, -6.2] }, 'lin'], [1.0, N, 'io3']], { len: 1.0 }),
  'slam': fp([[0.45, { rArmP: [-2, 6.5, -3], rArm: [-46, 0, 0] }, 'io3'], [0.55, { rArmP: [-3, -6.5, -6], rArm: [24, 0, 0] }, 'snap'], [0.8, { rArmP: [-3, -6.8, -6] }, 'lin'], [1.2, N, 'io3']], { len: 1.2 }),
  'grab': fp([[0.12, { rArmP: [-2, 2, -8], rArm: [-20, 0, 0] }, 'snap'], [0.35, { rArmP: [-2, 7, -4], rArm: [-50, 0, 0] }, 'io']], { len: 0.35 }),
  'throw': fp([[0, { rArmP: [-2, 7, -4], rArm: [-50, 0, 0] }], [0.16, { rArmP: [-1, 8, 1], rArm: [-62, 0, 0] }, 'io'], [0.24, { rArmP: [-3.4, 0.6, -11], rArm: [-18, 0, 0] }, 'snap'], [0.4, { rArmP: [-3, 0, -10] }, 'lin'], [0.75, N, 'io3']], { len: 0.75 }),
  'block': fp([[0.09, { rArmP: [-7, 2.2, -4], rArm: [-12, 0, 40] }, 'snap']], { len: 0.09 }),
  'lift': fp([[0.2, { rArmP: [0, -6, -4], rArm: [14, 0, 0] }, 'io'], [0.66, { rArmP: [-2, 7, -4], rArm: [-50, 0, 0] }, 'out3']], { len: 0.82 }),
  'catch': fp([[0.08, { rArmP: [-4, 1.6, -8], rArm: [-22, 0, 10] }, 'snap']], { len: 0.6 }),
  'hurt': fp([[0.05, { rArmP: [1.2, 2.4, 3], rArm: [12, 0, -6] }, 'snap'], [0.46, N, 'io3']], { len: 0.46 }),
  'heat': makeAnim([[0, N], [0.3, { rArmP: [0.4, -2.2, 1.4], rArm: [6, 0, 0] }, 'io']], { bones: ['rArm'], len: 0.3 }),
  'nova_charge': makeAnim([[0, N], [0.4, { rArmP: [-1.6, -2.4, 2], rArm: [8, 0, 10] }, 'io']], { bones: ['rArm'], len: 0.4, overlay: { rightArm: [null, ['0', 'math.sin(q.life_time * 3100.0) * 0.25', '0']] } }),
  'nova_release': fp([[0.06, { rArmP: [4, 1.4, -6], rArm: [-10, 0, -34] }, 'snap'], [0.5, { rArmP: [3.4, 1, -5] }, 'lin'], [1.2, N, 'io3']], { len: 1.2 }),
};

export default Object.fromEntries(Object.entries(anims).map(([k, v]) => [`animation.superman.fp.${k}`, v]));
