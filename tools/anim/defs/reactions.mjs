// Reacoes e movimentos novos: dano, arremessado (tumble), nocaute, kip-up, defesa, arrancar rocha,
// investida, provocacao, segurar no ar, bracos na caminhada (rival).
import { P, makeAnim, split } from '../lib.mjs';
import { GUARD } from './combat.mjs';

const STAND = {
  hip: { drop: 0.2, fwd: 0, side: 0, rise: 0 }, pitch: [0, 0, 0], roll: [0, 0, 0],
  waist: [2, 0, 0], body: [0, 0, 0], head: [0, 0, 0],
  rArm: [0, 0, 6], rFore: [-8, 0, 0], lArm: [0, 0, -6], lFore: [-8, 0, 0],
  rFoot: { f: 0, s: 0.6 }, lFoot: { f: 0, s: 0.6 },
};

// ------------------------------------------------------------------ dano leve: cabeca e tronco recuam, um passo atras
const hurt = split([
  [0, GUARD],
  [0.05, { hip: { drop: 1.0, fwd: -1.6 }, waist: [-16, -10, 7], body: [0, 6, 0], head: [-26, 12, 10],
    rArm: [-22, -10, 26], rFore: [-72, 0, 0], lArm: [-30, 10, -28], lFore: [-62, 0, 0], rFoot: { f: -3.6, s: 1.7 }, lFoot: { f: 2.2, s: 1.2 } }, 'snap'],
  [0.15, { waist: [-10, -6, 4], head: [-14, 6, 4], hip: { fwd: -1.2 } }, 'out'],
  [0.46, P(GUARD, { rFoot: { f: -2.6, s: 1.6 } }), 'io3'],
], { hitstop: true });

// ------------------------------------------------------------------ dano pesado: dobra o corpo e cambaleia
const hurtHeavy = split([
  [0, GUARD],
  [0.06, { hip: { drop: 0.5, fwd: -2.8, rise: 0.4 }, waist: [-28, -14, 10], body: [0, 4, 0], head: [-36, 16, 10],
    rArm: [-8, 0, 52], rFore: [-38, 0, 0], lArm: [-8, 0, -48], lFore: [-30, 0, 0], rFoot: { f: -4.8, s: 2 }, lFoot: { f: 1.2, s: 1 } }, 'snap'],
  [0.22, { hip: { drop: 2.6, fwd: -3.6, rise: 0 }, waist: [20, -6, 4], head: [10, 4, 2],
    rArm: [-32, -10, 26], rFore: [-92, 0, 0], lArm: [-36, 10, -24], lFore: [-92, 0, 0], lFoot: { f: -0.6, s: 1.4 } }, 'io'],
  [0.4, { hip: { drop: 2.0, fwd: -2.4 }, waist: [12, 0, 0], head: [2, 0, 0] }, 'io'],
  [0.72, P(GUARD, { hip: { drop: 1.3, fwd: 0, rise: 0 } }), 'io3'],
], { hitstop: true });

// ------------------------------------------------------------------ arremessado: gira para tras com membros soltos (loop)
const T0 = {
  hip: { drop: 0, fwd: 0, rise: 0 }, pitch: [0, 0, 0], waist: [-22, 0, 0], body: [0, 0, 0], head: [-22, 0, 0],
  rArm: [-160, 0, 42], rFore: [-30, 0, 0], lArm: [-140, 0, -52], lFore: [-52, 0, 0],
  rFoot: null, lFoot: null, rLeg: [-30, 0, 14], rShin: [60, 0, 0], lLeg: [-62, 0, -10], lShin: [92, 0, 0],
};
const tumble = split([
  [0, T0],
  [0.2, { pitch: [-90, 0, 0], rArm: [-118, 0, 72], lArm: [-172, 0, -30], rLeg: [-52, 0, 10], lLeg: [-22, 0, -14], lShin: [70, 0, 0] }, 'lin'],
  [0.4, { pitch: [-180, 0, 0], waist: [-14, 0, 6], rArm: [-150, 0, 30], lArm: [-120, 0, -70], rLeg: [-20, 0, 20], rShin: [80, 0, 0], lLeg: [-58, 0, -6], lShin: [100, 0, 0] }, 'lin'],
  [0.6, { pitch: [-270, 0, 0], rArm: [-176, 0, 50], lArm: [-150, 0, -40], rLeg: [-44, 0, 8], rShin: [50, 0, 0], lLeg: [-34, 0, -16], lShin: [80, 0, 0] }, 'lin'],
  [0.8, P(T0, { pitch: [-360, 0, 0] }), 'lin'],
], { loop: true, len: 0.8 });

