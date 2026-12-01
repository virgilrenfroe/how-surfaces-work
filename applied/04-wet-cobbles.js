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
  clear: 0x1a1a1c,
  exposure: 1.18,
  shotExposure: 1.72,
});
const { renderer, scene, camera, shot } = stage;

const phone = isPhone();
const { cols, rows, count } = cobbleCount(phone);
const pitch = phone ? 0.34 : 0.3;
const spanX = cols * pitch;
const spanZ = rows * pitch;

const state = {
  surface: 'example',
  wetness: 0.5,
  dryExample: 0.45,
  nSolid: 1.5,
};

const booth = new THREE.MeshStandardMaterial({ color: 0x8d8d90, roughness: 0.86, metalness: 0 });
const floor = new THREE.Mesh(new THREE.CircleGeometry(spanX * 1.4, 64), booth);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.08;
scene.add(floor);
const wallMat = new THREE.MeshStandardMaterial({ color: 0x6e6e72, roughness: 0.9, metalness: 0 });
function wall(w, h, x, y, z, ry) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), wallMat);
  mesh.position.set(x, y, z);
  mesh.rotation.y = ry;
  scene.add(mesh);
}
const reach = Math.max(spanX, spanZ);
wall(reach * 2.2, reach * 0.9, 0, reach * 0.28, -reach * 0.85, 0);
wall(reach * 1.6, reach * 0.9, -reach * 0.95, reach * 0.28, 0, Math.PI / 2);
wall(reach * 1.6, reach * 0.9, reach * 0.95, reach * 0.28, 0, -Math.PI / 2);

const soft = new THREE.Mesh(
  new THREE.BoxGeometry(reach * 0.55, 0.08, reach * 0.28),
  new THREE.MeshStandardMaterial({ color: 0xf4f4f2, emissive: 0xfff6ee, emissiveIntensity: 1.4, roughness: 0.4 }),
);
soft.position.set(-reach * 0.15, reach * 0.62, reach * 0.15);
scene.add(soft);
const key = new THREE.DirectionalLight(0xfff6ee, shot ? 5.2 : 3.6);
key.position.set(0.4, 7.5, reach * 0.55);
scene.add(key);
scene.add(new THREE.HemisphereLight(0xd0d0d4, 0x2a2a2c, shot ? 1.35 : 0.55));
const rake = new THREE.PointLight(0xfff4e8, shot ? 90 : 46, 28, 2);
rake.position.set(0.2, 1.6, reach * 0.42);
scene.add(rake);

const mortar = new THREE.Mesh(
  new THREE.BoxGeometry(spanX + 0.4, 0.06, spanZ + 0.4),
  new THREE.MeshStandardMaterial({ color: 0x4a4a4c, roughness: 0.95, metalness: 0 }),
);
mortar.position.y = -0.03;
scene.add(mortar);

const geo = new THREE.BoxGeometry(0.2, 0.07, 0.14);
const jitter = new Float32Array(count);
const color = new THREE.Color();
for (let i = 0; i < count; i += 1) jitter[i] = Math.random();
geo.setAttribute('aJitter', new THREE.InstancedBufferAttribute(jitter, 1));

const stone = new THREE.MeshStandardMaterial({
  color: 0xffffff,
  roughness: 0.96,
  metalness: 0,
});
const uniforms = {
  uFront: { value: state.wetness },
  uDark: { value: 0.66 },
};
stone.onBeforeCompile = (shader) => {
  shader.uniforms.uFront = uniforms.uFront;
  shader.uniforms.uDark = uniforms.uDark;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', `#include <common>
attribute float aJitter;
varying float vWet;
varying vec3 vWorldPos;
uniform float uFront;`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
transformed.xz *= 0.84 + 0.32 * aJitter;
transformed.y *= 0.55 + 0.9 * aJitter;`)
    .replace('#include <project_vertex>', `{
  vec4 wp = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    wp = instanceMatrix * wp;
  #endif
  wp = modelMatrix * wp;
  vWorldPos = wp.xyz;
  float along = clamp((wp.x / ${spanX.toFixed(3)}) + 0.5, 0.0, 1.0);
  vWet = 1.0 - smoothstep(uFront - 0.02, uFront + 0.012, along);
}
#include <project_vertex>`);
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
varying float vWet;
varying vec3 vWorldPos;
uniform float uDark;`)
    .replace('#include <color_fragment>', `#include <color_fragment>
diffuseColor.rgb *= mix(1.0, uDark, vWet);`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = mix(0.98, 0.05, vWet);`)
    .replace('#include <opaque_fragment>', `#include <opaque_fragment>
{
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 N = normalize(cross(dFdx(vWorldPos), dFdy(vWorldPos)));
  float fres = pow(1.0 - max(dot(N, V), 0.0), 2.2);
  gl_FragColor.rgb += vec3(0.9, 0.94, 1.0) * fres * vWet * 1.45;
}`);
};
const mesh = new THREE.InstancedMesh(geo, stone, count);
mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
const dummy = new THREE.Object3D();
const halfX = (cols - 1) * pitch * 0.5;
const halfZ = (rows - 1) * pitch * 0.5;
for (let i = 0; i < count; i += 1) {
  const c = i % cols;
  const r = Math.floor(i / cols);
  const j = jitter[i];
  dummy.position.set(
    -halfX + c * pitch + (j - 0.5) * 0.05,
    0.02 + j * 0.015,
    -halfZ + r * pitch + ((i * 17) % 7) * 0.006 - 0.02,
  );
  dummy.rotation.y = j * Math.PI;
  dummy.scale.set(0.86 + j * 0.28, 0.75 + (1 - j) * 0.55, 0.84 + ((i * 13) % 10) * 0.025);
  dummy.updateMatrix();
  mesh.setMatrixAt(i, dummy.matrix);
  color.setRGB(0.92 + j * 0.06, 0.88 + j * 0.05, 0.8 + j * 0.04);
  mesh.setColorAt(i, color);
}
mesh.instanceColor.needsUpdate = true;
scene.add(mesh);

