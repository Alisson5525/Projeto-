// Biblioteca de autoria de animacoes: poses nomeadas + curvas de tempo -> quadros-chave do Bedrock.
// Convencoes do rig geometry.superman (graus, padrao Bedrock):
//   bracos: x<0 levanta para frente (-90 horizontal, -180 para cima); z>0 abre o braco direito (z<0 o esquerdo)
//   antebracos: x<0 dobra o cotovelo | coxas: x<0 perna para frente | canelas: x>0 dobra o joelho
//   waist: x>0 inclina o tronco para frente; y>0 gira o quadril (ombro esquerdo vai a frente)
//   body: y>0 gira os ombros | head: x>0 olha para baixo
// Pes: definidos por alvo {f: frente, s: para fora, up: altura} em pixels do modelo; a cinematica inversa
// calcula coxa/canela a cada amostra, entao os pes ficam plantados mesmo com o quadril se movendo.

export const CLIENT_HITSTOP = false;

export const BONE = {
  root: 'sm_yaw', pitch: 'sm_pitch', roll: 'sm_roll', waist: 'waist', body: 'body', head: 'head',
  rArm: 'rightArm', rFore: 'rightForearm', lArm: 'leftArm', lFore: 'leftForearm',
  rLeg: 'rightLeg', rShin: 'rightShin', lLeg: 'leftLeg', lShin: 'leftShin', cape: 'sm_cape', emblem: 'emblem',
};

// ------------------------------------------------------------------ easing
export const E = {
  lin: (t) => t,
  in: (t) => t * t,
  out: (t) => 1 - (1 - t) * (1 - t),
  io: (t) => (t < 0.5 ? 2 * t * t : 1 - 2 * (1 - t) * (1 - t)),
  in3: (t) => t * t * t,
  out3: (t) => 1 - (1 - t) ** 3,
  io3: (t) => (t < 0.5 ? 4 * t ** 3 : 1 - ((-2 * t + 2) ** 3) / 2),
  snap: (t) => 1 - (1 - t) ** 5,           // golpe: chega rapido e desacelera no impacto
  whip: (t) => (t < 0.35 ? 0.15 * (t / 0.35) ** 2 : 0.15 + 0.85 * (1 - (1 - (t - 0.35) / 0.65) ** 4)),
  back: (t) => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2; }, // passa do ponto e volta
  settle: (t) => 1 - Math.exp(-5.5 * t) * Math.cos(9 * t) * (1 - t) - 0 * t, // mola amortecida
  hold: () => 0,
};

// ------------------------------------------------------------------ cinematica inversa das pernas
const L1 = 6, L2 = 6, HIP = 12;
const R2D = 180 / Math.PI;

/**
 * Angulos da perna para o pe chegar ao alvo.
 * hipDrop: quanto o quadril desceu (px); hipFwd/hipSide: deslocamento do quadril; foot: {f, s, up}
 * side: +1 direita, -1 esquerda. Retorna { leg:[x,y,z], shin:[x,0,0] }.
 */
export function legIK(side, hip, foot) {
  const H = HIP - (hip.drop || 0) - (foot.up || 0);
  const f = (foot.f || 0) - (hip.fwd || 0);
  const s = (foot.s || 0) - side * (hip.side || 0);
  const Hs = Math.max(0.5, Math.hypot(H, s));
  const gamma = Math.atan2(s, H);
  let D = Math.hypot(f, Hs);
  D = Math.min(D, L1 + L2 - 0.001);
  const b = Math.acos(Math.max(-1, Math.min(1, (D * D - L1 * L1 - L2 * L2) / (2 * L1 * L2))));
  const phi = Math.atan2(f, Hs);
  const legX = -(phi + b / 2) * R2D;
  const toe = (foot.toe || 0); // ponta do pe (graus): inclina a canela um pouco
  return { leg: [legX, 0, side * gamma * R2D], shin: [b * R2D + toe, 0, 0] };
}

// ------------------------------------------------------------------ poses
const VEC_BONES = ['pitch', 'roll', 'waist', 'body', 'head', 'rArm', 'rFore', 'lArm', 'lFore', 'rLeg', 'rShin', 'lLeg', 'lShin', 'cape'];

