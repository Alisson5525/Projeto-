// Combate corpo a corpo: guarda, combo de chao (6), combo aereo (3).
// Cada golpe: antecipacao -> golpe (rapido) -> impacto (segura; o hit-stop do servidor congela aqui) ->
// follow-through -> volta para a guarda. Pes plantados por IK; o peso passa de uma perna para a outra.
import { P, makeAnim, split } from '../lib.mjs';

// ------------------------------------------------------------------ poses base
export const GUARD = {
  hip: { drop: 1.3, fwd: 0, side: 0, rise: 0 },
  waist: [9, 6, 0], body: [0, 14, 0], head: [-3, -18, 0],
  rArm: [-42, -24, 6], rFore: [-118, 0, 0],
  lArm: [-62, 14, -4], lFore: [-98, 0, 0],
  lFoot: { f: 3.2, s: 1.2 }, rFoot: { f: -2.6, s: 1.6 },
  cape: [0, 0, 0],
};

const guardLoop = makeAnim([
  [0, GUARD],
  [0.45, { hip: { drop: 1.9 }, rArm: [-39, -24, 6], rFore: [-121, 0, 0], lArm: [-59, 14, -4], lFore: [-101, 0, 0], head: [-1, -18, 0] }, 'io'],
  [0.9, GUARD, 'io'],
], { loop: true, len: 0.9 });

// ------------------------------------------------------------------ 1. jab (mao da frente)
const jab = split([
  [0, GUARD],
  [0.05, { hip: { drop: 1.7, fwd: -0.3 }, waist: [10, 2, 0], body: [0, 12, 0], lArm: [-56, 18, -4], lFore: [-104, 0, 0] }, 'io'],
  [0.1, { hip: { drop: 1.5, fwd: 1.1 }, waist: [12, 10, 0], body: [0, 24, 0], head: [-2, -32, 0],
    lArm: [-90, 2, 2], lFore: [-3, 0, 0], rArm: [-44, -26, 6], rFore: [-122, 0, 0], lFoot: { f: 3.6, s: 1.2 } }, 'snap'],
  [0.16, { lArm: [-92, 0, 2], hip: { fwd: 1.3 } }, 'lin'],
  [0.25, { hip: { drop: 1.5, fwd: 0.4 }, waist: [10, 6, 0], body: [0, 15, 0], head: [-3, -20, 0], lArm: [-60, 16, -4], lFore: [-104, 0, 0] }, 'out'],
  [0.38, GUARD, 'io'],
], { hitstop: true });

// ------------------------------------------------------------------ 2. direto (mao de tras)
const cross = split([
  [0, GUARD],
  [0.06, { hip: { drop: 1.9, fwd: -0.5 }, waist: [10, 12, 0], body: [0, 18, 0], head: [-3, -28, 0], rArm: [-34, -30, 8], rFore: [-126, 0, 0] }, 'io'],
  [0.12, { hip: { drop: 1.7, fwd: 1.9 }, waist: [14, -18, 0], body: [0, -16, 0], head: [-4, 32, 0],
    rArm: [-91, 6, 0], rFore: [-2, 0, 0], lArm: [-52, 26, -6], lFore: [-126, 0, 0],
    rFoot: { f: -2.2, s: 1.6, up: 0.9 }, lFoot: { f: 3.4, s: 1.2 } }, 'snap'],
  [0.19, { rArm: [-93, 4, 0], hip: { fwd: 2.1 } }, 'lin'],
  [0.3, { hip: { drop: 1.6, fwd: 0.6 }, waist: [11, 0, 0], body: [0, 6, 0], head: [-3, -6, 0], rArm: [-52, -18, 6], rFore: [-112, 0, 0], rFoot: { f: -2.5, s: 1.6, up: 0 } }, 'out'],
  [0.42, GUARD, 'io'],
], { hitstop: true });

// ------------------------------------------------------------------ 3. gancho (mao da frente, lateral)
const hook = split([
  [0, GUARD],
  [0.07, { hip: { drop: 2.2, fwd: 0 }, waist: [10, -8, 0], body: [0, 0, 0], head: [-3, 2, 0],
    lArm: [-28, 0, -62], lFore: [-96, 0, 0] }, 'io'],
  [0.14, { hip: { drop: 2.4, fwd: 0.9 }, waist: [12, 20, -4], body: [0, 30, 0], head: [-2, -46, 0],
    lArm: [-34, -40, -78], lFore: [-92, 0, 0], rArm: [-46, -26, 8], rFore: [-124, 0, 0],
    lFoot: { f: 3.4, s: 1.4 }, rFoot: { f: -2.4, s: 1.6, up: 0.4 } }, 'snap'],
  [0.21, { lArm: [-34, -48, -76], body: [0, 34, 0] }, 'lin'],
  [0.32, { hip: { drop: 1.6, fwd: 0.3 }, waist: [10, 8, 0], body: [0, 16, 0], head: [-3, -22, 0], lArm: [-58, 10, -8], lFore: [-102, 0, 0], rFoot: { f: -2.6, s: 1.6, up: 0 } }, 'out'],
  [0.45, GUARD, 'io'],
], { hitstop: true });

