import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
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
  clear: 0xb7c0c6,
  exposure: 0.92,
  shotExposure: 1.28,
});
const { renderer, scene, camera, shot } = stage;
const phone = isPhone();
const { count } = cobbleCount(phone);
const span = phone ? 7.5 : 10;
const repeat = span / 2.5;

const state = { surface: 'example', wetness: 0.52, dryExample: 0.45, nSolid: 1.5 };
const uniforms = {
  uWet: { value: state.wetness },
  uDark: { value: 0.67 },
  uSpan: { value: span * 0.72 },
};

const $ = (id) => document.getElementById(id);
const film = formatFilm(WATER_N);
$('f0').textContent = film.f0;
$('critical').textContent = `${film.critical}°`;
$('trapped').textContent = film.trapped;

function tile(url, srgb) {
  return new THREE.TextureLoader().loadAsync(url).then((tex) => {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat, repeat);
    tex.anisotropy = phone ? 4 : 8;
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  });
}

const root = '../assets/applied/';
let plateMat;

Promise.all([
  tile(`${root}cobblestone_pavement_diff.webp`, true),
  tile(`${root}cobblestone_pavement_nor.webp`, false),
  tile(`${root}cobblestone_pavement_arm.webp`, false),
  tile(`${root}cobblestone_pavement_disp.webp`, false),
  new RGBELoader().loadAsync(`${root}kiara_1_dawn_1k.hdr`),
]).then(([diff, nor, arm, disp, hdr]) => {
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(hdr).texture;
  pmrem.dispose();
  scene.background = hdr;
  scene.environmentRotation.y = 2.4;
  scene.backgroundRotation.y = 2.4;

  const geo = new THREE.PlaneGeometry(span, span, phone ? 48 : 140, phone ? 48 : 140);
  geo.setAttribute('uv2', geo.getAttribute('uv'));
  const mat = new THREE.MeshStandardMaterial({
    map: diff,
    normalMap: nor,
    roughnessMap: arm,
    aoMap: arm,
    aoMapIntensity: 0.85,
    displacementMap: disp,
    displacementScale: phone ? 0.012 : 0.03,
    roughness: 1,
    metalness: 0,
    envMapIntensity: 1.15,
  });
  mat.normalScale.set(1.2, 1.2);
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vW;
uniform float uWet, uDark, uSpan;
float frontAt(float z) {
  return (uWet - 0.5) * uSpan + sin(z * 0.55) * 0.16;
}
float wetSide(vec3 w) {
  return 1.0 - smoothstep(-0.025, 0.045, w.x - frontAt(w.z));
}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
diffuseColor.rgb *= mix(1.0, uDark, wetSide(vW));`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 0.035, wetSide(vW));`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
float d = abs(vW.x - frontAt(vW.z));
totalEmissiveRadiance += vec3(1.0, 0.27, 0.05) * exp(-d * d * 22000.0) * 0.45;`);
  };
  const square = new THREE.Mesh(geo, mat);
  square.rotation.x = -Math.PI / 2;
  scene.add(square);

  const sun = new THREE.DirectionalLight(0xfff0dc, shot ? 2.4 : 1.65);
  sun.position.set(-2.5, 1.6, -7);
  scene.add(sun);
  scene.add(new THREE.HemisphereLight(0xd5e2ee, 0x6e675e, 0.28));

  plateMat = new THREE.MeshPhysicalMaterial({
    color: 0xd4cbc0,
    roughness: 0.045,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.03,
    envMapIntensity: 1.45,
  });
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.02), plateMat);
  plate.position.set(-0.62, 0.16, 1.05);
  plate.rotation.set(-0.45, 0.55, 0);
  const plinth = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.07, 0.05, 12),
    new THREE.MeshStandardMaterial({ color: 0x8d8680, roughness: 0.72, metalness: 0.04 }),
  );
  plinth.position.set(-0.62, 0.04, 1.05);
  scene.add(plate, plinth);
  paint();
  stage.markReady({ lesson: 4, cobbles: count });
}).catch(() => {
  const status = $('status');
  if (status) {
    status.hidden = false;
    status.textContent = 'The square could not load. Reload the page.';
  }
});

function paint() {
  const reading = wetPicture(state);
  uniforms.uWet.value = state.wetness;
  uniforms.uDark.value = reading.dry > 0 ? reading.soaked / reading.dry : 1;
  if (plateMat) plateMat.roughness = 0.11 - state.wetness * 0.08;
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
paint();

if (shot === 'og') camera.position.set(1.15, 1.25, 2.55);
else camera.position.set(0.15, 0.72, 2.05);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0.05, 0.04, shot === 'og' ? 0.05 : 0.15);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.48;
controls.minDistance = 1.1;
controls.maxDistance = 16;
controls.update();

const eye = new THREE.Vector3();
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
});
