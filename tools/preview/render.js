// Renderizador (navegador): monta o modelo Bedrock em three.js e desenha poses vindas do simulador.
// Convencoes (iguais as do Blockbench para Bedrock): X espelhado, rotacao (-x, -y, z), ordem ZYX.
import * as THREE from '/node_modules/three/build/three.module.js';

const D2R = Math.PI / 180;
let renderer, scene, camera, root, bones = {}, rest = {}, glowMats = [], baseMats = [], partMeshes = {};

function loadTex(url) {
  return new Promise((res) => new THREE.TextureLoader().load(url, (t) => {
    t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace; res(t);
  }));
}

function faceUV(face, cube, tw, th) {
  const [w, h, d] = cube.size;
  if (Array.isArray(cube.uv)) {
    const [u, v] = cube.uv;
    const R = {
      east: [u, v + d, u + d, v + d + h], north: [u + d, v + d, u + d + w, v + d + h], west: [u + d + w, v + d, u + 2 * d + w, v + d + h],
      south: [u + 2 * d + w, v + d, u + 2 * d + 2 * w, v + d + h], up: [u + d, v, u + d + w, v + d], down: [u + d + w, v + d, u + d + 2 * w, v],
    }[face];
    if (cube.mirror) { const t = R[0]; R[0] = R[2]; R[2] = t; }
    return R;
  }
  const f = cube.uv?.[face];
  if (!f) return null;
  return [f.uv[0], f.uv[1], f.uv[0] + f.uv_size[0], f.uv[1] + f.uv_size[1]];
}

// cantos de cada face: [canto (u0,v0), canto (u1,v0), canto (u0,v1), canto (u1,v1)] em coordenadas 0/1 da caixa
const CORNERS = {
  north: [[1, 1, 0], [0, 1, 0], [1, 0, 0], [0, 0, 0]],
  south: [[0, 1, 1], [1, 1, 1], [0, 0, 1], [1, 0, 1]],
  east: [[1, 1, 1], [1, 1, 0], [1, 0, 1], [1, 0, 0]],
  west: [[0, 1, 0], [0, 1, 1], [0, 0, 0], [0, 0, 1]],
  up: [[1, 1, 1], [0, 1, 1], [1, 1, 0], [0, 1, 0]],
  down: [[1, 0, 0], [0, 0, 0], [1, 0, 1], [0, 0, 1]],
};

