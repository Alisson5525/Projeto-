// Rochas: agachar + bater no chao arranca um pedaco do terreno (com a textura do material);
// o heroi ergue a rocha acima da cabeca e, ao soltar o agachar, arremessa. Ela se espatifa onde bater.
import { system, world } from '@minecraft/server';
import { POW, getSettings } from './config.js';
import { blast, breakBlocks, debrisColor, isBreakable, isFragile, sphereBlocks, spawnDebris } from './destruction.js';
import { actionbar, particle, q, ringBurst, shake, shakeArea, sound } from './fx.js';
import { setPower } from './state.js';
import { hurt, nearby } from './targets.js';
import { V, clamp } from './vec.js';

// material -> indice de textura do cliente (stone, dirt, sand, cobble, deepslate, netherrack, end_stone, snow)
const MATS = [
  [/deepslate|tuff|blackstone|basalt/, 4], [/netherrack|nylium|soul/, 5], [/end_stone/, 6], [/snow|ice/, 7],
  [/(^minecraft:sand$|red_sand|suspicious_sand)/, 2], [/dirt|grass_block|mud|podzol|mycelium|farmland|path|clay|moss_block/, 1],
  [/cobble|gravel|mossy|brick/, 3],
];
const MAT_BLOCK = ['minecraft:stone', 'minecraft:dirt', 'minecraft:sand', 'minecraft:cobblestone', 'minecraft:deepslate',
  'minecraft:netherrack', 'minecraft:end_stone', 'minecraft:snow'];
function matOf(id) {
  for (const [re, i] of MATS) if (/** @type {RegExp} */ (re).test(id)) return /** @type {number} */ (i);
  return 0;
}

const flying = [];

/** Pode arrancar este bloco? (solido, quebravel, nao fragil, nao e o chao embaixo dos pes) */
export function canRip(player, block) {
  try {
    const id = block.typeId;
    if (!id || block.isAir || block.isLiquid || !isBreakable(id) || isFragile(id)) return false;
    const l = block.location, p = player.location;
    if (Math.abs(l.x + 0.5 - p.x) < 0.8 && Math.abs(l.z + 0.5 - p.z) < 0.8 && l.y < p.y && l.y > p.y - 1.5) return false;
    return true;
  } catch (e) {
    return false;
  }
}

export function ripBoulder(player, st, block, tick) {
  const dim = player.dimension;
  const id = block.typeId;
  const l = block.location;
  let e;
  try { e = dim.spawnEntity('solaris:boulder', { x: l.x + 0.5, y: l.y + 0.1, z: l.z + 0.5 }); } catch (err) { return false; }
  try {
    e.setProperty('solaris:mat', matOf(id));
    e.setProperty('solaris:state', 1);
  } catch (err) { /* */ }
  st.boulder = { e, start: { x: l.x + 0.5, y: l.y + 0.1, z: l.z + 0.5 }, mat: matOf(id), id };
  st.powerTimeout = tick + 20 * 120;
  setPower(player, st, POW.LIFT);
  // o buraco de onde a rocha saiu
  if (getSettings().destruction) {
    const p = player.location;
    const cells = sphereBlocks(dim, V.center(l), 1.45).filter((b) => {
      const c = b.location;
      return !(Math.abs(c.x + 0.5 - p.x) < 0.9 && Math.abs(c.z + 0.5 - p.z) < 0.9 && c.y < p.y);
    });
    breakBlocks(dim, cells, { visible: 3, max: 14, debrisEvery: 3 });
  }
  const c = V.center(l);
  const col = debrisColor(id);
  particle(dim, 'superman:debris_burst', c, { color: col, scale: 1.2 });
  particle(dim, 'superman:dust_ring', V.add(c, { x: 0, y: 0.5, z: 0 }), { radius: 2, color: col });
  particle(dim, 'superman:ground_crack', { x: c.x, y: l.y + 1.06, z: c.z }, { radius: 2.2 });
  spawnDebris(dim, c, id, 1.5);
  sound(dim, 'mace.heavy_smash_ground', c, 1.2, 0.7);
  sound(dim, 'dig.stone', c, 1, 0.6);
  shake(player, 0.25, 0.3);
  actionbar(player, '§6Rocha arrancada! §fSolte o agachar para §6§larremessar');
  return true;
}

