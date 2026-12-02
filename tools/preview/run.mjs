// Executa cenarios de preview: simula o cliente, renderiza no Chromium headless e salva PNG/GIF/folhas de contato.
// Uso: node preview/run.mjs <cenario|grupo|all> [--fps 20] [--size 320] [--views three,side] [--out dir]
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { Sim, loadPack, vanillaPlayer } from './sim.mjs';
import SCENARIOS from './scenarios.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const { chromium } = require(require.resolve('playwright', { paths: ['/opt/node22/lib/node_modules', path.join(HERE, '..', 'node_modules')] }));
const TOOLS = path.resolve(HERE, '..');
const REPO = path.resolve(TOOLS, '..');
const RP = path.join(REPO, 'packs', 'Solaris_RP');

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const which = args.find((a) => !a.startsWith('--') && !args[args.indexOf(a) - 1]?.startsWith('--')) || 'all';
const FPS = Number(opt('fps', 20));
const SIZE = Number(opt('size', 300));
const OUT = path.resolve(opt('out', path.join(REPO, 'preview_out')));

function serve() {
  const types = { '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html', '.png': 'image/png', '.json': 'application/json' };
  const srv = http.createServer((req, res) => {
    const u = decodeURIComponent(req.url.split('?')[0]);
    const file = u.startsWith('/packs/') ? path.join(REPO, u) : path.join(TOOLS, u);
    if (!file.startsWith(REPO) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'content-type': types[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((r) => srv.listen(0, '127.0.0.1', () => r(srv)));
}

const pick = (name) => {
  if (name === 'all') return Object.keys(SCENARIOS);
  if (SCENARIOS[name]) return [name];
  return Object.keys(SCENARIOS).filter((k) => k.startsWith(name) || (SCENARIOS[k].group || '').split(',').includes(name));
};

async function main() {
  const names = pick(which);
  if (!names.length) { console.log('cenario nao encontrado:', which); process.exit(1); }
  const srv = await serve();
  const port = srv.address().port;
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: SIZE, height: SIZE } });
  page.on('console', (m) => { if (m.type() === 'error') console.log('[page]', m.text()); });
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await page.goto(`http://127.0.0.1:${port}/preview/index.html`);
  await page.waitForFunction(() => window.setupModel);
  const models = {};
  async function useModel(m) {
    if (models.cur === m.geo + m.tex) return;
    const geoAll = JSON.parse(fs.readFileSync(path.join(RP, m.geo), 'utf8'))['minecraft:geometry'];
    const geo = geoAll.find((g) => g.description.identifier === m.id) || geoAll[0];
    await page.evaluate(async ([g, t, gl, s]) => { document.body.innerHTML = ''; await window.setupModel(g, t, gl, { width: s, height: s }); }, [geo, `/packs/Solaris_RP/${m.tex}.png`, m.glow ? `/packs/Solaris_RP/${m.glow}.png` : null, SIZE]);
    models.cur = m.geo + m.tex;
  }
  for (const name of names) {
    const sc = SCENARIOS[name];
    const model = sc.model || { geo: 'models/entity/superman.geo.json', id: 'geometry.superman', tex: 'textures/entity/superman/superman', glow: 'textures/entity/superman/superman_glow' };
    await useModel(model);
    const pack = loadPack(RP, sc.entity || 'player.entity.json');
    const sim = new Sim(pack, { vanilla: vanillaPlayer, vars: sc.vars, q: sc.q });
    const views = (opt('views') || sc.views || ['three']).toString().split(',');
    const dir = path.join(OUT, name);
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    const tl = [...sc.timeline].sort((a, b) => a[0] - b[0]);
    const steps = Math.round(sc.dur * 60);
    const every = Math.max(1, Math.round(60 / FPS));
    let k = 0, frame = 0;
    const warm = Math.round((sc.warm ?? 0.5) * 60);
    for (let i = -warm; i < steps; i++) {
      const t = Math.max(0, i) / 60;
      const inp = { props: {}, q: {}, vars: {} };
      while (k < tl.length && tl[k][0] <= t + 1e-9 && i >= 0) { const e = tl[k][1]; Object.assign(inp.props, e.props); Object.assign(inp.q, e.q); Object.assign(inp.vars, e.vars); k++; }
      if (i < 0 && tl[0] && tl[0][0] === 0) { Object.assign(inp.props, tl[0][1].props); Object.assign(inp.q, tl[0][1].q); Object.assign(inp.vars, tl[0][1].vars); }
      if (sc.each) sc.each(sim, t, inp);
      const pose = sim.step(inp);
      if (i < 0 || i % every) continue;
      const glow = sim.vars.sm_glow !== undefined ? Number(sim.vars.sm_glow) : 0.3;
      const hide = ['eyelids'];
      if (Number(sim.vars.sm_pow) !== 3) hide.push('eye_glow');
      for (const v of views) {
        const url = await page.evaluate(([p, o]) => window.renderPose(p, o), [pose, { view: v, glow, hide, dist: sc.dist, target: sc.target }]);
        fs.writeFileSync(path.join(dir, `${v}_${String(frame).padStart(3, '0')}.png`), Buffer.from(url.split(',')[1], 'base64'));
      }
      frame++;
    }
    const r = spawnSync('python3', ['-I', path.join(HERE, 'sheet.py'), dir, String(FPS), views.join(','), name], { encoding: 'utf8' });
    process.stdout.write(r.stdout + r.stderr);
  }
  await browser.close();
  srv.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
