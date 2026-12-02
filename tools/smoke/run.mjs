// Teste de fumaca: roda os scripts do addon num mundo falso e percorre cenarios de jogo.
// Os blocos catch do addon sao instrumentados para relatar erros que normalmente seriam engolidos.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..', '..');
const SRC = path.join(REPO, 'packs', 'Solaris_BP', 'scripts');
const OUT = path.join(process.env.SMOKE_DIR || path.join(REPO, 'preview_out', 'smoke_build'));
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
for (const f of fs.readdirSync(SRC)) {
  let s = fs.readFileSync(path.join(SRC, f), 'utf8');
  s = s.split('\n').map((line, i) => line.replace(/catch \((\w+)\) \{/g, (m, v) => `catch (${v}) { globalThis.__rep(${v}, '${f}:${i + 1}');`)).join('\n');
  fs.writeFileSync(path.join(OUT, f), s);
}
for (const [pkg, file] of [['server', 'mc.mjs'], ['server-ui', 'ui.mjs']]) {
  const d = path.join(OUT, 'node_modules', '@minecraft', pkg);
  fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, 'package.json'), JSON.stringify({ name: `@minecraft/${pkg}`, type: 'module', main: 'index.js' }));
  fs.writeFileSync(path.join(d, 'index.js'), `export * from ${JSON.stringify(pathToFileURL(path.join(HERE, file)).href)};\n`);
}

// aleatoriedade com semente: resultados reproduziveis
let seed = Number(process.env.SMOKE_SEED || 12345);
Math.random = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const mc = await import(pathToFileURL(path.join(HERE, 'mc.mjs')).href);
const ui = await import(pathToFileURL(path.join(HERE, 'ui.mjs')).href);
const swallowed = new Map();
globalThis.__rep = (e, where) => {
  const msg = `${where}: ${e?.message || e}`;
  if (!swallowed.has(msg) && process.env.SMOKE_STACK) console.log('STACK', msg, '\n', String(e?.stack).split('\n').slice(0, 6).join('\n'));
  swallowed.set(msg, (swallowed.get(msg) || 0) + 1);
};
const logs = [];
const origWarn = console.warn;
console.warn = (...a) => { logs.push(a.join(' ')); };
mc.loadProps(path.join(REPO, 'packs', 'Solaris_BP'));
await import(pathToFileURL(path.join(OUT, 'main.js')).href);
const { getState } = await import(pathToFileURL(path.join(OUT, 'state.js')).href);

const { world, overworld, step, Player, spawnMob, counters, errors } = mc;
const flush = () => new Promise((r) => setImmediate(r));
const ticks = (n, each) => { for (let i = 0; i < n; i++) { if (each) each(i); step(); } };
const out = [];
const check = (ok, msg) => out.push(`${ok ? 'OK  ' : 'FALHA'} ${msg}`);
const lookAt = (p, t) => { const d = { x: t.x - p.location.x, y: (t.y + 0.9) - (p.location.y + 1.62), z: t.z - p.location.z }; p.rotation = { x: -Math.atan2(d.y, Math.hypot(d.x, d.z)) * 57.2958, y: Math.atan2(-d.x, d.z) * 57.2958 }; };

// ---------------------------------------------------------------- A: entrar no mundo
const p = new Player({ x: 0.5, y: 64, z: 0.5 }, overworld);
world.afterEvents.playerSpawn.fire({ player: p, initialSpawn: true });
ticks(5);
check(p.container.items.some((i) => i?.typeId === 'superman:emblema'), 'recebeu o Emblema ao entrar');

// ---------------------------------------------------------------- B: transformar
const use = (id) => { p.hold(id); world.afterEvents.itemUse.fire({ source: p, itemStack: new mc.ItemStack(id) }); };
use('superman:emblema');
ticks(50);
const st = getState(p);
check(st.on === true && p.props['superman:on'] === true, 'transformou (propriedade on sincronizada)');
check(p.container.items.some((i) => i?.typeId === 'superman:visao_calor'), 'recebeu os itens de poder');

