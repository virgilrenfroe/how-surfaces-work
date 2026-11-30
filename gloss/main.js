import { mountLesson } from '../lib/stage.mjs';
import {
  f0FromIndex,
  GLOSS_STANDARD,
  glossUnits,
  glossAngleAdvice,
  pictureGlossReflectance,
} from '../lib/optics.mjs';

const stage = mountLesson({ accent: '#ff5a1f', clear: 0x050505 });
const { THREE, makeScene, makeHeroPost, bindHeroPointer, fitHero, start } = stage;

const panelGeo = new THREE.BoxGeometry(1.8, 1.15, 0.08);

function panelMaterial(roughness) {
  return new THREE.MeshStandardMaterial({
    color: 0x14181c,
    metalness: 0,
    roughness,
    envMapIntensity: 0.15,
  });
}

function addPanel(scene, roughness) {
  const mat = panelMaterial(roughness);
  const mesh = new THREE.Mesh(panelGeo, mat);
  scene.add(mesh);
  const key = new THREE.DirectionalLight(0xfff4e8, 5);
  key.position.set(2.2, 2.4, 2.6);
  scene.add(key);
  scene.add(new THREE.AmbientLight(0x241c16, 0.35));
  scene.userData.meshes.panel = mesh;
  scene.userData.meshes.mat = mat;
  return mat;
}

const heroPost = makeHeroPost('#ff5a1f');
const hero = makeScene('[data-scene="hero"]', { background: null, room: false, camZ: 3.2 });
hero.background = null;
{
  const mat = addPanel(hero, 0.18);
  hero.userData.heroPost = heroPost;
  hero.userData.controls.enabled = false;
  hero.userData.update = (t, dt) => {
    fitHero(hero, 1.15);
    if (!stage.reducedMotion) {
      hero.userData.meshes.panel.rotation.y = 0.35 * Math.sin(t * 0.45);
      mat.roughness = 0.08 + 0.35 * (0.5 + 0.5 * Math.sin(t * 0.5));
    }
  };
  bindHeroPointer(hero.userData.element, heroPost);
}

const panelScene = makeScene('[data-scene="panel"]', { bg: 0x14110e, room: false, camZ: 3.05 });
const panelMat = addPanel(panelScene, 0);
panelScene.userData.update = (t, dt) => {
  if (!stage.reducedMotion) panelScene.userData.meshes.panel.rotation.y = 0.18 * Math.sin(t * 0.35);
};

const roughEl = document.getElementById('rough');
const roughOut = document.getElementById('rough-out');
const gu20 = document.getElementById('gu20');
const gu60 = document.getElementById('gu60');
const gu85 = document.getElementById('gu85');
const f0El = document.getElementById('f0');
const advice = document.getElementById('advice');
const note = document.getElementById('gloss-note');
const standardBtn = document.getElementById('standard');
const chips = [...document.querySelectorAll('[data-rough]')];

const f0 = f0FromIndex(GLOSS_STANDARD.n);
f0El.textContent = `${(f0 * 100).toFixed(3)}%`;

function paint() {
  const rough = Number(roughEl.value);
  const r20 = pictureGlossReflectance(20, rough);
  const r60 = pictureGlossReflectance(60, rough);
  const r85 = pictureGlossReflectance(85, rough);
  const g20 = glossUnits(r20, 20);
  const g60 = glossUnits(r60, 60);
  const g85 = glossUnits(r85, 85);
  const next = glossAngleAdvice(g60);
  roughOut.textContent = rough.toFixed(2);
  gu20.textContent = g20.toFixed(1);
  gu60.textContent = g60.toFixed(1);
  gu85.textContent = g85.toFixed(1);
  panelMat.roughness = rough;
  const sentences = {
    20: `The 60° reading is ${g60.toFixed(0)} gloss units, higher than 70, so the next measurement is 20°.`,
    60: `The 60° reading is ${g60.toFixed(0)} gloss units. Stay at 60°.`,
    85: `The 60° reading is ${g60.toFixed(0)} gloss units, lower than 10, so the next measurement is 85°.`,
  };
  advice.textContent = sentences[next];
  note.textContent = rough === 0
    ? 'Black-glass standard. 60° reads 100 gloss units because 10.006% reflectance is defined as 100, not because F0 × 100 is 100.'
    : 'This finish spread is the picture. Gloss units still divide by the published standard reflectance.';
  standardBtn.setAttribute('aria-pressed', String(rough === 0));
  chips.forEach((chip) => chip.setAttribute('aria-pressed', String(Number(chip.dataset.rough) === rough)));
}

standardBtn.addEventListener('click', () => {
  roughEl.value = '0';
  paint();
});
chips.forEach((chip) => {
  chip.addEventListener('click', () => {
    roughEl.value = chip.dataset.rough;
    paint();
  });
});
function onRough() { paint(); }
roughEl.addEventListener('input', onRough);
roughEl.addEventListener('change', onRough);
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
  optics: { glossUnits, glossAngleAdvice, pictureGlossReflectance, f0FromIndex, GLOSS_STANDARD },
  get state() {
    const rough = Number(roughEl.value);
    const g60 = glossUnits(pictureGlossReflectance(60, rough), 60);
    return { rough, g60, advice: glossAngleAdvice(g60), f0 };
  },
};

start();
