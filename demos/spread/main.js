import { mountLesson } from '../../assets/stage.mjs';
import { mountSpreadUse } from '../../assets/use-it.mjs';
import { ggxD, ggxDNormal, alphaFromRoughness } from '../../assets/optics.mjs';

const stage = mountLesson({ accent: '#ff5a1f', clear: 0x050505 });
const { THREE, makeScene, addFloor, makeHeroPost, bindHeroPointer, fitHero, start } = stage;

const sphere = new THREE.SphereGeometry(0.78, 96, 64);

function hardLight(scene) {
  const key = new THREE.DirectionalLight(0xfff4e8, 6.5);
  key.position.set(2.6, 3.4, 2.2);
  scene.add(key);
  scene.add(new THREE.AmbientLight(0x2a2118, 0.35));
  return key;
}

function plastic(roughness) {
  return new THREE.MeshStandardMaterial({
    color: 0xd7c3a4,
    metalness: 0,
    roughness,
    envMapIntensity: 0,
  });
}

function addBall(scene, roughness, withFloor = true) {
  const mat = plastic(roughness);
  const mesh = new THREE.Mesh(sphere, mat);
  scene.add(mesh);
  if (withFloor) addFloor(scene, -1.02, 0x161310);
  hardLight(scene);
  scene.userData.meshes.ball = mesh;
  scene.userData.meshes.mat = mat;
  return mat;
}

const heroPost = makeHeroPost('#ff5a1f');
const hero = makeScene('[data-scene="hero"]', { background: null, room: false, camZ: 3.2 });
hero.background = null;
{
  const mat = addBall(hero, 0.35, false);
  hero.userData.heroPost = heroPost;
  hero.userData.controls.enabled = false;
  sphere.computeBoundingSphere();
  const radius = sphere.boundingSphere.radius * 1.12;
  hero.userData.update = (t, dt) => {
    fitHero(hero, radius);
    if (!stage.reducedMotion) {
      hero.userData.meshes.ball.rotation.y += dt * 0.35;
      const rough = 0.22 + 0.45 * (0.5 + 0.5 * Math.sin(t * 0.45));
      mat.roughness = rough;
    }
  };
  bindHeroPointer(hero.userData.element, heroPost);
}

const spread = makeScene('[data-scene="spread"]', { bg: 0x14110e, room: false, camZ: 3.3 });
const spreadMat = addBall(spread, 0.5);
spread.userData.update = (t, dt) => {
  if (!stage.reducedMotion) spread.userData.meshes.ball.rotation.y += dt * 0.18;
};

function still(name, alpha) {
  const scene = makeScene(`[data-scene="${name}"]`, { bg: 0x14110e, room: false, camZ: 3.15 });
  addBall(scene, Math.sqrt(alpha));
  scene.userData.controls.enableZoom = false;
  scene.userData.update = (t, dt) => {
    if (!stage.reducedMotion) scene.userData.meshes.ball.rotation.y += dt * 0.12;
  };
}
still('tight', 0.05);
still('wide', 0.4);

const roughEl = document.getElementById('rough');
const roughOut = document.getElementById('rough-out');
const alphaOut = document.getElementById('alpha-out');
const dOut = document.getElementById('d-out');
const remapBtn = document.getElementById('remap');
const remapNote = document.getElementById('remap-note');
const widthNote = document.getElementById('width-note');
const line = document.getElementById('d-line');
const grid = document.getElementById('grid');
const chips = [...document.querySelectorAll('[data-rough]')];

let remap = true;

function currentRough() {
  return Number(roughEl.value);
}
function currentAlpha() {
  const rough = currentRough();
  return remap ? alphaFromRoughness(rough) : rough;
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

function paint() {
  const rough = currentRough();
  const alpha = currentAlpha();
  const peak = ggxDNormal(alpha);
  spreadMat.roughness = remap ? rough : Math.sqrt(Math.max(alpha, 1e-4));
  roughOut.textContent = rough.toFixed(2);
  alphaOut.textContent = alpha.toFixed(3);
  dOut.textContent = peak.toFixed(2);
  remapNote.textContent = remap
    ? `The remap is on. Roughness ${rough.toFixed(2)} is α = ${alpha.toFixed(3)}.`
    : `The remap is off. α equals the slider, ${alpha.toFixed(3)}, and is not squared.`;
  widthNote.textContent = alpha < 0.2
    ? 'At this α the peak is narrow. Most facets face nearly the same way.'
    : alpha < 0.5
      ? 'At this α the peak has spread. The highlight on the sphere should look softer.'
      : 'At this α the peak is low and wide. The highlight is a broad glow.';

  const pts = [];
  for (let deg = 0; deg <= 90; deg += 2) {
    const ndotm = Math.cos((deg * Math.PI) / 180);
    const d = ggxD(ndotm, alpha) / peak;
    const x = 48 + (deg / 90) * 560;
    const y = 230 - d * 190;
    pts.push(`${x},${y}`);
  }
  line.setAttribute('points', pts.join(' '));
}

chips.forEach((chip) => {
  chip.addEventListener('click', () => {
    roughEl.value = chip.dataset.rough;
    chips.forEach((other) => other.setAttribute('aria-pressed', String(other === chip)));
    paint();
  });
});
function onRough() {
  chips.forEach((chip) => chip.setAttribute('aria-pressed', String(Number(chip.dataset.rough) === currentRough())));
  paint();
}
roughEl.addEventListener('input', onRough);
roughEl.addEventListener('change', onRough);
remapBtn.addEventListener('click', () => {
  remap = !remap;
  remapBtn.setAttribute('aria-pressed', String(remap));
  paint();
});

document.getElementById('pair-read').textContent =
  `α = 0.05 gives D = ${ggxDNormal(0.05).toFixed(2)}. α = 0.40 gives D = ${ggxDNormal(0.4).toFixed(2)}.`;

paint();

window.__HSW = {
  renderer: stage.renderer,
  canvas: stage.canvas,
  scenes: stage.scenes,
  heroPost,
  get frameCount() { return stage.frameCount; },
  get reducedMotion() { return stage.reducedMotion; },
  webglContexts: () => document.querySelectorAll('canvas').length,
  optics: { ggxD, ggxDNormal, alphaFromRoughness },
  get state() {
    return { roughness: currentRough(), alpha: currentAlpha(), d: ggxDNormal(currentAlpha()), remap };
  },
};

mountSpreadUse(makeScene('[data-scene="use"]', { bg: 0x14110e, camZ: 2.6, fov: 36 }), {
  envMap: stage.envMap,
});

start();
