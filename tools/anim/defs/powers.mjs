// Poderes refeitos: visao de calor (entrada, sustentacao que reage a potencia do raio, saida)
// e super soco (carregar com o corpo todo e soltar com avanco).
import { P, makeAnim, split } from '../lib.mjs';
import { GUARD } from './combat.mjs';

const STAND = {
  hip: { drop: 0.2, fwd: 0, side: 0, rise: 0 }, waist: [2, 0, 0], body: [0, 0, 0], head: [0, 0, 0],
  rArm: [0, 0, 6], rFore: [-8, 0, 0], lArm: [0, 0, -6], lFore: [-8, 0, 0],
  rFoot: { f: 0, s: 0.6 }, lFoot: { f: 0, s: 0.6 },
};

// ------------------------------------------------------------------ visao de calor
// postura de forca: pes afastados, joelhos dobrados, tronco inclinado para o raio, punhos cerrados para tras
const HEAT = {
  hip: { drop: 1.8, fwd: 0.3 }, waist: [14, 0, 0], body: [0, 0, 0], head: [-6, 0, 0],
  rArm: [16, 6, 20], rFore: [-36, 0, 0], lArm: [16, -6, -20], lFore: [-36, 0, 0],
  rFoot: { f: -2.4, s: 2.2 }, lFoot: { f: 2.2, s: 2.2 },
};
const heatIn = split([
  [0, STAND],
  [0.12, { hip: { drop: 0.6, fwd: -0.4 }, waist: [-6, 0, 0], head: [-12, 0, 0], rArm: [8, 4, 14], lArm: [8, -4, -14], rFore: [-22, 0, 0], lFore: [-22, 0, 0] }, 'io'],
  [0.3, HEAT, 'out3'],
], { len: 0.3 });
// sustentacao: o tronco avanca e os punhos apertam conforme a potencia (v.sm_chg vai de 0 a 1 em 2 s)
const heatHold = split([
  [0, HEAT],
  [0.5, { hip: { drop: 2.0 }, waist: [15, 0, 1], rArm: [17, 6, 21], lArm: [17, -6, -21] }, 'io'],
  [1.0, HEAT, 'io'],
], {
  loop: true, len: 1.0,
  overlay: {
    waist: [['v.sm_chg * 8.0', '0', 'math.sin(q.life_time * 2200.0) * v.sm_chg * 0.6']],
    head: [['-v.sm_chg * 5.0', '0', '0']],
    rightArm: [['v.sm_chg * 10.0', '0', 'v.sm_chg * 8.0']],
    leftArm: [['v.sm_chg * 10.0', '0', '-v.sm_chg * 8.0']],
    rightForearm: [['-v.sm_chg * 30.0', '0', '0']],
    leftForearm: [['-v.sm_chg * 30.0', '0', '0']],
  },
});
const heatOut = split([
  [0, HEAT],
  [0.1, { hip: { drop: 1.0, fwd: -0.6 }, waist: [-8, 0, 0], head: [-16, 0, 0], rArm: [4, 4, 16], lArm: [4, -4, -16] }, 'snap'],
  [0.45, STAND, 'io3'],
], { len: 0.45 });

// ------------------------------------------------------------------ super soco
// carregar: base larga, punho direito recolhido no quadril, braco esquerdo mira, tronco torcido
const CHARGE = {
  hip: { drop: 2.8, fwd: -0.4 }, waist: [10, 26, 0], body: [0, 20, 0], head: [-6, -44, 0],
  rArm: [24, -30, 26], rFore: [-118, 0, 0], lArm: [-82, 10, -6], lFore: [-14, 0, 0],
  rFoot: { f: -3.2, s: 2.2 }, lFoot: { f: 3.2, s: 1.8 },
};
const charge = split([
  [0, CHARGE],
  [0.5, { hip: { drop: 3.1 }, rArm: [26, -30, 27] }, 'io'],
  [1.0, CHARGE, 'io'],
], {
  loop: true, len: 1.0,
  overlay: {
    sm_yaw: [null, ['0', '-v.sm_chg * 1.4', 'v.sm_chg * 0.8']],
    waist: [['0', 'v.sm_chg * 10.0', '0']],
    body: [['0', 'v.sm_chg * 8.0', '0']],
    head: [['0', '-v.sm_chg * 16.0', '0']],
    rightArm: [['v.sm_chg * 8.0', '-v.sm_chg * 10.0', 'v.sm_chg * 10.0']],
  },
});
// soltar: impacto aos 0,15 s (o servidor dispara o soco no 3o tick)
const punch = split([
  [0, CHARGE],
  [0.06, { hip: { drop: 3.2, fwd: -0.8 }, waist: [10, 32, 0], body: [0, 24, 0], head: [-6, -52, 0], rArm: [30, -34, 30] }, 'io'],
  [0.13, { hip: { drop: 2.4, fwd: 4.4 }, waist: [20, -32, 0], body: [0, -24, 0], head: [-8, 52, 0],
    rArm: [-92, 4, 0], rFore: [0, 0, 0], lArm: [-24, 36, -20], lFore: [-134, 0, 0],
    lFoot: { f: 7.4, s: 1.6 }, rFoot: { f: -2.6, s: 2.2, up: 1.6 } }, 'snap'],
  [0.32, { rArm: [-94, 2, 0], hip: { fwd: 4.8 }, waist: [22, -34, 0] }, 'lin'],
  [0.5, { hip: { drop: 2.2, fwd: 3.4 }, waist: [12, -14, 0], body: [0, -8, 0], head: [-4, 22, 0], rArm: [-76, -6, 4], rFore: [-56, 0, 0] }, 'out'],
  [0.7, P(GUARD, { hip: { drop: 1.3, fwd: 0 } }), 'io3'],
], { hitstop: true, len: 0.7 });

export default {
  'animation.superman.heat_in.upper': heatIn.upper, 'animation.superman.heat_in.legs': heatIn.legs,
  'animation.superman.heat.upper': heatHold.upper, 'animation.superman.heat.legs': heatHold.legs,
  'animation.superman.heat_out.upper': heatOut.upper, 'animation.superman.heat_out.legs': heatOut.legs,
  'animation.superman.punch_charge.upper': charge.upper, 'animation.superman.punch_charge.legs': charge.legs,
  'animation.superman.punch.upper': punch.upper, 'animation.superman.punch.legs': punch.legs,
};
