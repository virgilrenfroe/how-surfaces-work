import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createStage, bindReadout, isPhone, frameSubject, subjectSpot } from '../assets/applied-stage.mjs';
import { sheenReading, CUSHION_VIEW, CUSHION_LAMP, CUSHION_LEAN, CUSHION_DEFAULT, SATIN_ROUGHNESS, SATIN_N } from '../assets/applied-readout.mjs';

bindReadout();

const BOOTH = 0xd2d5d9;
const stage = createStage(document.getElementById('scene'), {
  clear: BOOTH,
  exposure: 0.95,
  shotExposure: 1.2,
});
const { renderer, scene, camera, shot } = stage;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
const phone = isPhone();
const params = new URLSearchParams(window.location.search);
const state = {
  cover: params.get('cover') === 'satin' ? 'satin' : 'velvet',
  turn: Number(params.get('turn') || CUSHION_DEFAULT.turn),
  sheen: 1,
  roughness: CUSHION_DEFAULT.roughness,
};
const $ = (id) => document.getElementById(id);
const tex = new THREE.TextureLoader();
const root = '../assets/applied/';
const rad = (d) => (d * Math.PI) / 180;

// Directions shared with the readout: azimuth about the vertical, elevation above the floor.
function dirDeg(az, el) {
  return new THREE.Vector3(Math.sin(rad(az)) * Math.cos(rad(el)), Math.sin(rad(el)), Math.cos(rad(az)) * Math.cos(rad(el)));
}

const SMOOTH_PASSES = Number(new URLSearchParams(window.location.search).get('smooth') || 30);
const DECK_R = 0.36;
const DECK_H = 0.035;
const CENTER = new THREE.Vector3(0, DECK_H + 0.22, 0);
const turntable = new THREE.Group();
scene.add(turntable);
let velvetMat = null;
let satinMat = null;
let cushion = null;

function paint() {
  const r = sheenReading({ turn: state.turn, sheen: state.sheen, roughness: state.roughness });
  const liveReading = r;
  $('turn-out').textContent = `${Math.round(state.turn)}°`;
  $('sheen-out').textContent = state.sheen.toFixed(2);
  $('rough-out').textContent = state.roughness.toFixed(2);
  $('view-out').textContent = `${liveReading.viewDeg.toFixed(1)}°`;
  $('lamp-out').textContent = `${liveReading.lampDeg.toFixed(1)}°`;
  $('velvet-out').textContent = `${(liveReading.velvetShare * 100).toFixed(2)}%`;
  $('satin-out').textContent = `${(liveReading.satinShare * 100).toFixed(2)}%`;
  $('m-turn').textContent = `${Math.round(state.turn)}°`;
  $('m-velvet').textContent = (liveReading.velvetShare * 100).toFixed(1);
  $('m-satin').textContent = (liveReading.satinShare * 100).toFixed(1);
  $('turn').value = String(state.turn);
  $('sheen').value = String(state.sheen);
  $('rough').value = String(state.roughness);
  paintPlan();
  let note;
  if (liveReading.satinShare > 100) note = 'The satin streak is on. The mirror line between lamp and camera now runs across the face. Turn a few degrees either way and it is gone.';
  else if (liveReading.viewDeg > 70) note = 'Looking almost along the face. The velvet glows at its edges and folds. Satin has already passed its one streak.';
  else note = 'Drag the cushion, or use the slider. The camera and the lamp never move.';
  $('sheen-note').textContent = note;
  document.querySelectorAll('[data-cover]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cover === state.cover)));
  turntable.rotation.y = rad(state.turn);
  if (velvetMat) {
    velvetMat.sheen = state.sheen;
    velvetMat.sheenRoughness = state.roughness;
  }
  if (cushion) cushion.material = state.cover === 'satin' ? satinMat : velvetMat;
}

// Top-down inset: camera ray, lamp ray, face normal and the turn angle between camera ray and normal.
function paintPlan() {
  const cx = 100;
  const cy = 66;
  const at = (azDeg, r) => [cx + Math.sin(rad(azDeg)) * r, cy + Math.cos(rad(azDeg)) * r];
  const [nx, ny] = at(state.turn, 44);
  const [ax, ay] = at(state.turn + 90, 24);
  const [bx, by] = at(state.turn - 90, 24);
  const set = (id, attrs) => { const el = $(id); if (el) Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v)); };
  set('plan-normal', { x2: nx.toFixed(1), y2: ny.toFixed(1) });
  set('plan-card', { x1: ax.toFixed(1), y1: ay.toFixed(1), x2: bx.toFixed(1), y2: by.toFixed(1) });
  const [sx, sy] = at(0, 26);
  const [ex, ey] = at(state.turn, 26);
  set('plan-arc', { d: `M ${sx.toFixed(1)} ${sy.toFixed(1)} A 26 26 0 0 0 ${ex.toFixed(1)} ${ey.toFixed(1)}` });
  const [lx, ly] = at(state.turn / 2, 38);
  set('plan-label', { x: lx.toFixed(1), y: (ly + 3).toFixed(1) });
  const [lampx, lampy] = at(CUSHION_LAMP.az, 50);
  set('plan-lamp', { x2: lampx.toFixed(1), y2: lampy.toFixed(1) });
  set('plan-lamp-dot', { cx: lampx.toFixed(1), cy: lampy.toFixed(1) });
  const label = $('plan-label');
  if (label) label.textContent = `${Math.round(state.turn)}°`;
}

