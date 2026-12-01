import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createStage, bindReadout, isPhone } from '../assets/applied-stage.mjs';
import {
  glowReading,
  glowLook,
  glowFloor,
  glowIntroLights,
  glowLampSwing,
  GLOW_REST_LIGHTS,
  GLOW_GLOBE_COLOR,
  GLOW_FILAMENT_CORE,
  GLOW_FILAMENT_EDGE,
} from '../assets/applied-glow.mjs';

bindReadout();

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
const state = { lights: shot || reduced ? GLOW_REST_LIGHTS : 1, angle: 25, touched: Boolean(shot) || reduced };
const tagEls = [...document.querySelectorAll('[data-tag]')];

const LENS_FOV = 20;
const SCALE = 11;
const GAP = phone ? 0.56 : 0.62;
const SOCKET_TOP = 0.46;
const SPOTS = [-GAP, GAP];
const AXIS_MAX = 1.6;

// The room lamp: a real pendant model on a cord. It swings from its pivot; the light follows it.
const PEND_SCALE = 1.8;
const PEND_TOP = 1.173; // model units: where the model's cord ends
const PEND_GLOBE_Y = 0.437; // model units: centre of the frosted globe
const PEND_PIVOT = phone ? new THREE.Vector3(0.3, 4.45, 0) : new THREE.Vector3(0.7, 4.05, 0);
const PEND_DROP = (PEND_TOP - PEND_GLOBE_Y) * PEND_SCALE;
const DIM_COLOR = 0xcfd4da;
const FILAMENT_SPLIT = 0.0155; // model metres: above the screw base, the wires and filament

// What the picture does follows the numbers in glowReading, glowLook and glowFloor.
const mats = { chromeGlobe: null, chromeBase: null, pendantGlobe: null, pendantBulb: null };
const pendant = new THREE.Group();
const globeAnchor = new THREE.Object3D();
const lamp = new THREE.PointLight(0xfff0dc, 0, 0, 0);
const globePos = new THREE.Vector3();
let contacts = [];
let wallMat = null;

// Candela of the lamp that reads as full room light on the mirrored bulb, and the share of the
// room reflection that stays at full lights. Both scale with the room lights, so the mirrored
// bulb has no highlight left at 0.
const LAMP_FULL = 0.4;
const ROOM_FULL = 1.6;
const ROOM_CAP = 4;

function applyLook() {
  const reading = glowReading(state.lights);
  const look = glowLook(reading);
  scene.environmentIntensity = ROOM_FULL * look.mirrorRoom;
  lamp.intensity = LAMP_FULL * look.mirrorLamp;
  pendant.rotation.z = glowLampSwing(state.angle);
  pendant.updateMatrixWorld(true);
  globeAnchor.getWorldPosition(globePos);
  lamp.position.copy(globePos);
  contacts.forEach((c) => { c.material.opacity = 0.5 * look.contact; });
  if (wallMat) {
    const k = 0.12 + 0.88 * look.wall;
    wallMat.color.setRGB(0.43 * k, 0.44 * k, 0.455 * k);
  }
  if (mats.pendantGlobe) {
    mats.pendantGlobe.uniforms.uStrength.value = look.pendant;
    mats.pendantGlobe.uniforms.uCool.value = look.shadeCool;
    mats.pendantBulb.emissiveIntensity = 3 * look.pendant;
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
  const key = r.lights.toFixed(2);
  if (key === lastShown) return;
  lastShown = key;
  const floor = glowFloor(r);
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
  tagEls.slice(0, 3).forEach((tag, i) => {
    tag.querySelector('[data-out]').textContent = outs[i].toFixed(2);
    tag.querySelector('.mini s').style.width = i === 1 ? `${Math.round(r.lights * 100)}%` : barWidth(outs[i]);
  });
  tagEls[3].querySelector('[data-out]').textContent = floor.underMirrored.toFixed(2);
  tagEls[4].querySelector('[data-out]').textContent = floor.underLit.toFixed(2);
  $('glow-note').textContent = r.lights < 0.02
    ? `The lights are off. The mirrored bulb reads ${r.chromeDark.toFixed(2)}. The lit bulb still reads ${r.litDark.toFixed(2)}.`
    : `The lit bulb's emitted part stays ${r.litEmitted.toFixed(2)} at every setting. Only the reflected part follows the room.`;
  showSum(r);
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

// Light a globe adds by itself. It does not read the room: the same colour at every setting,
// a little softer toward the rim so it reads round. The strength is the share that is on.
function glowGlobeMaterial(strength) {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(GLOW_GLOBE_COLOR) }, uDim: { value: new THREE.Color(DIM_COLOR) }, uCool: { value: 0 }, uStrength: { value: strength } },
    vertexShader: `
      varying vec3 vN; varying vec3 vV;
      void main() {
        vN = normalize(normalMatrix * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vV = -mv.xyz;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform vec3 uColor; uniform vec3 uDim; uniform float uCool; uniform float uStrength;
      varying vec3 vN; varying vec3 vV;
      void main() {
        float facing = abs(dot(normalize(vN), normalize(vV)));
        gl_FragColor = vec4(mix(uColor, uDim, uCool) * uStrength * mix(0.8, 1.0, pow(facing, 0.7)), 1.0);
        #include <colorspace_fragment>
      }`,
    toneMapped: false,
    depthWrite: false,
  });
}