function cubeGeometry(cube, tw, th) {
  const inf = cube.inflate || 0;
  const from = [-(cube.origin[0] + cube.size[0]) - inf, cube.origin[1] - inf, cube.origin[2] - inf];
  const size = cube.size.map((s) => s + inf * 2);
  const pos = [], uv = [], idx = [];
  for (const face of Object.keys(CORNERS)) {
    const r = faceUV(face, cube, tw, th);
    if (!r) continue;
    const base = pos.length / 3;
    const [u0, v0, u1, v1] = r;
    const uvs = [[u0, v0], [u1, v0], [u0, v1], [u1, v1]];
    CORNERS[face].forEach((c, k) => {
      pos.push(from[0] + c[0] * size[0], from[1] + c[1] * size[1], from[2] + c[2] * size[2]);
      uv.push(uvs[k][0] / tw, 1 - uvs[k][1] / th);
    });
    idx.push(base, base + 2, base + 1, base + 2, base + 3, base + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function euler(r) { return new THREE.Euler(-r[0] * D2R, -r[1] * D2R, r[2] * D2R, 'ZYX'); }

window.setupModel = async function (geo, texUrl, glowUrl, opts = {}) {
  const W = opts.width || 320, H = opts.height || 320;
  renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: false });
  renderer.setSize(W, H);
  renderer.setPixelRatio(1);
  document.body.appendChild(renderer.domElement);
  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x2b3340);
  camera = new THREE.PerspectiveCamera(30, W / H, 1, 2000);
  scene.add(new THREE.AmbientLight(0xffffff, 1.3));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6);
  sun.position.set(40, 80, -60);
  scene.add(sun);
  const fill = new THREE.DirectionalLight(0xb0c4ff, 0.6);
  fill.position.set(-60, 20, 50);
  scene.add(fill);
  const grid = new THREE.GridHelper(160, 10, 0x55606e, 0x3a4250);
  scene.add(grid);
  const tex = await loadTex(texUrl);
  const glow = glowUrl ? await loadTex(glowUrl) : null;
  const tw = geo.description.texture_width, th = geo.description.texture_height;
  const base = new THREE.MeshLambertMaterial({ map: tex, alphaTest: 0.5, side: THREE.DoubleSide });
  baseMats.push(base);
  root = new THREE.Group();
  scene.add(root);
  bones = {}; rest = {};
  for (const b of geo.bones) {
    const g = new THREE.Group();
    g.name = b.name;
    const piv = b.pivot || [0, 0, 0];
    rest[b.name] = { pivot: [-piv[0], piv[1], piv[2]], rot: b.rotation || [0, 0, 0] };
    bones[b.name] = g;
    partMeshes[b.name] = [];
    for (const c of b.cubes || []) {
      const geom = cubeGeometry(c, tw, th);
      const holder = new THREE.Group();
      const mesh = new THREE.Mesh(geom, base);
      const gm = glow ? new THREE.Mesh(geom, new THREE.MeshBasicMaterial({ map: glow, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.3 })) : null;
      if (gm) glowMats.push(gm.material);
      if (c.rotation) {
        const cp = c.pivot || [0, 0, 0];
        const p = [-cp[0], cp[1], cp[2]];
        holder.position.set(p[0] - rest[b.name].pivot[0], p[1] - rest[b.name].pivot[1], p[2] - rest[b.name].pivot[2]);
        holder.rotation.copy(euler(c.rotation));
        mesh.position.set(-p[0], -p[1], -p[2]);
        if (gm) gm.position.copy(mesh.position);
      } else {
        mesh.position.set(-rest[b.name].pivot[0], -rest[b.name].pivot[1], -rest[b.name].pivot[2]);
        if (gm) gm.position.copy(mesh.position);
      }
      holder.add(mesh);
      if (gm) holder.add(gm);
      g.add(holder);
      partMeshes[b.name].push(holder);
    }
  }
  for (const b of geo.bones) {
    const g = bones[b.name];
    const parent = b.parent && bones[b.parent];
    const pp = parent ? rest[b.parent].pivot : [0, 0, 0];
    const p = rest[b.name].pivot;
    g.userData.restPos = [p[0] - pp[0], p[1] - pp[1], p[2] - pp[2]];
    (parent || root).add(g);
  }
  return Object.keys(bones);
};

const VIEWS = {
  front: [0, 0.18, -1], side: [1, 0.12, 0], back: [0, 0.2, 1], three: [-0.75, 0.3, -0.75], threeR: [0.75, 0.3, -0.75], top: [0.2, 1, -0.3], low: [-0.6, -0.15, -0.8],
};

/** pose: { bone: {r,p,s} }, opts: { view, dist, target:[x,y,z], glow, hide:[...], show:[...] } */
window.renderPose = function (pose, opts = {}) {
  for (const [name, g] of Object.entries(bones)) {
    const o = pose[name];
    const rr = rest[name].rot;
    const r = o ? [rr[0] + o.r[0], rr[1] + o.r[1], rr[2] + o.r[2]] : rr;
    g.rotation.copy(euler(r));
    const rp = g.userData.restPos;
    g.position.set(rp[0] - (o ? o.p[0] : 0), rp[1] + (o ? o.p[1] : 0), rp[2] + (o ? o.p[2] : 0));
    g.scale.set(o ? o.s[0] : 1, o ? o.s[1] : 1, o ? o.s[2] : 1);
    g.visible = !(opts.hide || []).includes(name);
  }
  for (const m of glowMats) m.opacity = opts.glow ?? 0.3;
  const v = VIEWS[opts.view || 'three'] || opts.view;
  const n = Math.hypot(...v);
  const dist = opts.dist || 100;
  const t = opts.target || [0, 15, 0];
  camera.position.set(t[0] + (v[0] / n) * dist, t[1] + (v[1] / n) * dist, t[2] + (v[2] / n) * dist);
  camera.lookAt(t[0], t[1], t[2]);
  renderer.render(scene, camera);
  return renderer.domElement.toDataURL('image/png');
};