document.querySelectorAll('[data-cover]').forEach((b) => b.addEventListener('click', () => { state.cover = b.dataset.cover; paint(); }));
$('turn').addEventListener('input', () => { state.turn = Number($('turn').value); paint(); });
$('sheen').addEventListener('input', () => { state.sheen = Number($('sheen').value); paint(); });
$('rough').addEventListener('input', () => { state.roughness = Number($('rough').value); paint(); });

// Drag on the stage turns the turntable. The camera stays where it is.
let dragX = null;
renderer.domElement.addEventListener('pointerdown', (e) => { dragX = e.clientX; renderer.domElement.setPointerCapture(e.pointerId); });
renderer.domElement.addEventListener('pointermove', (e) => {
  if (dragX === null) return;
  const dx = e.clientX - dragX;
  dragX = e.clientX;
  state.turn = Math.min(85, Math.max(0, state.turn + dx * 0.25));
  paint();
});
const endDrag = () => { dragX = null; };
renderer.domElement.addEventListener('pointerup', endDrag);
renderer.domElement.addEventListener('pointercancel', endDrag);

function loadMap(name, color = false, repeat = [1, 1]) {
  const t = tex.load(root + name);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 8;
  return t;
}

function sweepGeometry() {
  const geo = new THREE.PlaneGeometry(7, 1, 1, 48);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const v = pos.getY(i) + 0.5;
    let y;
    let z;
    if (v < 0.36) { y = 0; z = 2.2 * (1 - v / 0.36) - 0.2; }
    else if (v < 0.54) { const a = ((v - 0.36) / 0.18) * Math.PI * 0.5; y = 0.7 * (1 - Math.cos(a)); z = -0.2 - 0.7 * Math.sin(a); }
    else { y = 0.7 + ((v - 0.54) / 0.46) * 2.6; z = -0.9; }
    pos.setXYZ(i, pos.getX(i), y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

function frameCamera() {
  const view = dirDeg(CUSHION_VIEW.az, CUSHION_VIEW.el);
  frameSubject(camera, null, {
    target: CENTER,
    radius: phone && !shot ? 0.36 : 0.34,
    dir: view,
    fill: shot ? 0.78 : (phone ? 1.12 : 0.62),
    screen: shot ? subjectSpot(shot) : (phone ? [0.5, 0.55] : [0.5, 0.66]),
  });
}

/** Weld the scan's seams, relax the lumps (Taubin smoothing keeps the volume), and give smooth shading across seams. */
function smoothCushion(geo) {
  const pos = geo.attributes.position;
  const key = (i) => `${Math.round(pos.getX(i) * 1e4)},${Math.round(pos.getY(i) * 1e4)},${Math.round(pos.getZ(i) * 1e4)}`;
  const ids = new Map();
  const group = new Int32Array(pos.count);
  for (let i = 0; i < pos.count; i += 1) {
    const k = key(i);
    if (!ids.has(k)) ids.set(k, ids.size);
    group[i] = ids.get(k);
  }
  const n = ids.size;
  const xyz = new Float32Array(n * 3);
  for (let i = 0; i < pos.count; i += 1) {
    xyz[group[i] * 3] = pos.getX(i);
    xyz[group[i] * 3 + 1] = pos.getY(i);
    xyz[group[i] * 3 + 2] = pos.getZ(i);
  }
  const index = geo.index ? geo.index.array : Array.from({ length: pos.count }, (_, i) => i);
  const nbr = Array.from({ length: n }, () => new Set());
  for (let t = 0; t < index.length; t += 3) {
    const a = group[index[t]];
    const b = group[index[t + 1]];
    const c = group[index[t + 2]];
    nbr[a].add(b).add(c);
    nbr[b].add(a).add(c);
    nbr[c].add(a).add(b);
  }
  const pass = (lambda) => {
    const next = new Float32Array(xyz);
    for (let v = 0; v < n; v += 1) {
      const list = [...nbr[v]];
      if (!list.length) continue;
      for (let k = 0; k < 3; k += 1) {
        let m = 0;
        for (const u of list) m += xyz[u * 3 + k];
        next[v * 3 + k] = xyz[v * 3 + k] + lambda * (m / list.length - xyz[v * 3 + k]);
      }
    }
    xyz.set(next);
  };
  for (let it = 0; it < SMOOTH_PASSES; it += 1) { pass(0.5); pass(-0.53); }
  for (let i = 0; i < pos.count; i += 1) pos.setXYZ(i, xyz[group[i] * 3], xyz[group[i] * 3 + 1], xyz[group[i] * 3 + 2]);
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  const nor = geo.attributes.normal;
  const acc = new Float32Array(n * 3);
  for (let i = 0; i < pos.count; i += 1) {
    acc[group[i] * 3] += nor.getX(i);
    acc[group[i] * 3 + 1] += nor.getY(i);
    acc[group[i] * 3 + 2] += nor.getZ(i);
  }
  for (let i = 0; i < pos.count; i += 1) {
    const g = group[i] * 3;
    const l = Math.hypot(acc[g], acc[g + 1], acc[g + 2]) || 1;
    nor.setXYZ(i, acc[g] / l, acc[g + 1] / l, acc[g + 2] / l);
  }
  nor.needsUpdate = true;
}

const gltfLoader = new GLTFLoader();
Promise.all([
  new RGBELoader().loadAsync(`${root}white_studio_01_1k.hdr`),
  gltfLoader.loadAsync(`${root}throw-pillows.glb`),
]).then(([hdr, gltf]) => {
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(hdr).texture;
  scene.environmentIntensity = 0.4;
  pmrem.dispose();
  scene.background = new THREE.Color(BOOTH);

  const sweep = new THREE.Mesh(sweepGeometry(), new THREE.MeshStandardMaterial({ color: 0xbfc2c6, roughness: 0.95 }));
  sweep.receiveShadow = true;
  scene.add(sweep);

  // A near-black card stands behind the cushion so the glow along its edge reads against dark.
  const cardShape = new THREE.Shape();
  const CW = 0.62;
  const CH = 0.84;
  const CR = 0.08;
  cardShape.moveTo(-CW, 0);
  cardShape.lineTo(CW, 0);
  cardShape.lineTo(CW, CH - CR);
  cardShape.absarc(CW - CR, CH - CR, CR, 0, Math.PI / 2, false);
  cardShape.lineTo(-CW + CR, CH);
  cardShape.absarc(-CW + CR, CH - CR, CR, Math.PI / 2, Math.PI, false);
  cardShape.lineTo(-CW, 0);
  const card = new THREE.Mesh(
    new THREE.ExtrudeGeometry(cardShape, { depth: 0.02, bevelEnabled: false, curveSegments: 24 }),
    new THREE.MeshStandardMaterial({ color: 0x08090a, roughness: 1, metalness: 0, envMapIntensity: 0 }),
  );
  card.position.set(0, 0, -0.46);
  scene.add(card);

  // Turntable: a gray deck with a bright rim. It is the only thing that turns.
  const deck = new THREE.Mesh(
    new THREE.CylinderGeometry(DECK_R, DECK_R + 0.006, DECK_H, 96),
    new THREE.MeshStandardMaterial({ color: 0x5e6267, roughness: 0.9, metalness: 0 }),
  );
  deck.position.y = DECK_H / 2;
  deck.castShadow = true;
  deck.receiveShadow = true;
  turntable.add(deck);
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(DECK_R + 0.003, 0.0045, 10, 128),
    new THREE.MeshStandardMaterial({ color: 0x5b7088, metalness: 0.85, roughness: 0.28, envMapIntensity: 1 }),
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = DECK_H - 0.002;
  turntable.add(rim);
  const foot = new THREE.Mesh(
    new THREE.CylinderGeometry(DECK_R * 0.8, DECK_R * 0.82, 0.012, 64),
    new THREE.MeshStandardMaterial({ color: 0x3a3c3f, roughness: 0.5 }),
  );
  foot.position.y = -0.004;
  scene.add(foot);

  const lean = new THREE.Group();
  turntable.add(lean);

  velvetMat = new THREE.MeshPhysicalMaterial({
    color: 0x16171a,
    normalMap: loadMap('velour_velvet_nor.webp', false, [7, 7]),
    normalScale: new THREE.Vector2(0.1, 0.1),
    roughness: 1,
    specularIntensity: 0,
    sheen: state.sheen,
    sheenRoughness: state.roughness,
    sheenColor: new THREE.Color(0xd8dde6),
    envMapIntensity: 0.45,
  });
  satinMat = new THREE.MeshPhysicalMaterial({
    color: 0x3c3a38,
    roughness: SATIN_ROUGHNESS,
    ior: SATIN_N,
    normalMap: loadMap('crepe_satin_nor.webp', false, [4, 4]),
    normalScale: new THREE.Vector2(0.18, 0.18),
    envMapIntensity: 0.12,
  });

  // One cushion from the model, standing as it was modeled, turned so its face looks along +z at turn 0.
  let mesh = null;
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => { if (o.isMesh && !mesh && /pillow02/.test(o.name)) mesh = o; });
  if (!mesh) gltf.scene.traverse((o) => { if (o.isMesh && !mesh) mesh = o; });
  const geo = mesh.geometry.clone();
  geo.applyMatrix4(mesh.matrixWorld);
  const p = geo.attributes.position;
  let mx = 0;
  let mz = 0;
  for (let i = 0; i < p.count; i += 1) { mx += p.getX(i); mz += p.getZ(i); }
  mx /= p.count;
  mz /= p.count;
  let sxx = 0;
  let szz = 0;
  let sxz = 0;
  for (let i = 0; i < p.count; i += 1) {
    const x = p.getX(i) - mx;
    const z = p.getZ(i) - mz;
    sxx += x * x;
    szz += z * z;
    sxz += x * z;
  }
  // the wide axis of the cushion in plan goes to x, so the thin axis (the face normal) goes to z
  const wide = 0.5 * Math.atan2(2 * sxz, sxx - szz);
  geo.translate(-mx, 0, -mz);
  geo.rotateY(wide);
  geo.computeBoundingBox();
  const gb = geo.boundingBox;
  geo.translate(-(gb.min.x + gb.max.x) / 2, -gb.min.y, -(gb.min.z + gb.max.z) / 2);
  smoothCushion(geo);
  geo.computeBoundingBox();
  geo.translate(0, -geo.boundingBox.min.y, 0);
  geo.computeBoundingBox();
  mesh = new THREE.Mesh(geo, velvetMat);
  mesh.position.set(0, 0.002, 0);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  lean.add(mesh);
  // The cushion leans back a little, as against a sofa; the face normal is dirDeg(turn, CUSHION_LEAN).
  lean.rotation.x = -rad(CUSHION_LEAN);
  lean.position.set(0, DECK_H, 0);
  lean.updateMatrixWorld(true);
  const leanBox = new THREE.Box3().setFromObject(mesh);
  lean.position.y += DECK_H - leanBox.min.y;
  window.__CUSHION = { size: geo.boundingBox.getSize(new THREE.Vector3()).toArray().map((v) => +v.toFixed(3)), wideDeg: +(wide * 180 / Math.PI).toFixed(1) };
  cushion = mesh;

  // One lamp behind and beside the cushion, level with its middle: fixed in the room, the same direction the readout uses.
  const lampDir = dirDeg(CUSHION_LAMP.az, CUSHION_LAMP.el);
  const lamp = new THREE.SpotLight(0xfff7ef, shot ? 14 : 14, 6, 0.4, 0.7, 1.4);
  lamp.position.copy(CENTER).addScaledVector(lampDir, 1.8);
  lamp.target.position.copy(CENTER);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(phone ? 1024 : 2048, phone ? 1024 : 2048);
  lamp.shadow.bias = -0.0002;
  lamp.shadow.normalBias = 0.012;
  lamp.shadow.radius = 9;
  lamp.shadow.blurSamples = 16;
  scene.add(lamp, lamp.target);
  scene.add(new THREE.HemisphereLight(0xeef0f3, 0xa7aaae, 0.12));

  if (params.has('debug')) window.__dbg = { THREE, scene, lamp, velvetMat, satinMat, mesh, renderer };
  frameCamera();
  paint();
  stage.markReady({ lesson: 2 });
}).catch((error) => {
  console.error(String(error && error.stack ? error.stack : error));
  const status = $('status');
  if (status) {
    status.hidden = false;
    status.textContent = 'The cushion could not load. Reload the page.';
  }
});

camera.near = 0.02;
camera.far = 20;
camera.updateProjectionMatrix();
window.addEventListener('resize', frameCamera);
frameCamera();
paint();
