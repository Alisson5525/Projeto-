// Combate corpo a corpo: combos com quadro de impacto sincronizado com a animacao, hit-stop (o alvo congela
// por alguns ticks antes de voar), investida automatica ate o alvo, golpes no vazio e malabarismo no ar.
import { EntityDamageCause, system } from '@minecraft/server';
import { AIR_STATES, FLY, POW, getSettings } from './config.js';
import { blast, breakSphere, groundColor, isFragile } from './destruction.js';
import { flashArea, particle, q, ringBurst, shake, shakeArea, sound } from './fx.js';
import { setFly, setPower, sync } from './state.js';
import { canHit, hurt, pushMobs } from './targets.js';
import { canGrab, launchProjectile, shatter, startGrab } from './combat.js';
import { V, clamp } from './vec.js';
import { heroBusy } from './vigor.js';
import { struggle } from './eclipse.js';
import { tryCatchMeteor } from './meteor.js';

// imp: tick do impacto (igual a animacao), t: duracao, gap: ticks minimos antes do proximo golpe,
// lvl: forca do hit-stop (0 a 3), dmg: dano extra no impacto, k/up: empurrao horizontal/vertical
const GROUND = [
  { pow: POW.COMBO1, imp: 2, t: 8, gap: 5, lvl: 0, dmg: 3, k: 1.4, up: 0.28, name: 'Jab' },
  { pow: POW.COMBO2, imp: 3, t: 9, gap: 6, lvl: 1, dmg: 5, k: 2.2, up: 0.32, name: 'Direto' },
  { pow: POW.COMBO4, imp: 3, t: 9, gap: 6, lvl: 1, dmg: 5, k: 2.4, up: 0.36, side: 1, name: 'Gancho' },
  { pow: POW.COMBO3, imp: 3, t: 10, gap: 7, lvl: 2, dmg: 7, k: 0.45, up: 1.15, launch: true, name: 'Uppercut' },
  { pow: POW.COMBO5, imp: 5, t: 13, gap: 9, lvl: 2, dmg: 9, k: 3.4, up: 0.55, side: -1, wave: true, name: 'Chute giratório' },
  { pow: POW.COMBO6, imp: 6, t: 17, gap: 12, lvl: 3, dmg: 18, k: 5.5, up: 0.85, finisher: true, name: 'GOLPE FINAL' },
];
const AIR = [
  { pow: POW.AIR1, imp: 3, t: 9, gap: 6, lvl: 1, dmg: 6, k: 1.8, up: 0.45, juggle: true, name: 'Soco aéreo' },
  { pow: POW.AIR2, imp: 5, t: 12, gap: 8, lvl: 2, dmg: 8, k: 3.0, up: 0.5, side: -1, wave: true, juggle: true, name: 'Chute tornado' },
  { pow: POW.AIR3, imp: 5, t: 12, gap: 10, lvl: 3, dmg: 14, k: 0.4, up: -2.8, spike: true, name: 'MARTELO' },
];
const DASH_RANGE = 14;
const COMBO_WINDOW = 28;

const center = (e) => V.add(e.location, { x: 0, y: 0.9, z: 0 });

// ---------------------------------------------------------------- estado global (todos os jogadores)
const frozenTargets = [];  // { e, pos, until, then }
const spikes = [];         // inimigos cravados pelo martelo
const pendingImpacts = []; // { player, st, target, mv, at, dash }