const bar = new THREE.Mesh(
  new THREE.BoxGeometry(0.045, 0.14, spanZ + 0.3),
  new THREE.MeshStandardMaterial({ color: 0xff5a1f, emissive: 0xff5a1f, emissiveIntensity: 1.4, roughness: 0.4 }),
);
scene.add(bar);

const stand = new THREE.Mesh(
  new THREE.CylinderGeometry(0.42, 0.48, 0.16, 24),
  new THREE.MeshStandardMaterial({ color: 0x3a3a3c, roughness: 0.7, metalness: 0.2 }),
);
stand.position.set(-2.6, 0.08, 2.4);
scene.add(stand);
const plate = new THREE.Mesh(
  new THREE.BoxGeometry(0.7, 0.06, 0.5),
  new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.08,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.3,
  }),
);
plate.position.set(-2.6, 0.24, 2.4);
scene.add(plate);
const chip = new THREE.Mesh(
  new THREE.BoxGeometry(0.22, 0.012, 0.16),
  new THREE.MeshStandardMaterial({ color: 0xff5a1f, emissive: 0xff5a1f, emissiveIntensity: 0.4, roughness: 0.45 }),
);
chip.position.set(-2.6, 0.2, 2.85);
scene.add(chip);

const $ = (id) => document.getElementById(id);
const film = formatFilm(WATER_N);
$('f0').textContent = film.f0;
$('critical').textContent = `${film.critical}°`;
$('trapped').textContent = film.trapped;

function paint() {
  const reading = wetPicture(state);
  const dark = reading.dry > 0 ? reading.soaked / reading.dry : 1;
  uniforms.uFront.value = state.wetness >= 0.995 ? 1.2 : state.wetness;
  uniforms.uDark.value = dark;
  const tint = state.surface === 'sand' ? [1, 0.9, 0.72] : state.surface === 'mold' ? [0.72, 0.7, 0.64] : [0.92, 0.86, 0.78];
  stone.color.setRGB(tint[0] * reading.dry, tint[1] * reading.dry, tint[2] * reading.dry);
  plate.material.color.setRGB(tint[0] * reading.polished, tint[1] * reading.polished, tint[2] * reading.polished);
  plate.material.roughness = 0.55 + (0.08 - 0.55) * state.wetness;
  plate.material.clearcoat = state.wetness;
  bar.position.set(-halfX + state.wetness * (cols - 1) * pitch, 0.1, 0);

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
  const dryCss = `rgb(${Math.round(tint[0] * reading.dry * 255)}, ${Math.round(tint[1] * reading.dry * 255)}, ${Math.round(tint[2] * reading.dry * 255)})`;
  const wetCss = `rgb(${Math.round(tint[0] * reading.soaked * 255)}, ${Math.round(tint[1] * reading.soaked * 255)}, ${Math.round(tint[2] * reading.soaked * 255)})`;
  $('swatch-dry').style.background = dryCss;
  $('swatch-wet').style.background = wetCss;
  document.querySelectorAll('[data-surface]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.surface === state.surface));
  });
  return reading;
}

document.querySelectorAll('[data-surface]').forEach((button) => {
  button.addEventListener('click', () => {
    state.surface = button.dataset.surface;
    paint();
  });
});
$('wetness').addEventListener('input', () => {
  state.wetness = Number($('wetness').value);
  paint();
});
$('dry').addEventListener('input', () => {
  state.dryExample = Number($('dry').value);
  paint();
});
$('nsolid').addEventListener('input', () => {
  state.nSolid = Number($('nsolid').value);
  paint();
});
$('wetness').value = String(state.wetness);
paint();

camera.position.set(shot ? 2.4 : 0.6, shot ? 7.2 : 2.8, shot ? spanZ * 0.48 : spanZ * 0.34);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.05, 0);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.46;
controls.minDistance = 2.2;
controls.maxDistance = spanX * 1.6;
controls.update();

const clock = new THREE.Clock();
let frames = 0;
let last = performance.now();
stage.setLoop(() => {
  controls.update();
  const toCam = camera.position.clone();
  toCam.y = Math.max(0, toCam.y);
  const cos = toCam.length() > 0 ? toCam.y / toCam.length() : 1;
  const fresnel = viewFilmFresnel(Math.min(1, Math.max(0, cos)), WATER_N);
  $('film-out').textContent = fresnel.toFixed(3);
  $('film-needle').style.left = `${Math.min(100, fresnel * 100)}%`;
  frames += 1;
  const now = performance.now();
  if (now - last > 500) {
    $('fps').textContent = `${Math.round((frames * 1000) / (now - last))} fps`;
    frames = 0;
    last = now;
  }
  if (!window.__APPLIED?.ready && clock.getElapsedTime() > 0.15) {
    stage.markReady({ lesson: 4, cobbles: count });
  }
});
