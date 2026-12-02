import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createStage, bindReadout, isPhone } from '../assets/applied-stage.mjs';
import {
  thicknessReading,
  thicknessLook,
  thicknessIntro,
  thicknessCurve,
  THICK_DEFAULT_MM,
  THICK_PLOT_MM,
} from '../assets/applied-thickness.mjs';

bindReadout();

const BOOTH = 0x1c1c1e;
const stage = createStage(document.getElementById('scene'), {
  clear: BOOTH,
  exposure: 1,
  shotExposure: 1.25,
});
const { renderer, scene, camera, shot } = stage;

const phone = isPhone();
const $ = (id) => document.getElementById(id);
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const state = { mm: shot || reduced ? THICK_DEFAULT_MM : thicknessIntro(0), touched: Boolean(shot) || reduced };
const tagEls = [...document.querySelectorAll('[data-tag]')];

const LENS_FOV = 14;
const SPACING = phone ? 0.35 : 0.42;
const SPOTS = [-SPACING, 0, SPACING];
const TILE_W = phone ? 0.3 : 0.34;
const TILE_H = 0.36;
const TILE_Z = 0.19; // front face of the tile's footprint, in front of the duck
const FOOT = 0.012;
const TILT = 0.12; // the tiles lean back a little so the top edge catches the room // how far the tile sits down into its stand
const STAND_H = 0.02;
const ROOM_CAP = 4;
const ROOM_FULL = 0.3;
const KEY_LIGHT = 2.4;

// What the picture does follows the numbers in thicknessReading and thicknessLook.
const ducks = [];
const tiles = []; // { mesh, mat, stand }
const keyLight = new THREE.DirectionalLight(0xfff4e6, KEY_LIGHT);
keyLight.position.set(1.4, 2.6, 2.6);
scene.add(keyLight);
scene.environmentIntensity = ROOM_FULL;

function setTile(tile, tint, metres) {
  tile.mesh.geometry.dispose();
  tile.mesh.geometry = new RoundedBoxGeometry(TILE_W, TILE_H, metres, 3, Math.min(0.004, metres * 0.4));
  tile.mesh.position.z = TILE_Z + metres / 2;
  tile.stand.scale.z = Math.max(0.07, metres + 0.04) / 0.07;
  tile.stand.position.z = TILE_Z + metres / 2;
  tile.mat.thickness = metres;
  tile.mat.attenuationDistance = metres;
  tile.mat.attenuationColor.setRGB(tint[0], tint[1], tint[2], THREE.LinearSRGBColorSpace);
}

function applyLook() {
  const reading = thicknessReading(state.mm);
  const look = thicknessLook(state.mm);
  if (tiles.length === 2) {
    setTile(tiles[0], look.thinTint, look.thinMetres);
    setTile(tiles[1], look.thickTint, look.thickMetres);
  }
  return { reading, look };
}

const fmtMm = (mm) => (Number.isInteger(mm) || mm >= 10 ? String(Math.round(mm * 10) / 10) : mm.toFixed(1));

const PLOT_W = 280;
const PLOT_H = 112;
const PX0 = 30;
const PX1 = 272;
const PY0 = 8;
const PY1 = 88;
const PLOT_MAX_MM = THICK_PLOT_MM;
const plotX = (mm) => PX0 + (mm / PLOT_MAX_MM) * (PX1 - PX0);
const plotY = (t) => PY1 - t * (PY1 - PY0);

