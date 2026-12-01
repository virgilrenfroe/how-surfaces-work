import { mountLesson } from '../../assets/stage.mjs';
import { mountIndexUse } from '../../assets/use-it.mjs';
import {
  f0FromIndex,
  schlick,
  fresnelUnpolarized,
  daimonWaterN,
  peterDiamondN,
  NBK7,
} from '../../assets/optics.mjs';

const stage = mountLesson({ accent: '#ff5a1f', clear: 0x050505 });
const { THREE, makeScene, addFloor, addKeyLight, makeHeroPost, bindHeroPointer, fitHero, start } = stage;

const nWater = daimonWaterN();
const nDiamond = peterDiamondN();
const PRESETS = {
  water: {
    n: nWater,
    note: 'HPLC distilled water at 20.0 °C. Daimon and Masumura’s formula at 589.3 nm gives this index, and F0 follows from it.',
  },
  glass: {
    n: 1.5,
    note: 'Classroom glass. n = 1.5 is the teaching value that gives F0 = 0.04 exactly.',
  },
  crown: {
    n: NBK7.nExact,
    note: 'SCHOTT N-BK7 catalog index n_d = 1.51680 at 587.6 nm. F0 is a little above four percent.',
  },
  diamond: {
    n: nDiamond,
    note: 'Diamond from Peter’s 1923 Sellmeier formula at 587.6 nm, as published on refractiveindex.info. F0 is computed from that index.',
  },
};

function glassMaterial(n, transmission = 0.72) {
  return new THREE.MeshPhysicalMaterial({
    color: 0x12343c,
    metalness: 0,
    roughness: 0.02,
    transmission,
    thickness: 1.15,
    ior: n,
    attenuationColor: new THREE.Color(0x8fd0c8),
    attenuationDistance: 1.6,
    envMapIntensity: 1.15,
    transparent: transmission > 0.2,
  });
}

const sphere = new THREE.SphereGeometry(0.78, 64, 48);

function addGlassBall(scene, n, scale = 1, transmission = 0.72, withFloor = true) {
  const mat = glassMaterial(n, transmission);
  const mesh = new THREE.Mesh(sphere, mat);
  mesh.scale.setScalar(scale);
  scene.add(mesh);
  if (withFloor) addFloor(scene, -1.05, 0x161310);
  addKeyLight(scene);
  scene.userData.meshes.ball = mesh;
  scene.userData.meshes.mat = mat;
  return mat;
}

const heroPost = makeHeroPost('#ff5a1f');
const hero = makeScene('[data-scene="hero"]', { background: null, camZ: 3.2 });
hero.background = null;
{
  const mat = addGlassBall(hero, 1.5, 1.05, 0, false);
  hero.userData.heroPost = heroPost;
  hero.userData.controls.enabled = false;
  sphere.computeBoundingSphere();
  const radius = sphere.boundingSphere.radius * 1.15;
  hero.userData.update = (t, dt) => {
    fitHero(hero, radius);
    const mesh = hero.userData.meshes.ball;
    if (!stage.reducedMotion) {
      mesh.rotation.y += dt * 0.35;
      const swing = 1.5 + 0.45 * (0.5 + 0.5 * Math.sin(t * 0.35));
      mat.ior = swing;
    }
  };
  bindHeroPointer(hero.userData.element, heroPost);
}

const indexScene = makeScene('[data-scene="index"]', { bg: 0x14110e, camZ: 3.35 });
const indexMat = addGlassBall(indexScene, 1.5);
indexScene.userData.update = (t, dt) => {
  if (!stage.reducedMotion) indexScene.userData.meshes.ball.rotation.y += dt * 0.2;
};

function makeStill(name, n) {
  const scene = makeScene(`[data-scene="${name}"]`, { bg: 0x14110e, camZ: 3.15 });
  addGlassBall(scene, n, 1.05);
  scene.userData.controls.enableZoom = false;
  scene.userData.update = (t, dt) => {
    if (!stage.reducedMotion) scene.userData.meshes.ball.rotation.y += dt * 0.15;
  };
  return scene;
}
makeStill('water', nWater);
makeStill('glass', 1.5);
makeStill('diamond', nDiamond);

const nSlider = document.getElementById('n-slider');
const nOut = document.getElementById('n-out');
const f0Out = document.getElementById('f0-out');
const pctOut = document.getElementById('pct-out');
const note = document.getElementById('preset-note');
const chips = [...document.querySelectorAll('[data-preset]')];

function currentN() {
  return Number(nSlider.value);
}

