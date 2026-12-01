import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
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
  clear: 0x8a8c90,
  exposure: 1,
  shotExposure: 1,
});
const { renderer, scene, camera, shot } = stage;
renderer.toneMapping = THREE.NoToneMapping;
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;

const phone = isPhone();
const { cols, rows, count } = cobbleCount(phone);
const pitchX = 0.232;
const pitchZ = 0.142;
const spanX = (cols - 1) * pitchX;
const spanZ = (rows - 1) * pitchZ;
const LAMP = new THREE.Vector3(2.15, 2.55, 1.35);
const SUN = new THREE.Vector3(-0.35, 0.86, 0.38).normalize();

const state = { surface: 'example', wetness: 0.52, dryExample: 0.45, nSolid: 1.5 };

scene.add(new THREE.HemisphereLight(0xd5d6da, 0x3a3a3c, 0.85));
const sun = new THREE.DirectionalLight(0xfff4ea, 1.15);
sun.position.copy(SUN).multiplyScalar(8);
scene.add(sun);
const point = new THREE.PointLight(0xffe2b8, 8, 18, 2);
point.position.copy(LAMP);
scene.add(point);

const wallMat = new THREE.MeshLambertMaterial({ color: 0x6e7074 });
const backWall = new THREE.Mesh(new THREE.PlaneGeometry(spanX + 8, 4.2), wallMat);
backWall.position.set(0, 2.0, -spanZ * 0.5 - 1.4);
scene.add(backWall);
const sideWall = new THREE.Mesh(new THREE.PlaneGeometry(spanZ + 6, 3.6), wallMat);
sideWall.position.set(-spanX * 0.5 - 1.6, 1.7, 0);
sideWall.rotation.y = Math.PI / 2;
scene.add(sideWall);

function settGeometry() {
  const geo = new THREE.BoxGeometry(0.214, 0.055, 0.124);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const y = pos.getY(i);
    if (y > 0) {
      pos.setX(i, pos.getX(i) * 0.86);
      pos.setZ(i, pos.getZ(i) * 0.86);
      pos.setY(i, 0.034);
    }
  }
  geo.translate(0, 0.02, 0);
  geo.computeVertexNormals();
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
float frontAt(float z) {
  return (uWet - 0.5) * uSpan.x
    + sin(z * 0.72) * 0.62
    + sin(z * 1.85 + 1.4) * 0.28
    + sin(z * 0.31 + 0.6) * 0.36;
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
      vec3 granite = mix(vec3(0.62, 0.58, 0.52), vec3(0.78, 0.74, 0.66), grit);
      vec3 body = mix(granite * 1.15, vec3(0.07, 0.065, 0.06) + granite * uDark * 0.12, wet);
      body *= 0.35 + 0.9 * max(dot(N, uSun), 0.0);
      vec3 R = reflect(-V, N);
      float lamp = pow(max(dot(R, normalize(uLamp - vW)), 0.0), 12.0);
      float fres = pow(1.0 - max(dot(N, V), 0.0), 2.0);
      body += (skyOf(R) * fres * 0.85 + vec3(1.0, 0.96, 0.86) * lamp * 1.6) * wet;
      float d = abs(vW.x - frontAt(vW.z));
      body += vec3(1.0, 0.32, 0.08) * exp(-d * d * 180.0);
      gl_FragColor = vec4(pow(max(body, 0.0), vec3(0.4545)), 1.0);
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
  const len = 0.92 + seed * 0.16;
  dummy.position.set(-halfX + c * pitchX + bond, -0.028, -halfZ + r * pitchZ);
  dummy.rotation.set(0, (seed - 0.5) * 0.22, 0);
  dummy.scale.set(len, 0.72 + ((i * 13) % 10) * 0.045, 0.86 + ((i * 7) % 10) * 0.03);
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
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vW = wp.xyz;
      vN = normalize(mat3(modelMatrix) * normal);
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
      vec3 dry = vec3(0.34, 0.31, 0.27) * (0.9 + 0.15 * grain);
      vec3 mud = vec3(0.045, 0.044, 0.048);
      vec3 R = reflect(-V, N);
      float fres = pow(1.0 - max(dot(N, V), 0.0), 2.2);
      float lamp = pow(max(dot(R, normalize(uLamp - vW)), 0.0), 18.0);
      float pocket = smoothstep(0.42, 0.62, fract(sin(dot(floor(vW.xz * 2.4), vec2(9.1, 4.7))) * 40.0));
      float puddle = wet * (0.45 + 0.55 * pocket);
      vec3 col = mix(dry, mud, wet);
      col = mix(col, skyOf(R) * 0.85 + vec3(1.0, 0.93, 0.78) * lamp * 2.8, puddle * (0.35 + 0.65 * fres));
      float d = abs(vW.x - frontAt(vW.z));
      col += vec3(1.0, 0.34, 0.1) * exp(-d * d * 140.0);
      gl_FragColor = vec4(pow(max(col, 0.0), vec3(0.4545)), 1.0);
    }
  `,
});
const ground = new THREE.Mesh(new THREE.PlaneGeometry(spanX + 3.2, spanZ + 3.2), groundMat);
ground.rotation.x = -Math.PI / 2;
ground.position.y = 0.012;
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

const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 2.3, 8), iron);
pole.position.set(LAMP.x, 1.15, LAMP.z);
const head = new THREE.Mesh(
  new THREE.BoxGeometry(0.34, 0.1, 0.34),
  new THREE.MeshLambertMaterial({ color: 0xfff1d2, emissive: 0xffe0a8, emissiveIntensity: 0.8 }),
);
head.position.copy(LAMP);
scene.add(pole, head);

const plate = new THREE.Mesh(
  new THREE.BoxGeometry(0.62, 0.045, 0.42),
  new THREE.MeshLambertMaterial({ color: 0xc4beb4 }),
);
plate.position.set(1.55, 0.28, 2.35);
const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.32, 0.16, 12), iron);
stand.position.set(1.55, 0.08, 2.35);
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
  const tint = state.surface === 'sand' ? 0.72 : state.surface === 'mold' ? 0.55 : 1;
  plate.material.color.setScalar(0.55 * tint * reading.polished / 0.45);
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

if (shot) {
  camera.position.set(1.6, shot === 'og' ? 5.4 : 2.4, 6.2);
} else {
  camera.position.set(0.25, 1.28, 3.55);
}
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0.05, 0.18, shot ? -0.4 : 0.6);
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