function buildPlot() {
  const parts = [];
  [0, 0.5, 1].forEach((v) => {
    parts.push(`<line class="grid" x1="${PX0}" y1="${plotY(v)}" x2="${PX1}" y2="${plotY(v)}"/>`);
    parts.push(`<text x="${PX0 - 4}" y="${plotY(v) + 3}" text-anchor="end">${v.toFixed(1)}</text>`);
  });
  [0, 20, 40, 60, 80].forEach((mm) => {
    parts.push(`<line class="grid" x1="${plotX(mm)}" y1="${PY1}" x2="${plotX(mm)}" y2="${PY1 + 3}"/>`);
    parts.push(`<text x="${plotX(mm)}" y="${PY1 + 13}" text-anchor="middle">${mm}</text>`);
  });
  parts.push(`<text x="${PX1}" y="${PLOT_H - 2}" text-anchor="end">mm of glass</text>`);
  [450, 550, 650].forEach((nm) => {
    const pts = thicknessCurve(nm, 80).map(([mm, t]) => `${plotX(mm).toFixed(1)},${plotY(t).toFixed(1)}`);
    parts.push(`<polyline class="curve c${nm}" points="${pts.join(' ')}"/>`);
  });
  parts.push('<line class="drop" id="drop-d" x1="0" y1="0" x2="0" y2="0"/><line class="drop" id="drop-2d" x1="0" y1="0" x2="0" y2="0"/>');
  parts.push('<circle class="dot2d" id="dot-2d" r="3.6" cx="0" cy="0"/><circle class="dotd" id="dot-d" r="3.6" cx="0" cy="0"/>');
  $('plot').setAttribute('viewBox', `0 0 ${PLOT_W} ${PLOT_H}`);
  $('plot').innerHTML = parts.join('');
}

function showPlot(r) {
  const td = r.green.t1;
  const t2d = r.green.t2;
  const place = (id, mm, t) => {
    $(`dot-${id}`).setAttribute('cx', plotX(mm).toFixed(1));
    $(`dot-${id}`).setAttribute('cy', plotY(t).toFixed(1));
    $(`drop-${id}`).setAttribute('x1', plotX(mm).toFixed(1));
    $(`drop-${id}`).setAttribute('x2', plotX(mm).toFixed(1));
    $(`drop-${id}`).setAttribute('y1', plotY(t).toFixed(1));
    $(`drop-${id}`).setAttribute('y2', PY1);
  };
  place('d', r.mm, td);
  place('2d', 2 * r.mm, t2d);
}

let lastShown = '';
function showReading() {
  const { reading: r, look } = applyLook();
  const key = r.mm.toFixed(2);
  if (key === lastShown) return;
  lastShown = key;
  const mm = fmtMm(r.mm);
  const mm2 = fmtMm(2 * r.mm);
  $('thick-out').textContent = `${mm} mm`;
  $('m-mm').textContent = `${mm} mm`;
  $('m-t').textContent = `${look.thinGreen.toFixed(2)} → ${look.thickGreen.toFixed(2)}`;
  r.rows.forEach((row, i) => {
    $(`t1-${i}`).textContent = row.t1.toFixed(2);
    $(`t2-${i}`).textContent = row.t2.toFixed(2);
    $(`sq-${i}`).textContent = row.squared.toFixed(2);
  });
  const outs = [1, look.thinGreen, look.thickGreen];
  tagEls.forEach((tag, i) => {
    tag.querySelector('[data-out]').textContent = outs[i].toFixed(2);
    tag.querySelector('.mini s').style.width = `${Math.round(outs[i] * 100)}%`;
  });
  tagEls[1].querySelector('[data-mm]').textContent = mm;
  tagEls[2].querySelector('[data-mm]').textContent = mm2;
  $('plot-d').textContent = `${mm} mm`;
  $('plot-2d').textContent = `${mm2} mm`;
  $('thick-note').textContent = `At 550 nm, ${mm} mm lets through ${r.green.t1.toFixed(2)}. Twice the glass lets through ${r.green.t2.toFixed(2)}, which is ${r.green.t1.toFixed(2)} × ${r.green.t1.toFixed(2)}, not ${(r.green.t1 / 2).toFixed(2)}.`;
  showPlot(r);
  if (document.activeElement !== $('thick')) $('thick').value = String(Math.round(r.mm));
}

function touch() { state.touched = true; }
$('thick').addEventListener('input', () => { touch(); state.mm = Number($('thick').value); lastShown = ''; showReading(); });
buildPlot();
showReading();