function holdPos(player, back = 0, up = 0) {
  const look = player.getViewDirection();
  const f = V.norm({ x: look.x, y: 0, z: look.z });
  return V.add(player.location, V.add(V.mul(f, 0.15 - back), { x: 0, y: 2.35 + up, z: 0 }));
}

/** Erguendo e segurando a rocha (poder LIFT). */
export function liftTick(player, st, tick) {
  const b = st.boulder;
  if (!b || !b.e.isValid) { st.boulder = undefined; setPower(player, st, POW.NONE); return; }
  const t = st.powTicks;
  const over = holdPos(player);
  const k = clamp((t - 4) / 10, 0, 1);
  const pos = t < 14 ? V.lerp(b.start, over, k * k * (3 - 2 * k)) : over;
  try { b.e.teleport(pos, { keepVelocity: false }); } catch (e) { /* */ }
  if (t === 13) {
    sound(player.dimension, 'random.anvil_land', pos, 0.4, 0.5);
    particle(player.dimension, 'superman:debris_dust', pos, { color: debrisColor(b.id), count: 3, scale: 1.2 });
  }
  if (t > 14 && t % 12 === 0) particle(player.dimension, 'superman:debris_dust', V.add(pos, { x: 0, y: -0.2, z: 0 }), { color: debrisColor(b.id), count: 1, scale: 0.8 });
  if ((t >= 14 && !player.isSneaking) || tick > st.powerTimeout) {
    st.powerTimeout = tick + 15;
    setPower(player, st, POW.THROW);
  }
}

/** Arremesso da rocha (poder THROW com rocha nas maos). */
export function boulderThrowTick(player, st, tick) {
  const b = st.boulder;
  if (!b || !b.e.isValid) { st.boulder = undefined; if (tick >= st.powerTimeout) setPower(player, st, POW.NONE); return; }
  const t = st.powTicks;
  if (t < 4) {
    try { b.e.teleport(holdPos(player, 0.4 + t * 0.1, 0.15), { keepVelocity: false }); } catch (e) { /* */ }
    return;
  }
  st.boulder = undefined;
  const dim = player.dimension;
  const look = player.getViewDirection();
  const hand = V.add(player.getHeadLocation(), V.add(V.mul(look, 1.6), { x: 0, y: 0.2, z: 0 }));
  if (b.onThrow) {
    b.onThrow(look, hand);
  } else {
    try {
      b.e.teleport(hand, { keepVelocity: false });
      b.e.setProperty('solaris:state', 2);
      b.e.clearVelocity();
      b.e.applyImpulse(V.add(V.mul(look, 2.7), { x: 0, y: 0.12, z: 0 }));
    } catch (e) { /* */ }
    flying.push({ e: b.e, player, mat: b.mat, from: tick, until: tick + 140, hit: new Set() });
  }
  particle(dim, 'superman:sonic_boom', hand, { dir: look, radius: 2 });
  particle(dim, 'superman:impact_flash', hand, { radius: 1.4 });
  sound(dim, 'item.trident.throw', hand, 1, 0.5);
  sound(dim, 'mace.smash_air', hand, 1, 0.7);
  shake(player, 0.3, 0.25);
}

/** O heroi largou a rocha sem arremessar (morte, destransformar, trocar de dimensao). */
export function dropBoulder(player, st) {
  const b = st.boulder;
  st.boulder = undefined;
  if (!b) return;
  if (b.onDrop) { b.onDrop(); return; }
  try {
    if (!b.e.isValid) return;
    b.e.setProperty('solaris:state', 2);
    flying.push({ e: b.e, player, mat: b.mat, from: 0, until: 999999999, hit: new Set(), weak: true });
  } catch (e) { /* */ }
}