/** Golpe que conta para o combo: escolhe o proximo movimento e agenda o impacto no quadro certo. */
function strike(player, st, target, tick, opts = {}) {
  const inAir = AIR_STATES.has(st.fly) || (!player.isOnGround && st.fly !== FLY.NONE);
  const list = inAir ? AIR : GROUND;
  const chained = tick - st.lastHitTick < COMBO_WINDOW && st.comboAir === inAir;
  st.combo = chained ? (st.combo % list.length) + 1 : 1;
  st.comboAir = inAir;
  st.lastHitTick = tick;
  st.combatUntil = tick + 100;
  const mv = list[st.combo - 1];
  st.lastMove = mv.name;
  st.moveStart = tick;
  st.moveGap = mv.gap;
  setPower(player, st, mv.pow);
  st.powerTimeout = tick + mv.t;
  if (st.fly === FLY.SPEED) setFly(player, st, FLY.NONE);
  // whoosh do braco/perna saindo (antes do impacto)
  sound(player.dimension, mv.lvl >= 2 ? 'mace.smash_air' : 'item.trident.throw', player.location, 0.35 + mv.lvl * 0.12, 1.5 - mv.lvl * 0.12);
  pendingImpacts.push({ player, st, target, mv, at: tick + mv.imp, dash: !!opts.dash, whiff: !target });
}

/** Clique em inimigo (o jogo ja aplicou o dano basico). */
export function onMeleeHit(player, st, target, tick) {
  if (!st.on || heroBusy(st) || st.heldBy) return;
  const free = st.power === POW.NONE || isComboPower(st.power) || st.power === POW.DASH;
  if (player.isSneaking && free && canGrab(player, target)) {
    st.dash = undefined;
    startGrab(player, st, target, tick);
    return;
  }
  if (!free) return;
  st.lastClickHit = tick;
  if (target.typeId === 'solaris:meteor' && tryCatchMeteor(player, st, target)) return;
  if (target.typeId === 'minecraft:player' && !getSettings().hurtPlayers) return;
  if (st.dash) st.dash = undefined;
  // golpe ainda acontecendo: o clique so conta depois da janela minima (o soco precisa ser visto)
  if (isComboPower(st.power) && tick - st.moveStart < st.moveGap) {
    particle(player.dimension, 'superman:punch_impact', center(target));
    return;
  }
  strike(player, st, target, tick);
}

export function isComboPower(p) {
  return p >= POW.COMBO1 && p <= POW.AIR3;
}

/** Inicio de um balanco de ataque (mesmo no vazio). Decide no proximo tick se acertou alguem. */
export function onSwing(player, st, tick) {
  if (!st.on) return;
  if (st.heldBy) { struggle(st); return; }
  if (heroBusy(st)) return;
  st.swingTick = tick;
  system.runTimeout(() => {
    try {
      if (!player.isValid || !st.on) return;
      if (st.lastClickHit >= st.swingTick) return; // acertou alguem: o combo ja tratou
      const free = st.power === POW.NONE || isComboPower(st.power);
      if (!free || st.dash) return;
      if (isComboPower(st.power) && system.currentTick - st.moveStart < st.moveGap) return;
      if (!getSettings().autoDash || !tryDash(player, st, system.currentTick)) whiff(player, st, system.currentTick);
    } catch (e) { /* jogador saiu */ }
  }, 1);
}

/** Melhor alvo num cone a frente do olhar (com linha de visao). */
export function findTarget(player, range = DASH_RANGE, coneDeg = 28) {
  const eye = player.getHeadLocation();
  const dir = player.getViewDirection();
  const cos = Math.cos((coneDeg * Math.PI) / 180);
  let best;
  let bestScore = Infinity;
  let list = [];
  try { list = player.dimension.getEntities({ location: eye, maxDistance: range, excludeTypes: ['minecraft:item', 'minecraft:xp_orb'] }); } catch (e) { /* */ }
  for (const e of list) {
    if (!canHit(player, e)) continue;
    let fam;
    try { fam = e.getComponent('minecraft:type_family'); } catch (err) { /* */ }
    try { if (!e.getComponent('minecraft:health')) continue; } catch (err) { continue; }
    const rel = V.sub(center(e), eye);
    const d = V.len(rel);
    if (d < 0.5) continue;
    const c = V.dot(V.norm(rel), dir);
    if (c < cos) continue;
    // linha de visao: nenhum bloco solido no meio
    try {
      const hit = player.dimension.getBlockFromRay(eye, V.norm(rel), { maxDistance: d - 0.6, includeLiquidBlocks: false, includePassableBlocks: false });
      if (hit) continue;
    } catch (err) { /* */ }
    const score = d * (1.6 - c) + (fam && fam.hasTypeFamily && fam.hasTypeFamily('monster') ? 0 : 4);
    if (score < bestScore) { bestScore = score; best = e; }
  }
  return best;
}

