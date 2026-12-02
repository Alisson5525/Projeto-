// Vigor do heroi: golpes de inimigos a altura dele (Eclipse, meteoros) gastam vigor em vez de vida.
// Vigor zerado = nocaute cinematografico (arremessado, cai, fica no chao e levanta com um kip-up). Sem morte.
// Com a invulnerabilidade desligada nas configuracoes, parte do dano tambem vai para a vida.
import { EntityDamageCause } from '@minecraft/server';
import { FLY, POW, getSettings } from './config.js';
import { breakSphere, groundColor } from './destruction.js';
import { actionbar, flash, particle, shake, sound } from './fx.js';
import { setFly, setPower } from './state.js';
import { V, clamp } from './vec.js';

export const VIGOR_MAX = 100;

/** Ataque recebido. kind: 'light' | 'heavy' | 'fling'. dir: direcao do empurrao. */
export function heroHit(player, st, amount, dir, kind, tick, source) {
  if (!st.on) {
    try { player.applyDamage(amount * 0.6, { cause: EntityDamageCause.entityAttack, damagingEntity: source }); } catch (e) { /* */ }
    return;
  }
  if (st.ko) return;
  // transformando/destransformando: a sequencia nao e interrompida (so gasta vigor)
  if (st.power === POW.TRANSFORM || st.power === POW.DETRANSFORM) {
    st.vigor = Math.max(1, (st.vigor ?? VIGOR_MAX) - amount);
    st.vigorHitTick = tick;
    return;
  }
  const dim = player.dimension;
  const blocking = st.power === POW.BLOCK;
  if (blocking) {
    amount *= 0.25;
    if (kind === 'fling') kind = 'heavy';
    if (kind === 'heavy') kind = 'light';
    particle(dim, 'superman:impact_flash', V.add(player.location, { x: 0, y: 1.4, z: 0 }), { radius: 1.6 });
    particle(dim, 'superman:sparks', V.add(player.location, { x: 0, y: 1.4, z: 0 }), { count: 12 });
    sound(dim, 'item.shield.block', player.location, 1, 0.6);
    sound(dim, 'mace.smash_air', player.location, 0.8, 1.2);
  }
  st.vigor = Math.max(0, (st.vigor ?? VIGOR_MAX) - amount);
  st.vigorHitTick = tick;
  st.combatUntil = tick + 120;
  if (!getSettings().invulnerable) {
    try { player.applyDamage(amount * 0.35, { cause: EntityDamageCause.entityAttack, damagingEntity: source }); } catch (e) { /* */ }
  }
  const d = V.norm(dir);
  const c = V.add(player.location, { x: 0, y: 1.2, z: 0 });
  particle(dim, 'superman:punch_impact', c);
  sound(dim, 'game.player.attack.strong', c, 1, 0.5);
  sound(dim, 'game.player.hurt', c, 0.8, 0.7);
  if (st.vigor <= 0) kind = 'fling';
  if (blocking && kind === 'light') {
    try { player.applyKnockback({ x: d.x * 0.8, z: d.z * 0.8 }, 0.1); } catch (e) { /* */ }
    shake(player, 0.25, 0.25);
    return;
  }
  st.dash = undefined;
  st.grab = undefined;
  if (kind === 'light') {
    setPower(player, st, POW.HURT);
    st.powerTimeout = tick + 9;
    try { player.applyKnockback({ x: d.x * 1.2, z: d.z * 1.2 }, 0.25); } catch (e) { /* */ }
    shake(player, 0.3, 0.3);
    flash(player, 1, 0.3, 0.2, 0.02, 0.02, 0.25);
    return;
  }
  if (kind === 'heavy') {
    setPower(player, st, POW.HURT_HEAVY);
    st.powerTimeout = tick + 14;
    try { player.applyKnockback({ x: d.x * 2.4, z: d.z * 2.4 }, 0.45); } catch (e) { /* */ }
    shake(player, 0.6, 0.45);
    flash(player, 1, 0.25, 0.15, 0.02, 0.04, 0.35);
    return;
  }
  // arremessado: voa girando, atravessando o que estiver no caminho
  const speed = clamp(1.6 + amount * 0.05, 1.6, 3.2);
  st.fling = { vel: V.add(V.mul(d, speed), { x: 0, y: 0.35 + Math.max(0, d.y) * 0.5, z: 0 }), from: tick, until: tick + 50 };
  if (st.fly !== FLY.NONE) setFly(player, st, FLY.NONE);
  setPower(player, st, POW.TUMBLE);
  st.powerTimeout = tick + 60;
  shake(player, 1.0, 0.6);
  flash(player, 1, 0.2, 0.1, 0.02, 0.06, 0.5);
  sound(dim, 'mob.warden.sonic_boom', c, 0.7, 1.4);
}

