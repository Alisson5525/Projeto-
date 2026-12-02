// Chuva de meteoros: meteoros caem em diagonal deixando rastro de fogo. O heroi pode socar (estoura no ar),
// derreter com a visao de calor, congelar com o sopro (vira gelo e se desfaz), ou agarrar e devolver.
// Se chegam ao chao abrem cratera e incendeiam em volta.
import { EntityDamageCause, system, world } from '@minecraft/server';
import { POW, getSettings } from './config.js';
import { blast, groundColor } from './destruction.js';
import { actionbar, flashArea, particle, q, ringBurst, shake, shakeArea, sound } from './fx.js';
import { getState, setPower } from './state.js';
import { hurt, nearby } from './targets.js';
import { heroHit } from './vigor.js';
import { V } from './vec.js';

export const METEOR_ID = 'solaris:meteor';
const meteors = new Map(); // id -> dados
const showers = new Map(); // jogador -> chuva
export const _meteors = meteors; // para os testes
export const _showers = showers;
const MOLTEN = { r: 1, g: 0.45, b: 0.12 };
const ROCK = { r: 0.25, g: 0.22, b: 0.2 };

// ---------------------------------------------------------------- chuva
export function startMeteorShower(player, total = 12) {
  if (showers.has(player.id)) return false;
  const tick = system.currentTick;
  showers.set(player.id, { player, left: total, total, next: tick + 40, hits: 0, crashed: 0, until: tick + 20 * 150 });
  try {
    player.onScreenDisplay.setTitle('§6§lCHUVA DE METEOROS', { subtitle: '§7intercepte antes que atinjam o chão', fadeInDuration: 5, stayDuration: 50, fadeOutDuration: 20 });
  } catch (e) { /* */ }
  sound(player.dimension, 'ambient.weather.thunder', V.add(player.location, { x: 0, y: 30, z: 0 }), 1.2, 0.5);
  return true;
}

export function showerActive(player) {
  return showers.has(player.id);
}

function spawnMeteor(sh) {
  const p = sh.player;
  const dim = p.dimension;
  const a = Math.random() * Math.PI * 2;
  const r = Math.random() < 0.35 ? 5 + Math.random() * 10 : 12 + Math.random() * 30;
  let target = V.add(p.location, { x: Math.cos(a) * r, y: 0, z: Math.sin(a) * r });
  try {
    const top = dim.heightRange.max - 4;
    const g = dim.getBlockFromRay({ x: target.x, y: Math.min(top, p.location.y + 40), z: target.z }, { x: 0, y: -1, z: 0 }, { maxDistance: 90, includeLiquidBlocks: true, includePassableBlocks: false });
    if (g) target = { x: target.x, y: g.block.location.y + 1, z: target.z };
  } catch (e) { /* */ }
  const b = Math.random() * Math.PI * 2;
  const back = { x: Math.cos(b), y: 0, z: Math.sin(b) };
  let start = V.add(target, V.add(V.mul(back, 22 + Math.random() * 10), { x: 0, y: 52 + Math.random() * 12, z: 0 }));
  start.y = Math.min(start.y, dim.heightRange.max - 6);
  const vel = V.mul(V.norm(V.sub(target, start)), 1.35 + Math.random() * 0.6);
  let e;
  try { e = dim.spawnEntity(METEOR_ID, start); } catch (err) { return; }
  const size = Math.random() < 0.2 ? 2 : Math.random() < 0.5 ? 1 : 0;
  try { e.setProperty('solaris:size', size); } catch (err) { /* */ }
  meteors.set(e.id, { e, vel, owner: p, shower: sh, size, heat: 0, frozen: false, held: false, thrown: false, from: system.currentTick });
  sound(dim, 'ambient.weather.thunder', start, 0.5, 1.6);
}

// ---------------------------------------------------------------- interacoes
world.afterEvents.entityHurt.subscribe((ev) => {
  const e = ev.hurtEntity;
  if (e?.typeId !== METEOR_ID) return;
  const m = meteors.get(e.id);
  if (!m || m.held) return;
  const cause = ev.damageSource.cause;
  const src = ev.damageSource.damagingEntity;
  if (cause === EntityDamageCause.fire) {
    m.heat += ev.damage;
    if (m.heat > 24) burst(m, src, 'derretido');
    return;
  }
  if (cause === EntityDamageCause.freezing) {
    if (!m.frozen) {
      m.frozen = true;
      m.vel = V.mul(m.vel, 0.55);
      try { e.setProperty('solaris:frozen', true); } catch (err) { /* */ }
      particle(e.dimension, 'superman:ice_burst', center(e));
      sound(e.dimension, 'random.glass', center(e), 1, 0.7);
      credit(m, src, 'congelado');
    }
    return;
  }
  if (src?.typeId === 'minecraft:player') {
    const st = getState(src);
    // agachado: agarra o meteoro (segura acima da cabeca; soltar o agachar arremessa)
    if (src.isSneaking && st.on && !st.boulder && (st.power === POW.NONE || st.power >= POW.COMBO1 && st.power <= POW.AIR3)) {
      catchMeteor(src, st, m);
      return;
    }
  }
  burst(m, src, 'destruído');
});