// The wires and filament inside the lit globe are the hottest thing in the picture: a near-white
// warm core with a warmer edge, drawn at a fixed colour that does not read the room.
function hotFilament(mat) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uCore = { value: new THREE.Color(GLOW_FILAMENT_CORE) };
    shader.uniforms.uEdge = { value: new THREE.Color(GLOW_FILAMENT_EDGE) };
    shader.uniforms.uSplit = { value: FILAMENT_SPLIT };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vHotY;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHotY = position.y;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vHotY; uniform vec3 uCore; uniform vec3 uEdge; uniform float uSplit;')
      .replace('#include <dithering_fragment>', `#include <dithering_fragment>
      if (vHotY > uSplit) {
        float f = abs(dot(normalize(vNormal), normalize(vViewPosition)));
        gl_FragColor = vec4(mix(uEdge, uCore, pow(f, 0.5)), 1.0);
        #include <colorspace_fragment>
      }`);
  };
}

function chromeMaterial(map) {
  return new THREE.MeshStandardMaterial({
    color: 0xe6e9ec,
    metalness: 1,
    roughness: 0.24,
    envMapIntensity: 1,
    ...(map ? { normalMap: map, normalScale: new THREE.Vector2(0.3, 0.3) } : {}),
  });
}

// A short cord that leaves the holder, lies on the floor a little past the base and ends round.
const CORD_R = 0.022;
function cordCurve(x, dir) {
  return new THREE.CatmullRomCurve3([
    new THREE.Vector3(x, 0.24, -0.2),
    new THREE.Vector3(x + 0.1 * dir, 0.05, -0.34),
    new THREE.Vector3(x + 0.45 * dir, CORD_R, -0.3),
    new THREE.Vector3(x + 0.8 * dir, CORD_R, -0.34),
  ]);
}