// ---------------------------------------------------------------- C: voo (pulo duplo, voar, supersonico, pousar)
p.hold(undefined);
p.velocity.y = 0.42; ticks(3);
world.afterEvents.playerButtonInput.fire({ player: p, button: 'Jump', newButtonState: 'Pressed' });
ticks(15);
check(st.fly === 3, `pulo duplo entra em voo pairando (fly=${st.fly})`);
p.input.fwd = 1; ticks(12);
check(st.fly === 4, `para frente vira voo (fly=${st.fly})`);
p.isSprinting = true; ticks(60);
check(st.fly === 5 && st.mach2, `correndo voando = supersonico e Mach 2 (fly=${st.fly}, mach2=${st.mach2})`);
const flyPos = { ...p.location };
check(Math.hypot(flyPos.x - 0.5, flyPos.z - 0.5) > 20, `deslocou voando (${Math.round(Math.hypot(flyPos.x, flyPos.z))} blocos)`);
p.isSprinting = false; p.input.fwd = 0; ticks(10);
check(st.fly === 3, `parar = pairar (fly=${st.fly})`);
p.input.sneak = true; p.isSneaking = true; ticks(200);
p.input.sneak = false; p.isSneaking = false; ticks(20);
check(st.fly === 0 && p.isOnGround, `desceu e pousou (fly=${st.fly}, chao=${p.isOnGround}, y=${p.location.y.toFixed(1)})`);

// ---------------------------------------------------------------- D: combo no chao
const z = spawnMob('minecraft:zombie', { x: p.location.x, y: p.location.y, z: p.location.z + 2 });
lookAt(p, z.location);
const hp0 = z.health.currentValue;
const seq = [];
for (let i = 0; i < 4; i++) {
  if (!z.isValid) break;
  lookAt(p, z.location);
  world.afterEvents.playerSwingStart.fire({ player: p, swingSource: 'Attack' });
  world.afterEvents.entityHitEntity.fire({ damagingEntity: p, hitEntity: z });
  ticks(1); seq.push(st.power); ticks(9);
}
check(seq.length >= 2 && seq[0] === 9 && seq[1] === 10, `combo avanca jab -> direto (${seq.join(',')})`);
check(!z.isValid || z.health.currentValue < hp0, `zumbi levou dano (${hp0} -> ${z.isValid ? z.health.currentValue.toFixed(1) : 'morto'})`);
check(p.props['superman:hit'] > 0, `pulso de hit-stop enviado ao cliente (hit=${p.props['superman:hit']})`);

// ---------------------------------------------------------------- E: investida ate um alvo distante
ticks(40);
const z2 = spawnMob('minecraft:zombie', { x: p.location.x, y: p.location.y, z: p.location.z + 10 });
lookAt(p, z2.location);
const d0 = Math.hypot(z2.location.x - p.location.x, z2.location.z - p.location.z);
world.afterEvents.playerSwingStart.fire({ player: p, swingSource: 'Attack' });
let dashSeen = false;
ticks(25, () => { if (st.power === 29) dashSeen = true; });
const d1 = z2.isValid ? Math.hypot(z2.location.x - p.location.x, z2.location.z - p.location.z) : 0;
check(dashSeen, 'ataque no vazio com inimigo na mira inicia a investida');
check(d1 < d0 - 4 || !z2.isValid || z2.health.currentValue < 20, `investida chegou e golpeou (dist ${d0.toFixed(1)} -> ${d1.toFixed(1)}, hp ${z2.isValid ? z2.health.currentValue.toFixed(0) : 'morto'})`);

// ---------------------------------------------------------------- F: golpe no vazio sem alvo
ticks(40);
for (const e of overworld.getEntities({ type: 'minecraft:zombie' })) e.remove();
p.rotation = { x: 0, y: 0 };
world.afterEvents.playerSwingStart.fire({ player: p, swingSource: 'Attack' });
ticks(2);
check(st.power >= 9 && st.power <= 17, `golpe no vazio toca a animacao (power=${st.power})`);
ticks(30);

