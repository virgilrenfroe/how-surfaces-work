import { mountLesson } from '../lib/stage.mjs';
import {
  ALBEDO_GUIDANCE,
  WARREN_LATE_WINTER_ALBEDO,
  hemisphericalReflectanceLambert,
} from '../lib/optics.mjs';

const stage = mountLesson({ accent: '#ff5a1f', clear: 0x050505 });
const { THREE, makeScene, makeHeroPost, bindHeroPointer, fitHero, start } = stage;

const MATERIALS = {
  freshSnow: { label: 'Fresh snow', value: ALBEDO_GUIDANCE.freshSnow, note: 'Fresh snow guidance is 0.82. It is a single guidance value, not a range and not a coupon.' },
  wetSnow: { label: 'Wet snow', range: ALBEDO_GUIDANCE.wetSnow, note: 'Wet snow is the guidance range 0.55–0.75. The slider is a point inside that range, not a measurement.' },
  dryAsphalt: { label: 'Dry asphalt', range: ALBEDO_GUIDANCE.dryAsphalt, note: 'Dry asphalt is the guidance range 0.09–0.15. This is not a measured value of 0.12.' },
  concrete: { label: 'Concrete', range: ALBEDO_GUIDANCE.concrete, note: 'Concrete is the guidance range 0.25–0.35. The slider stays inside it.' },
  grass: { label: 'Grass', range: ALBEDO_GUIDANCE.grass, note: 'Grass is the guidance range 0.15–0.25. Fresh grass is a separate listed value, 0.26.' },
  freshGrass: { label: 'Fresh grass', value: ALBEDO_GUIDANCE.freshGrass, note: 'Fresh grass is listed as 0.26, beside the grass range 0.15–0.25.' },
};

const swatchGeo = new THREE.SphereGeometry(0.72, 48, 36);

function lambertMaterial(rho) {
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, envMapIntensity: 0.15 });
  mat.color.setRGB(rho, rho, rho, THREE.LinearSRGBColorSpace);
  return mat;
}

function addSwatch(scene, rho) {
  const mat = lambertMaterial(rho);
  const mesh = new THREE.Mesh(swatchGeo, mat);
  scene.add(mesh);
  const key = new THREE.DirectionalLight(0xfff6ee, 3.4);
  key.position.set(1.6, 2.8, 2.2);
  scene.add(key);
  scene.add(new THREE.AmbientLight(0xfff4ea, 0.55));
  scene.userData.meshes.ball = mesh;
  scene.userData.meshes.mat = mat;
  return mat;
}

const heroPost = makeHeroPost('#ff5a1f');
const hero = makeScene('[data-scene="hero"]', { background: null, room: false, camZ: 4.2, fov: 38 });
hero.background = null;
{
  const snow = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.7, 1.15), lambertMaterial(0.82));
  const asphalt = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.7, 1.15), lambertMaterial(0.09));
  snow.position.x = -0.78;
  asphalt.position.x = 0.78;
  snow.position.y = -0.15;
  asphalt.position.y = -0.15;
  hero.add(snow, asphalt);
  const key = new THREE.DirectionalLight(0xfff6ee, 3.2);
  key.position.set(0.4, 3.2, 2.4);
  hero.add(key);
  hero.add(new THREE.AmbientLight(0xfff4ea, 0.45));
  hero.userData.heroPost = heroPost;
  hero.userData.controls.enabled = false;
  hero.userData.update = () => fitHero(hero, 1.7);
  bindHeroPointer(hero.userData.element, heroPost);
}

const swatchScene = makeScene('[data-scene="swatch"]', { bg: 0x14110e, room: false, camZ: 3.1 });
const swatchMat = addSwatch(swatchScene, 0.82);
const snowScene = makeScene('[data-scene="snow"]', { bg: 0x14110e, room: false, camZ: 3.1 });
addSwatch(snowScene, ALBEDO_GUIDANCE.freshSnow);
const iceScene = makeScene('[data-scene="ice"]', { bg: 0x14110e, room: true, camZ: 3.15 });
{
  const ice = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 0.85, 0.7),
    new THREE.MeshPhysicalMaterial({
      color: 0xc5d5dd,
      metalness: 0,
      roughness: 0.04,
      transmission: 1,
      thickness: 0.8,
      ior: 1.31,
      transparent: true,
      envMapIntensity: 1,
    })
  );
  iceScene.add(ice);
  const key = new THREE.DirectionalLight(0xfff6ee, 2.4);
  key.position.set(1.8, 2.4, 2);
  iceScene.add(key);
  iceScene.userData.meshes.ice = ice;
  iceScene.userData.update = (t, dt) => {
    if (!stage.reducedMotion) ice.rotation.y += dt * 0.15;
  };
}

const rhoEl = document.getElementById('rho');
const rhoOut = document.getElementById('rho-out');
const rhoStat = document.getElementById('rho-stat');
const hemiEl = document.getElementById('hemi');
const note = document.getElementById('albedo-note');
const chips = [...document.querySelectorAll('[data-mat]')];
let materialId = 'freshSnow';

function currentRho() {
  return Number(rhoEl.value);
}

function paint() {
  const spec = MATERIALS[materialId];
  const rho = currentRho();
  const hemi = hemisphericalReflectanceLambert(rho);
  rhoOut.textContent = rho.toFixed(2);
  rhoStat.textContent = rho.toFixed(2);
  hemiEl.textContent = Number.isFinite(hemi) ? hemi.toFixed(3) : '—';
  note.textContent = spec.note;
  swatchMat.color.setRGB(rho, rho, rho, THREE.LinearSRGBColorSpace);
  chips.forEach((chip) => chip.setAttribute('aria-pressed', String(chip.dataset.mat === materialId)));
}

chips.forEach((chip) => {
  chip.addEventListener('click', () => {
    materialId = chip.dataset.mat;
    const spec = MATERIALS[materialId];
    if (spec.range) {
      rhoEl.disabled = false;
      rhoEl.min = String(spec.range[0]);
      rhoEl.max = String(spec.range[1]);
      rhoEl.step = '0.01';
      rhoEl.value = String(spec.range[0]);
    } else {
      rhoEl.disabled = true;
      rhoEl.min = String(spec.value);
      rhoEl.max = String(spec.value);
      rhoEl.value = String(spec.value);
    }
    paint();
  });
});
function onRho() { paint(); }
rhoEl.addEventListener('input', onRho);
rhoEl.addEventListener('change', onRho);
rhoEl.disabled = true;
paint();
document.querySelector('.series-nav [aria-current="page"]')?.scrollIntoView({ inline: 'nearest', block: 'nearest' });

window.__HSW = {
  renderer: stage.renderer,
  canvas: stage.canvas,
  scenes: stage.scenes,
  heroPost,
  get frameCount() { return stage.frameCount; },
  get reducedMotion() { return stage.reducedMotion; },
  webglContexts: () => document.querySelectorAll('canvas').length,
  optics: { ALBEDO_GUIDANCE, WARREN_LATE_WINTER_ALBEDO, hemisphericalReflectanceLambert },
  get state() {
    return {
      materialId,
      rho: currentRho(),
      freshSnow: ALBEDO_GUIDANCE.freshSnow,
      asphalt: ALBEDO_GUIDANCE.dryAsphalt,
      warren: WARREN_LATE_WINTER_ALBEDO,
    };
  },
};

start();
