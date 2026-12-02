// API falsa do @minecraft/server para testes de fumaca: terreno em voxels, fisica simples, eventos.
// Nao e o jogo: serve para pegar erros de execucao e de logica nos scripts.
import fs from 'node:fs';
import path from 'node:path';

export const errors = [];
const report = (msg) => { errors.push(msg); };

// ---------------------------------------------------------------- enums
export const ButtonState = { Pressed: 'Pressed', Released: 'Released' };
export const InputButton = { Jump: 'Jump', Sneak: 'Sneak' };
export const EntitySwingSource = { Attack: 'Attack', Build: 'Build', Mine: 'Mine', UseItem: 'UseItem', None: 'None' };
export const EquipmentSlot = { Mainhand: 'Mainhand', Offhand: 'Offhand', Chest: 'Chest', Head: 'Head', Legs: 'Legs', Feet: 'Feet' };
export const GameMode = { Survival: 'Survival', Creative: 'Creative', Adventure: 'Adventure', Spectator: 'Spectator' };
export const EntityDamageCause = Object.fromEntries(['anvil', 'blockExplosion', 'entityAttack', 'entityExplosion', 'fall', 'fire', 'fireTick', 'freezing', 'lava', 'magic', 'none', 'override', 'projectile', 'sonicBoom', 'suffocation', 'void', 'wither', 'maceSmash'].map((k) => [k, k]));
export const InputMode = { Touch: 'Touch', KeyboardAndMouse: 'KeyboardAndMouse', Gamepad: 'Gamepad' };

export class MolangVariableMap { setFloat() {} setColorRGB() {} setVector3() {} setColorRGBA() {} }

export class ItemStack {
  constructor(typeId, amount = 1) { this.typeId = typeId; this.amount = amount; this.lore = []; this.keepOnDeath = false; }
  setLore(l) { this.lore = l; }
  getLore() { return this.lore; }
}

// ---------------------------------------------------------------- sistema e eventos
class Signal {
  constructor(name) { this.name = name; this.cbs = []; }
  subscribe(cb, opts) { this.cbs.push({ cb, opts }); return cb; }
  unsubscribe(cb) { this.cbs = this.cbs.filter((c) => c.cb !== cb); }
  fire(ev) {
    for (const { cb, opts } of this.cbs) {
      if (opts?.swingSource && ev.swingSource !== opts.swingSource) continue;
      try { cb(ev); } catch (e) { report(`evento ${this.name}: ${e.stack || e}`); }
    }
  }
}
const signals = (prefix) => new Proxy({}, { get: (t, k) => (t[k] ||= new Signal(`${prefix}.${String(k)}`)) });

let nextRun = 1;
export const system = {
  currentTick: 0,
  _int: [], _out: [],
  runInterval(fn, n = 1) { const id = nextRun++; this._int.push({ id, fn, n: Math.max(1, n), at: this.currentTick + Math.max(1, n) }); return id; },
  runTimeout(fn, n = 1) { const id = nextRun++; this._out.push({ id, fn, at: this.currentTick + Math.max(1, n) }); return id; },
  run(fn) { return this.runTimeout(fn, 1); },
  clearRun(id) { this._int = this._int.filter((r) => r.id !== id); this._out = this._out.filter((r) => r.id !== id); },
  runJob() { return 0; },
};

const dyn = new Map();
export const world = {
  afterEvents: signals('after'),
  beforeEvents: signals('before'),
  players: [],
  getAllPlayers() { return this.players.filter((p) => p.isValid); },
  getDynamicProperty(k) { return dyn.get(k); },
  setDynamicProperty(k, v) { dyn.set(k, v); },
  getDimension() { return overworld; },
};

// ---------------------------------------------------------------- definicoes de propriedades (do BP)
const propDefs = {};
export function loadProps(bpDir) {
  for (const f of fs.readdirSync(path.join(bpDir, 'entities'))) {
    const d = JSON.parse(fs.readFileSync(path.join(bpDir, 'entities', f), 'utf8'))['minecraft:entity'];
    propDefs[d.description.identifier] = d.description.properties || {};
    const h = d.components?.['minecraft:health'];
    if (h) propDefs[d.description.identifier].__health = h.max || h.value;
  }
}

