import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createStage, bindReadout, isPhone } from '../assets/applied-stage.mjs';
import {
  WATER_N,
  formatFilm,
  wetPicture,
  viewFilmFresnel,
  cobbleCount,
} from '../assets/applied-readout.mjs';

bindReadout();

const stage = createStage(document.getElementById('scene'), {
  clear: 0x7c7e82,
  exposure: 1,
  shotExposure: 1,
});
const { renderer, scene, camera, shot } = stage;
renderer.toneMapping = THREE.NoToneMapping;
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
scene.background = new THREE.Color(0x7c7e82);
scene.fog = new THREE.Fog(0x7c7e82, 9, 22);

const phone = isPhone();
const { cols, rows, count } = cobbleCount(phone);
const pitchX = 0.214;
const pitchZ = 0.132;
const spanX = (cols - 1) * pitchX;
const spanZ = (rows - 1) * pitchZ;
const LAMP = new THREE.Vector3(-1.35, 0.55, 0.15);
const SUN = new THREE.Vector3(-0.25, 0.92, 0.32).normalize();
const gain = shot ? 1.28 : 1;

const state = { surface: 'example', wetness: 0.52, dryExample: 0.45, nSolid: 1.5 };

function settGeometry() {
  const geo = new RoundedBoxGeometry(0.204, 0.052, 0.122, phone ? 1 : 2, 0.009);
  geo.translate(0, 0.012, 0);
  return geo;
}

const geo = settGeometry();
const seeds = new Float32Array(count);
for (let i = 0; i < count; i += 1) seeds[i] = (i * 17 % 100) / 100;
geo.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 1));

const uniforms = {
  uWet: { value: state.wetness },
  uDark: { value: 0.62 },
  uSpan: { value: new THREE.Vector2(spanX, spanZ) },
  uLamp: { value: LAMP },
  uSun: { value: SUN },
  uGain: { value: gain },
};

const vert = `
attribute float aSeed;
varying vec3 vW;
varying vec3 vN;
varying float vSeed;
uniform vec2 uSpan;
void main() {
  vec4 wp = vec4(position, 1.0);
  #ifdef USE_INSTANCING
    wp = instanceMatrix * wp;
  #endif
  wp = modelMatrix * wp;
  vW = wp.xyz;
  vec3 n = normal;
  #ifdef USE_INSTANCING
    n = mat3(instanceMatrix) * n;
  #endif
  vN = normalize(mat3(modelMatrix) * n);
  vSeed = aSeed;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const fragHead = `