// ---------------------------------------------------------------- G: rocha
p.isSneaking = true; p.input.sneak = true;
p.rotation = { x: 60, y: 0 };
const gb = overworld.getBlock({ x: Math.floor(p.location.x), y: 63, z: Math.floor(p.location.z) + 2 });
world.afterEvents.entityHitBlock.fire({ damagingEntity: p, hitBlock: gb, blockFace: 'Up' });
ticks(2);
check(st.power === 28 && !!st.boulder, `agachar + bater no chao arranca rocha (power=${st.power})`);
ticks(20);
const rock = st.boulder?.e;
check(rock && rock.location.y > p.location.y + 2, `rocha erguida acima da cabeca (y rocha=${rock?.location.y.toFixed(1)}, heroi=${p.location.y.toFixed(1)})`);
p.isSneaking = false; p.input.sneak = false; p.rotation = { x: 5, y: 0 };
const exp0 = counters.explosions;
ticks(80);
check(rock && !rock.isValid, 'rocha arremessada e espatifada');
check(counters.explosions > exp0 || counters.particles > 0, 'impacto da rocha gerou explosao/particulas');

// ---------------------------------------------------------------- H: Eclipse
ticks(20);
ui.uiQueue.push({ canceled: false, selection: 0 });
p.isSneaking = true; use('superman:emblema'); p.isSneaking = false;
await flush(); await flush();
ticks(3);
const ecl = overworld.getEntities({ type: 'solaris:eclipse' })[0];
check(!!ecl, 'menu: Desafiar o Eclipse invoca o rival');
const states = new Set();
const pows = new Set();
let minVigor = 100;
ticks(900, (i) => {
  if (ecl?.isValid) { pows.add(ecl.props['superman:power']); }
  minVigor = Math.min(minVigor, st.vigor ?? 100);
  // o heroi revida de vez em quando
  if (i % 12 === 0 && ecl?.isValid && Math.hypot(ecl.location.x - p.location.x, ecl.location.z - p.location.z) < 4 && !st.ko && !st.fling) {
    lookAt(p, ecl.location);
    world.afterEvents.playerSwingStart.fire({ player: p, swingSource: 'Attack' });
    world.afterEvents.entityHitEntity.fire({ damagingEntity: p, hitEntity: ecl });
  }
});
check(pows.size >= 3, `Eclipse usou varias animacoes (${[...pows].join(',')})`);
check(minVigor < 100, `Eclipse acertou o heroi (vigor minimo ${minVigor.toFixed(0)})`);
check(!ecl?.isValid || ecl.health.currentValue < 600, `heroi acertou o Eclipse (hp ${ecl?.isValid ? ecl.health.currentValue.toFixed(0) : 'saiu'})`);
// derrota: muito dano de uma vez
if (ecl?.isValid) {
  ecl.applyDamage(ecl.health.currentValue - 20, { cause: 'entityAttack', damagingEntity: p });
  ticks(260);
  check(!ecl.isValid, 'Eclipse derrotado foge e some');
  check(counters.titles.some((t) => t.includes('VITÓRIA')), 'titulo de vitoria');
}