function center(e) { return V.add(e.location, { x: 0, y: 0.7, z: 0 }); }

/** Clique num meteoro estando agachado: agarra (chamado direto pelo combate, sem esperar o evento de dano). */
export function tryCatchMeteor(player, st, e) {
  const m = meteors.get(e.id);
  if (!m || m.held || !player.isSneaking || !st.on || st.boulder) return false;
  catchMeteor(player, st, m);
  return true;
}

function credit(m, who, how) {
  if (!m.shower || m.credited || m.thrown) return;
  m.credited = true;
  m.shower.hits++;
  try { if (who?.typeId === 'minecraft:player') actionbar(who, `§6§lMETEORO ${how.toUpperCase()}! §r§7${m.shower.hits} interceptado(s)`); } catch (e) { /* */ }
}

/** Estoura no ar (soco, visao de calor, golpe de rocha). */
function burst(m, who, how) {
  const e = m.e;
  const dim = e.dimension;
  const c = center(e);
  credit(m, who, how);
  meteors.delete(e.id);
  particle(dim, 'superman:impact_flash', c, { radius: 3 + m.size });
  for (let i = 0; i < q(2); i++) particle(dim, 'superman:debris_burst', c, { color: ROCK, scale: 1.2 + m.size * 0.3 });
  for (let i = 0; i < q(3); i++) particle(dim, 'superman:molten_drop', c);
  particle(dim, 'superman:sparks', c, { count: 18 });
  particle(dim, 'superman:heat_smoke', c);
  particle(dim, 'superman:shockwave', c, { radius: 5 + m.size * 2, color: MOLTEN });
  sound(dim, 'random.explode', c, 1, 1.25);
  sound(dim, 'fire.ignite', c, 1, 0.7);
  if (who?.typeId === 'minecraft:player') shake(who, 0.35, 0.3);
  try { e.remove(); } catch (err) { /* */ }
}

function catchMeteor(player, st, m) {
  m.held = true;
  credit(m, player, 'capturado');
  st.boulder = {
    e: m.e, start: m.e.location, mat: 0, id: 'minecraft:magma',
    onThrow: (dir, hand) => {
      m.held = false;
      m.thrown = true;
      m.owner = player;
      m.vel = V.mul(dir, 2.4);
      m.from = system.currentTick;
      try { m.e.teleport(hand, { keepVelocity: false }); } catch (err) { /* */ }
    },
    onDrop: () => { m.held = false; m.vel = { x: 0, y: -0.8, z: 0 }; },
  };
  setPower(player, st, POW.LIFT);
  st.powerTimeout = system.currentTick + 20 * 60;
  sound(player.dimension, 'armor.equip_netherite', player.location, 1, 0.6);
  actionbar(player, '§6Meteoro capturado! §fSolte o agachar para §6§ldevolver');
}

/** O meteoro chegou ao chao (ou bateu em algo). */
function impact(m, loc) {
  const e = m.e;
  const dim = e.dimension;
  meteors.delete(e.id);
  if (m.frozen) {
    particle(dim, 'superman:ice_burst', loc);
    for (let i = 0; i < q(3); i++) particle(dim, 'superman:shards', loc, { color: { r: 0.75, g: 0.9, b: 1 } });
    particle(dim, 'superman:frost_hit', loc);
    sound(dim, 'random.glass', loc, 1.4, 0.6);
    try { e.remove(); } catch (err) { /* */ }
    return;
  }
  const r = [3, 4.2, 5.4][m.size] * (m.thrown ? 0.85 : 1);
  const gc = groundColor(dim, V.add(loc, { x: 0, y: 0.6, z: 0 }));
  blast(dim, loc, r, m.owner?.isValid ? m.owner : undefined, { fire: true });
  particle(dim, 'superman:impact_flash', V.add(loc, { x: 0, y: 1, z: 0 }), { radius: 3 + r * 0.6 });
  particle(dim, 'superman:dust_wall', loc, { radius: r * 1.6, color: gc });
  particle(dim, 'superman:ground_crack', { x: loc.x, y: Math.floor(loc.y) + 0.06, z: loc.z }, { radius: r * 1.1 });
  for (let i = 0; i < q(3); i++) particle(dim, 'superman:debris_burst', loc, { color: i ? gc : ROCK, scale: 1.3 + m.size * 0.3 });
  for (let i = 0; i < q(4); i++) particle(dim, 'superman:molten_drop', V.add(loc, { x: 0, y: 0.5, z: 0 }));
  particle(dim, 'superman:heat_smoke', V.add(loc, { x: 0, y: 1, z: 0 }));
  ringBurst(dim, V.add(loc, { x: 0, y: 0.2, z: 0 }), [r * 1.6, r * 2.6], MOLTEN, 3);
  sound(dim, 'random.explode', loc, 1.6, 0.7);
  sound(dim, 'mace.heavy_smash_ground', loc, 2, 0.6);
  flashArea(dim, loc, 24, 0.45);
  shakeArea(dim, loc, 40, 0.5 + m.size * 0.25, 0.6);
  if (m.shower && !m.thrown) m.shower.crashed++;
  // o heroi perto da cratera sente o impacto (se o meteoro nao foi dele)
  for (const p of world.getAllPlayers()) {
    try {
      if (p.dimension.id !== dim.id || (m.thrown && p.id === m.owner?.id)) continue;
      const d = V.dist(p.location, loc);
      if (d > r + 2.5) continue;
      const st = getState(p);
      const dir = V.add(V.norm(V.sub(p.location, loc)), { x: 0, y: 0.6, z: 0 });
      if (st.on) heroHit(p, st, 9 + m.size * 4, dir, d < r * 0.6 ? 'fling' : 'heavy', system.currentTick, e);
    } catch (err) { /* */ }
  }
  try { e.remove(); } catch (err) { /* */ }
}

