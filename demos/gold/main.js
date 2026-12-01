import { mountLesson } from '../../assets/stage.mjs';
import { mountGoldUse } from '../../assets/use-it.mjs';
import {
  METAL_NK,
  metalRows,
  metalAt,
  metalReflectanceRGB,
  mirrorStrength,
  f0FromIndex,
} from '../../assets/optics.mjs';

const stage = mountLesson({ accent: '#ff5a1f', clear: 0x050505 });
const { THREE, makeScene, addFloor, makeHeroPost, bindHeroPointer, fitHero, start } = stage;

const sphere = new THREE.SphereGeometry(0.78, 80, 56);

function displayTint(nm) {
  let r = 0;
  let g = 0;
  let b = 0;
  if (nm < 440) {
    r = (440 - nm) / 60;
    b = 1;
  } else if (nm < 490) {
    g = (nm - 440) / 50;
    b = 1;
  } else if (nm < 510) {
    g = 1;
    b = (510 - nm) / 20;
  } else if (nm < 580) {
    r = (nm - 510) / 70;
    g = 1;
  } else if (nm < 645) {
    r = 1;
    g = (645 - nm) / 65;
  } else {
    r = 1;
  }
  const scale = nm < 420 || nm > 680 ? 0.55 : 1;
  return new THREE.Color(r * scale, g * scale, b * scale);
}

function addPairLight(scene) {
  const key = new THREE.DirectionalLight(0xffffff, 5);
  key.position.set(1.6, 2.4, 2.8);
  scene.add(key);
  scene.add(new THREE.AmbientLight(0x221910, 0.18));
  scene.userData.meshes.key = key;
  return key;
}

function makeMetalMaterial(id) {
  const rgb = metalReflectanceRGB(id);
  const mat = new THREE.MeshStandardMaterial({ metalness: 1, roughness: 0.16, envMapIntensity: 0.35 });
  mat.color.setRGB(rgb.r, rgb.g, rgb.b, THREE.LinearSRGBColorSpace);
  return mat;
}

function makePaintMaterial(id) {
  const rgb = metalReflectanceRGB(id);
  const mat = new THREE.MeshStandardMaterial({ metalness: 0, roughness: 0.28, envMapIntensity: 0.2 });
  mat.color.setRGB(rgb.r, rgb.g, rgb.b, THREE.LinearSRGBColorSpace);
  return mat;
}

const heroPost = makeHeroPost('#ff5a1f');
const hero = makeScene('[data-scene="hero"]', { background: null, room: true, camZ: 3.15 });
hero.background = null;
{
  const mat = makeMetalMaterial('gold');
  mat.envMapIntensity = 1;
  const mesh = new THREE.Mesh(sphere, mat);
  hero.add(mesh);
  hero.userData.meshes.ball = mesh;
  hero.userData.heroPost = heroPost;
  hero.userData.controls.enabled = false;
  sphere.computeBoundingSphere();
  const radius = sphere.boundingSphere.radius * 1.12;
  hero.userData.update = (t, dt) => {
    fitHero(hero, radius);
    if (!stage.reducedMotion) mesh.rotation.y += dt * 0.28;
  };
  bindHeroPointer(hero.userData.element, heroPost);
}

function specimen(name, id, kind) {
  const scene = makeScene(`[data-scene="${name}"]`, { bg: 0x14110e, room: false, camZ: 3.2 });
  const mat = kind === 'metal' ? makeMetalMaterial(id) : makePaintMaterial(id);
  const mesh = new THREE.Mesh(sphere, mat);
  scene.add(mesh);
  addFloor(scene, -1.02, 0x161310);
  addPairLight(scene);
  scene.userData.meshes.ball = mesh;
  scene.userData.meshes.mat = mat;
  scene.userData.update = (t, dt) => {
    if (!stage.reducedMotion) mesh.rotation.y += dt * 0.15;
  };
  return scene;
}
const metalScene = specimen('metal', 'gold', 'metal');
const paintScene = specimen('paint', 'gold', 'paint');

const waveEl = document.getElementById('wave');
const waveOut = document.getElementById('wave-out');
const nOut = document.getElementById('n-out');
const kOut = document.getElementById('k-out');
const f0Out = document.getElementById('f0-out');
const paintF0Out = document.getElementById('paint-f0');
const note = document.getElementById('metal-note');
const orderNote = document.getElementById('order-note');
const line = document.getElementById('f0-line');
const dot = document.getElementById('f0-dot');
const grid = document.getElementById('grid');
const chips = [...document.querySelectorAll('[data-metal]')];
let metalId = 'gold';

{
  const lines = [];
  for (let t = 0; t <= 4; t += 1) {
    const y = 230 - (t / 4) * 190;
    lines.push(`<line x1="48" y1="${y}" x2="608" y2="${y}" />`);
  }
  grid.innerHTML = lines.join('');
}

function rowsNow() {
  return metalRows(metalId);
}