/** Investida: voa ate o alvo e golpeia na chegada. */
function tryDash(player, st, tick) {
  const target = findTarget(player);
  if (!target) return false;
  const d = V.dist(center(target), V.add(player.location, { x: 0, y: 0.9, z: 0 }));
  if (d < 3.2) {
    strike(player, st, target, tick);
    return true;
  }
  st.dash = { target, from: tick, until: tick + 14, speed: clamp(d / 4.5, 1.3, 2.8) };
  setPower(player, st, POW.DASH);
  st.powerTimeout = tick + 16;
  st.combatUntil = tick + 100;
  const dim = player.dimension;
  const mid = V.add(player.location, { x: 0, y: 0.9, z: 0 });
  const dir = V.norm(V.sub(center(target), mid));
  particle(dim, 'superman:sonic_boom', mid, { dir, radius: 1.6 });
  particle(dim, 'superman:dust_ring', V.add(player.location, { x: 0, y: 0.05, z: 0 }), { radius: 1.4, color: groundColor(dim, player.location) });
  sound(dim, 'mob.phantom.swoop', mid, 0.9, 1.4);
  sound(dim, 'item.trident.riptide_1', mid, 0.6, 1.6);
  return true;
}

/** Movimento da investida (chamado pelo voo a cada tick enquanto durar). Retorna a velocidade aplicada. */
export function dashTick(player, st, tick) {
  const dsh = st.dash;
  const t = dsh.target;
  let ok = false;
  try { ok = t.isValid; } catch (e) { /* */ }
  const mid = V.add(player.location, { x: 0, y: 0.9, z: 0 });
  if (!ok || tick > dsh.until) {
    st.dash = undefined;
    if (st.power === POW.DASH) setPower(player, st, POW.NONE);
    return V.zero();
  }
  const to = V.sub(center(t), mid);
  const d = V.len(to);
  if (d < 2.3) {
    st.dash = undefined;
    strike(player, st, t, tick, { dash: true });
    return V.mul(V.norm(to), 0.1);
  }
  const dir = V.norm(to);
  const v = V.mul(dir, Math.min(dsh.speed, Math.max(0.4, d - 1.9)));
  if (tick % 2 === 0) particle(player.dimension, 'superman:speed_trail', mid, { dir });
  if (getSettings().destruction && tick % 2 === 0) breakSphere(player.dimension, V.add(mid, V.mul(dir, 1.2)), 1.1, { filter: isFragile, visible: 2, max: 8 });
  return v;
}

/** Golpe no vazio: a animacao do proximo golpe toca e uma onda de ar sai a frente. */
function whiff(player, st, tick) {
  strike(player, st, undefined, tick);
}

