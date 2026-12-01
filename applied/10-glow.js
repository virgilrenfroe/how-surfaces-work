import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { createStage, bindReadout, isPhone } from '../assets/applied-stage.mjs';
import {
  glowReading,
  glowLook,
  glowIntroLights,
  glowLampAzimuth,
  GLOW_REST_LIGHTS,
} from '../assets/applied-glow.mjs';

bindReadout();
RectAreaLightUniformsLib.init();

const BOOTH = 0x1c1c1e;
const stage = createStage(document.getElementById('scene'), {
  clear: BOOTH,
  exposure: 1,
  shotExposure: 1.2,
});
const { renderer, scene, camera, shot } = stage;

const phone = isPhone();
const $ = (id) => document.getElementById(id);
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const state = { lights: shot || reduced ? GLOW_REST_LIGHTS : 1, angle: 25, cheat: false, touched: Boolean(shot) || reduced };
const tagEls = [...document.querySelectorAll('[data-tag]')];

const LENS_FOV = 20;
const SCALE = 11;
const GAP = phone ? 0.62 : 0.8;
const SOCKET_TOP = 0.46;
const SPOTS = [-GAP, GAP];
const AXIS_MAX = 1.6;

// What the picture does follows the numbers in glowReading and glowLook.
const mats = { litGlass: null, litBase: null, chromeBase: null, chromeShell: null, chromeShellMesh: null };
const lampTarget = new THREE.Vector3(0, 0.75, 0);
const softbox = new THREE.RectAreaLight(0xfff1e2, 0, 1.9, 2.4);
let contacts = [];
let wallMat = null;
let ready = false;

function applyLook() {
  const reading = glowReading(state.lights, { cheat: state.cheat });
  const look = glowLook(reading);
  scene.environmentIntensity = 0.55 * look.room;
  softbox.intensity = 5.2 * look.lamp;
  const az = glowLampAzimuth(state.angle);
  softbox.position.set(Math.sin(az) * 3.2, 1.7, Math.cos(az) * 3.2);
  softbox.lookAt(lampTarget);
  contacts.forEach((c) => { c.material.opacity = 0.5 * look.contact; });
  if (wallMat) {
    const k = 0.12 + 0.88 * look.wall;
    wallMat.color.setRGB(0.43 * k, 0.44 * k, 0.455 * k);
  }
  if (mats.litBase) {
    mats.litBase.emissiveIntensity = 16 * look.litEmissive;
    mats.litGlass.emissiveIntensity = 0.55 * look.litEmissive;
  }
  if (mats.chromeBase) {
    mats.chromeBase.emissiveIntensity = 16 * look.chromeEmissive;
    mats.chromeShell.emissiveIntensity = 0.55 * look.chromeEmissive;
    mats.chromeShellMesh.visible = look.chromeEmissive > 0;
  }
  return reading;
}

function barWidth(out) {
  return `${Math.round(Math.min(1, Math.max(0.02, out / AXIS_MAX)) * 100)}%`;
}

const SUM_W = 280;
const SUM_H = 78;
const SUM_X0 = 62;
const SUM_X1 = 270;
function sumX(v) { return SUM_X0 + (v / AXIS_MAX) * (SUM_X1 - SUM_X0); }

function buildSum() {
  const svg = $('sum');
  svg.setAttribute('viewBox', `0 0 ${SUM_W} ${SUM_H}`);
  const parts = [];
  parts.push('<defs><pattern id="hatch" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="4" height="4" fill="#23262a"/><rect width="2" height="4" fill="#8d98a4"/></pattern></defs>');
  ['Mirrored', 'Lit'].forEach((label, i) => {
    const y = 8 + i * 26;
    parts.push(`<text x="0" y="${y + 12}">${label}</text>`);
    parts.push(`<rect x="${SUM_X0}" y="${y}" width="${SUM_X1 - SUM_X0}" height="18" fill="none" stroke="rgba(242,241,238,.22)" />`);
    parts.push(`<rect id="sum-e-${i}" x="${SUM_X0}" y="${y}" height="18" fill="#e6e4df" />`);
    parts.push(`<rect id="sum-r-${i}" y="${y}" height="18" fill="url(#hatch)" stroke="#8d98a4" stroke-width="0.6" />`);
  });
  [0, 0.8, 1.6].forEach((v) => {
    parts.push(`<line x1="${sumX(v)}" y1="60" x2="${sumX(v)}" y2="64" stroke="rgba(242,241,238,.5)" />`);
    parts.push(`<text x="${sumX(v)}" y="75" text-anchor="${v === 0 ? 'start' : v === 1.6 ? 'end' : 'middle'}">${v.toFixed(1)}</text>`);
  });
  svg.innerHTML = parts.join('');
}