// ------------------------------------------------------------------ 4. uppercut (lanca para cima)
const uppercut = split([
  [0, GUARD],
  [0.09, { hip: { drop: 3.6, fwd: 0.2 }, waist: [20, 14, 0], body: [0, 10, 0], head: [6, -22, 0],
    rArm: [-12, -8, 12], rFore: [-104, 0, 0], lArm: [-58, 20, -4], lFore: [-110, 0, 0] }, 'io'],
  [0.16, { hip: { drop: 0.2, fwd: 0.9, rise: 0.4 }, waist: [-6, -16, 0], body: [0, -12, 0], head: [-24, 26, 0],
    rArm: [-152, 12, -6], rFore: [-70, 0, 0], lArm: [-50, 26, -8], lFore: [-128, 0, 0],
    rFoot: { f: -2.0, s: 1.6, up: 1.6 }, lFoot: { f: 3.2, s: 1.2 } }, 'snap'],
  [0.24, { rArm: [-158, 10, -6], head: [-28, 24, 0], hip: { rise: 0.6 } }, 'lin'],
  [0.36, { hip: { drop: 1.8, fwd: 0.4, rise: 0 }, waist: [8, 0, 0], body: [0, 8, 0], head: [-8, -10, 0], rArm: [-70, -14, 6], rFore: [-100, 0, 0], rFoot: { f: -2.6, s: 1.6, up: 0 } }, 'out'],
  [0.5, GUARD, 'io'],
], { hitstop: true });

// ------------------------------------------------------------------ 5. chute giratorio (onda de choque)
const spinKick = split([
  [0, GUARD],
  [0.1, { hip: { drop: 2.8, fwd: 0.4 }, waist: [12, 24, 0], body: [0, 20, 0], head: [-2, -40, 0],
    rArm: [-30, -10, 20], rFore: [-110, 0, 0], lArm: [-50, 20, -20], lFore: [-110, 0, 0], pitch: [0, 0, 0], roll: [0, 0, 0] }, 'io'],
  [0.2, { hip: { drop: 1.0, fwd: 0.6 }, roll: [0, -200, 0], waist: [-16, 10, 10], body: [0, 0, 0], head: [-6, 0, 0],
    rFoot: null, rLeg: [-84, 0, 34], rShin: [10, 0, 0], lFoot: { f: 2.4, s: 0.6 },
    rArm: [-20, 0, 40], rFore: [-30, 0, 0], lArm: [-20, 0, -50], lFore: [-30, 0, 0] }, 'whip'],
  [0.28, { roll: [0, -300, 0], rLeg: [-92, 0, 38], rShin: [4, 0, 0] }, 'lin'],
  [0.42, { hip: { drop: 2.2, fwd: 0.2 }, roll: [0, -360, 0], waist: [10, 8, 0], body: [0, 12, 0], head: [-3, -16, 0],
    rFoot: { f: -2.8, s: 1.8 }, rArm: [-40, -20, 8], rFore: [-116, 0, 0], lArm: [-60, 14, -4], lFore: [-100, 0, 0] }, 'out'],
  [0.4201, { roll: [0, 0, 0] }, 'cut'],
  [0.62, GUARD, 'io'],
], { hitstop: true });

// ------------------------------------------------------------------ 6. golpe final (soco com avanco)
const finisher = split([
  [0, GUARD],
  [0.2, { hip: { drop: 3.2, fwd: -1.4 }, waist: [6, 30, 0], body: [0, 24, 0], head: [-4, -48, 0],
    rArm: [-26, -46, 26], rFore: [-132, 0, 0], lArm: [-84, 8, 0], lFore: [-18, 0, 0],
    rFoot: { f: -3.2, s: 1.8 }, lFoot: { f: 3.0, s: 1.2 } }, 'io3'],
  [0.27, { hip: { drop: 2.6, fwd: 4.2 }, waist: [18, -30, 0], body: [0, -24, 0], head: [-6, 50, 0],
    rArm: [-92, 6, 0], rFore: [0, 0, 0], lArm: [-26, 34, -18], lFore: [-132, 0, 0],
    lFoot: { f: 7.2, s: 1.2 }, rFoot: { f: -2.4, s: 1.8, up: 1.4 } }, 'snap'],
  [0.4, { rArm: [-94, 4, 0], hip: { fwd: 4.5 }, waist: [20, -32, 0] }, 'lin'],
  [0.6, { hip: { drop: 2.2, fwd: 3.2 }, waist: [12, -14, 0], body: [0, -8, 0], head: [-4, 22, 0], rArm: [-74, -6, 4], rFore: [-60, 0, 0] }, 'out'],
  [0.85, P(GUARD, { hip: { drop: 1.3, fwd: 0 } }), 'io3'],
], { hitstop: true });

