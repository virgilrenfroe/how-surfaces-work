import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createStage, bindReadout, isPhone } from '../assets/applied-stage.mjs';
import { spreadTrio, spreadLobe, spreadLobeArea, spreadLobeShare, SPREAD_LOBE_MAX_RAD } from '../assets/applied-readout.mjs';

bindReadout();

const BOOTH = 0x3a3c3f;
const stage = createStage(document.getElementById('scene'), {
  clear: BOOTH,
  exposure: 1,
  shotExposure: 1.25,
});
const { renderer, scene, camera, shot } = stage;

const phone = isPhone();
const $ = (id) => document.getElementById(id);
const state = { rough: 0.4, remap: true };
const mats = [];
const tagEls = [...document.querySelectorAll('[data-tag]')];

// A long lens and a distant lamp keep the half-vector level all the way up the
// pitcher, so each streak runs the full height. The lamp sits as far below the
// pitcher's mid-height as the camera sits above it.
const LENS_FOV = 13;
const ELEV = 7 * Math.PI / 180;
const LAMP_AZIMUTH = -38 * Math.PI / 180;
const SCALE = 7;
const GAP = phone ? 0.58 : 0.9;
const SPOTS = [-GAP, 0, GAP];
const BAR_LOW = 0.5;
const BAR_HIGH = 200;
camera.fov = LENS_FOV;

function barWidth(peak) {
  const t = Math.log(peak / BAR_LOW) / Math.log(BAR_HIGH / BAR_LOW);
  return `${Math.round(Math.min(1, Math.max(0.02, t)) * 100)}%`;
}

const SVGNS = 'http://www.w3.org/2000/svg';
const LOBE_W = 280;
const LOBE_H = 176;
const LOBE_X0 = 22;
const LOBE_X1 = 270;
const LOBE_BASE = 86;
const LOBE_TOP = 8;
const CUM_TOP = 118;
const CUM_BASE = 152;
const LOBE_MAX_DEG = SPREAD_LOBE_MAX_RAD * 180 / Math.PI;
const LOBE_STYLE = [
  { fill: 'rgba(226, 230, 234, 0.30)', stroke: '#e2e6ea' },
  { fill: 'rgba(91, 112, 136, 0.55)', stroke: '#93a9c0' },
  { fill: 'rgba(150, 154, 160, 0.30)', stroke: '#9a9ea4' },
];

function lobeX(deg) {
  return LOBE_X0 + (deg / LOBE_MAX_DEG) * (LOBE_X1 - LOBE_X0);
}

function sampleDeg(i, steps) {
  return LOBE_MAX_DEG * (i / steps) ** 2;
}

function lobePath(alpha, top, close) {
  const pts = [];
  const steps = 200;
  for (let i = 0; i <= steps; i += 1) {
    const deg = sampleDeg(i, steps);
    const y = spreadLobe(alpha, deg * Math.PI / 180);
    const py = LOBE_BASE - (y / top) * (LOBE_BASE - LOBE_TOP);
    pts.push(`${lobeX(deg).toFixed(1)},${py.toFixed(1)}`);
  }
  return close ? `M${LOBE_X0},${LOBE_BASE} L${pts.join(' L')} L${LOBE_X1},${LOBE_BASE} Z` : `M${pts.join(' L')}`;
}

function sharePath(alpha) {
  const pts = [];
  const steps = 200;
  for (let i = 0; i <= steps; i += 1) {
    const deg = sampleDeg(i, steps);
    const y = spreadLobeShare(alpha, deg * Math.PI / 180);
    const py = CUM_BASE - y * (CUM_BASE - CUM_TOP);
    pts.push(`${lobeX(deg).toFixed(1)},${py.toFixed(1)}`);
  }
  return `M${pts.join(' L')}`;
}

function axisTicks(y, labelY) {
  const parts = [`<line x1="${LOBE_X0}" y1="${y}" x2="${LOBE_X1}" y2="${y}" stroke="rgba(242,241,238,.35)" />`];
  [0, 30, 60, 90].forEach((deg) => {
    const x = lobeX(deg);
    parts.push(`<line x1="${x}" y1="${y}" x2="${x}" y2="${y + 4}" stroke="rgba(242,241,238,.5)" />`);
    parts.push(`<text x="${x}" y="${labelY}" text-anchor="middle">${deg}°</text>`);
  });
  return parts.join('');
}