/** Movimento do heroi arremessado (chamado pelo voo enquanto st.fling existir). */
export function flingTick(player, st, tick) {
  const f = st.fling;
  const dim = player.dimension;
  const age = tick - f.from;
  f.vel = V.add(V.mul(f.vel, 0.94), { x: 0, y: -0.06, z: 0 });
  const mid = V.add(player.location, { x: 0, y: 0.9, z: 0 });
  if (age % 2 === 0) particle(dim, 'superman:speed_trail', mid, { dir: V.norm(f.vel) });
  if (getSettings().destruction && V.len(f.vel) > 0.9) {
    const n = breakSphere(dim, V.add(mid, V.mul(V.norm(f.vel), 1.1)), 1.5, { visible: 3, max: 18, debrisEvery: 2 });
    if (n > 3 && age % 3 === 0) { sound(dim, 'random.explode', mid, 0.5, 1.3); shake(player, 0.4, 0.25); }
  }
  const landed = age > 4 && (player.isOnGround || V.len(f.vel) < 0.25);
  if (landed || tick > f.until) {
    st.fling = undefined;
    const g = V.add(player.location, { x: 0, y: 0.05, z: 0 });
    particle(dim, 'superman:dust_wall', g, { radius: 3, color: groundColor(dim, g) });
    particle(dim, 'superman:ground_crack', { x: g.x, y: Math.floor(g.y) + 0.06, z: g.z }, { radius: 2.5 });
    sound(dim, 'mace.heavy_smash_ground', g, 1.4, 0.7);
    shake(player, 0.7, 0.5);
    if ((st.vigor ?? VIGOR_MAX) <= 0) {
      st.ko = { until: tick + 70 };
      setPower(player, st, POW.KO);
      st.powerTimeout = tick + 70;
      actionbar(player, '§c§lNOCAUTEADO! §7recuperando o fôlego...');
      try { player.onScreenDisplay.setTitle('§4§lNOCAUTE', { subtitle: '§7levante-se, herói', fadeInDuration: 5, stayDuration: 40, fadeOutDuration: 15 }); } catch (e) { /* */ }
    } else {
      setPower(player, st, POW.GETUP);
      st.powerTimeout = tick + 18;
    }
    return V.zero();
  }
  return f.vel;
}

/** Nocaute: fica no chao; depois levanta (kip-up) com parte do vigor. Retorna true enquanto durar. */
export function koTick(player, st, tick) {
  if (!st.ko) return false;
  if (tick >= st.ko.until) {
    st.ko = undefined;
    st.vigor = 55;
    setPower(player, st, POW.GETUP);
    st.powerTimeout = tick + 20;
    sound(player.dimension, 'mob.breeze.jump', player.location, 0.8, 0.8);
    return false;
  }
  try { player.applyKnockback({ x: 0, z: 0 }, player.isOnGround ? 0 : -0.3); } catch (e) { /* */ }
  return true;
}

/** Regenera o vigor e mostra a barra enquanto ha luta. */
export function vigorTick(player, st, tick) {
  if (st.vigor === undefined) st.vigor = VIGOR_MAX;
  if (!st.ko && tick - (st.vigorHitTick ?? -1000) > 80 && st.vigor < VIGOR_MAX) st.vigor = Math.min(VIGOR_MAX, st.vigor + 0.3);
}

export function vigorBar(st) {
  const v = clamp((st.vigor ?? VIGOR_MAX) / VIGOR_MAX, 0, 1);
  const n = Math.round(v * 12);
  const col = v > 0.5 ? '§a' : v > 0.25 ? '§e' : '§c';
  return `§fVigor ${col}${'|'.repeat(n)}§8${'|'.repeat(12 - n)}`;
}

/** O heroi pode agir? (nocauteado ou arremessado nao age) */
export function heroBusy(st) {
  return !!(st.ko || st.fling);
}

