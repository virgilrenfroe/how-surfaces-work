import { mountLesson } from '../../assets/stage.mjs';
import { mountBudgetUse } from '../../assets/use-it.mjs';
import {
  whiteFurnaceOutgoing,
  whiteFurnaceIllegal,
  interfaceSplit,
  conductorSplit,
  metalAt,
} from '../../assets/optics.mjs';

const stage = mountLesson({ accent: '#ff5a1f', clear: 0x050505 });
const { THREE, makeScene, addFloor, makeHeroPost, bindHeroPointer, fitHero, start } = stage;

const sphere = new THREE.SphereGeometry(0.78, 64, 48);
const gold = metalAt('gold', 0.5486);
const glass = interfaceSplit(1, 1.5, 1);
const metal = conductorSplit(gold.f0);

function iorFromF(f) {
  const clamped = Math.min(0.96, Math.max(0, f));
  if (clamped <= 0.0001) return 1;
  const root = Math.sqrt(clamped);
  return (1 + root) / (1 - root);
}

function budgetMaterial(rho, spec, cheat) {
  const diffuse = cheat ? rho : rho * (1 - spec);
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0,
    roughness: 0.08,
    ior: iorFromF(spec),
    specularIntensity: spec <= 0 ? 0 : 1,
    envMapIntensity: 0.85,
  });
  mat.color.setRGB(diffuse, diffuse, diffuse, THREE.LinearSRGBColorSpace);
  if (cheat && rho + spec > 1) {
    const extra = rho + spec - 1;
    mat.emissive.setRGB(extra, extra, extra, THREE.LinearSRGBColorSpace);
  }
  return mat;
}

function addBall(scene, mat, withFloor = true) {
  const mesh = new THREE.Mesh(sphere, mat);
  scene.add(mesh);
  if (withFloor) addFloor(scene, -1.02, 0x161310);
  const key = new THREE.DirectionalLight(0xfff1e4, 3.2);
  key.position.set(2.2, 3.2, 2.4);
  scene.add(key);
  scene.add(new THREE.AmbientLight(0x3a3028, 0.45));
  scene.userData.meshes.ball = mesh;
  scene.userData.meshes.mat = mat;
  return mat;
}

const heroPost = makeHeroPost('#ff5a1f');
const hero = makeScene('[data-scene="hero"]', { background: null, room: false, camZ: 3.2 });
hero.background = null;
{
  const mat = addBall(hero, budgetMaterial(0.85, 0.2, false), false);
  hero.userData.heroPost = heroPost;
  hero.userData.controls.enabled = false;
  sphere.computeBoundingSphere();
  const radius = sphere.boundingSphere.radius * 1.12;
  hero.userData.update = (t, dt) => {
    fitHero(hero, radius);
    if (!stage.reducedMotion) hero.userData.meshes.ball.rotation.y += dt * 0.3;
  };
  bindHeroPointer(hero.userData.element, heroPost);
}

const budgetScene = makeScene('[data-scene="budget"]', { bg: 0x14110e, room: false, camZ: 3.25 });
const liveMat = addBall(budgetScene, budgetMaterial(0.7, 0.04, false));
budgetScene.userData.update = (t, dt) => {
  if (!stage.reducedMotion) budgetScene.userData.meshes.ball.rotation.y += dt * 0.16;
};

function furnaceScene(name, cheat) {
  const scene = makeScene(`[data-scene="${name}"]`, { bg: 0xf4efe6, room: false, camZ: 3.1 });
  const mat = budgetMaterial(1, cheat ? 0.5 : 0, cheat);
  mat.envMapIntensity = 0;
  const mesh = new THREE.Mesh(sphere, mat);
  scene.add(mesh);
  scene.add(new THREE.AmbientLight(0xffffff, cheat ? 0.15 : 0.55));
  scene.userData.controls.enableZoom = false;
  scene.userData.meshes.ball = mesh;
  return scene;
}
furnaceScene('legal', false);
furnaceScene('illegal', true);

const rhoEl = document.getElementById('rho');
const specEl = document.getElementById('spec');
const rhoOut = document.getElementById('rho-out');
const specOut = document.getElementById('spec-out');
const usedOut = document.getElementById('used-out');
const furnaceOut = document.getElementById('furnace-out');
const flag = document.getElementById('flag');
const meter = document.getElementById('meter');
const fill = document.getElementById('meter-fill');
const note = document.getElementById('budget-note');
const ruleBtn = document.getElementById('rule');
let cheat = false;

function paint() {
  const rho = Number(rhoEl.value);
  const spec = Number(specEl.value);
  const used = whiteFurnaceOutgoing({ rho, specular: spec, furnace: 1, conserve: !cheat });
  rhoOut.textContent = rho.toFixed(2);
  specOut.textContent = spec.toFixed(2);
  usedOut.textContent = Number.isFinite(used) ? used.toFixed(2) : '—';
  furnaceOut.textContent = Number.isFinite(used) ? used.toFixed(2) : '—';
  const pct = Math.max(0, Math.min(140, used * 100));
  fill.style.width = `${Math.min(pct, 100)}%`;
  const illegal = cheat && whiteFurnaceIllegal(rho, spec);
  meter.classList.toggle('over', illegal);
  flag.classList.toggle('bad', illegal);
  flag.textContent = illegal ? 'Over the budget' : 'Inside the budget';
  note.textContent = cheat
    ? 'The rule is broken. Specular is added on top of the full diffuse color.'
    : 'The soft color keeps only what the specular term did not take.';
  ruleBtn.setAttribute('aria-pressed', String(cheat));
  const next = budgetMaterial(rho, spec, cheat);
  liveMat.color.copy(next.color);
  liveMat.emissive.copy(next.emissive);
  liveMat.ior = next.ior;
  liveMat.specularIntensity = next.specularIntensity;
  liveMat.roughness = 0.08;
  next.dispose();
}

function bind(el) {
  el.addEventListener('input', paint);
  el.addEventListener('change', paint);
}
bind(rhoEl);
bind(specEl);
ruleBtn.addEventListener('click', () => {
  cheat = !cheat;
  paint();
});

document.getElementById('glass-r').textContent = glass.R.toFixed(3);
document.getElementById('glass-t').textContent = glass.T.toFixed(3);
document.getElementById('metal-a').textContent = metal.A.toFixed(3);
document.getElementById('metal-t').textContent = String(metal.T);
document.getElementById('furnace-read').textContent =
  `The right sphere uses ρ = 1 plus specular 0.50 with the rule broken, so L/L_f = ${whiteFurnaceOutgoing({ rho: 1, specular: 0.5, conserve: false }).toFixed(2)}. That path is flagged. The left sphere stays at 1.`;

paint();

window.__HSW = {
  renderer: stage.renderer,
  canvas: stage.canvas,
  scenes: stage.scenes,
  heroPost,
  get frameCount() { return stage.frameCount; },
  get reducedMotion() { return stage.reducedMotion; },
  webglContexts: () => document.querySelectorAll('canvas').length,
  optics: { whiteFurnaceOutgoing, whiteFurnaceIllegal, interfaceSplit, conductorSplit },
  get state() {
    const rho = Number(rhoEl.value);
    const spec = Number(specEl.value);
    return {
      rho,
      spec,
      cheat,
      used: whiteFurnaceOutgoing({ rho, specular: spec, conserve: !cheat }),
      illegal: cheat && whiteFurnaceIllegal(rho, spec),
    };
  },
};

mountBudgetUse(makeScene('[data-scene="use"]', { bg: 0xf4f1ea, camZ: 2.6, fov: 36 }), {
  envMap: stage.envMap,
});

start();