function sweepGeometry(shadowSize) {
  const geo = new THREE.PlaneGeometry(40, 1, 80, 48);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const shade = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i += 1) {
    const v = pos.getY(i) + 0.5;
    let y;
    let z;
    if (v < 0.4) {
      const u = v / 0.4;
      y = 0;
      z = 8 * (1 - u) - 0.5 * u;
    } else if (v < 0.52) {
      const u = (v - 0.4) / 0.12;
      const a = u * Math.PI * 0.5;
      y = 1.2 * (1 - Math.cos(a));
      z = -0.5 - 1.2 * Math.sin(a);
    } else {
      const u = (v - 0.52) / 0.48;
      y = 1.2 + u * 8;
      z = -1.7;
    }
    const x = pos.getX(i);
    const side = Math.max(0.3, 1 - (Math.abs(x) / 8) ** 1.6);
    const up = y > 1.2 ? Math.max(0.55, 1 - (y - 1.2) / 9) : 1;
    const floor = y < 0.01 ? Math.max(0.5, 1 - Math.max(0, z - 1) / 9) : 1;
    const t = side * up * floor;
    pos.setXYZ(i, x, y, z);
    // The floor map holds the contact shadows: x from -2 to 2, z from -0.6 to 2.4.
    uv.setXY(i, x / shadowSize.w + 0.5, (z + 0.6) / shadowSize.d);
    shade[i * 3] = shade[i * 3 + 1] = shade[i * 3 + 2] = t;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(shade, 3));
  return geo;
}