// ------------------------------------------------------------------ nocaute: cai de costas, quica e fica no chao
const KO = {
  pitch: [-90, 0, 0], hip: { drop: 11.4, fwd: 0, rise: 0 }, waist: [-4, 0, 0], body: [0, 0, 0], head: [-6, 34, 0],
  rArm: [-14, 0, 64], rFore: [-20, 0, 0], lArm: [-30, 0, -56], lFore: [-46, 0, 0],
  rFoot: null, lFoot: null, rLeg: [-6, 0, 10], rShin: [10, 0, 0], lLeg: [-34, 0, -8], lShin: [44, 0, 0],
};
const ko = split([
  [0, P(T0, { pitch: [-40, 0, 0] })],
  [0.22, P(KO, { head: [-30, 10, 0] }), 'in'],
  [0.3, { pitch: [-80, 0, 0], hip: { drop: 10.2 }, head: [-14, 24, 0], rArm: [-30, 0, 70], lArm: [-44, 0, -62] }, 'out'],
  [0.44, KO, 'io'],
  [1.4, P(KO, { head: [-4, 38, 0], waist: [-6, 0, 0] }), 'io'],
], { len: 1.4 });

// ------------------------------------------------------------------ levantar: kip-up (rola para tras e salta de pe)
const getup = split([
  [0, KO],
  [0.26, { pitch: [-128, 0, 0], hip: { drop: 10.4 }, head: [10, 0, 0], waist: [10, 0, 0],
    rLeg: [-122, 0, 8], rShin: [104, 0, 0], lLeg: [-122, 0, -8], lShin: [104, 0, 0],
    rArm: [-192, 0, 12], rFore: [-64, 0, 0], lArm: [-192, 0, -12], lFore: [-64, 0, 0] }, 'io'],
  [0.42, { pitch: [-34, 0, 0], hip: { drop: 4, rise: 2.2 }, waist: [-10, 0, 0], head: [-10, 0, 0],
    rLeg: [-14, 0, 10], rShin: [40, 0, 0], lLeg: [-10, 0, -10], lShin: [44, 0, 0],
    rArm: [-142, 0, 24], rFore: [-20, 0, 0], lArm: [-142, 0, -24], lFore: [-20, 0, 0] }, 'snap'],
  [0.56, { pitch: [0, 0, 0], hip: { drop: 3.8, rise: 0 }, waist: [26, 0, 0], head: [-16, 0, 0],
    rFoot: { f: -1.6, s: 2 }, lFoot: { f: 2, s: 2 }, rArm: [-60, -10, 20], rFore: [-30, 0, 0], lArm: [-60, 10, -20], lFore: [-30, 0, 0] }, 'out'],
  [1.0, P(GUARD), 'io3'],
], { len: 1.0 });

// ------------------------------------------------------------------ defesa: antebracos cruzados na frente do rosto
const BLOCK = {
  hip: { drop: 2.4, fwd: -0.4, rise: 0 }, waist: [14, 0, 0], body: [0, 0, 0], head: [14, 0, 0],
  rArm: [-86, -36, 0], rFore: [-74, 0, 0], lArm: [-86, 36, 0], lFore: [-74, 0, 0],
  rFoot: { f: -2.8, s: 2 }, lFoot: { f: 2.8, s: 2 },
};
const block = split([
  [0, GUARD],
  [0.09, BLOCK, 'snap'],
  [0.22, { hip: { drop: 2.2 }, head: [12, 0, 0] }, 'io'],
], { len: 0.22, hitstop: true });

// ------------------------------------------------------------------ arrancar rocha: agacha, crava os dedos, ergue acima da cabeca
const lift = split([
  [0, STAND],
  [0.2, { hip: { drop: 5.2, fwd: 0.6 }, waist: [42, 0, 0], head: [-24, 0, 0],
    rArm: [-48, -12, 12], rFore: [-12, 0, 0], lArm: [-48, 12, -12], lFore: [-12, 0, 0], rFoot: { f: -1, s: 2.4 }, lFoot: { f: 1.6, s: 2.4 } }, 'io'],
  [0.42, { hip: { drop: 4.6 }, waist: [36, 0, 0], head: [-14, 0, 0], rArm: [-56, -12, 12], lArm: [-56, 12, -12] }, 'io'],
  [0.66, { hip: { drop: 1.0, fwd: 0 }, waist: [-6, 0, 0], head: [-18, 0, 0],
    rArm: [-174, -6, -8], rFore: [-10, 0, 0], lArm: [-174, 6, 8], lFore: [-10, 0, 0], rFoot: { f: -1.2, s: 2 }, lFoot: { f: 1.4, s: 2 } }, 'out3'],
  [0.82, { hip: { drop: 1.8 }, waist: [-2, 0, 0], rArm: [-170, -6, -8], lArm: [-170, 6, 8] }, 'io'],
], { len: 0.82 });