function paintIndex() {
  const n = currentN();
  const f0 = f0FromIndex(n);
  indexMat.ior = n;
  nOut.textContent = n.toFixed(3);
  f0Out.textContent = f0.toFixed(4);
  pctOut.textContent = `${(f0 * 100).toFixed(2)}%`;
  paintCurve();
}

function selectPreset(id) {
  const preset = PRESETS[id];
  nSlider.value = String(preset.n);
  note.textContent = preset.note;
  chips.forEach((chip) => chip.setAttribute('aria-pressed', String(chip.dataset.preset === id)));
  paintIndex();
}

chips.forEach((chip) => {
  chip.addEventListener('click', () => selectPreset(chip.dataset.preset));
});
function onN() {
  chips.forEach((chip) => chip.setAttribute('aria-pressed', 'false'));
  note.textContent = 'Custom index. F0 is still ((n − 1) / (n + 1))². It is not a separate slider.';
  paintIndex();
}
nSlider.addEventListener('input', onN);
nSlider.addEventListener('change', onN);

const fresnelLine = document.getElementById('fresnel-line');
const schlickLine = document.getElementById('schlick-line');
const angleDot = document.getElementById('angle-dot');
const grid = document.getElementById('grid');
const angleEl = document.getElementById('angle');
const angleOut = document.getElementById('angle-out');
const fresnelOut = document.getElementById('fresnel-out');
const schlickOut = document.getElementById('schlick-out');
const driftNote = document.getElementById('drift-note');

function chartPoint(deg, value) {
  const x = 48 + (deg / 90) * 560;
  const y = 230 - value * 190;
  return [x, y];
}

{
  const lines = [];
  for (let t = 0; t <= 4; t += 1) {
    const y = 230 - (t / 4) * 190;
    lines.push(`<line x1="48" y1="${y}" x2="608" y2="${y}" />`);
  }
  for (const deg of [0, 30, 60, 90]) {
    const x = 48 + (deg / 90) * 560;
    lines.push(`<line x1="${x}" y1="40" x2="${x}" y2="230" />`);
  }
  grid.innerHTML = lines.join('');
}

function paintCurve() {
  const n = currentN();
  const f0 = f0FromIndex(n);
  const exact = [];
  const approx = [];
  for (let deg = 0; deg <= 90; deg += 2) {
    const cos = Math.cos((deg * Math.PI) / 180);
    const fe = fresnelUnpolarized(1, n, cos);
    const fs = schlick(f0, cos);
    exact.push(chartPoint(deg, fe).join(','));
    approx.push(chartPoint(deg, fs).join(','));
  }
  fresnelLine.setAttribute('points', exact.join(' '));
  schlickLine.setAttribute('points', approx.join(' '));

  const deg = Number(angleEl.value);
  const cos = Math.cos((deg * Math.PI) / 180);
  const fe = fresnelUnpolarized(1, n, cos);
  const fs = schlick(f0, cos);
  const [x, y] = chartPoint(deg, fe);
  angleDot.setAttribute('cx', x);
  angleDot.setAttribute('cy', y);
  angleOut.textContent = `${deg}°`;
  fresnelOut.textContent = fe.toFixed(4);
  schlickOut.textContent = fs.toFixed(4);
  const gap = Math.abs(fe - fs);
  if (deg === 0) driftNote.textContent = 'At 0° both curves return F0.';
  else if (deg === 90) driftNote.textContent = 'At 90° both curves return 1.';
  else driftNote.textContent = `At ${deg}° the two curves differ by ${gap.toFixed(4)}.`;
}
function onAngle() { paintCurve(); }
angleEl.addEventListener('input', onAngle);
angleEl.addEventListener('change', onAngle);

const trio = document.getElementById('trio-read');
trio.textContent = `Water F0 = ${f0FromIndex(nWater).toFixed(4)}. Glass F0 = ${f0FromIndex(1.5).toFixed(4)}. Diamond F0 = ${f0FromIndex(nDiamond).toFixed(4)}.`;

selectPreset('glass');

window.__HSW = {
  renderer: stage.renderer,
  canvas: stage.canvas,
  scenes: stage.scenes,
  heroPost,
  get frameCount() { return stage.frameCount; },
  get reducedMotion() { return stage.reducedMotion; },
  webglContexts: () => document.querySelectorAll('canvas').length,
  optics: { f0FromIndex, schlick, fresnelUnpolarized, nWater, nDiamond },
};

mountIndexUse(makeScene('[data-scene="use"]', { bg: 0x14110e, camZ: 2.8, fov: 36 }), {
  envMap: stage.envMap,
});

start();