function showSum(r) {
  const rows = [[r.chromeEmitted, r.chromeReflected], [r.litEmitted, r.litReflected]];
  rows.forEach(([e, f], i) => {
    $(`sum-e-${i}`).setAttribute('width', (sumX(e) - SUM_X0).toFixed(1));
    $(`sum-r-${i}`).setAttribute('x', sumX(e).toFixed(1));
    $(`sum-r-${i}`).setAttribute('width', Math.max(0, sumX(e + f) - sumX(e)).toFixed(1));
  });
}

let lastShown = '';
function showReading() {
  const r = applyLook();
  const key = `${r.lights.toFixed(2)}|${state.cheat}`;
  if (key === lastShown) return;
  lastShown = key;
  $('lights-out').textContent = r.lights.toFixed(2);
  $('m-lights').textContent = r.lights.toFixed(2);
  $('m-glow').textContent = r.litOut.toFixed(2);
  $('e-0').textContent = r.chromeEmitted.toFixed(2);
  $('r-0').textContent = r.chromeReflected.toFixed(2);
  $('o-0').textContent = r.chromeOut.toFixed(2);
  $('e-1').textContent = r.litEmitted.toFixed(2);
  $('r-1').textContent = r.litReflected.toFixed(2);
  $('o-1').textContent = r.litOut.toFixed(2);
  $('dark-0').textContent = r.chromeDark.toFixed(2);
  $('dark-1').textContent = r.litDark.toFixed(2);
  const outs = [r.chromeOut, r.lights, r.litOut];
  tagEls.forEach((tag, i) => {
    tag.querySelector('[data-out]').textContent = outs[i].toFixed(2);
    tag.querySelector('.mini s').style.width = i === 1 ? `${Math.round(r.lights * 100)}%` : barWidth(outs[i]);
  });
  $('flag').classList.toggle('bad', r.fails);
  $('flag').textContent = r.fails ? 'Fails the lights-off check' : 'The mirrored bulb is only shine';
  $('glow-note').textContent = r.lights < 0.02
    ? `The lights are off. The mirrored bulb reads ${r.chromeDark.toFixed(2)}. The lit bulb still reads ${r.litDark.toFixed(2)}.`
    : `The lit bulb's emitted part stays ${r.litEmitted.toFixed(2)} at every setting. Only the reflected part follows the room.`;
  showSum(r);
  $('cheat').setAttribute('aria-pressed', String(state.cheat));
  $('lights').value = String(r.lights);
}

function touch() { state.touched = true; }
$('lights').addEventListener('input', () => { touch(); state.lights = Number($('lights').value); lastShown = ''; showReading(); });
$('angle').addEventListener('input', () => {
  touch();
  state.angle = Number($('angle').value);
  $('angle-out').textContent = `${state.angle}°`;
  applyLook();
});
$('cheat').addEventListener('click', () => { touch(); state.cheat = !state.cheat; lastShown = ''; showReading(); });
buildSum();
showReading();

function sweepGeometry() {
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
    const side = Math.max(0.3, 1 - (Math.abs(x) / 8) ** 1.6);
    const up = y > 1.2 ? Math.max(0.55, 1 - (y - 1.2) / 9) : 1;
    const floor = y < 0.01 ? Math.max(0.5, 1 - Math.max(0, z - 1) / 9) : 1;
    const t = side * up * floor;
    pos.setXYZ(i, x, y, z);
    shade[i * 3] = shade[i * 3 + 1] = shade[i * 3 + 2] = t;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(shade, 3));
  return geo;
}

function socketGeometry() {
  const pts = [
    [0.0, 0], [0.3, 0], [0.31, 0.03], [0.27, 0.07], [0.215, 0.13], [0.2, 0.3], [0.215, 0.4],
    [0.225, SOCKET_TOP - 0.02], [0.205, SOCKET_TOP], [0.165, SOCKET_TOP], [0.0, SOCKET_TOP - 0.02],
  ].map(([x, y]) => new THREE.Vector2(x, y));
  return new THREE.LatheGeometry(pts, 48);
}