// ---------------------------------------------------------------- H2: caminhos raros da luta
const { _brains } = await import(pathToFileURL(path.join(OUT, 'eclipse.js')).href);
const { markFrozen } = await import(pathToFileURL(path.join(OUT, 'combat.js')).href);
const fresh = async () => {
  for (const e of overworld.getEntities({ type: 'solaris:eclipse' })) { _brains.delete(e.id); e.remove(); }
  st.vigor = 100; st.ko = undefined; st.fling = undefined; st.heldBy = undefined;
  ticks(30);
  ui.uiQueue.push({ canceled: false, selection: 0 });
  p.isSneaking = true; use('superman:emblema'); p.isSneaking = false;
  await flush(); await flush();
  ticks(60);
  const e = overworld.getEntities({ type: 'solaris:eclipse' })[0];
  return [e, _brains.get(e?.id)];
};
const force = (b, s) => { b.state = s; b.since = mc.system.currentTick + 1; b.diving = false; b.holding = false; };
// nocaute: vigor baixo + soco final
{
  const [e, b] = await fresh();
  st.vigor = 3;
  const seen = [];
  force(b, 'dash');
  ticks(260, () => { if (seen[seen.length - 1] !== st.power) seen.push(st.power); });
  check(seen.includes(24) && seen.includes(25) && seen.includes(26), `nocaute: arremessado -> no chao -> kip-up (${seen.join(',')})`);
  check(!st.ko && st.vigor > 0, `levantou com vigor (${st.vigor?.toFixed(0)})`);
}
// agarrado e escapando
{
  const [e, b] = await fresh();
  e.teleport({ x: p.location.x, y: p.location.y + 0.5, z: p.location.z + 1.5 });
  force(b, 'grab');
  let held = false;
  ticks(12, () => { if (st.heldBy) held = true; });
  check(held, 'Eclipse agarra o heroi de perto');
  for (let i = 0; i < 6; i++) world.afterEvents.playerSwingStart.fire({ player: p, swingSource: 'Attack' });
  ticks(3);
  check(!st.heldBy && b.state === 'stagger', `bater varias vezes solta o heroi (estado ${b.state})`);
}
// choque de raios: o heroi segura a visao de calor contra a do Eclipse
{
  const [e, b] = await fresh();
  e.teleport({ x: p.location.x, y: p.location.y + 4, z: p.location.z + 12 });
  force(b, 'heat');
  ticks(16);
  lookAt(p, e.location);
  use('superman:visao_calor');
  let clashed = 0, flung = false;
  ticks(160, () => { lookAt(p, e.location); if (b.clash > clashed) clashed = b.clash; if (b.state === 'flung') flung = true; });
  check(clashed > 10, `choque de raios aconteceu (${clashed} ticks)`);
  check(flung, 'heroi venceu o choque e arremessou o Eclipse');
  use('superman:visao_calor'); ticks(5);
}
// mergulho com onda de choque
{
  const [e, b] = await fresh();
  const v0 = st.vigor;
  force(b, 'slam');
  const exp = counters.explosions;
  ticks(120);
  check(st.vigor < v0 || counters.explosions > exp, `mergulho do Eclipse atinge o chao (vigor ${v0}->${st.vigor?.toFixed(0)})`);
}
// congelado pelo sopro
{
  const [e, b] = await fresh();
  markFrozen(e, mc.system.currentTick + 40);
  const pos = { ...e.location };
  force(b, 'dash');
  ticks(20);
  check(Math.hypot(e.location.x - pos.x, e.location.z - pos.z) < 0.5, 'Eclipse congelado fica parado');
}
// defesa
{
  const [e, b] = await fresh();
  p.isSneaking = true; p.input.sneak = true;
  ticks(3);
  check(st.power === 27, `agachar na luta ergue a guarda (power=${st.power})`);
  const v0 = st.vigor;
  e.teleport({ x: p.location.x, y: p.location.y + 0.5, z: p.location.z + 2 });
  force(b, 'dash');
  ticks(30);
  check(v0 - st.vigor < 8, `defesa reduz o dano (${v0}->${st.vigor?.toFixed(1)})`);
  p.isSneaking = false; p.input.sneak = false;
  for (const x of overworld.getEntities({ type: 'solaris:eclipse' })) { _brains.delete(x.id); x.remove(); }
  ticks(10);
}

