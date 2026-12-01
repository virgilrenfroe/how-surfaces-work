import { mountLesson } from '../../assets/stage.mjs';
import { mountTraceUse } from '../../assets/use-it.mjs';
import {
  arithmeticalMeanDeviation,
  rootMeanSquareDeviation,
  subtractMeanLine,
  bennettPorteusSmallTIS,
  bennettPorteusTIS,
} from '../../assets/optics.mjs';

const stage = mountLesson({ accent: '#ff5a1f', clear: 0x050505 });
const { THREE, makeScene, makeHeroPost, bindHeroPointer, fitHero, start } = stage;

const TRACES = {
  square: { label: 'Square trace. At scale 1, Ra and Rq are both 1.', z: [1, -1, 1, -1, 1, -1, 1, -1] },
  step: { label: 'Stepped trace. At scale 1, Ra is 1 and Rq is √2.', z: [2, 0, -2, 0, 2, 0, -2, 0] },
  offset: { label: 'The same square trace, shifted up by 5. The mean line removes the shift.', z: [6, 4, 6, 4, 6, 4, 6, 4] },
};

function rmsSlope(heights) {
  const z = subtractMeanLine(heights);
  let sum = 0;
  for (let i = 1; i < z.length; i += 1) {
    const d = z[i] - z[i - 1];
    sum += d * d;
  }
  return Math.sqrt(sum / (z.length - 1));
}

function wave(cycles, count = 64) {
  const z = [];
  for (let i = 0; i < count; i += 1) {
    z.push(Math.sin((i / count) * cycles * Math.PI * 2));
  }
  const ra = arithmeticalMeanDeviation(z);
  return z.map((value) => value / ra);
}

const gentleTrace = wave(2);
const steepTrace = wave(8);

function metal(roughness) {
  return new THREE.MeshStandardMaterial({
    color: 0xb9b3aa,
    metalness: 1,
    roughness,
    envMapIntensity: 0.2,
  });
}

function addFace(scene, roughness) {
  const mat = metal(roughness);
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.78, 64, 48), mat);
  scene.add(mesh);
  const key = new THREE.DirectionalLight(0xfff3e6, 5.5);
  key.position.set(2.2, 3, 2.4);
  scene.add(key);
  scene.add(new THREE.AmbientLight(0x221c16, 0.3));
  scene.userData.meshes.ball = mesh;
  scene.userData.meshes.mat = mat;
  return mat;
}

const heroPost = makeHeroPost('#ff5a1f');
const hero = makeScene('[data-scene="hero"]', { background: null, room: false, camZ: 4.4, fov: 38 });
hero.background = null;
{
  const left = new THREE.Mesh(new THREE.SphereGeometry(0.62, 48, 36), metal(0.18));
  const right = new THREE.Mesh(new THREE.SphereGeometry(0.62, 48, 36), metal(0.55));
  left.position.x = -0.78;
  right.position.x = 0.78;
  hero.add(left, right);
  const key = new THREE.DirectionalLight(0xfff3e6, 5);
  key.position.set(1.6, 2.6, 2.4);
  hero.add(key);
  hero.userData.heroPost = heroPost;
  hero.userData.controls.enabled = false;
  hero.userData.update = (t, dt) => {
    fitHero(hero, 1.55);
    if (!stage.reducedMotion) {
      left.rotation.y += dt * 0.2;
      right.rotation.y += dt * 0.2;
    }
  };
  bindHeroPointer(hero.userData.element, heroPost);
}

const gentleSlope = rmsSlope(gentleTrace);
const steepSlope = rmsSlope(steepTrace);
const gentleRough = Math.min(0.85, 0.12 + gentleSlope / (steepSlope * 4));
const steepRough = Math.min(0.85, 0.12 + steepSlope / (steepSlope * 4));
const gentleScene = makeScene('[data-scene="gentle"]', { bg: 0x14110e, room: false, camZ: 3.15 });
const steepScene = makeScene('[data-scene="steep"]', { bg: 0x14110e, room: false, camZ: 3.15 });
addFace(gentleScene, gentleRough);
addFace(steepScene, steepRough);

const scaleEl = document.getElementById('scale');
const scaleOut = document.getElementById('scale-out');
const raOut = document.getElementById('ra-out');
const rqOut = document.getElementById('rq-out');
const note = document.getElementById('trace-note');
const line = document.getElementById('trace-line');
const chips = [...document.querySelectorAll('[data-trace]')];
let traceId = 'square';

function scaledTrace() {
  const scale = Number(scaleEl.value);
  return TRACES[traceId].z.map((value) => value * scale);
}

function paintProfile(z) {
  const meanFree = subtractMeanLine(z);
  const peak = Math.max(...meanFree.map((value) => Math.abs(value)), 0.001);
  const pts = meanFree.map((value, index) => {
    const x = 40 + (index / (meanFree.length - 1)) * 560;
    const y = 150 - (value / peak) * 100;
    return `${x},${y}`;
  });
  line.setAttribute('points', pts.join(' '));
}

function paint() {
  const scale = Number(scaleEl.value);
  const z = scaledTrace();
  const ra = arithmeticalMeanDeviation(z);
  const rq = rootMeanSquareDeviation(z);
  scaleOut.textContent = scale.toFixed(1);
  raOut.textContent = ra.toFixed(2);
  rqOut.textContent = rq.toFixed(2);
  note.textContent = TRACES[traceId].label;
  paintProfile(z);
  chips.forEach((chip) => chip.setAttribute('aria-pressed', String(chip.dataset.trace === traceId)));
}

chips.forEach((chip) => {
  chip.addEventListener('click', () => {
    traceId = chip.dataset.trace;
    paint();
  });
});
function onScale() { paint(); }
scaleEl.addEventListener('input', onScale);
scaleEl.addEventListener('change', onScale);

document.getElementById('small-tis').textContent = bennettPorteusSmallTIS(0.01).toFixed(4);
document.getElementById('exp-tis').textContent = bennettPorteusTIS(0.01).toFixed(4);
document.getElementById('slope-read').textContent =
  `Both drawn waves are scaled to Ra = ${arithmeticalMeanDeviation(gentleTrace).toFixed(2)}. `
  + `The gentler wave has RMS slope ${gentleSlope.toFixed(2)}. The steeper wave has RMS slope ${steepSlope.toFixed(2)}. `
  + `The highlights follow those slopes in this picture only.`;

paint();

window.__HSW = {
  renderer: stage.renderer,
  canvas: stage.canvas,
  scenes: stage.scenes,
  heroPost,
  get frameCount() { return stage.frameCount; },
  get reducedMotion() { return stage.reducedMotion; },
  webglContexts: () => document.querySelectorAll('canvas').length,
  optics: { arithmeticalMeanDeviation, rootMeanSquareDeviation, bennettPorteusSmallTIS, bennettPorteusTIS },
  get state() {
    const z = scaledTrace();
    return {
      traceId,
      ra: arithmeticalMeanDeviation(z),
      rq: rootMeanSquareDeviation(z),
      smallTis: bennettPorteusSmallTIS(0.01),
    };
  },
};

mountTraceUse(makeScene('[data-scene="use"]', { bg: 0x14110e, camZ: 2.5, fov: 36 }), {
  envMap: stage.envMap,
});

start();