// ------------------------------------------------------------------ combo aereo (corpo no ar: pernas soltas)
const AIR = {
  hip: { drop: 0, fwd: 0, side: 0, rise: 0 },
  waist: [10, 8, 0], body: [0, 10, 0], head: [-6, -14, 0],
  rArm: [-46, -22, 8], rFore: [-112, 0, 0], lArm: [-58, 16, -6], lFore: [-100, 0, 0],
  rFoot: null, lFoot: null, rLeg: [10, 0, 4], rShin: [24, 0, 0], lLeg: [-22, 0, -4], lShin: [40, 0, 0],
};

const air1 = split([
  [0, AIR],
  [0.07, { waist: [4, 18, 0], body: [0, 16, 0], head: [-4, -30, 0], rArm: [-30, -34, 14], rFore: [-128, 0, 0], rLeg: [24, 0, 4], lLeg: [-34, 0, -4] }, 'io'],
  [0.13, { hip: { fwd: 2.4 }, waist: [26, -20, 0], body: [0, -18, 0], head: [-14, 34, 0], rArm: [-96, 4, 0], rFore: [-2, 0, 0],
    lArm: [-40, 30, -14], lFore: [-130, 0, 0], rLeg: [30, 0, 4], rShin: [10, 0, 0], lLeg: [-8, 0, -4], lShin: [56, 0, 0] }, 'snap'],
  [0.2, { rArm: [-98, 2, 0], hip: { fwd: 2.7 } }, 'lin'],
  [0.42, P(AIR, { hip: { fwd: 0 } }), 'io3'],
], { hitstop: true });

const air2 = split([
  [0, AIR],
  [0.1, { roll: [0, 30, 0], waist: [16, 20, 0], body: [0, 16, 0], rLeg: [-30, 0, 10], rShin: [90, 0, 0], lLeg: [-50, 0, -6], lShin: [100, 0, 0],
    rArm: [-30, 0, 30], lArm: [-30, 0, -30] }, 'io'],
  [0.22, { roll: [0, -250, 0], waist: [-14, 0, 12], rLeg: [-96, 0, 36], rShin: [6, 0, 0], lLeg: [-20, 0, -10], lShin: [60, 0, 0],
    rArm: [-10, 0, 60], rFore: [-20, 0, 0], lArm: [-10, 0, -60], lFore: [-20, 0, 0], head: [-6, 0, 0], body: [0, 0, 0] }, 'whip'],
  [0.3, { roll: [0, -330, 0], rLeg: [-100, 0, 40] }, 'lin'],
  [0.4, { roll: [0, -360, 0], rLeg: [-40, 0, 20], rShin: [30, 0, 0] }, 'out'],
  [0.4001, { roll: [0, 0, 0] }, 'cut'],
  [0.58, P(AIR, { roll: [0, 0, 0] }), 'io3'],
], { hitstop: true });

const air3 = split([
  [0, AIR],
  [0.14, { waist: [-22, 0, 0], body: [0, 0, 0], head: [-26, 0, 0], rArm: [-196, -6, -8], rFore: [-40, 0, 0], lArm: [-196, 6, 8], lFore: [-40, 0, 0],
    rLeg: [26, 0, 6], rShin: [60, 0, 0], lLeg: [18, 0, -6], lShin: [70, 0, 0], hip: { rise: 1.5 } }, 'io3'],
  [0.21, { waist: [46, 0, 0], head: [20, 0, 0], rArm: [-70, -14, -10], rFore: [-6, 0, 0], lArm: [-70, 14, 10], lFore: [-6, 0, 0],
    rLeg: [-50, 0, 6], rShin: [90, 0, 0], lLeg: [-56, 0, -6], lShin: [96, 0, 0], hip: { rise: -1, fwd: 1 } }, 'snap'],
  [0.3, { waist: [50, 0, 0], rArm: [-62, -14, -10], lArm: [-62, 14, 10] }, 'lin'],
  [0.6, P(AIR, { hip: { rise: 0, fwd: 0 } }), 'io3'],
], { hitstop: true });

export default {
  'animation.superman.combat_stance': guardLoop,
  'animation.superman.combo1.upper': jab.upper, 'animation.superman.combo1.legs': jab.legs,
  'animation.superman.combo2.upper': cross.upper, 'animation.superman.combo2.legs': cross.legs,
  'animation.superman.combo4.upper': hook.upper, 'animation.superman.combo4.legs': hook.legs,
  'animation.superman.combo3.upper': uppercut.upper, 'animation.superman.combo3.legs': uppercut.legs,
  'animation.superman.combo5.upper': spinKick.upper, 'animation.superman.combo5.legs': spinKick.legs,
  'animation.superman.combo6.upper': finisher.upper, 'animation.superman.combo6.legs': finisher.legs,
  'animation.superman.air1.upper': air1.upper, 'animation.superman.air1.legs': air1.legs,
  'animation.superman.air2.upper': air2.upper, 'animation.superman.air2.legs': air2.legs,
  'animation.superman.air3.upper': air3.upper, 'animation.superman.air3.legs': air3.legs,
};