function crash(f, loc) {
  const { e, player, mat } = f;
  const dim = e.dimension;
  const id = MAT_BLOCK[mat] || 'minecraft:stone';
  const col = debrisColor(id);
  const r = f.weak ? 1.4 : 2.6;
  blast(dim, loc, r, player);
  particle(dim, 'superman:debris_burst', loc, { color: col, scale: 1.6 });
  for (let i = 0; i < q(3); i++) spawnDebris(dim, V.add(loc, { x: Math.random() - 0.5, y: Math.random(), z: Math.random() - 0.5 }), id, 2);
  particle(dim, 'superman:dust_wall', loc, { radius: 3.5, color: col });
  particle(dim, 'superman:impact_flash', V.add(loc, { x: 0, y: 0.6, z: 0 }), { radius: 2.4 });
  ringBurst(dim, V.add(loc, { x: 0, y: 0.1, z: 0 }), [4, 7], { r: 1, g: 0.92, b: 0.8 }, 2);
  sound(dim, 'random.explode', loc, 1, 0.8);
  sound(dim, 'mace.heavy_smash_ground', loc, 1.6, 0.7);
  sound(dim, 'dig.stone', loc, 1, 0.5);
  shakeArea(dim, loc, 22, 0.45, 0.45);
  try { e.remove(); } catch (err) { /* */ }
}

/** Rochas voando (uma vez por tick). */
export function updateBoulders(tick) {
  for (let i = flying.length - 1; i >= 0; i--) {
    const f = flying[i];
    let done = false;
    try {
      if (!f.e.isValid) { flying.splice(i, 1); continue; }
      const e = f.e;
      const dim = e.dimension;
      const l = e.location;
      const c = V.add(l, { x: 0, y: 0.55, z: 0 });
      const v = e.getVelocity();
      const sp = V.len(v);
      if (!f.weak && tick % 2 === 0 && sp > 0.4) particle(dim, 'superman:speed_trail', c, { dir: V.norm(v) });
      if (!f.weak && tick % 3 === 0) particle(dim, 'superman:debris_dust', c, { color: debrisColor(MAT_BLOCK[f.mat]), count: 1, scale: 0.7 });
      // atropela quem estiver no caminho
      for (const o of nearby(f.player, c, 1.7)) {
        if (f.hit.has(o.id) || o.id === e.id) continue;
        f.hit.add(o.id);
        hurt(f.player, o, f.weak ? 6 : 18);
        const hd = V.norm({ x: v.x, y: 0, z: v.z });
        try { o.applyKnockback({ x: hd.x * 2.8, z: hd.z * 2.8 }, 0.7); } catch (err) { /* */ }
        particle(dim, 'superman:punch_impact', V.add(o.location, { x: 0, y: 1, z: 0 }));
        sound(dim, 'game.player.attack.strong', o.location, 1, 0.6);
        if (!f.weak) { crash(f, c); done = true; break; }
      }
      if (!done && tick > f.from + 2) {
        let wall;
        if (sp > 0.3) {
          try {
            wall = dim.getBlockFromRay(c, V.norm(v), { maxDistance: sp + 0.8, includeLiquidBlocks: false, includePassableBlocks: false });
          } catch (err) { /* */ }
        }
        if (wall) { crash(f, V.add(wall.block.location, wall.faceLocation)); done = true; } else if (e.isOnGround || tick > f.until || (tick > f.from + 6 && sp < 0.12)) { crash(f, c); done = true; }
      }
    } catch (err) {
      done = true;
    }
    if (done) flying.splice(i, 1);
  }
}

// rochas que sobraram de uma sessao anterior (mundo recarregado no meio de um arremesso) somem
world.afterEvents.entityLoad.subscribe((ev) => {
  system.run(() => {
    try {
      const e = ev.entity;
      if (e.typeId !== 'solaris:boulder' || flying.some((f) => f.e === e)) return;
      e.remove();
    } catch (err) { /* */ }
  });
});