// ---------------------------------------------------------------- impacto
function impact(o, tick) {
  const { player, st, target, mv } = o;
  const dim = player.dimension;
  const look = player.getViewDirection();
  const fwd = V.norm({ x: look.x, y: 0, z: look.z });
  // pulso de hit-stop no cliente (contador * 4 + nivel)
  st.hitN = ((st.hitN || 0) + 1) % 15;
  if (!o.whiff) sync(player, st, 'hit', (st.hitN + 1) * 4 + mv.lvl);
  if (o.whiff) {
    const p = V.add(player.getHeadLocation(), V.add(V.mul(look, 1.6), { x: 0, y: -0.35, z: 0 }));
    particle(dim, 'superman:punch_wave', p, { dir: look, power: 0.15 + mv.lvl * 0.12 });
    if (mv.lvl >= 2) particle(dim, 'superman:sonic_boom', V.add(p, V.mul(look, 1)), { dir: look, radius: 1.2 + mv.lvl * 0.4 });
    sound(dim, 'mob.phantom.flap', p, 0.5, 1.6);
    if (getSettings().destruction) breakSphere(dim, V.add(p, V.mul(look, 1.6)), 1.2 + mv.lvl * 0.4, { filter: isFragile, visible: 3, max: 12 });
    pushMobs(player, V.add(p, V.mul(look, 2)), 2.2 + mv.lvl * 0.6, 0.6 + mv.lvl * 0.3, 0.2, 0);
    return;
  }
  let valid = false;
  try { valid = target.isValid; } catch (e) { /* */ }
  if (!valid) return;
  const hp = center(target);
  if (V.dist(hp, center(player)) > 6.5) return; // o alvo ja foi arremessado para longe
  st.hits = tick - st.lastImpactTick < COMBO_WINDOW + 10 ? st.hits + 1 : 1;
  st.lastImpactTick = tick;
  const shattered = shatter(player, target, tick);
  if (shattered) st.lastMove = 'ESTILHAÇAR';
  const dmg = mv.dmg + (o.dash ? 6 : 0);
  hurt(player, target, dmg);
  // direcao do empurrao (ganchos e chutes saem de lado)
  const rel = V.sub(target.location, player.location);
  let h = V.norm({ x: rel.x, y: 0, z: rel.z });
  if (V.len(h) < 0.1) h = fwd;
  const d = mv.side ? V.norm(V.add(V.mul(h, 0.55), V.mul({ x: -h.z * mv.side, y: 0, z: h.x * mv.side }, 0.85))) : h;
  const freeze = [2, 2, 3, 5][mv.lvl];
  freezeTarget(target, tick + freeze, () => {
    try {
      if (mv.finisher) { launchProjectile(player, target, V.norm({ x: d.x, y: 0.32, z: d.z }), 3, system.currentTick); return; }
      target.applyKnockback({ x: d.x * mv.k, z: d.z * mv.k }, mv.up);
      if (mv.launch || mv.juggle) target.addEffect('slow_falling', mv.launch ? 36 : 24, { amplifier: 0, showParticles: false });
      if (mv.spike) spikes.push({ e: target, from: system.currentTick + 2, until: system.currentTick + 40, player });
    } catch (e) { /* */ }
  });
  // efeitos do impacto
  particle(dim, 'superman:punch_impact', hp);
  particle(dim, 'superman:impact_flash', hp, { radius: 0.9 + mv.lvl * 0.45 });
  particle(dim, 'superman:sparks', hp, { count: 5 + mv.lvl * 4 });
  sound(dim, 'game.player.attack.strong', hp, 1, 0.95 - mv.lvl * 0.1);
  if (mv.lvl >= 1) sound(dim, 'mace.smash_air', hp, 0.5 + mv.lvl * 0.2, 1.3 - mv.lvl * 0.15);
  shake(player, 0.07 + mv.lvl * 0.07, 0.15 + mv.lvl * 0.05);
  if (mv.wave) {
    particle(dim, 'superman:shockwave', hp, { radius: 4, color: { r: 1, g: 0.9, b: 0.7 } });
    pushMobs(player, hp, 4, 1.6, 0.4, 4, target.id);
  }
  if (mv.launch) particle(dim, 'superman:sonic_boom', hp, { dir: { x: h.x * 0.3, y: 0.95, z: h.z * 0.3 }, radius: 1.6 });
  if (mv.spike) sound(dim, 'mace.heavy_smash_ground', hp, 0.8, 1.4);
  if (mv.finisher) {
    hurt(player, target, 8, EntityDamageCause.entityAttack);
    particle(dim, 'superman:sonic_boom', hp, { dir: h, radius: 3 });
    ringBurst(dim, V.add(target.location, { x: 0, y: 0.1, z: 0 }), [5, 8, 11], { r: 1, g: 0.95, b: 0.85 }, 2);
    particle(dim, 'superman:debris_burst', target.location, { color: groundColor(dim, V.add(target.location, { x: 0, y: 0.6, z: 0 })) });
    sound(dim, 'mob.warden.sonic_boom', hp, 0.9, 1.3);
    flashArea(dim, hp, 8, 0.25);
    shakeArea(dim, hp, 16, 0.55, 0.4);
    pushMobs(player, hp, 5, 2.5, 0.6, 8, target.id);
  }
}

