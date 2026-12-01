import { mountLesson } from '../../assets/stage.mjs';
import {
  f0FromIndex,
  GLOSS_STANDARD,
  glossUnits,
  glossAngleAdvice,
  pictureGlossReflectance,
  mpiLevel,
  meterAngleForLevel,
} from '../../assets/optics.mjs';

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
const PICTURE_ROUGH = { flat: 0.98, eggshell: 0.78, satin: 0.52, semi: 0.3, gloss: 0.12 };
let sheenId = 'satin';

function boundText(bound) {
  if (!bound) return 'not listed';
  if (bound.above != null) return `above ${bound.above}`;
  if (bound.min != null && bound.max != null) return `${bound.min}–${bound.max}`;
  if (bound.max != null) return `${bound.max} maximum`;
  if (bound.min != null) return `${bound.min} minimum`;
  return 'not listed';
}

const hall = makeScene('[data-scene="use"]', { bg: 0x16130f, room: false, camZ: 3.2, camY: 1.2, fov: 36 });
const wallMat = new THREE.MeshStandardMaterial({
  color: 0xd2c7b6,
  roughness: PICTURE_ROUGH.satin,
  metalness: 0,
});
const wall = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.15, 3.2), wallMat);
wall.position.set(0, 1.08, 0);
hall.add(wall);
for (let i = 0; i < 7; i += 1) {
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.014, 3.05), wallMat);
  ridge.position.set(0.04, 0.32 + i * 0.26, 0);
  hall.add(ridge);
}
const dent = new THREE.Mesh(new THREE.SphereGeometry(0.12, 28, 18), wallMat);
dent.scale.set(0.42, 1, 1.15);
dent.position.set(0.02, 1.02, -0.35);
hall.add(dent);
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(4.2, 4.4),
  new THREE.MeshStandardMaterial({ color: 0x2a241c, roughness: 0.92, metalness: 0 }),
);
floor.rotation.x = -Math.PI / 2;
hall.add(floor);
const ceiling = new THREE.Mesh(
  new THREE.PlaneGeometry(3.2, 3.6),
  new THREE.MeshStandardMaterial({ color: 0x1c1916, roughness: 0.9, metalness: 0 }),
);
ceiling.rotation.x = Math.PI / 2;
ceiling.position.set(0.4, 2.22, 0);
hall.add(ceiling);
const baseboard = new THREE.Mesh(
  new THREE.BoxGeometry(0.05, 0.1, 3.5),
  new THREE.MeshStandardMaterial({ color: 0x3d362e, roughness: 0.75, metalness: 0 }),
);
baseboard.position.set(0.06, 0.05, 0);
hall.add(baseboard);
const spot = new THREE.SpotLight(0xfff3e2, 22, 9, 0.38, 0.22, 1.15);
spot.position.set(0.7, 1.85, -1.55);
const spotTarget = new THREE.Object3D();
spotTarget.position.set(0.05, 1.0, 0.7);
hall.add(spot, spotTarget);
spot.target = spotTarget;
const lamp = new THREE.Mesh(
  new THREE.BoxGeometry(0.18, 0.05, 0.42),
  new THREE.MeshBasicMaterial({ color: 0xffe7c2 }),
);
lamp.position.copy(spot.position);
hall.add(lamp);
hall.add(new THREE.AmbientLight(0x2a241c, 0.16));
hall.userData.camera.position.set(2.05, 1.28, 1.7);
hall.userData.controls.target.set(0.02, 1.02, -0.15);
hall.userData.controls.minDistance = 1.1;
hall.userData.controls.maxDistance = 5;
hall.userData.controls.update();
hall.userData.update = (t) => {
  if (stage.reducedMotion) return;
  const z = -1.15 + 0.28 * Math.sin(t * 0.4);
  spot.position.z = z;
  lamp.position.z = z;
  spotTarget.position.z = z + 1.7;
};

function paintSheen() {
  const level = mpiLevel(sheenId);
  const meter = meterAngleForLevel(level);
  wallMat.roughness = PICTURE_ROUGH[sheenId];
  document.getElementById('use-band').textContent = boundText(level.g60);
  const advice = document.getElementById('use-advice');
  const note = document.getElementById('use-sheen-note');
  if (meter.split) {
    document.getElementById('use-meter').textContent = '60° or 20°';
    advice.textContent = `This band runs from ${level.g60.min} to ${level.g60.max} at 60°. A reading of ${level.g60.min} stays at 60°. Above 70 the next measurement is 20°.`;
    note.textContent = 'MPI does not list a 20° band for this level, so none is shown. The wall only shows that this sheen is smoother than the ones before it.';
  } else if (meter.angle === 85) {
    document.getElementById('use-meter').textContent = '85°';
    advice.textContent = `Every reading in the 60° band ${boundText(level.g60)} is below 10, so the meter moves to 85°.`;
    note.textContent = `At 85°, MPI lists ${boundText(level.g85)}. The wall is the roughest of these five, so the roller marks stay quiet.`;
  } else {
    document.getElementById('use-meter').textContent = '60°';
    advice.textContent = `The 60° band is ${boundText(level.g60)}. That whole band stays at 60°.`;
    note.textContent = level.g85
      ? `MPI also lists ${boundText(level.g85)} at 85°. The angle rule does not send this band there.`
      : 'MPI does not list an 85° band for this level. The page does not invent one.';
  }
  document.getElementById('use-source').textContent = 'Bands: Master Painters Institute, Maintenance Repainting Manual, Interior Guide Specification, revision August 2024, section 2.5. Angle rule: ASTM D523, as restated on this page — below 10 at 60° move to 85°, above 70 move to 20°, and 70 itself stays at 60°. MPI notes that a higher gloss resists stains and shows texture and defects. The wall’s smoothness is only that order.';
  document.querySelectorAll('[data-sheen]').forEach((chip) => {
    chip.setAttribute('aria-pressed', String(chip.dataset.sheen === sheenId));
  });
}

document.querySelectorAll('[data-sheen]').forEach((chip) => {
  chip.addEventListener('click', () => {
    sheenId = chip.dataset.sheen;
    paintSheen();
  });
});
paintSheen();

function onRough() { paint(); }
roughEl.addEventListener('input', onRough);
roughEl.addEventListener('change', onRough);
paint();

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
    return { rough, g60, advice: glossAngleAdvice(g60), f0, sheenId, meter: meterAngleForLevel(mpiLevel(sheenId)) };
  },
};

start();