/** Junta poses (as da direita sobrescrevem). */
export const P = (...parts) => Object.assign({}, ...parts);

/** Angulos de uma perna numa pose (IK se tiver alvo do pe, senao os angulos manuais). */
function legAngles(p, side) {
  const foot = side > 0 ? p.rFoot : p.lFoot;
  if (foot) { const r = legIK(side, p.hip || {}, foot); return { leg: r.leg, shin: r.shin }; }
  return { leg: (side > 0 ? p.rLeg : p.lLeg) || [0, 0, 0], shin: (side > 0 ? p.rShin : p.lShin) || [0, 0, 0] };
}

function lerpPose(a, b, t) {
  const o = {};
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  // perna que troca entre IK e angulos manuais: interpola em angulos
  for (const [side, F, L, S] of [[1, 'rFoot', 'rLeg', 'rShin'], [-1, 'lFoot', 'lLeg', 'lShin']]) {
    if (!!a[F] !== !!b[F]) {
      const x = legAngles(a, side), y = legAngles(b, side);
      o[L] = x.leg.map((v, i) => v + (y.leg[i] - v) * t);
      o[S] = x.shin.map((v, i) => v + (y.shin[i] - v) * t);
      o[F] = null;
      keys.delete(F); keys.delete(L); keys.delete(S);
    }
  }
  for (const k of keys) {
    const va = a[k], vb = b[k];
    if (va === undefined || va === null) { o[k] = vb; continue; }
    if (vb === undefined || vb === null) { o[k] = vb === null ? null : va; continue; }
    if (Array.isArray(va)) o[k] = va.map((x, i) => x + (vb[i] - x) * t);
    else if (typeof va === 'object') {
      o[k] = {};
      for (const kk of new Set([...Object.keys(va), ...Object.keys(vb)])) o[k][kk] = (va[kk] ?? 0) + ((vb[kk] ?? 0) - (va[kk] ?? 0)) * t;
    } else o[k] = va + (vb - va) * t;
  }
  return o;
}

/** Pose resolvida -> valores por osso (aplica IK dos pes e o deslocamento do corpo). */
function resolve(p) {
  const out = {};
  const hip = p.hip || {};
  for (const k of VEC_BONES) {
    if (p[k]) out[BONE[k]] = { r: p[k] };
    if (p[k + 'P']) out[BONE[k]] = { ...(out[BONE[k]] || {}), p: p[k + 'P'] };
  }
  // deslocamento do corpo inteiro (sm_yaw): frente = -z, direita = -x (Bedrock espelha X)
  if (p.hip) out[BONE.root] = { ...(out[BONE.root] || {}), p: [-(hip.side || 0), -(hip.drop || 0) + (hip.rise || 0), -(hip.fwd || 0)] };
  if (p.rFoot) { const r = legIK(1, hip, p.rFoot); out.rightLeg = { r: addv(r.leg, p.rLegAdd) }; out.rightShin = { r: addv(r.shin, p.rShinAdd) }; }
  if (p.lFoot) { const r = legIK(-1, hip, p.lFoot); out.leftLeg = { r: addv(r.leg, p.lLegAdd) }; out.leftShin = { r: addv(r.shin, p.lShinAdd) }; }
  return out;
}
const addv = (a, b) => (b ? a.map((x, i) => x + b[i]) : a);

// ------------------------------------------------------------------ geracao
/**
 * Gera uma animacao Bedrock.
 * keys: [[tempo, pose(parcial), easing], ...]; a pose de cada chave herda o que nao mudou da anterior.
 * opts: { len, loop, fps, bones (filtro de ossos), hitstop, overlay: {osso: [expr,expr,expr]} }
 */