// ---------------------------------------------------------------- terreno
const blocks = new Map();
const key = (x, y, z) => `${Math.floor(x)},${Math.floor(y)},${Math.floor(z)}`;
export const GROUND = 64;
function typeAt(x, y, z) {
  const k = key(x, y, z);
  if (blocks.has(k)) return blocks.get(k);
  const yy = Math.floor(y);
  if (yy < GROUND - 1) return 'minecraft:stone';
  if (yy === GROUND - 1) return 'minecraft:grass_block';
  return 'minecraft:air';
}
const solid = (t) => t !== 'minecraft:air' && !/water|lava|fire|snow_layer|short_grass|tall_grass/.test(t);

class Block {
  constructor(dim, x, y, z) { this.dimension = dim; this.location = { x: Math.floor(x), y: Math.floor(y), z: Math.floor(z) }; }
  get typeId() { return typeAt(this.location.x, this.location.y, this.location.z); }
  get isAir() { return this.typeId === 'minecraft:air'; }
  get isLiquid() { return /water|lava/.test(this.typeId); }
  get isValid() { return true; }
  setType(t) { blocks.set(key(this.location.x, this.location.y, this.location.z), String(t).includes(':') ? t : `minecraft:${t}`); }
  above() { return new Block(this.dimension, this.location.x, this.location.y + 1, this.location.z); }
  below() { return new Block(this.dimension, this.location.x, this.location.y - 1, this.location.z); }
}

// ---------------------------------------------------------------- entidades
let nextId = 1;
const entities = [];
export const counters = { particles: 0, sounds: 0, explosions: 0, commands: 0, titles: [], actionbars: [], messages: [] };

const V = {
  add: (a, b) => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z }),
  sub: (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }),
  len: (a) => Math.hypot(a.x, a.y, a.z),
};