function paintCurve(rows, index) {
  const minW = rows[0].wavelengthUm;
  const maxW = rows[rows.length - 1].wavelengthUm;
  const pts = rows.map((row) => {
    const x = 48 + ((row.wavelengthUm - minW) / (maxW - minW)) * 560;
    const y = 230 - row.f0 * 190;
    return `${x},${y}`;
  });
  line.setAttribute('points', pts.join(' '));
  const row = rows[index];
  const x = 48 + ((row.wavelengthUm - minW) / (maxW - minW)) * 560;
  const y = 230 - row.f0 * 190;
  dot.setAttribute('cx', x);
  dot.setAttribute('cy', y);
}

function paint() {
  const rows = rowsNow();
  const index = Math.min(rows.length - 1, Math.max(0, Number(waveEl.value)));
  waveEl.max = String(rows.length - 1);
  const row = rows[index];
  const paintF0 = mirrorStrength({ conductor: false, dielectricN: 1.5 });
  waveOut.textContent = `${Math.round(row.wavelengthNm)} nm`;
  nOut.textContent = row.n.toFixed(row.n >= 10 ? 2 : 3);
  kOut.textContent = row.k.toFixed(3);
  f0Out.textContent = row.f0.toFixed(3);
  paintF0Out.textContent = paintF0.toFixed(3);
  const label = METAL_NK[metalId].label;
  note.textContent = `${label} at ${row.wavelengthUm.toFixed(4)} µm. n = ${row.n}, k = ${row.k}. Paint F0 stays ${paintF0.toFixed(3)} from n = 1.5, not from this n and k.`;
  if (metalId === 'gold' || metalId === 'copper') {
    const blue = metalAt(metalId, 0.4509).f0;
    const mid = metalAt(metalId, 0.5486).f0;
    const red = metalAt(metalId, 0.6168).f0;
    orderNote.textContent = `${label} rises from the blue to the red: F0 is ${blue.toFixed(3)} at 450.9 nm, ${mid.toFixed(3)} at 548.6 nm, and ${red.toFixed(3)} at 616.8 nm.`;
  } else if (metalId === 'silver') {
    orderNote.textContent = `Silver stays high: F0 is ${metalAt('silver', 0.4509).f0.toFixed(3)} at 450.9 nm and ${metalAt('silver', 0.6168).f0.toFixed(3)} at 616.8 nm.`;
  } else {
    const pinned = metalAt('aluminum', 0.5166);
    orderNote.textContent = `Aluminum is a different table. At 0.5166 µm, F0 is ${pinned.f0.toFixed(3)}. Do not read that row as 548.6 nm.`;
  }
  paintCurve(rows, index);
  const tint = displayTint(row.wavelengthNm);
  metalScene.userData.meshes.key.color.copy(tint);
  paintScene.userData.meshes.key.color.copy(tint);
  const strength = 1.4 + row.f0 * 4.2;
  metalScene.userData.meshes.key.intensity = strength;
  paintScene.userData.meshes.key.intensity = strength;
}

chips.forEach((chip) => {
  chip.addEventListener('click', () => {
    metalId = chip.dataset.metal;
    chips.forEach((other) => other.setAttribute('aria-pressed', String(other === chip)));
    const metalMat = makeMetalMaterial(metalId);
    const paintMat = makePaintMaterial(metalId);
    metalScene.userData.meshes.mat.color.copy(metalMat.color);
    paintScene.userData.meshes.mat.color.copy(paintMat.color);
    metalMat.dispose();
    paintMat.dispose();
    const preferred = metalId === 'aluminum' ? 0.5166 : 0.5486;
    const rows = rowsNow();
    let best = 0;
    rows.forEach((row, i) => {
      if (Math.abs(row.wavelengthUm - preferred) < Math.abs(rows[best].wavelengthUm - preferred)) best = i;
    });
    waveEl.value = String(best);
    paint();
  });
});
function onWave() { paint(); }
waveEl.addEventListener('input', onWave);
waveEl.addEventListener('change', onWave);

paint();

window.__HSW = {
  renderer: stage.renderer,
  canvas: stage.canvas,
  scenes: stage.scenes,
  heroPost,
  get frameCount() { return stage.frameCount; },
  get reducedMotion() { return stage.reducedMotion; },
  webglContexts: () => document.querySelectorAll('canvas').length,
  optics: { metalAt, metalReflectanceRGB, mirrorStrength, f0FromIndex },
  get state() {
    const rows = rowsNow();
    const row = rows[Number(waveEl.value)] || rows[0];
    return {
      metalId,
      wavelengthUm: row.wavelengthUm,
      f0: row.f0,
      paintF0: mirrorStrength({ conductor: false, dielectricN: 1.5 }),
    };
  },
};

mountGoldUse(makeScene('[data-scene="use"]', { bg: 0x14110e, camZ: 2.6, fov: 36, room: true }), {
  envMap: stage.envMap,
});

start();