const root = '../assets/applied/';
const key = new THREE.DirectionalLight(0xfff3e4, 0);

// A globe that adds its own light on top of whatever is behind it. Brightest facing the
// viewer, a little softer toward the rim, so it reads round.
function glowShellMaterial() {
  const mat = new THREE.MeshStandardMaterial({
    color: 0x000000,
    roughness: 1,
    metalness: 0,
    transparent: true,
    blending: THREE.AdditiveBlending,
    emissive: 0xffc98e,
    emissiveIntensity: 0.55,
    side: THREE.FrontSide,
    depthWrite: false,
    envMapIntensity: 0,
  });
  mat.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      float facing = abs(dot(normalize(vNormal), normalize(vViewPosition)));
      totalEmissiveRadiance *= mix(0.5, 1.0, pow(facing, 0.6));`,
    );
  };
  return mat;
}

function chromeMaterial(map) {
  return new THREE.MeshStandardMaterial({
    color: 0xe6e9ec,
    metalness: 1,
    roughness: 0.1,
    envMapIntensity: 1,
    emissive: 0xffe2b8,
    emissiveIntensity: 0,
    ...(map ? { normalMap: map, normalScale: new THREE.Vector2(0.35, 0.35) } : {}),
  });
}

Promise.all([
  new RGBELoader().loadAsync(`${root}studio_small_09_1k.hdr`),
  new GLTFLoader().loadAsync(`${root}bulb-01.glb`),
]).then(([hdr, gltf]) => {
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(hdr).texture;
  pmrem.dispose();
  scene.background = new THREE.Color(BOOTH);

  wallMat = new THREE.MeshBasicMaterial({ color: 0x6d7074, vertexColors: true, side: THREE.DoubleSide });
  scene.add(new THREE.Mesh(sweepGeometry(), wallMat));

  const parts = [];
  gltf.scene.traverse((obj) => { if (obj.isMesh) parts.push(obj); });
  const glass = parts.find((p) => /glass/i.test(p.material.name));
  const base = parts.find((p) => /base/i.test(p.material.name));
  const baseSrc = base.material;

  const socketMat = new THREE.MeshStandardMaterial({ color: 0x3a3b3f, roughness: 0.55, metalness: 0.05, envMapIntensity: 0.8 });
  const socketGeo = socketGeometry();
  contacts = [];

  SPOTS.forEach((x, i) => {
    const bulb = new THREE.Group();
    const lit = i === 1;
    let globeMat;
    let baseMat;
    let shell = null;
    if (lit) {
      globeMat = glowShellMaterial();
      baseMat = baseSrc.clone();
      baseMat.emissive = new THREE.Color(1, 0.86, 0.6);
      baseMat.emissiveMap = baseSrc.emissiveMap;
      baseMat.emissiveIntensity = 16;
      baseMat.envMapIntensity = 1;
      mats.litGlass = globeMat;
      mats.litBase = baseMat;
    } else {
      globeMat = chromeMaterial(glass.material.normalMap);
      globeMat.side = THREE.FrontSide;
      baseMat = chromeMaterial(baseSrc.normalMap);
      baseMat.emissiveMap = baseSrc.emissiveMap;
      baseMat.color.set(0xd5d9dd);
      mats.chromeBase = baseMat;
      // The cheat: the mirrored bulb is given the same emitted glow as the lit one.
      mats.chromeShell = glowShellMaterial();
      shell = new THREE.Mesh(glass.geometry, mats.chromeShell);
      shell.renderOrder = 2;
      mats.chromeShellMesh = shell;
    }
    const globe = new THREE.Mesh(glass.geometry, globeMat);
    const stem = new THREE.Mesh(base.geometry, baseMat);
    globe.renderOrder = lit ? 2 : 0;
    bulb.add(stem, globe);
    if (shell) bulb.add(shell);
    bulb.scale.setScalar(SCALE);
    bulb.position.set(x, SOCKET_TOP + 0.016, 0);
    bulb.rotation.y = 0.5;
    scene.add(bulb);

    const socket = new THREE.Mesh(socketGeo, socketMat);
    socket.position.set(x, 0, 0);
    scene.add(socket);

    const contact = new THREE.Mesh(
      new THREE.CircleGeometry(0.42, 40),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.5, depthWrite: false }),
    );
    contact.rotation.x = -Math.PI / 2;
    contact.scale.set(1.25, 1, 1);
    contact.position.set(x + 0.08, 0.004, 0);
    scene.add(contact);
    contacts.push(contact);
  });

  scene.add(softbox);
  key.intensity = 0;
  lastShown = '';
  showReading();
  ready = true;

  let t0 = null;
  stage.setLoop(() => {
    controls.update();
    placeTags();
    if (!state.touched) {
      const now = performance.now() / 1000;
      if (t0 === null) t0 = now;
      state.lights = glowIntroLights(now - t0);
      showReading();
    }
  });
  stage.markReady({ lesson: 10, bulbs: 2 });
}).catch((err) => {
  console.error(err);
  const status = $('status');
  if (status) {
    status.hidden = false;
    status.textContent = 'The bulbs could not load. Reload the page.';
  }
});

const tagPoint = new THREE.Vector3();
// The room-lights tag sits above the pair on a wide screen, and under it on a phone,
// where the title panel would cover it.
const TAG_Y = [1.72, phone ? -0.12 : 2.34, 1.72];
const TAG_X = [SPOTS[0], 0, SPOTS[1]];
const TAG_Z = [0, phone ? 1.5 : 0, 0];
function placeTags() {
  const w = shot === 'og' ? 1200 : window.innerWidth;
  const h = shot === 'og' ? 630 : window.innerHeight;
  tagEls.forEach((el, i) => {
    tagPoint.set(TAG_X[i], TAG_Y[i], TAG_Z[i]).project(camera);
    const px = (tagPoint.x * 0.5 + 0.5) * w;
    const py = (-tagPoint.y * 0.5 + 0.5) * h;
    const below = phone && i === 1;
    el.style.transform = `translate(${px}px, ${py}px) translate(-50%, ${below ? '0%' : '-100%'})`;
    el.classList.add('on');
  });
}

const ELEV = 4 * Math.PI / 180;
camera.fov = LENS_FOV;
camera.position.set(0, 2, 10);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.8, 0);
controls.enableDamping = true;
controls.enablePan = false;
controls.minPolarAngle = Math.PI / 2 - 0.2;
controls.maxPolarAngle = Math.PI / 2 - 0.02;
controls.minAzimuthAngle = -0.5;
controls.maxAzimuthAngle = 0.5;
controls.minDistance = 4;
controls.maxDistance = 22;
controls.update();

function frameCamera() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const aspect = Math.max(0.3, w / h);
  const half = Math.tan((camera.fov * Math.PI / 180) / 2);
  const cardOpen = phone && document.body.classList.contains('card-open');
  const rowW = GAP * 2 + 1.0;
  let heightShare;
  let widthShare;
  let spot;
  if (shot === 'still') { heightShare = 0.62; widthShare = 0.7; spot = [0.5, 0.56]; }
  else if (shot) { heightShare = 0.7; widthShare = 0.7; spot = [0.5, 0.62]; }
  else if (cardOpen) { heightShare = 0.2; widthShare = 0.7; spot = [0.5, 0.36]; }
  else if (phone) { heightShare = 0.4; widthShare = 0.96; spot = [0.5, 0.57]; }
  else { heightShare = 0.62; widthShare = 0.5; spot = [0.43, 0.72]; }
  const subjectH = shot ? 1.7 : 2.6;
  const dist = Math.max((subjectH / heightShare) / (2 * half), rowW / (widthShare * 2 * half * aspect));
  camera.position.set(0, 0.8 + dist * Math.tan(ELEV), dist);
  const fullW = 1000 * aspect;
  camera.setViewOffset(fullW, 1000, (0.5 - spot[0]) * fullW, (0.5 - spot[1]) * 1000, fullW, 1000);
  camera.updateProjectionMatrix();
  controls.target.set(0, 0.8, 0);
  controls.update();
}
frameCamera();
window.addEventListener('resize', frameCamera);
new MutationObserver(() => {
  document.body.classList.toggle('card-open', $('card').classList.contains('open'));
  frameCamera();
}).observe($('card'), { attributes: true, attributeFilter: ['class'] });
stage.setLoop(() => controls.update());