function buildLobes() {
  const svg = $('lobes');
  svg.setAttribute('viewBox', `0 0 ${LOBE_W} ${LOBE_H}`);
  const parts = [];
  parts.push(axisTicks(LOBE_BASE, LOBE_BASE + 14));
  [2, 0, 1].forEach((i) => {
    parts.push(`<path id="lobe-fill-${i}" fill="${LOBE_STYLE[i].fill}" />`);
    parts.push(`<path id="lobe-line-${i}" fill="none" stroke="${LOBE_STYLE[i].stroke}" stroke-width="${i === 1 ? 2 : 1.4}" />`);
  });
  parts.push(`<text x="${LOBE_X0}" y="112" fill="#a7a6a2" style="font:700 9px var(--mono);letter-spacing:.08em">LIGHT WITHIN θ</text>`);
  parts.push(`<line x1="${LOBE_X0}" y1="${CUM_TOP}" x2="${LOBE_X1}" y2="${CUM_TOP}" stroke="rgba(242,241,238,.2)" />`);
  parts.push(`<text x="${LOBE_X0 - 4}" y="${CUM_TOP + 3}" text-anchor="end">1</text>`);
  parts.push(`<text x="${LOBE_X0 - 4}" y="${CUM_BASE + 3}" text-anchor="end">0</text>`);
  [2, 0, 1].forEach((i) => {
    parts.push(`<path id="cum-line-${i}" fill="none" stroke="${LOBE_STYLE[i].stroke}" stroke-width="${i === 1 ? 2 : 1.4}" />`);
  });
  parts.push(axisTicks(CUM_BASE, CUM_BASE + 14));
  svg.innerHTML = parts.join('');
}

function showLobes(trio) {
  const peaks = trio.map((row) => {
    let best = 0;
    for (let i = 0; i <= 400; i += 1) best = Math.max(best, spreadLobe(row.alpha, sampleDeg(i, 400) * Math.PI / 180));
    return best;
  });
  const top = Math.max(...peaks) * 1.06;
  trio.forEach((row, i) => {
    $(`lobe-fill-${i}`).setAttribute('d', lobePath(row.alpha, top, true));
    $(`lobe-line-${i}`).setAttribute('d', lobePath(row.alpha, top, false));
    $(`cum-line-${i}`).setAttribute('d', sharePath(row.alpha));
  });
  const areas = trio.map((row) => spreadLobeArea(row.alpha, 4000, SPREAD_LOBE_MAX_RAD));
  $('lobe-area').textContent = areas.map((a) => a.toFixed(3)).join(' · ');
}

function showReading() {
  const trio = spreadTrio(state.rough, state.remap);
  trio.forEach((row, i) => {
    if (mats[i]) mats[i].roughness = row.renderRoughness;
    $(`a-${i}`).textContent = row.alpha.toFixed(3);
    $(`d-${i}`).textContent = row.peak.toFixed(2);
    $(`bar-${i}`).style.width = barWidth(row.peak);
    const tag = tagEls[i];
    tag.querySelector('[data-a]').textContent = row.alpha.toFixed(2);
    tag.querySelector('.mini s').style.width = barWidth(row.peak);
    tag.querySelector('[data-d]').textContent = row.peak >= 100 ? row.peak.toFixed(0) : row.peak.toFixed(1);
  });
  const mine = trio[1];
  $('rough-out').textContent = state.rough.toFixed(2);
  $('m-rough').textContent = state.rough.toFixed(2);
  $('m-peak').textContent = mine.peak >= 100 ? mine.peak.toFixed(0) : mine.peak.toFixed(1);
  $('remap-on').setAttribute('aria-pressed', String(state.remap));
  $('remap-off').setAttribute('aria-pressed', String(!state.remap));
  $('spread-note').textContent = state.remap
    ? `Roughness ${state.rough.toFixed(2)} is α = ${mine.alpha.toFixed(3)}. The peak is ${mine.peak.toFixed(2)}, ${mine.peak > trio[2].peak ? 'taller' : 'shorter'} than the dusty pitcher's ${trio[2].peak.toFixed(2)}.`
    : `The remap is off, so α is the slider itself, ${mine.alpha.toFixed(3)}. The same slider position now gives a wider, lower highlight.`;
  showLobes(trio);
}

$('rough').addEventListener('input', () => { state.rough = Number($('rough').value); showReading(); });
$('remap-on').addEventListener('click', () => { state.remap = true; showReading(); });
$('remap-off').addEventListener('click', () => { state.remap = false; showReading(); });
buildLobes();
showReading();

function sweepGeometry(bright) {
  const geo = new THREE.PlaneGeometry(40, 1, 80, 48);
  const pos = geo.attributes.position;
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
    // Baked light-booth gradient: brightest behind the pitchers, falling off to the sides and up.
    const side = Math.max(0.3, 1 - (Math.abs(x) / 8) ** 1.6);
    const up = y > 1.2 ? Math.max(0.55, 1 - (y - 1.2) / 9) : 1;
    const floor = y < 0.01 ? Math.max(0.5, 1 - Math.max(0, z - 1) / 9) : 1;
    const t = side * up * floor * (bright ? 1.15 : 1);
    pos.setXYZ(i, x, y, z);
    shade[i * 3] = shade[i * 3 + 1] = shade[i * 3 + 2] = t;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(shade, 3));
  return geo;
}

const root = '../assets/applied/';
const gltfLoader = new GLTFLoader();
const key = new THREE.DirectionalLight(0xfff3e4, 0);
const aim = new THREE.Vector3(0, 0.6, 0);
// The lamp is the only hard light. The room is a whisper.
const LAMP_PUSH = shot ? 0.3 : 0.27;
const ENV_WHISPER = 0.07;