/** Mantem o alvo parado por alguns ticks (hit-stop) e depois executa `then` (o empurrao). */
function freezeTarget(e, until, then) {
  let pos;
  try { pos = e.location; } catch (err) { return; }
  for (let i = frozenTargets.length - 1; i >= 0; i--) if (frozenTargets[i].e === e) frozenTargets.splice(i, 1);
  frozenTargets.push({ e, pos: { x: pos.x, y: pos.y, z: pos.z }, until, then });
}

// ---------------------------------------------------------------- tick global
export function updateMelee(tick) {
  for (let i = pendingImpacts.length - 1; i >= 0; i--) {
    const o = pendingImpacts[i];
    if (tick < o.at) continue;
    pendingImpacts.splice(i, 1);
    try {
      if (o.player.isValid && o.st.on) impact(o, tick);
    } catch (e) { /* */ }
  }
  for (let i = frozenTargets.length - 1; i >= 0; i--) {
    const f = frozenTargets[i];
    let ok = false;
    try { ok = f.e.isValid; } catch (e) { /* */ }
    if (!ok) { frozenTargets.splice(i, 1); continue; }
    if (tick >= f.until) {
      frozenTargets.splice(i, 1);
      try { f.then(); } catch (e) { /* */ }
      continue;
    }
    try { f.e.teleport(f.pos, { keepVelocity: false }); } catch (e) { /* */ }
  }
  for (let i = spikes.length - 1; i >= 0; i--) {
    const sp = spikes[i];
    let done = tick > sp.until;
    try {
      if (!done && tick >= sp.from && sp.e.isOnGround) {
        const dim = sp.e.dimension;
        const l = sp.e.location;
        blast(dim, { x: l.x, y: l.y - 0.4, z: l.z }, 2.4, sp.player);
        particle(dim, 'superman:shockwave', V.add(l, { x: 0, y: 0.1, z: 0 }), { radius: 7, color: { r: 1, g: 1, b: 1 } });
        particle(dim, 'superman:dust_ring', V.add(l, { x: 0, y: 0.1, z: 0 }), { radius: 3, color: groundColor(dim, V.add(l, { x: 0, y: 0.6, z: 0 })) });
        particle(dim, 'superman:ground_crack', { x: l.x, y: Math.floor(l.y) + 0.06, z: l.z }, { radius: 3 });
        for (let k = 0; k < q(2); k++) particle(dim, 'superman:debris_burst', l, { color: groundColor(dim, V.add(l, { x: 0, y: 0.6, z: 0 })) });
        sound(dim, 'mace.heavy_smash_ground', l, 1.6, 0.8);
        shakeArea(dim, l, 20, 0.6, 0.5);
        hurt(sp.player, sp.e, 12);
        done = true;
      }
    } catch (e) {
      done = true;
    }
    if (done) spikes.splice(i, 1);
  }
}

/** Limpa referencias de um jogador (saiu, morreu, destransformou). */
export function clearMelee(st) {
  st.dash = undefined;
  for (let i = pendingImpacts.length - 1; i >= 0; i--) if (pendingImpacts[i].st === st) pendingImpacts.splice(i, 1);
}

/** O golpe atual ainda esta acontecendo? (usado para nao interromper com outros poderes) */
export function inMove(st, tick) {
  return isComboPower(st.power) && tick - st.moveStart < st.moveGap;
}