// ------------------------------------------------------------------ investida: mergulha no alvo com o punho a frente
const dash = split([
  [0, P(GUARD, { pitch: [0, 0, 0] })],
  [0.06, { pitch: [18, 0, 0], waist: [10, 22, 0], body: [0, 12, 0], head: [-10, -26, 0], rArm: [-30, -32, 14], rFore: [-128, 0, 0],
    lArm: [-70, 12, -6], lFore: [-82, 0, 0], rFoot: null, lFoot: null, rLeg: [22, 0, 4], rShin: [44, 0, 0], lLeg: [-30, 0, -4], lShin: [52, 0, 0] }, 'io'],
  [0.14, { pitch: [70, 0, 0], waist: [0, -14, 0], body: [0, -10, 0], head: [-58, 16, 0], rArm: [-178, 0, 4], rFore: [0, 0, 0],
    lArm: [12, 0, -12], lFore: [-22, 0, 0], rLeg: [6, 0, 4], rShin: [10, 0, 0], lLeg: [12, 0, -4], lShin: [30, 0, 0] }, 'snap'],
  [0.3, { pitch: [74, 0, 0], rArm: [-180, 0, 4] }, 'lin'],
  [0.52, P(GUARD, { pitch: [0, 0, 0] }), 'io3'],
], { hitstop: true });

// ------------------------------------------------------------------ provocacao: bracos cruzados, queixo erguido, chama com a mao
const CROSSED = {
  hip: { drop: 0, fwd: 0, rise: 0 }, waist: [-4, 0, 0], body: [0, 0, 0], head: [-10, 0, 4],
  rArm: [-62, -40, 0], rFore: [-86, 0, 0], lArm: [-56, 40, 0], lFore: [-92, 0, 0],
  rFoot: null, lFoot: null, rLeg: [2, 0, 3], rShin: [6, 0, 0], lLeg: [-16, 0, -3], lShin: [30, 0, 0],
};
const taunt = split([
  [0, STAND],
  [0.35, CROSSED, 'io3'],
  [1.05, P(CROSSED, { head: [-12, -10, 6] }), 'io'],
  [1.3, { rArm: [-80, 10, 20], rFore: [-30, 0, 0], head: [-6, 0, 0] }, 'io'],
  [1.45, { rFore: [-100, 0, 0] }, 'io'],
  [1.6, { rFore: [-34, 0, 0] }, 'io'],
  [1.75, { rFore: [-104, 0, 0] }, 'io'],
  [2.2, CROSSED, 'io3'],
], { len: 2.2 });

// ------------------------------------------------------------------ segurar algo vindo de frente (meteoro): bracos firmes, corpo empurrado
const CATCH = {
  hip: { drop: 0, fwd: -1.2, rise: 0 }, pitch: [-8, 0, 0], waist: [-14, 0, 0], head: [-8, 0, 0],
  rArm: [-112, -18, 10], rFore: [-32, 0, 0], lArm: [-112, 18, -10], lFore: [-32, 0, 0],
  rFoot: null, lFoot: null, rLeg: [24, 0, 6], rShin: [34, 0, 0], lLeg: [-18, 0, -6], lShin: [46, 0, 0],
};
const catchA = split([
  [0, P(GUARD, { pitch: [0, 0, 0] })],
  [0.08, CATCH, 'snap'],
  [0.3, P(CATCH, { hip: { fwd: -2 }, waist: [-18, 0, 0], pitch: [-12, 0, 0] }), 'out'],
  [0.6, CATCH, 'io'],
], { len: 0.6, hitstop: true });

// ------------------------------------------------------------------ bracos na caminhada (quando o corpo esta em modo completo)
const walkArms = {
  loop: true,
  bones: {
    rightArm: { rotation: ['-variable.tcos0 * 0.9', 0, 4] },
    rightForearm: { rotation: ['-14.0 - math.max(0.0, -variable.tcos0) * 0.5', 0, 0] },
    leftArm: { rotation: ['variable.tcos0 * 0.9', 0, -4] },
    leftForearm: { rotation: ['-14.0 - math.max(0.0, variable.tcos0) * 0.5', 0, 0] },
  },
};

export default {
  'animation.superman.hurt.upper': hurt.upper, 'animation.superman.hurt.legs': hurt.legs,
  'animation.superman.hurt_heavy.upper': hurtHeavy.upper, 'animation.superman.hurt_heavy.legs': hurtHeavy.legs,
  'animation.superman.tumble.upper': tumble.upper, 'animation.superman.tumble.legs': tumble.legs,
  'animation.superman.ko.upper': ko.upper, 'animation.superman.ko.legs': ko.legs,
  'animation.superman.getup.upper': getup.upper, 'animation.superman.getup.legs': getup.legs,
  'animation.superman.block.upper': block.upper, 'animation.superman.block.legs': block.legs,
  'animation.superman.lift.upper': lift.upper, 'animation.superman.lift.legs': lift.legs,
  'animation.superman.dash.upper': dash.upper, 'animation.superman.dash.legs': dash.legs,
  'animation.superman.taunt.upper': taunt.upper, 'animation.superman.taunt.legs': taunt.legs,
  'animation.superman.catch.upper': catchA.upper, 'animation.superman.catch.legs': catchA.legs,
  'animation.superman.walk_arms': walkArms,
};