// ---------------------------------------------------------------- tick
function update(tick) {
  for (const [id, sh] of showers) {
    let alive = false;
    try { alive = sh.player.isValid && getState(sh.player).on; } catch (e) { /* */ }
    if (!alive) { showers.delete(id); continue; }
    const mine = [...meteors.values()].filter((m) => m.shower === sh).length;
    if (sh.left > 0 && tick >= sh.next && mine < 4) {
      spawnMeteor(sh);
      sh.left--;
      sh.next = tick + 30 + Math.floor(Math.random() * 60);
    }
    if ((sh.left <= 0 && mine === 0) || tick > sh.until) {
      showers.delete(id);
      try {
        sh.player.onScreenDisplay.setTitle('§6Chuva encerrada', { subtitle: `§7interceptados: §f${sh.hits}§7 de ${sh.total}`, fadeInDuration: 5, stayDuration: 50, fadeOutDuration: 20 });
      } catch (e) { /* */ }
    }
  }
  for (const [id, m] of meteors) {
    const e = m.e;
    let ok = false;
    try { ok = e.isValid; } catch (err) { /* */ }
    if (!ok) { meteors.delete(id); continue; }
    if (m.held) {
      if (tick % 4 === 0) particle(e.dimension, 'superman:heat_smoke', center(e));
      continue;
    }
    if (!m.owner?.isValid) { meteors.delete(id); try { e.remove(); } catch (err) { /* */ } continue; }
    try {
      const dim = e.dimension;
      const c = center(e);
      const sp = V.len(m.vel);
      const dir = V.norm(m.vel);
      if (m.frozen) {
        m.vel = V.add(m.vel, { x: 0, y: -0.02, z: 0 });
        if (tick % 2 === 0) particle(dim, 'superman:frost_flakes', c, { dir: V.mul(dir, -1), boost: 0 });
      } else {
        particle(dim, 'superman:meteor_trail', c);
        if (tick % 2 === 0) particle(dim, 'superman:solar_trail', c, { dir: V.mul(dir, -1) });
        if (tick % 3 === 0) particle(dim, 'superman:heat_smoke', V.sub(c, V.mul(dir, 1.2)));
        if (tick % 14 === 0) sound(dim, 'fire.fire', c, 1.4, 0.6);
      }
      // bate em alguem no caminho
      let hitEnt = false;
      for (const o of nearby(m.owner, c, 1.7 + m.size * 0.4)) {
        if (o.id === e.id || o.typeId === METEOR_ID) continue;
        if (m.thrown && o.id === m.owner?.id) continue;
        if (m.thrown) hurt(m.owner, o, 24 + m.size * 8, EntityDamageCause.entityAttack);
        hitEnt = true;
        break;
      }
      let wall;
      try { wall = dim.getBlockFromRay(c, dir, { maxDistance: sp + 1.2 + m.size * 0.4, includeLiquidBlocks: true, includePassableBlocks: false }); } catch (err) { /* */ }
      if (hitEnt) { impact(m, c); continue; }
      if (wall) { impact(m, V.add(wall.block.location, wall.faceLocation)); continue; }
      // raspando no chao em angulo baixo: o bloco logo abaixo ja conta como impacto
      let under;
      try { under = dim.getBlock({ x: e.location.x, y: e.location.y - 0.2, z: e.location.z }); } catch (err) { /* */ }
      if (under && !under.isAir && !under.isLiquid && m.vel.y < 0) { impact(m, e.location); continue; }
      if (tick - m.from > 400 || c.y < dim.heightRange.min + 2) { meteors.delete(id); e.remove(); continue; }
      e.teleport(V.add(e.location, m.vel), { keepVelocity: false });
    } catch (err) {
      meteors.delete(id);
    }
  }
}

system.runInterval(() => {
  try { update(system.currentTick); } catch (e) { /* */ }
}, 1);

// meteoros orfaos (mundo recarregado) somem
world.afterEvents.entityLoad.subscribe((ev) => {
  system.run(() => { try { if (ev.entity.typeId === METEOR_ID && !meteors.has(ev.entity.id)) ev.entity.remove(); } catch (e) { /* */ } });
});

