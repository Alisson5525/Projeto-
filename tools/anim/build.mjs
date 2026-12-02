// Gera packs/Solaris_RP/animations/solaris_gen.animation.json a partir das definicoes em defs/.
// Animacoes geradas saem do arquivo escrito a mao (superman.animation.json) para nao duplicar.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildControllers } from './controllers.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const RP = path.resolve(HERE, '..', '..', 'packs', 'Solaris_RP');
const defsDir = path.join(HERE, 'defs');
const all = {};
for (const f of fs.readdirSync(defsDir).filter((f) => f.endsWith('.mjs')).sort()) {
  const mod = await import(path.join(defsDir, f));
  for (const [id, a] of Object.entries(mod.default)) {
    if (all[id]) throw new Error(`animacao gerada duplicada: ${id}`);
    all[id] = a;
  }
}
const sorted = Object.fromEntries(Object.entries(all).sort(([a], [b]) => a.localeCompare(b)));
const out = path.join(RP, 'animations', 'solaris_gen.animation.json');
fs.writeFileSync(out, JSON.stringify({ format_version: '1.10.0', animations: sorted }, null, 1) + '\n');
const handFile = path.join(RP, 'animations', 'superman.animation.json');
const hand = JSON.parse(fs.readFileSync(handFile, 'utf8'));
let removed = 0;
for (const id of Object.keys(all)) if (hand.animations[id]) { delete hand.animations[id]; removed++; }
if (removed) fs.writeFileSync(handFile, JSON.stringify(hand, null, 2) + '\n');
// controladores
const ctrlFile = path.join(RP, 'animation_controllers', 'superman.animation_controllers.json');
const ctrl = JSON.parse(fs.readFileSync(ctrlFile, 'utf8'));
ctrl.animation_controllers = buildControllers(ctrl.animation_controllers);
fs.writeFileSync(ctrlFile, JSON.stringify(ctrl, null, 2) + '\n');
// mapa de animacoes da entidade: toda animation.superman.X vira sm.X
const entFile = path.join(RP, 'entity', 'player.entity.json');
const ent = JSON.parse(fs.readFileSync(entFile, 'utf8'));
const map = ent['minecraft:client_entity'].description.animations;
let added = 0;
for (const id of [...Object.keys(hand.animations), ...Object.keys(all)]) {
  const short = id.replace('animation.superman.', 'sm.');
  if (!map[short]) { map[short] = id; added++; }
}
if (added) fs.writeFileSync(entFile, JSON.stringify(ent, null, 2) + '\n');
console.log(`${Object.keys(all).length} animacoes geradas (${Math.round(fs.statSync(out).size / 1024)} KB); ${removed} removidas do arquivo manual; ${added} adicionadas na entidade`);