export class Entity {
  constructor(typeId, loc, dim) {
    this.typeId = typeId;
    this.id = String(nextId++);
    this.location = { ...loc };
    this.velocity = { x: 0, y: 0, z: 0 };
    this.dimension = dim;
    this.isValid = true;
    this.props = {};
    const defs = propDefs[typeId] || {};
    for (const [k, d] of Object.entries(defs)) if (!k.startsWith('__')) this.props[k] = d.default;
    this.effects = new Map();
    this.tags = new Set();
    this.rotation = { x: 0, y: 0 };
    const hp = defs.__health || (typeId === 'minecraft:player' ? 20 : 20);
    this.health = { currentValue: hp, effectiveMax: hp, defaultValue: hp, setCurrentValue(v) { this.currentValue = v; return true; }, resetToMaxValue() { this.currentValue = this.effectiveMax; } };
    this.gravity = !['solaris:eclipse', 'solaris:meteor'].includes(typeId);
    this.isOnGround = false;
    this.nameTag = '';
    this.dyn = new Map();
    entities.push(this);
  }
  _check() { if (!this.isValid) throw new Error(`entidade invalida ${this.typeId}`); }
  getVelocity() { this._check(); return { ...this.velocity }; }
  applyKnockback(h, v) { this._check(); if (!h || typeof h.x !== 'number' || typeof h.z !== 'number' || typeof v !== 'number' || [h.x, h.z, v].some(Number.isNaN)) throw new Error(`applyKnockback invalido ${JSON.stringify(h)} ${v}`); this.velocity = { x: h.x, y: v, z: h.z }; }
  applyImpulse(v) { this._check(); if (this.typeId === 'minecraft:player') throw new Error('applyImpulse nao funciona em jogador'); this.velocity = V.add(this.velocity, v); }
  clearVelocity() { this._check(); this.velocity = { x: 0, y: 0, z: 0 }; }
  teleport(loc, opts) { this._check(); if ([loc.x, loc.y, loc.z].some((n) => typeof n !== 'number' || Number.isNaN(n))) throw new Error(`teleport NaN ${JSON.stringify(loc)}`); this.location = { ...loc }; if (opts?.keepVelocity === false) this.velocity = { x: 0, y: 0, z: 0 }; }
  tryTeleport(loc, opts) { this.teleport(loc, opts); return true; }
  getHeadLocation() { return { x: this.location.x, y: this.location.y + 1.62, z: this.location.z }; }
  getViewDirection() {
    const yaw = (this.rotation.y * Math.PI) / 180, pitch = (this.rotation.x * Math.PI) / 180;
    return { x: -Math.sin(yaw) * Math.cos(pitch), y: -Math.sin(pitch), z: Math.cos(yaw) * Math.cos(pitch) };
  }
  getRotation() { return { ...this.rotation }; }
  setRotation(r) { if ([r.x, r.y].some((n) => Number.isNaN(n))) throw new Error('setRotation NaN'); this.rotation = { ...r }; }
  lookAt() {}
  setProperty(k, v) {
    this._check();
    const d = (propDefs[this.typeId] || {})[k];
    if (!d) throw new Error(`propriedade ${k} nao existe em ${this.typeId}`);
    if (d.type === 'int' && (!Number.isInteger(v) || v < d.range[0] || v > d.range[1])) throw new Error(`propriedade ${k}=${v} fora da faixa ${d.range}`);
    if (d.type === 'float' && (typeof v !== 'number' || v < d.range[0] || v > d.range[1])) throw new Error(`propriedade ${k}=${v} fora da faixa ${d.range}`);
    if (d.type === 'bool' && typeof v !== 'boolean') throw new Error(`propriedade ${k}=${v} nao e booleana`);
    this.props[k] = v;
  }
  getProperty(k) { return this.props[k]; }
  resetProperty(k) { this.props[k] = (propDefs[this.typeId] || {})[k]?.default; return this.props[k]; }
  addEffect(id, dur, opts) { if (typeof dur !== 'number' || dur <= 0) throw new Error(`addEffect duracao ${dur}`); this.effects.set(String(id), { duration: dur, amplifier: opts?.amplifier ?? 0 }); }
  removeEffect(id) { return this.effects.delete(String(id)); }
  getEffect(id) { return this.effects.get(String(id)); }
  getEffects() { return [...this.effects.values()]; }
  getComponent(id) {
    const c = id.replace('minecraft:', '');
    if (c === 'health') return this.health;
    if (c === 'type_family') return { hasTypeFamily: (f) => (this.typeId === 'minecraft:zombie' && f === 'monster') || (this.typeId === 'solaris:eclipse' && f === 'monster') };
    if (c === 'tameable') return undefined;
    if (c === 'riding') return undefined;
    if (c === 'inventory' && this.container) return { container: this.container };
    if (c === 'equippable' && this.equip) return { getEquipment: (s) => this.equip[s] };
    return undefined;
  }
  hasComponent(id) { return !!this.getComponent(id); }
  applyDamage(amount, opts) {
    this._check();
    if (typeof amount !== 'number' || Number.isNaN(amount)) throw new Error(`applyDamage ${amount}`);
    if (this.typeId === 'solaris:boulder') return false;
    this.health.currentValue -= amount;
    pending.push(() => world.afterEvents.entityHurt.fire({ hurtEntity: this, damage: amount, damageSource: { cause: opts?.cause || 'none', damagingEntity: opts?.damagingEntity } }));
    if (this.health.currentValue <= 0 && this.typeId !== 'minecraft:player') { this.kill(); }
    return true;
  }
  kill() { if (!this.isValid) return false; pending.push(() => world.afterEvents.entityDie.fire({ deadEntity: this })); this.remove(); return true; }
  remove() { this.isValid = false; }
  setOnFire() { return true; }
  extinguishFire() { return true; }
  triggerEvent(e) { this.lastEvent = e; }
  addTag(t) { this.tags.add(t); return true; }
  hasTag(t) { return this.tags.has(t); }
  getDynamicProperty(k) { return this.dyn.get(k); }
  setDynamicProperty(k, v) { this.dyn.set(k, v); }
  runCommand(c) { counters.commands++; return { successCount: 1 }; }
  matches() { return true; }
}