// Soft contact shadows painted on the floor, so the glass sees them too.
function shadowTexture(size) {
  const W = 1024;
  const H = Math.round((W * size.d) / size.w);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, W, H);
  const toPx = (x, z) => [((x / size.w) + 0.5) * W, (1 - (z + 0.6) / size.d) * H];
  const blob = (x, z, rx, rz, alpha) => {
    const [cx, cy] = toPx(x, z);
    const sx = (rx / size.w) * W;
    const sy = (rz / size.d) * H;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(sx, sy);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, `rgba(0,0,0,${alpha})`);
    g.addColorStop(0.55, `rgba(0,0,0,${alpha * 0.5})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  SPOTS.forEach((x) => blob(x, 0.02, 0.17, 0.15, 0.62));
  SPOTS.slice(1).forEach((x) => blob(x, TILE_Z + 0.04, 0.2, 0.05, 0.5));
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

const root = '../assets/applied/';
const SHADOW = { w: 4, d: 3 };

Promise.all([
  new RGBELoader().setDataType(THREE.FloatType).loadAsync(`${root}studio_small_09_1k.hdr`),
  new GLTFLoader().loadAsync(`${root}duck-toy.glb`),
]).then(([hdr, gltf]) => {
  // The studio's softboxes are far brighter than anything else in the picture. Cap them so a
  // reflection of one in the glass never reads as a white window.
  const px = hdr.image.data;
  for (let k = 0; k < px.length; k += 1) if (px[k] > ROOM_CAP) px[k] = ROOM_CAP;
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(hdr).texture;
  pmrem.dispose();
  scene.background = new THREE.Color(BOOTH);

  const backdrop = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, map: shadowTexture(SHADOW), side: THREE.DoubleSide });
  backdrop.color.setRGB(0.5, 0.51, 0.525);
  scene.add(new THREE.Mesh(sweepGeometry(SHADOW), backdrop));

  let duckMesh = null;
  gltf.scene.traverse((obj) => { if (obj.isMesh && !duckMesh) duckMesh = obj; });
  const duckMat = duckMesh.material;
  duckMat.envMapIntensity = 1;
  if ('specularIntensity' in duckMat) duckMat.specularIntensity = 0.3;
  duckMesh.geometry.computeBoundingBox();
  const bb = duckMesh.geometry.boundingBox;
  const offset = new THREE.Vector3(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);

  SPOTS.forEach((x) => {
    const holder = new THREE.Group();
    const duck = new THREE.Mesh(duckMesh.geometry, duckMat);
    duck.position.copy(offset);
    holder.add(duck);
    holder.position.set(x, 0, 0);
    holder.userData.x = x;
    ducks.push(holder);
    scene.add(holder);
  });

  const standMat = new THREE.MeshStandardMaterial({ color: 0x2b2c2f, roughness: 0.45, metalness: 0.6, envMapIntensity: 0.8 });
  SPOTS.slice(1).forEach((x) => {
    const mat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0,
      roughness: 0.02,
      transmission: 1,
      ior: 1.5,
      thickness: 0.005,
      attenuationDistance: 0.005,
      envMapIntensity: 1.8,
      specularIntensity: 1,
    });
    mat.envMap = scene.environment;
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
    mesh.position.set(x, TILE_H / 2 + FOOT, 0);
    mesh.rotation.x = -TILT;
    const stand = new THREE.Mesh(new THREE.BoxGeometry(TILE_W + 0.03, STAND_H, 0.07), standMat);
    stand.position.set(x, STAND_H / 2, 0);
    scene.add(mesh, stand);
    tiles.push({ mesh, mat, stand });
  });
  turnDucks();
  lastShown = '';
  showReading();

  let t0 = null;
  stage.setLoop(() => {
    controls.update();
    placeTags();
    if (!state.touched) {
      const now = performance.now() / 1000;
      if (t0 === null) t0 = now;
      state.mm = thicknessIntro(now - t0);
      showReading();
    }
  });
  stage.markReady({ lesson: 11, ducks: 3 });
}).catch((err) => {
  console.error(err);
  const status = $('status');
  if (status) {
    status.hidden = false;
    status.textContent = 'The ducks could not load. Reload the page.';
  }
});

const DUCK_TURN = -0.45;
const tagPoint = new THREE.Vector3();
const TAG_Y = TILE_H + FOOT + 0.025;
function placeTags() {
  const w = shot === 'og' ? 1200 : window.innerWidth;
  const h = shot === 'og' ? 630 : window.innerHeight;
  tagEls.forEach((el, i) => {
    tagPoint.set(SPOTS[i], TAG_Y, i === 0 ? 0 : TILE_Z).project(camera);
    const px = (tagPoint.x * 0.5 + 0.5) * w;
    const py = (-tagPoint.y * 0.5 + 0.5) * h;
    el.style.transform = `translate(${px}px, ${py}px) translate(-50%, -100%)`;
    el.classList.add('on');
  });
}

const ELEV = 5 * Math.PI / 180;
camera.fov = LENS_FOV;
camera.position.set(0, 2, 10);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.enablePan = false;
controls.minPolarAngle = Math.PI / 2 - 0.25;
controls.maxPolarAngle = Math.PI / 2 - 0.02;
controls.minAzimuthAngle = -0.5;
controls.maxAzimuthAngle = 0.5;
controls.minDistance = 0.8;
controls.maxDistance = 14;
controls.update();

const TARGET_Y = 0.24;
function frameCamera() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const aspect = Math.max(0.3, w / h);
  const half = Math.tan((camera.fov * Math.PI / 180) / 2);
  const cardOpen = phone && document.body.classList.contains('card-open');
  const rowW = SPACING * 2 + TILE_W + 0.04;
  let heightShare;
  let widthShare;
  let spot;
  if (shot === 'still') { heightShare = 0.7; widthShare = 0.62; spot = [0.5, 0.56]; }
  else if (shot) { heightShare = 0.84; widthShare = 0.86; spot = [0.5, 0.54]; }
  else if (cardOpen) { heightShare = 0.4; widthShare = 0.92; spot = [0.5, 0.34]; }
  else if (phone) { heightShare = 0.4; widthShare = 0.92; spot = [0.5, 0.6]; }
  else { heightShare = 0.6; widthShare = 0.72; spot = [0.385, 0.68]; }
  const subjectH = 0.62;
  const dist = Math.max((subjectH / heightShare) / (2 * half), rowW / (widthShare * 2 * half * aspect));
  camera.position.set(0, TARGET_Y + dist * Math.tan(ELEV), dist);
  const fullW = 1000 * aspect;
  camera.setViewOffset(fullW, 1000, (0.5 - spot[0]) * fullW, (0.5 - spot[1]) * 1000, fullW, 1000);
  camera.updateProjectionMatrix();
  controls.target.set(0, TARGET_Y, 0);
  controls.update();
  turnDucks();
}
// Each duck turns to meet the camera by the same amount, so the three are the same picture of one duck.
function turnDucks() {
  const d = Math.max(1, camera.position.length());
  ducks.forEach((h) => { h.rotation.y = DUCK_TURN - 0.3 * Math.atan(h.userData.x / d); });
}
frameCamera();
window.addEventListener('resize', frameCamera);
new MutationObserver(() => {
  document.body.classList.toggle('card-open', $('card').classList.contains('open'));
  frameCamera();
}).observe($('card'), { attributes: true, attributeFilter: ['class'] });
stage.setLoop(() => controls.update());