precision highp float;
varying vec3 vW;
varying vec3 vN;
varying float vSeed;
uniform float uWet;
uniform float uDark;
uniform vec2 uSpan;
uniform vec3 uLamp;
uniform vec3 uSun;
uniform float uGain;
float frontAt(float z) {
  return (uWet - 0.5) * uSpan.x - 0.42
    + sin(z * 0.7) * 0.16
    + sin(z * 1.8 + 0.6) * 0.06;
}
float wetness(vec3 w) {
  float edge = w.x - frontAt(w.z);
  return 1.0 - smoothstep(-0.05, 0.07, edge);
}
vec3 skyOf(vec3 r) {
  return mix(vec3(0.28, 0.29, 0.31), vec3(0.78, 0.79, 0.82), smoothstep(-0.2, 0.75, r.y));
}
`;

const stoneMat = new THREE.ShaderMaterial({
  uniforms,
  vertexShader: vert,
  fragmentShader: `
    ${fragHead}
    void main() {
      vec3 N = normalize(vN);
      vec3 V = normalize(cameraPosition - vW);
      float wet = wetness(vW);
      float grit = fract(sin(vSeed * 47.1 + vW.x * 0.2) * 137.0);
      vec3 dryShow = mix(vec3(0.56, 0.53, 0.48), vec3(0.66, 0.62, 0.55), grit);
      float ndl = max(dot(N, uSun), 0.0);
      float form = 0.9 + 0.14 * ndl;
      vec3 shown = mix(dryShow, dryShow * uDark, wet) * form;
      vec3 body = pow(max(shown, 0.0), vec3(2.2));
      vec3 L = normalize(uLamp - vW);
      vec3 H = normalize(L + V);
      float spec = pow(max(dot(N, H), 0.0), 48.0);
      float broad = pow(max(dot(N, H), 0.0), 10.0);
      float fres = pow(1.0 - max(dot(N, V), 0.0), 4.0);
      body += (vec3(1.15, 1.05, 0.9) * (spec * 1.1 + broad * 0.55) + skyOf(reflect(-V, N)) * fres * 0.22) * wet;
      float d = abs(vW.x - frontAt(vW.z));
      body += vec3(0.85, 0.2, 0.04) * exp(-d * d * 14000.0) * 0.42;
      gl_FragColor = vec4(pow(max(body * uGain, 0.0), vec3(0.4545)), 1.0);
    }
  `,
});

const mesh = new THREE.InstancedMesh(geo, stoneMat, count);
const dummy = new THREE.Object3D();
const halfX = spanX * 0.5;
const halfZ = spanZ * 0.5;
for (let i = 0; i < count; i += 1) {
  const c = i % cols;
  const r = Math.floor(i / cols);
  const seed = seeds[i];
  const bond = (r % 2) * pitchX * 0.5;
  const hy = 0.76 + seed * 0.42;
  dummy.position.set(-halfX + c * pitchX + bond, -0.008, -halfZ + r * pitchZ);
  dummy.rotation.set((seed - 0.5) * 0.04, (seed - 0.5) * 0.08, 0);
  dummy.scale.set(0.98 + seed * 0.06, hy, 0.96 + ((i * 7) % 8) * 0.01);
  dummy.updateMatrix();
  mesh.setMatrixAt(i, dummy.matrix);
}
mesh.instanceMatrix.needsUpdate = true;
mesh.computeBoundingSphere();
scene.add(mesh);

const groundMat = new THREE.ShaderMaterial({
  uniforms,
  vertexShader: `
    varying vec3 vW;
    varying vec3 vN;
    varying float vSeed;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vW = wp.xyz;
      vN = normalize(mat3(modelMatrix) * normal);
      vSeed = 0.0;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `,
  fragmentShader: `
    ${fragHead}
    void main() {
      vec3 N = normalize(vN);
      vec3 V = normalize(cameraPosition - vW);
      float wet = wetness(vW);
      float grain = fract(sin(dot(vW.xz, vec2(3.1, 8.7))) * 12543.2);
      vec3 sand = vec3(0.46, 0.41, 0.32) * (0.94 + 0.08 * grain);
      vec3 shown = mix(sand, sand * 0.62, wet);
      vec3 col = pow(max(shown, 0.0), vec3(2.2));
      vec3 L = normalize(uLamp - vW);
      float spec = pow(max(dot(N, normalize(L + V)), 0.0), 24.0);
      float fres = pow(1.0 - max(dot(N, V), 0.0), 3.2);
      col += vec3(0.75, 0.82, 0.9) * fres * wet * 0.14;
      col += vec3(1.0, 0.96, 0.9) * spec * wet * 0.35;
      float d = abs(vW.x - frontAt(vW.z));
      col += vec3(0.85, 0.22, 0.05) * exp(-d * d * 16000.0) * 0.5;
      gl_FragColor = vec4(pow(max(col * uGain, 0.0), vec3(0.4545)), 1.0);
    }
  `,
});
const ground = new THREE.Mesh(new THREE.PlaneGeometry(spanX + 24, spanZ + 24), groundMat);
ground.rotation.x = -Math.PI / 2;
ground.position.y = 0;
scene.add(ground);

const wood = new THREE.MeshLambertMaterial({ color: 0x6a5344 });
const iron = new THREE.MeshLambertMaterial({ color: 0x3c3e42 });
const bench = new THREE.Group();
const seat = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.06, 0.4), wood);
seat.position.y = 0.46;
const backrest = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.32, 0.06), wood);
backrest.position.set(0, 0.68, -0.17);
for (const x of [-0.55, 0.55]) {
  const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.46, 0.32), iron);
  leg.position.set(x, 0.23, 0);
  bench.add(leg);
}
bench.add(seat, backrest);
bench.position.set(-2.15, 0, 2.55);
scene.add(bench);

const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 0.55, 8), iron);
pole.position.set(LAMP.x, 0.22, LAMP.z);
const head = new THREE.Mesh(
  new THREE.BoxGeometry(0.22, 0.06, 0.16),
  new THREE.MeshLambertMaterial({ color: 0xfff1d2, emissive: 0xffe0a8, emissiveIntensity: 0.9 }),
);
head.position.copy(LAMP);
scene.add(pole, head);

const plateMat = new THREE.ShaderMaterial({
  uniforms,
  vertexShader: `
    varying vec3 vW;
    varying vec3 vN;
    varying float vSeed;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vW = wp.xyz;
      vN = normalize(mat3(modelMatrix) * normal);
      vSeed = 0.0;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `,
  fragmentShader: `
    ${fragHead}
    void main() {
      vec3 N = normalize(vN);
      vec3 V = normalize(cameraPosition - vW);
      vec3 body = pow(vec3(0.64, 0.62, 0.58), vec3(2.2));
      vec3 L = normalize(uLamp - vW);
      float spec = pow(max(dot(N, normalize(L + V)), 0.0), 28.0);
      float fres = pow(1.0 - max(dot(N, V), 0.0), 3.0);
      float film = clamp(uWet, 0.0, 1.0);
      body += (vec3(0.7, 0.66, 0.58) * spec * 0.9 + skyOf(reflect(-V, N)) * fres * 0.22) * film;
      gl_FragColor = vec4(pow(clamp(body * uGain, 0.0, 1.15), vec3(0.4545)), 1.0);
    }
  `,
});
const plate = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.016, 0.32), plateMat);
plate.position.set(0.18, 0.055, -0.42);
plate.rotation.set(-0.22, 0.35, 0);
const stand = new THREE.Mesh(
  new THREE.CylinderGeometry(0.1, 0.11, 0.04, 12),
  new THREE.MeshLambertMaterial({ color: 0xb0b4b8 }),
);
stand.position.set(0.18, 0.02, -0.42);
scene.add(plate, stand);

const $ = (id) => document.getElementById(id);
const film = formatFilm(WATER_N);
$('f0').textContent = film.f0;
$('critical').textContent = `${film.critical}°`;
$('trapped').textContent = film.trapped;

function paint() {
  const reading = wetPicture(state);
  uniforms.uWet.value = state.wetness;
  uniforms.uDark.value = reading.dry > 0 ? reading.soaked / reading.dry : 1;
  $('wet-out').textContent = state.wetness.toFixed(2);
  $('dry-out').textContent = state.dryExample.toFixed(2);
  $('n-out').textContent = state.nSolid.toFixed(1);
  $('m-wet').textContent = reading.soaked.toFixed(3);
  $('m-front').textContent = `front ${Math.round(state.wetness * 100)}%`;
  $('swatch-dry-n').textContent = reading.dry.toFixed(3);
  $('swatch-wet-n').textContent = reading.soaked.toFixed(3);
  $('model').textContent = reading.model.toFixed(3);
  $('polished').textContent = reading.polished.toFixed(3);
  $('dry').disabled = Boolean(reading.pair);
  if (reading.pair) {
    $('measured').textContent = `${reading.pair.dry.toFixed(3)} / ${reading.pair.wet.toFixed(3)}`;
    $('measured-note').textContent = `Measured ${reading.pair.label.toLowerCase()}: dry ${reading.pair.dry.toFixed(3)}, wet ${reading.pair.wet.toFixed(3)}. The wet stones use that measured wet number. It is a measurement.`;
    $('model-note').textContent = `The model for this dry value and solid index ${state.nSolid.toFixed(1)} predicts a soaked albedo of ${reading.model.toFixed(3)}. That prediction is not a substitute for the measurement.`;
  } else {
    $('measured').textContent = '—';
    $('measured-note').textContent = 'This dry albedo is a worked example. It is not a measured coupon. Sand and mold, on the other chips, are the measured pairs.';
    $('model-note').textContent = `Soaked model albedo ${reading.model.toFixed(3)}. The wet stones use that result. The polished sample keeps the dry body ${reading.polished.toFixed(3)} and only gains the film.`;
  }
  const dryCss = Math.round(180 * reading.dry / 0.45);
  const wetCss = Math.round(dryCss * (reading.soaked / Math.max(0.05, reading.dry)));
  $('swatch-dry').style.background = `rgb(${dryCss},${dryCss - 8},${dryCss - 16})`;
  $('swatch-wet').style.background = `rgb(${wetCss},${wetCss - 6},${wetCss - 10})`;
  document.querySelectorAll('[data-surface]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.surface === state.surface));
  });
}

document.querySelectorAll('[data-surface]').forEach((button) => {
  button.addEventListener('click', () => { state.surface = button.dataset.surface; paint(); });
});
['wetness', 'dry', 'nsolid'].forEach((id) => {
  $(id).addEventListener('input', () => {
    if (id === 'wetness') state.wetness = Number($(id).value);
    if (id === 'dry') state.dryExample = Number($(id).value);
    if (id === 'nsolid') state.nSolid = Number($(id).value);
    paint();
  });
});
paint();

if (shot === 'og') camera.position.set(0.85, 1.55, 2.35);
else camera.position.set(0.12, 0.62, 1.48);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0.02, 0.03, shot === 'og' ? 0.15 : 0.22);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.48;
controls.minDistance = 1.2;
controls.maxDistance = 18;
controls.update();

const eye = new THREE.Vector3();
let ready = false;
let tick = 0;
stage.setLoop(() => {
  controls.update();
  tick += 1;
  if (tick % 12 === 0) {
    camera.getWorldPosition(eye);
    const cos = eye.length() > 0 ? Math.max(0, eye.y) / eye.length() : 1;
    const fresnel = viewFilmFresnel(Math.min(1, cos), WATER_N);
    $('film-out').textContent = fresnel.toFixed(3);
    $('film-needle').style.left = `${Math.min(100, fresnel * 100)}%`;
  }
  if (!ready && tick > 2) {
    ready = true;
    stage.markReady({ lesson: 4, cobbles: count });
  }
});