export class Player extends Entity {
  constructor(loc, dim) {
    super('minecraft:player', loc, dim);
    this.name = 'Heroi';
    this.input = { fwd: 0, right: 0, jump: false, sneak: false };
    this.isSneaking = false; this.isSprinting = false; this.isJumping = false; this.isFlying = false; this.isGliding = false; this.isInWater = false;
    this.gameMode = 'Survival';
    const items = new Array(36).fill(undefined);
    this.container = { size: 36, getItem: (i) => items[i], setItem: (i, it) => { items[i] = it; }, addItem: (it) => { const i = items.findIndex((x) => !x); if (i >= 0) items[i] = it; }, items };
    this.equip = {};
    this.selected = 0;
    const self = this;
    this.inputInfo = {
      lastInputModeUsed: 'Touch', touchOnlyAffectsHotbar: false,
      getMovementVector: () => ({ x: -self.input.right, y: self.input.fwd }),
      getButtonState: (b) => ((b === 'Jump' ? self.input.jump : self.input.sneak) ? 'Pressed' : 'Released'),
    };
    this.onScreenDisplay = { setActionBar: (t) => counters.actionbars.push(String(t)), setTitle: (t, o) => counters.titles.push(`${t} | ${o?.subtitle ?? ''}`) };
    this.camera = { fade: () => {}, setFov: () => {}, clear: () => {} };
    world.players.push(this);
  }
  sendMessage(m) { counters.messages.push(String(m)); }
  getGameMode() { return this.gameMode; }
  hold(id) { this.equip.Mainhand = id ? new ItemStack(id) : undefined; }
  playSound() {}
  startItemCooldown() {}
}