// ---------------------------------------------------------------- I: chuva de meteoros
st.vigor = 100; st.ko = undefined; st.fling = undefined;
ticks(60);
ui.uiQueue.push({ canceled: false, selection: 1 });
p.isSneaking = true; use('superman:emblema'); p.isSneaking = false;
await flush(); await flush();
const exp1 = counters.explosions;
let meteorsSeen = 0, punched = false;
ticks(3200, (i) => {
  const ms = overworld.getEntities({ type: 'solaris:meteor' });
  meteorsSeen = Math.max(meteorsSeen, ms.length);
  if (!punched && ms[0] && i > 100) { ms[0].applyDamage(5, { cause: 'entityAttack', damagingEntity: p }); punched = true; }
});
check(meteorsSeen > 0, `meteoros cairam (ate ${meteorsSeen} ao mesmo tempo)`);
check(counters.explosions > exp1, 'meteoros abriram crateras');
check(counters.titles.some((t) => t.includes('encerrada')), 'chuva terminou com resumo');
// pegar e devolver um meteoro
{
  ui.uiQueue.push({ canceled: false, selection: 1 });
  p.isSneaking = true; use('superman:emblema'); p.isSneaking = false;
  await flush(); await flush();
  let m;
  const { _meteors, _showers } = await import(pathToFileURL(path.join(OUT, 'meteor.js')).href);
  for (let i = 0; i < 400 && !m; i++) { step(); m = overworld.getEntities({ type: 'solaris:meteor' })[0]; }
  if (m?.isValid) {
    m.teleport({ x: p.location.x, y: p.location.y + 2.5, z: p.location.z + 1.5 });
    p.isSneaking = true; p.input.sneak = true;
    world.afterEvents.entityHitEntity.fire({ damagingEntity: p, hitEntity: m });
    m.applyDamage(1, { cause: 'entityAttack', damagingEntity: p });
    ticks(2);
    check(st.power === 28 && st.boulder?.e === m, `agachado + bater no meteoro = captura (power=${st.power}, boulder=${!!st.boulder}, m valido=${m.isValid}, fling=${!!st.fling}, ko=${!!st.ko}, sneak=${p.isSneaking})`);
    ticks(20);
    p.isSneaking = false; p.input.sneak = false; p.rotation = { x: 10, y: 90 };
    const part = counters.particles;
    const trace = [];
    ticks(80, (i) => { if (i < 12) { const mm = _meteors.get(m.id); trace.push(`${i}:${st.power}/${mm ? (mm.held ? 'H' : mm.thrown ? 'T' : 'F') : '-'}@${m.location.y.toFixed(1)}`); } });
    out.push('     ' + trace.join(' '));
    check(!m.isValid && counters.particles > part, `meteoro devolvido voa e explode (valido=${m.isValid}, y=${m.location.y.toFixed(1)}, heroi y=${p.location.y.toFixed(1)}, power=${st.power}, boulder=${!!st.boulder})`);
  } else check(false, 'nenhum meteoro apareceu para o teste de captura');
}

// ---------------------------------------------------------------- J: destransformar e morrer
const before = `power=${st.power} on=${st.on} sneak=${p.isSneaking} fling=${!!st.fling} ko=${!!st.ko}`;
use('superman:emblema'); ticks(40);
check(st.on === false, `destransformou (antes: ${before}; depois power=${st.power})`);
world.afterEvents.entityDie.fire({ deadEntity: p });
world.afterEvents.playerSpawn.fire({ player: p, initialSpawn: false });
ticks(10);

console.warn = origWarn;
console.log(out.join('\n'));
console.log(`\nparticulas ${counters.particles}, sons ${counters.sounds}, explosoes ${counters.explosions}, comandos ${counters.commands}`);
console.log(`titulos: ${counters.titles.slice(0, 8).join(' || ')}`);
if (logs.length) console.log(`\nconsole.warn (${logs.length}):\n` + [...new Set(logs)].slice(0, 20).join('\n'));
if (errors.length) console.log(`\nERROS DE EVENTO/TICK (${errors.length}):\n` + [...new Set(errors)].slice(0, 20).join('\n'));
if (swallowed.size) console.log(`\nerros engolidos pelos catch (${swallowed.size} tipos):\n` + [...swallowed].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([m, n]) => `${String(n).padStart(5)}x ${m}`).join('\n'));