Promise.all([
  new RGBELoader().setDataType(THREE.FloatType).loadAsync(`${root}studio_small_09_1k.hdr`),
  new GLTFLoader().loadAsync(`${root}bulb-01.glb`),
  new GLTFLoader().loadAsync(`${root}ceiling-lamp-01.glb`),
]).then(([hdr, gltf, lampGltf]) => {
  // The studio's softboxes are far brighter than anything else in the picture. Cap them so a
  // reflection of one can never read as a white window, however the room lights are set.
  const px = hdr.image.data;
  for (let k = 0; k < px.length; k += 1) if (px[k] > ROOM_CAP) px[k] = ROOM_CAP;
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(hdr).texture;
  pmrem.dispose();
  scene.background = new THREE.Color(BOOTH);

  wallMat = new THREE.MeshBasicMaterial({ color: 0x6d7074, vertexColors: true, side: THREE.DoubleSide });
  const wall = new THREE.Mesh(sweepGeometry(), wallMat);
  wall.renderOrder = -3;
  scene.add(wall);

  const parts = [];
  gltf.scene.traverse((obj) => { if (obj.isMesh) parts.push(obj); });
  const glass = parts.find((p) => /glass/i.test(p.material.name));
  const base = parts.find((p) => /base/i.test(p.material.name));
  const baseSrc = base.material;

  const socketMat = new THREE.MeshStandardMaterial({ color: 0x3a3b3f, roughness: 0.55, metalness: 0.05, envMapIntensity: 0.8 });
  const collarMat = new THREE.MeshStandardMaterial({ color: 0x6b6e73, roughness: 0.4, metalness: 0.85, envMapIntensity: 0.8 });
  const cordMat = new THREE.MeshStandardMaterial({ color: 0x1b1b1d, roughness: 0.7, metalness: 0, envMapIntensity: 0.4 });
  const socketGeo = socketGeometry();
  contacts = [];

  SPOTS.forEach((x, i) => {
    const bulb = new THREE.Group();
    const lit = i === 1;
    let globeMat;
    let baseMat;
    if (lit) {
      // The lit bulb: a globe that makes its own light, drawn first, with the filament on top of it.
      globeMat = glowGlobeMaterial(1);
      baseMat = baseSrc.clone();
      baseMat.envMapIntensity = 1;
      hotFilament(baseMat);
    } else {
      globeMat = chromeMaterial(glass.material.normalMap);
      globeMat.side = THREE.FrontSide;
      baseMat = chromeMaterial(baseSrc.normalMap);
      baseMat.color.set(0xd5d9dd);
      mats.chromeGlobe = globeMat;
      mats.chromeBase = baseMat;
    }
    const globe = new THREE.Mesh(glass.geometry, globeMat);
    const stem = new THREE.Mesh(base.geometry, baseMat);
    if (lit) globe.renderOrder = -2;
    bulb.add(stem, globe);
    bulb.scale.setScalar(SCALE);
    bulb.position.set(x, SOCKET_TOP + 0.016, 0);
    bulb.rotation.y = 0.5;
    scene.add(bulb);

    const socket = new THREE.Mesh(socketGeo, socketMat);
    socket.position.set(x, 0, 0);
    scene.add(socket);
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.245, 0.075, 48), collarMat);
    collar.position.set(x, SOCKET_TOP - 0.09, 0);
    scene.add(collar);
    const dir = lit ? 1 : -1;
    const cord = cordCurve(x, dir);
    scene.add(new THREE.Mesh(new THREE.TubeGeometry(cord, 40, CORD_R, 8), cordMat));
    const tip = new THREE.Mesh(new THREE.SphereGeometry(CORD_R, 12, 8), cordMat);
    tip.position.copy(cord.getPoint(1));
    scene.add(tip);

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

  // The room lamp: the model's frosted globe is drawn as light that follows the room lights;
  // its fittings and its own bulb keep the model's materials.
  const lampModel = lampGltf.scene;
  lampModel.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.geometry.computeBoundingBox();
    const bb = obj.geometry.boundingBox;
    const verts = obj.geometry.attributes.position.count;
    if (bb.max.y > 1) {
      obj.material = obj.material.clone();
      obj.material.envMapIntensity = 0.6;
    } else if (verts < 400) {
      obj.material = obj.material.clone();
      obj.material.emissive = new THREE.Color(1, 0.86, 0.6);
      obj.material.emissiveIntensity = 3;
      mats.pendantBulb = obj.material;
    } else {
      mats.pendantGlobe = glowGlobeMaterial(1);
      obj.material = mats.pendantGlobe;
      obj.renderOrder = -2;
    }
  });
  lampModel.scale.setScalar(PEND_SCALE);
  lampModel.position.set(0, -PEND_TOP * PEND_SCALE, 0);
  const cord = new THREE.Mesh(
    new THREE.CylinderGeometry(0.009, 0.009, 4, 8),
    new THREE.MeshStandardMaterial({ color: 0x232325, roughness: 0.6, metalness: 0.2 }),
  );
  cord.position.set(0, 2, 0);
  pendant.add(lampModel, cord);
  globeAnchor.position.set(0, -PEND_DROP, 0);
  pendant.add(globeAnchor);
  pendant.position.copy(PEND_PIVOT);
  scene.add(pendant, lamp);

  lastShown = '';
  showReading();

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
  stage.markReady({ lesson: 10, bulbs: 2, probe: probeMirror });
}).catch((err) => {
  console.error(err);
  const status = $('status');
  if (status) {
    status.hidden = false;
    status.textContent = 'The bulbs could not load. Reload the page.';
  }
});