class Dimension {
  constructor(id) { this.id = id; this.heightRange = { min: -64, max: 320 }; }
  getBlock(loc) { if ([loc.x, loc.y, loc.z].some(Number.isNaN)) throw new Error('getBlock NaN'); return new Block(this, loc.x, loc.y, loc.z); }
  getBlockFromRay(o, dir, opts = {}) {
    const max = opts.maxDistance ?? 64;
    if ([o.x, o.y, o.z, dir.x, dir.y, dir.z].some(Number.isNaN)) throw new Error('getBlockFromRay NaN');
    let prev = key(o.x, o.y, o.z);
    for (let d = 0; d <= max; d += 0.05) {
      const p = { x: o.x + dir.x * d, y: o.y + dir.y * d, z: o.z + dir.z * d };
      const k = key(p.x, p.y, p.z);
      if (k === prev) continue;
      prev = k;
      const t = typeAt(p.x, p.y, p.z);
      const liquid = /water|lava/.test(t);
      if (t === 'minecraft:air' || (liquid && !opts.includeLiquidBlocks)) continue;
      if (!solid(t) && !liquid && !opts.includePassableBlocks) continue;
      const b = new Block(this, p.x, p.y, p.z);
      const fl = { x: p.x - b.location.x, y: p.y - b.location.y, z: p.z - b.location.z };
      const ax = Math.abs(dir.x), ay = Math.abs(dir.y), az = Math.abs(dir.z);
      const face = ay >= ax && ay >= az ? (dir.y < 0 ? 'Up' : 'Down') : ax >= az ? (dir.x < 0 ? 'East' : 'West') : (dir.z < 0 ? 'South' : 'North');
      return { block: b, face, faceLocation: fl };
    }
    return undefined;
  }
  getEntities(opts = {}) {
    return entities.filter((e) => e.isValid && e.dimension === this &&
      (!opts.location || V.len(V.sub(e.location, opts.location)) <= (opts.maxDistance ?? 1e9)) &&
      (!opts.excludeTypes || !opts.excludeTypes.includes(e.typeId)) && (!opts.type || opts.type === e.typeId));
  }
  getEntitiesFromRay(o, dir, opts = {}) {
    const max = opts.maxDistance ?? 64;
    const out = [];
    for (const e of entities) {
      if (!e.isValid || e.dimension !== this) continue;
      const c = { x: e.location.x, y: e.location.y + 0.9, z: e.location.z };
      const rel = V.sub(c, o);
      const along = rel.x * dir.x + rel.y * dir.y + rel.z * dir.z;
      if (along < 0 || along > max) continue;
      const off = V.len(V.sub(rel, { x: dir.x * along, y: dir.y * along, z: dir.z * along }));
      if (off < 0.8) out.push({ entity: e, distance: along });
    }
    return out.sort((a, b) => a.distance - b.distance);
  }
  spawnEntity(id, loc) { if ([loc.x, loc.y, loc.z].some(Number.isNaN)) throw new Error('spawnEntity NaN'); const e = new Entity(id, loc, this); pending.push(() => world.afterEvents.entitySpawn.fire({ entity: e, cause: 'Spawned' })); return e; }
  spawnParticle(id, loc) { if ([loc.x, loc.y, loc.z].some((n) => typeof n !== 'number' || Number.isNaN(n))) throw new Error(`spawnParticle NaN ${id}`); counters.particles++; }
  playSound(id, loc, o) { if (o && (Number.isNaN(o.volume) || Number.isNaN(o.pitch))) throw new Error(`playSound NaN ${id}`); counters.sounds++; }
  createExplosion() { counters.explosions++; return true; }
  runCommand(cmd) {
    counters.commands++;
    const m = /^setblock (-?[\d.]+) (-?[\d.]+) (-?[\d.]+) (\S+)/.exec(cmd);
    if (m) blocks.set(key(+m[1], +m[2], +m[3]), m[4].includes(':') ? m[4] : `minecraft:${m[4]}`);
    return { successCount: 1 };
  }
}
export const overworld = new Dimension('minecraft:overworld');

// ---------------------------------------------------------------- fisica e ciclo
const pending = [];
function physics() {
  for (const e of entities) {
    if (!e.isValid) continue;
    const slow = e.effects.has('slow_falling') || e.effects.has('minecraft:slow_falling');
    if (e.gravity) e.velocity.y -= slow ? 0.01 : 0.08;
    e.location = V.add(e.location, e.velocity);
    const ground = solid(typeAt(e.location.x, e.location.y - 0.01, e.location.z));
    if (ground && e.velocity.y <= 0) {
      e.location.y = Math.floor(e.location.y - 0.01) + 1;
      e.velocity.y = 0;
      e.isOnGround = true;
    } else e.isOnGround = false;
    const drag = e.isOnGround ? 0.6 : 0.98;
    e.velocity.x *= drag; e.velocity.z *= drag;
    if (e.typeId !== 'minecraft:player' && e.gravity === false) e.velocity = { x: e.velocity.x * 0.91, y: e.velocity.y * 0.91, z: e.velocity.z * 0.91 };
    for (const [k, ef] of e.effects) { ef.duration--; if (ef.duration <= 0) e.effects.delete(k); }
  }
}

export function step() {
  system.currentTick++;
  const t = system.currentTick;
  for (const r of system._out.filter((r) => r.at <= t)) {
    system._out = system._out.filter((x) => x !== r);
    try { r.fn(); } catch (e) { report(`timeout: ${e.stack || e}`); }
  }
  for (const r of system._int) {
    if (t >= r.at) { r.at = t + r.n; try { r.fn(); } catch (e) { report(`interval: ${e.stack || e}`); } }
  }
  physics();
  while (pending.length) pending.shift()();
}

export function spawnMob(id, loc) { return new Entity(id, loc, overworld); }
export { entities, blocks, report };
