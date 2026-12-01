import { mountLesson } from '../../assets/stage.mjs';
import { mountGlowUse } from '../../assets/use-it.mjs';
import { outgoingRadiance, lightsOffRadiance, shineOnlyCheat } from '../../assets/optics.mjs';

const stage = mountLesson({ accent: '#ff5a1f', clear: 0x050505 });
const { THREE, makeScene, makeHeroPost, bindHeroPointer, fitHero, start } = stage;

const EMITTED = 0.8;
const panelGeo = new THREE.PlaneGeometry(1.7, 1.15);

function addLamp(scene) {
  const key = new THREE.PointLight(0xfff6ee, 48, 7, 2);
  key.position.set(-0.55, 0.35, 1.45);
  scene.add(key);
  const fill = new THREE.AmbientLight(0x120e0c, 0.04);
  scene.add(fill);
  scene.userData.meshes.key = key;
  scene.userData.meshes.fill = fill;
  return key;
}

function makePlate(cheat) {
  const mat = new THREE.MeshStandardMaterial({
    color: 0xe7e1d6,
    metalness: 1,
    roughness: 0.12,
    envMapIntensity: 0,
  });
  if (cheat) mat.emissive.setRGB(EMITTED, EMITTED * 0.92, EMITTED * 0.75, THREE.LinearSRGBColorSpace);
  return mat;
}

function makePanel() {
  const mat = new THREE.MeshStandardMaterial({
    color: 0x000000,
    roughness: 1,
    metalness: 0,
    emissive: 0xfff1e4,
    emissiveIntensity: 2.4,
    envMapIntensity: 0,
  });
  mat.color.setRGB(0.02, 0.016, 0.014, THREE.LinearSRGBColorSpace);
  return mat;
}

function addPanel(scene, mat) {
  const mesh = new THREE.Mesh(panelGeo, mat);
  scene.add(mesh);
  addLamp(scene);
  scene.userData.meshes.board = mesh;
  scene.userData.meshes.mat = mat;
  return mat;
}

const heroPost = makeHeroPost('#ff5a1f');
const hero = makeScene('[data-scene="hero"]', { background: null, room: false, camZ: 3.4 });
hero.background = null;
{
  const plate = new THREE.Mesh(panelGeo, makePlate(false));
  const panel = new THREE.Mesh(panelGeo, makePanel());
  plate.position.x = -0.95;
  panel.position.x = 0.95;
  plate.scale.setScalar(0.72);
  panel.scale.setScalar(0.72);
  hero.add(plate, panel);
  addLamp(hero);
  hero.userData.meshes.key.intensity = 36;
  heroPost.hold = true;
  heroPost.lens.x = 0.58;
  heroPost.lens.y = 0.52;
  heroPost.target.x = 0.58;
  heroPost.target.y = 0.52;
  hero.userData.heroPost = heroPost;
  hero.userData.controls.enabled = false;
  hero.userData.update = (t) => {
    fitHero(hero, 1.55);
    const sway = stage.reducedMotion ? 0 : 0.08 * Math.sin(t * 0.5);
    hero.userData.meshes.key.position.set(-1.25 + sway, 0.55, 1.15);
  };
  bindHeroPointer(hero.userData.element, heroPost);
}

const plateScene = makeScene('[data-scene="plate"]', { bg: 0x100e0c, room: false, camZ: 2.8 });
const plateMat = addPanel(plateScene, makePlate(false));
const panelScene = makeScene('[data-scene="panel"]', { bg: 0x100e0c, room: false, camZ: 2.8 });
const panelMat = addPanel(panelScene, makePanel());
plateScene.userData.controls.enabled = false;
panelScene.userData.controls.enabled = false;

const lightsEl = document.getElementById('lights');
const angleEl = document.getElementById('angle');
const lightsOut = document.getElementById('lights-out');
const angleOut = document.getElementById('angle-out');
const refOut = document.getElementById('ref-out');
const emOut = document.getElementById('em-out');
const plateOut = document.getElementById('plate-out');
const panelOutEl = document.getElementById('panel-out');
const flag = document.getElementById('flag');
const note = document.getElementById('glow-note');
const cheatBtn = document.getElementById('cheat');
let cheat = false;

function reflectedAmount(lights) {
  return lights * 0.8;
}

function paint() {
  const lights = Number(lightsEl.value);
  const angle = Number(angleEl.value);
  const plateEmitted = cheat ? EMITTED : 0;
  const reflected = reflectedAmount(lights);
  const plateTotal = outgoingRadiance(plateEmitted, reflected);
  const panelReflected = lights * 0.05;
  const panelTotal = outgoingRadiance(EMITTED, panelReflected);
  lightsOut.textContent = lights.toFixed(2);
  angleOut.textContent = `${angle}°`;
  refOut.textContent = reflected.toFixed(2);
  emOut.textContent = plateEmitted.toFixed(2);
  plateOut.textContent = plateTotal.toFixed(2);
  panelOutEl.textContent = panelTotal.toFixed(2);
  const failed = shineOnlyCheat(plateEmitted, cheat);
  flag.classList.toggle('bad', failed);
  flag.textContent = failed ? 'Fails the lights-off check' : 'The plate is only shine';
  note.textContent = lights < 0.02
    ? `Lights are off. The honest plate is ${lightsOffRadiance(0).toFixed(2)}. The panel is still ${lightsOffRadiance(EMITTED).toFixed(2)}.`
    : 'The panel’s emitted term stays 0.80 when the key light moves. Only the reflected part follows the lamp.';

  const rad = (angle * Math.PI) / 180;
  for (const scene of [plateScene, panelScene]) {
    scene.userData.meshes.key.intensity = 48 * lights;
    scene.userData.meshes.fill.intensity = 0.04 * lights;
    scene.userData.meshes.key.position.set(Math.sin(rad) * 0.9, 0.25, 1.35);
    scene.background = new THREE.Color().setRGB(0.06 * lights, 0.05 * lights, 0.045 * lights);
  }
  if (cheat) plateMat.emissive.setRGB(EMITTED, EMITTED * 0.92, EMITTED * 0.75, THREE.LinearSRGBColorSpace);
  else plateMat.emissive.setRGB(0, 0, 0);
  cheatBtn.setAttribute('aria-pressed', String(cheat));
}

function bind(el) {
  el.addEventListener('input', paint);
  el.addEventListener('change', paint);
}
bind(lightsEl);
bind(angleEl);
cheatBtn.addEventListener('click', () => {
  cheat = !cheat;
  paint();
});
paint();

window.__HSW = {
  renderer: stage.renderer,
  canvas: stage.canvas,
  scenes: stage.scenes,
  heroPost,
  get frameCount() { return stage.frameCount; },
  get reducedMotion() { return stage.reducedMotion; },
  webglContexts: () => document.querySelectorAll('canvas').length,
  optics: { outgoingRadiance, lightsOffRadiance, shineOnlyCheat },
  get state() {
    const lights = Number(lightsEl.value);
    const plateEmitted = cheat ? EMITTED : 0;
    return {
      lights,
      cheat,
      plate: outgoingRadiance(plateEmitted, reflectedAmount(lights)),
      panelEmitted: EMITTED,
      cheatFails: shineOnlyCheat(plateEmitted, true),
    };
  },
};

mountGlowUse(makeScene('[data-scene="use"]', { bg: 0x100e0c, camZ: 2.8, fov: 36 }), {
  envMap: stage.envMap,
  getReduced: () => stage.reducedMotion,
});

start();