// Debug read: the mirrored bulb's linear radiance, rendered without tone mapping or output
// encoding, at a given room level. Returns the brightest and the mean value over the bulb.
const probeBox = { x0: 0, x1: 0, y0: 0, y1: 0 };
function probeMirror(level, box) {
  const prev = state.lights;
  const prevBg = scene.background;
  state.lights = level;
  applyLook();
  wallMat.visible = false;
  contacts.forEach((c) => { c.material.visible = false; });
  scene.background = new THREE.Color(0x000000);
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.FloatType });
  const oldTone = renderer.toneMapping;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.setRenderTarget(rt);
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);
  renderer.toneMapping = oldTone;
  Object.assign(probeBox, box);
  const w = probeBox.x1 - probeBox.x0;
  const h = probeBox.y1 - probeBox.y0;
  const buf = new Float32Array(w * h * 4);
  renderer.readRenderTargetPixels(rt, probeBox.x0, size.y - probeBox.y1, w, h, buf);
  rt.dispose();
  let max = 0;
  let sum = 0;
  let count = 0;
  for (let i = 0; i < buf.length; i += 4) {
    const v = 0.2126 * buf[i] + 0.7152 * buf[i + 1] + 0.0722 * buf[i + 2];
    max = Math.max(max, v);
    if (v > 1e-9) { sum += v; count += 1; }
  }
  wallMat.visible = true;
  contacts.forEach((c) => { c.material.visible = true; });
  scene.background = prevBg;
  state.lights = prev;
  applyLook();
  return { max, mean: sum / Math.max(1, count) };
}

const tagPoint = new THREE.Vector3();
// Tags: the two bulbs, the room lamp (hung on its cord just above the globe), and the floor
// under each bulb.
const BULB_TAG_Y = 1.47;
function tagWorld(i, out) {
  if (i === 0 || i === 2) return out.set(SPOTS[i === 0 ? 0 : 1], BULB_TAG_Y, 0);
  if (i === 1) return out.copy(globePos).add(new THREE.Vector3(0, -0.4, 0));
  return out.set(SPOTS[i - 3], 0, 0.55);
}
function placeTags() {
  const w = shot === 'og' ? 1200 : window.innerWidth;
  const h = shot === 'og' ? 630 : window.innerHeight;
  tagEls.forEach((el, i) => {
    tagWorld(i, tagPoint).project(camera);
    const px = (tagPoint.x * 0.5 + 0.5) * w;
    const py = (-tagPoint.y * 0.5 + 0.5) * h;
    el.style.transform = `translate(${px}px, ${py}px) translate(-50%, ${i === 1 ? '22px' : i >= 3 ? '0%' : '-100%'})`;
    el.classList.add('on');
  });
}

const ELEV = 4 * Math.PI / 180;
camera.fov = LENS_FOV;
camera.position.set(0, 2, 10);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 1.2, 0);
controls.enableDamping = true;
controls.enablePan = false;
controls.minPolarAngle = Math.PI / 2 - 0.2;
controls.maxPolarAngle = Math.PI / 2 - 0.02;
controls.minAzimuthAngle = -0.5;
controls.maxAzimuthAngle = 0.5;
controls.minDistance = 4;
controls.maxDistance = 22;
controls.update();

const TARGET_Y = 1.3;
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
  if (shot === 'still') { heightShare = 0.84; widthShare = 0.7; spot = [0.5, 0.52]; }
  else if (shot) { heightShare = 0.9; widthShare = 0.7; spot = [0.5, 0.52]; }
  else if (cardOpen) { heightShare = 0.3; widthShare = 0.7; spot = [0.5, 0.36]; }
  else if (phone) { heightShare = 0.6; widthShare = 0.96; spot = [0.5, 0.65]; }
  else { heightShare = 0.96; widthShare = 0.52; spot = [0.43, 0.5]; }
  const subjectH = 3.6;
  const dist = Math.max((subjectH / heightShare) / (2 * half), rowW / (widthShare * 2 * half * aspect));
  camera.position.set(0, TARGET_Y + dist * Math.tan(ELEV), dist);
  const fullW = 1000 * aspect;
  camera.setViewOffset(fullW, 1000, (0.5 - spot[0]) * fullW, (0.5 - spot[1]) * 1000, fullW, 1000);
  camera.updateProjectionMatrix();
  controls.target.set(0, TARGET_Y, 0);
  controls.update();
}
frameCamera();
window.addEventListener('resize', frameCamera);
new MutationObserver(() => {
  document.body.classList.toggle('card-open', $('card').classList.contains('open'));
  frameCamera();
}).observe($('card'), { attributes: true, attributeFilter: ['class'] });
stage.setLoop(() => controls.update());