Promise.all([
  new RGBELoader().loadAsync(`${root}kloofendal_overcast_puresky_1k.hdr`),
  gltfLoader.loadAsync(`${root}pitcher-04.glb`),
]).then(([hdr, gltf]) => {
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(hdr).texture;
  scene.environmentIntensity = ENV_WHISPER;
  pmrem.dispose();
  scene.background = new THREE.Color(BOOTH);

  const sweep = new THREE.Mesh(
    sweepGeometry(Boolean(shot)),
    new THREE.MeshBasicMaterial({ color: 0x6d7074, vertexColors: true, side: THREE.DoubleSide }),
  );
  scene.add(sweep);

  let source = null;
  gltf.scene.traverse((obj) => { if (obj.isMesh && !source) source = obj; });
  const geo = source.geometry;
  geo.computeBoundingBox();
  const lift = -geo.boundingBox.min.y;

  SPOTS.forEach((x, i) => {
    const mat = new THREE.MeshStandardMaterial({
      color: 0xe4e7ea,
      metalness: 1,
      roughness: 0.4,
      side: THREE.DoubleSide,
    });
    mats.push(mat);
    const pitcher = new THREE.Mesh(geo, mat);
    pitcher.scale.setScalar(SCALE);
    pitcher.position.set(x, lift * SCALE, 0);
    // Same angle on all three: the spout faces the lamp, the handle goes to the back right.
    pitcher.rotation.y = -2.36;
    scene.add(pitcher);

    const contact = new THREE.Mesh(
      new THREE.CircleGeometry(0.29, 40),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.42, depthWrite: false }),
    );
    contact.rotation.x = -Math.PI / 2;
    contact.scale.set(1.2, 1, 1);
    contact.position.set(x + 0.06, 0.004, -0.02);
    scene.add(contact);
  });
  showReading();

  const dir = new THREE.Vector3(
    Math.sin(LAMP_AZIMUTH) * Math.cos(ELEV),
    -Math.sin(ELEV),
    Math.cos(LAMP_AZIMUTH) * Math.cos(ELEV),
  );
  key.position.copy(aim).addScaledVector(dir, 20);
  key.target.position.copy(aim);
  key.intensity = LAMP_PUSH;
  scene.add(key, key.target);
  
  stage.setLoop(() => {
    controls.update();
    placeTags();
  });
  stage.markReady({ lesson: 6, pitchers: 3 });
}).catch((err) => {
  console.error(err);
  const status = $('status');
  if (status) {
    status.hidden = false;
    status.textContent = 'The pitchers could not load. Reload the page.';
  }
});

const tagPoint = new THREE.Vector3();
function placeTags() {
  const w = shot === 'og' ? 1200 : window.innerWidth;
  const h = shot === 'og' ? 630 : window.innerHeight;
  SPOTS.forEach((x, i) => {
    tagPoint.set(x, 1.24, 0).project(camera);
    const el = tagEls[i];
    const px = (tagPoint.x * 0.5 + 0.5) * w;
    const py = (-tagPoint.y * 0.5 + 0.5) * h;
    el.style.transform = `translate(${px}px, ${py}px) translate(-50%, -100%)`;
    el.classList.add('on');
  });
}

camera.position.set(0, 2, 10);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.6, 0);
controls.enableDamping = true;
controls.enablePan = false;
controls.minPolarAngle = Math.PI / 2 - 0.2;
controls.maxPolarAngle = Math.PI / 2 - 0.05;
controls.minAzimuthAngle = -0.45;
controls.maxAzimuthAngle = 0.45;
controls.minDistance = 5;
controls.maxDistance = 22;
controls.update();

function frameCamera() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const aspect = Math.max(0.3, w / h);
  const half = Math.tan((camera.fov * Math.PI / 180) / 2);
  const cardOpen = phone && document.body.classList.contains('card-open');
  const rowW = GAP * 2 + (phone ? 0.62 : 0.8);
  let heightShare;
  let widthShare;
  let spot;
  if (shot === 'still') { heightShare = 0.74; widthShare = 0.86; spot = [0.5, 0.56]; }
  else if (shot) { heightShare = 0.58; widthShare = 0.8; spot = [0.5, 0.6]; }
  else if (cardOpen) { heightShare = 0.22; widthShare = 0.7; spot = [0.5, 0.35]; }
  else if (phone) { heightShare = 0.4; widthShare = 0.97; spot = [0.5, 0.50]; }
  else { heightShare = 0.46; widthShare = 0.6; spot = [0.385, 0.69]; }
  const dist = Math.max((1.2 / heightShare) / (2 * half), rowW / (widthShare * 2 * half * aspect));
  camera.position.set(0, 0.6 + dist * Math.tan(ELEV), dist);
  const fullW = 1000 * aspect;
  camera.setViewOffset(fullW, 1000, (0.5 - spot[0]) * fullW, (0.5 - spot[1]) * 1000, fullW, 1000);
  camera.updateProjectionMatrix();
  controls.target.set(0, 0.6, 0);
  controls.update();
}
frameCamera();
window.addEventListener('resize', frameCamera);
new MutationObserver(() => {
  document.body.classList.toggle('card-open', $('card').classList.contains('open'));
  frameCamera();
}).observe($('card'), { attributes: true, attributeFilter: ['class'] });
stage.setLoop(() => controls.update());