export function makeAnim(keys, opts = {}) {
  const fps = opts.fps || 30;
  // completa as poses (heranca)
  let acc = {};
  const full = keys.map(([t, pose, ease]) => {
    const prevHip = acc.hip;
    acc = P(acc, pose);
    if (pose.hip) acc.hip = { ...(prevHip || {}), ...pose.hip };
    return { t, pose: acc, ease: ease || 'io' };
  });
  const len = opts.len ?? full[full.length - 1].t;
  // amostras
  const samples = []; // {t, vals, cut}
  for (let i = 0; i < full.length; i++) {
    const k = full[i];
    if (i === 0) { samples.push({ t: k.t, v: resolve(k.pose) }); continue; }
    const a = full[i - 1];
    const ease = E[k.ease] || E.io;
    if (k.ease === 'cut') { samples.push({ t: k.t, v: resolve(k.pose), cut: resolve(a.pose) }); continue; }
    const n = k.ease === 'lin' ? 1 : Math.max(1, Math.round((k.t - a.t) * fps));
    for (let j = 1; j <= n; j++) {
      const u = j / n;
      const t = a.t + (k.t - a.t) * u;
      samples.push({ t, v: resolve(lerpPose(a.pose, k.pose, ease(u))) });
    }
  }
  // canais por osso
  const bones = {};
  const filt = opts.bones ? new Set(opts.bones.map((b) => BONE[b] || b)) : null;
  const names = new Set(samples.flatMap((s) => Object.keys(s.v)));
  for (const name of names) {
    if (filt && !filt.has(name)) continue;
    for (const ch of ['r', 'p']) {
      const pts = samples.filter((s) => s.v[name]?.[ch]).map((s) => ({ t: s.t, v: s.v[name][ch], pre: s.cut?.[name]?.[ch] }));
      if (!pts.length) continue;
      const simp = simplify(pts, ch === 'r' ? 0.35 : 0.03);
      const chan = {};
      const ov = opts.overlay?.[name]?.[ch === 'r' ? 0 : 1];
      for (const p of simp) {
        const val = (v) => v.map((x, i) => {
          const n = Math.round(x * 100) / 100;
          return ov && ov[i] ? `${n} + ${ov[i]}` : n;
        });
        const key = String(Math.round(p.t * 10000) / 10000);
        chan[key] = p.pre ? { pre: val(p.pre), post: val(p.v) } : val(p.v);
      }
      (bones[name] ||= {})[ch === 'r' ? 'rotation' : 'position'] = chan;
    }
  }
  const out = { loop: opts.loop ?? 'hold_on_last_frame', animation_length: Math.round(len * 1000) / 1000 };
  // hit-stop no cliente via anim_time_update: desligado ate confirmar que o jogo aceita
  if (opts.hitstop && CLIENT_HITSTOP) out.anim_time_update = 'q.anim_time + q.delta_time * v.sm_ts';
  if (opts.timeUpdate) out.anim_time_update = opts.timeUpdate;
  if (opts.loop === true) out.loop = true;
  out.bones = bones;
  return out;
}

/** Remove amostras que a interpolacao linear ja reproduz (tolerancia em graus/pixels). */
function simplify(pts, tol) {
  if (pts.length <= 2) return pts;
  const keep = [pts[0]];
  let a = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    if (pts[i].pre || pts[i + 1].pre) { keep.push(pts[i]); a = i; continue; }
    // da para ir de a ate i+1 em linha reta sem errar nenhum ponto intermediario?
    let ok = true;
    for (let j = a + 1; j <= i; j++) {
      const u = (pts[j].t - pts[a].t) / (pts[i + 1].t - pts[a].t);
      for (let c = 0; c < 3; c++) {
        const lin = pts[a].v[c] + (pts[i + 1].v[c] - pts[a].v[c]) * u;
        if (Math.abs(lin - pts[j].v[c]) > tol) { ok = false; break; }
      }
      if (!ok) break;
    }
    if (!ok) { keep.push(pts[i]); a = i; }
  }
  keep.push(pts[pts.length - 1]);
  return keep;
}

/** Divide uma animacao em .upper (tronco, bracos, cabeca, corpo) e .legs (pernas), como o rig usa. */
export function split(keys, opts = {}) {
  const legs = ['rLeg', 'rShin', 'lLeg', 'lShin'];
  const upper = ['root', 'waist', 'body', 'head', 'rArm', 'rFore', 'lArm', 'lFore', 'cape', 'pitch', 'roll'];
  return {
    upper: makeAnim(keys, { ...opts, bones: upper }),
    legs: makeAnim(keys, { ...opts, bones: legs }),
  };
}
