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
    tex.anisotropy = phone ? 8 : 16;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.magFilter = THREE.LinearFilter;
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  });
}

const root = '../assets/applied/';

Promise.all([
  tile(`${root}cobblestone_pavement_diff.webp`, true),
  tile(`${root}cobblestone_pavement_nor.webp`, false),
  tile(`${root}cobblestone_pavement_arm.webp`, false),
  tile(`${root}cobblestone_pavement_disp.webp`, false),
  new RGBELoader().loadAsync(`${root}kloofendal_overcast_puresky_1k.hdr`),
]).then(([diff, nor, arm, disp, hdr]) => {
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(hdr).texture;
  pmrem.dispose();
  scene.background = hdr;
  scene.environmentRotation.y = 0.4;
  scene.backgroundRotation.y = 0.4;

  const geo = new THREE.PlaneGeometry(span, span, phone ? 48 : 140, phone ? 48 : 140);
  geo.setAttribute('uv2', geo.getAttribute('uv'));
  const mat = new THREE.MeshStandardMaterial({
    map: diff,
    normalMap: nor,
    roughnessMap: arm,
    aoMap: arm,
    aoMapIntensity: 0.85,
    displacementMap: disp,
    displacementScale: phone ? 0.008 : 0.016,
    roughness: 1,
    metalness: 0,
    envMapIntensity: 1.15,
  });
  mat.normalScale.set(0.85, 0.85);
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
}
float groutOf(vec3 rgb) {
  float luma = dot(rgb, vec3(0.3, 0.59, 0.11));
  float hi = max(rgb.r, max(rgb.g, rgb.b));
  float lo = min(rgb.r, min(rgb.g, rgb.b));
  return smoothstep(0.28, 0.48, luma) * smoothstep(0.14, 0.04, hi - lo);
}
float gGrout;`)
      .replace('#include <map_fragment>', `#include <map_fragment>
gGrout = groutOf(diffuseColor.rgb);
diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.18, 0.16), gGrout * 0.78);
diffuseColor.rgb *= mix(1.0, uDark, wetSide(vW));`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor, 0.18, wetSide(vW));
roughnessFactor = mix(roughnessFactor, max(roughnessFactor, 0.86), gGrout);
vec3 nDx = dFdx(vNormal);
vec3 nDy = dFdy(vNormal);
roughnessFactor = clamp(roughnessFactor + sqrt(max(dot(nDx, nDx), dot(nDy, nDy))) * 1.6, 0.0, 1.0);`)
      .replace('#include <fog_fragment>', `#include <fog_fragment>
float dLine = abs(vW.x - frontAt(vW.z));
float line = exp(-dLine * dLine * 22000.0);
gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.357, 0.439, 0.533), line);`);
  };
  const square = new THREE.Mesh(geo, mat);
  square.rotation.x = -Math.PI / 2;
  scene.add(square);

  const sun = new THREE.DirectionalLight(0xf4f6f8, shot ? 1.7 : 1.15);
  sun.position.set(-2.2, 4.5, -6);
  scene.add(sun);
  scene.add(new THREE.HemisphereLight(0xd8dce2, 0x8a8680, 0.45));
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
