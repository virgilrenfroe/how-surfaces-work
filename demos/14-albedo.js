import { mountLesson } from '../assets/stage.mjs';
import {
  ALBEDO_GUIDANCE,
  WARREN_LATE_WINTER_ALBEDO,
  hemisphericalReflectanceLambert,
} from '../assets/optics-core.mjs';

const stage = mountLesson({ accent: '#5b7088', clear: 0x050505 });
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

const heroPost = makeHeroPost('#5b7088');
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

const GROUNDS = {
  freshSnow: { label: 'Fresh snow', value: ALBEDO_GUIDANCE.freshSnow, tint: 0xf7f8f6 },
  dryAsphalt: { label: 'Dry asphalt', range: ALBEDO_GUIDANCE.dryAsphalt, tint: 0xd7cfc4 },
  grass: { label: 'Grass', range: ALBEDO_GUIDANCE.grass, tint: 0xb7d27a },
  concrete: { label: 'Concrete', range: ALBEDO_GUIDANCE.concrete, tint: 0xe4e1da },
};
let groundId = 'freshSnow';

function fractionText(spec) {
  if (spec.range) return `${spec.range[0].toFixed(2)}–${spec.range[1].toFixed(2)}`;
  return spec.value.toFixed(2);
}

function pictureRho(spec) {
  return spec.range ? spec.range[0] : spec.value;
}

function shade(tintHex, rho) {
  const tint = new THREE.Color(tintHex);
  const peak = Math.max(tint.r, tint.g, tint.b);
  return new THREE.Color().setRGB((tint.r / peak) * rho, (tint.g / peak) * rho, (tint.b / peak) * rho, THREE.LinearSRGBColorSpace);
}

if (document.querySelector('[data-scene="use"]')) {
const site = makeScene('[data-scene="use"]', { bg: 0x14110e, room: false, camZ: 3.4, camY: 1.2, fov: 36 });
const groundMat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
const ground = new THREE.Mesh(new THREE.CircleGeometry(3.4, 48), groundMat);
ground.rotation.x = -Math.PI / 2;
site.add(ground);
const pole = new THREE.Mesh(
  new THREE.CylinderGeometry(0.04, 0.05, 0.62, 10),
  new THREE.MeshStandardMaterial({ color: 0x8d9194, roughness: 0.55, metalness: 0.35 }),
);
pole.position.y = 0.31;
site.add(pole);
const panel = new THREE.Group();
panel.position.y = 0.98;
panel.rotation.x = 0.32;
panel.rotation.y = 1.15;
const frameMat = new THREE.MeshStandardMaterial({ color: 0xb7bcc2, roughness: 0.38, metalness: 0.55 });
const cellMat = new THREE.MeshStandardMaterial({ color: 0x10283f, roughness: 0.42, metalness: 0.08 });
const backMat = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.92, metalness: 0, emissive: 0xffffff, emissiveIntensity: 0.35 });
const back = new THREE.Mesh(new THREE.PlaneGeometry(1.28, 0.74), backMat);
back.position.z = -0.03;
back.rotation.y = Math.PI;
const front = new THREE.Mesh(
  new THREE.PlaneGeometry(1.28, 0.74),
  new THREE.MeshStandardMaterial({ color: 0x16324c, roughness: 0.5, metalness: 0.05 }),
);
front.position.z = 0.03;
panel.add(front, back);
for (let i = 0; i < 3; i += 1) {
  const rib = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 0.035, 0.02),
    new THREE.MeshStandardMaterial({ color: 0x2c3136, roughness: 0.6, metalness: 0.2 }),
  );
  rib.position.set(0, -0.22 + i * 0.22, -0.045);
  panel.add(rib);
}
function frameBar(width, height, depth, x, y, z) {
  const bar = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), frameMat);
  bar.position.set(x, y, z);
  panel.add(bar);
}
frameBar(1.46, 0.055, 0.08, 0, 0.4, 0);
frameBar(1.46, 0.055, 0.08, 0, -0.4, 0);
frameBar(0.055, 0.86, 0.08, 0.7, 0, 0);
frameBar(0.055, 0.86, 0.08, -0.7, 0, 0);
for (let row = 0; row < 3; row += 1) {
  for (let col = 0; col < 4; col += 1) {
    const cell = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.012), cellMat);
    cell.position.set(-0.42 + col * 0.28, -0.2 + row * 0.2, 0.04);
    panel.add(cell);
  }
}
site.add(panel);
const sun = new THREE.DirectionalLight(0xfff6ee, 2.2);
sun.position.set(-0.4, 3.2, 2.4);
site.add(sun);
site.add(new THREE.HemisphereLight(0xfff4ea, 0x1a1814, 0.4));
site.userData.camera.position.set(-2.05, 1.02, 0.62);
site.userData.controls.target.set(0, 0.78, 0);
site.userData.controls.minDistance = 1.4;
site.userData.controls.maxDistance = 6;
site.userData.controls.update();
site.userData.update = (t) => {
  if (stage.reducedMotion) return;
  panel.rotation.y = 1.15 + 0.1 * Math.sin(t * 0.35);
};

function paintGround() {
  const spec = GROUNDS[groundId];
  const rho = pictureRho(spec);
  const color = shade(spec.tint, rho);
  groundMat.color.copy(color);
  backMat.color.copy(color);
  backMat.emissive.copy(color);
  backMat.emissiveIntensity = 0.2 + rho * 0.35;
  document.getElementById('use-fraction').textContent = fractionText(spec);
  document.getElementById('use-picture').textContent = spec.range ? `${rho.toFixed(2)} low end` : rho.toFixed(2);
  document.getElementById('use-ground-note').textContent = spec.range
    ? `${spec.label} is ${fractionText(spec)}. The picture uses ${rho.toFixed(2)}, the low end, so the range is not collapsed to a midpoint.`
    : `${spec.label} guidance is ${spec.value.toFixed(2)}. It is a single guidance value, not a range.`;
  document.getElementById('use-source').textContent = 'Fractions: Sandia National Laboratories, PV Performance Modeling Collaborative, “Albedo,” quoting PVsyst guidance. Fresh snow 0.82. Dry asphalt 0.09–0.15. Grass 0.15–0.25. Concrete 0.25–0.35. These estimate sunlight a panel can borrow from the ground. No view factor is multiplied in, because this page does not have one. The tint only tells the grounds apart. Brightness follows the fraction.';
  document.querySelectorAll('[data-ground]').forEach((chip) => {
    chip.setAttribute('aria-pressed', String(chip.dataset.ground === groundId));
  });
}

document.querySelectorAll('[data-ground]').forEach((chip) => {
  chip.addEventListener('click', () => {
    groundId = chip.dataset.ground;
    paintGround();
  });
});
paintGround();
}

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
      groundId,
      fraction: fractionText(GROUNDS[groundId]),
      picture: pictureRho(GROUNDS[groundId]),
    };
  },
};

start();
