import { mountLesson } from '../../assets/stage.mjs';
import { mountMatteUse } from '../../assets/use-it.mjs';
import {
  irradianceFactor,
  lambertianRadiance,
  hemisphericalReflectanceLambert,
} from '../../assets/optics.mjs';

const stage = mountLesson({ accent: '#ff5a1f', clear: 0x050505 });
const { THREE, makeScene, makeHeroPost, bindHeroPointer, fitHero, start } = stage;

const cardGeo = new THREE.PlaneGeometry(1.35, 1.7, 1, 1);

function lampFor(scene) {
  const key = new THREE.DirectionalLight(0xfff1e2, 4.2);
  key.position.set(0, 0.4, 4);
  scene.add(key);
  scene.add(new THREE.AmbientLight(0x1a140f, 0.25));
  return key;
}

function makeCards(scene) {
  const matte = new THREE.MeshStandardMaterial({ color: 0xd8d2c6, roughness: 1, metalness: 0, envMapIntensity: 0 });
  const shiny = new THREE.MeshStandardMaterial({ color: 0xc9ccd1, roughness: 0.04, metalness: 1, envMapIntensity: 0 });
  const left = new THREE.Mesh(cardGeo, matte);
  const right = new THREE.Mesh(cardGeo, shiny);
  left.position.x = -0.85;
  right.position.x = 0.85;
  scene.add(left, right);
  const key = lampFor(scene);
  scene.userData.meshes.left = left;
  scene.userData.meshes.right = right;
  scene.userData.meshes.matte = matte;
  scene.userData.meshes.key = key;
  return { left, right, matte, key };
}

const heroPost = makeHeroPost('#ff5a1f');
const hero = makeScene('[data-scene="hero"]', { background: null, room: false, camZ: 3.6, fov: 38 });
hero.background = null;
{
  const cards = makeCards(hero);
  hero.userData.heroPost = heroPost;
  hero.userData.controls.enabled = false;
  hero.userData.update = (t) => {
    fitHero(hero, 1.7);
    if (!stage.reducedMotion) {
      const tilt = 0.45 * Math.sin(t * 0.4);
      cards.left.rotation.y = tilt;
      cards.right.rotation.y = tilt;
    }
  };
  bindHeroPointer(hero.userData.element, heroPost);
}

const cardsScene = makeScene('[data-scene="cards"]', { bg: 0x14110e, room: false, camZ: 4.2, fov: 36 });
const cards = makeCards(cardsScene);
cardsScene.userData.controls.enabled = false;

const lampEl = document.getElementById('lamp');
const viewEl = document.getElementById('view');
const rhoEl = document.getElementById('rho');
const lampOut = document.getElementById('lamp-out');
const viewOut = document.getElementById('view-out');
const rhoOut = document.getElementById('rho-out');
const irrOut = document.getElementById('irr-out');
const radOut = document.getElementById('rad-out');
const flashOut = document.getElementById('flash-out');
const hemOut = document.getElementById('hem-out');
const walkNote = document.getElementById('walk-note');
const cosNote = document.getElementById('cos-note');
const cosLine = document.getElementById('cos-line');
const cosDot = document.getElementById('cos-dot');
const grid = document.getElementById('grid');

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
  const pts = [];
  for (let deg = 0; deg <= 90; deg += 2) {
    const x = 48 + (deg / 90) * 560;
    const y = 230 - irradianceFactor(deg) * 190;
    pts.push(`${x},${y}`);
  }
  cosLine.setAttribute('points', pts.join(' '));
}

function shinyFlash(lampDeg, viewDeg) {
  const miss = viewDeg - lampDeg;
  const sigma = 8;
  return Math.exp(-(miss * miss) / (2 * sigma * sigma));
}

function paint() {
  const lamp = Number(lampEl.value);
  const view = Number(viewEl.value);
  const rho = Number(rhoEl.value);
  const factor = irradianceFactor(lamp);
  const radiance = lambertianRadiance(rho, factor);
  const flash = shinyFlash(lamp, view);
  const hemi = hemisphericalReflectanceLambert(rho);
  lampOut.textContent = `${lamp}°`;
  viewOut.textContent = `${view}°`;
  rhoOut.textContent = rho.toFixed(2);
  irrOut.textContent = factor.toFixed(3);
  radOut.textContent = radiance.toFixed(3);
  flashOut.textContent = flash.toFixed(2);
  hemOut.textContent = hemi.toFixed(3);
  walkNote.textContent = `Matte radiance is ${radiance.toFixed(3)} at every view. The shiny flash at this view is ${flash.toFixed(2)}.`;
  if (lamp === 0) cosNote.textContent = 'At 0° the card faces the lamp. E/E₀ = 1.';
  else if (lamp === 60) cosNote.textContent = 'At 60° the irradiance is half.';
  else if (lamp === 90) cosNote.textContent = 'At 90° the beam skims the card. Irradiance is 0.';
  else cosNote.textContent = `At ${lamp}° the irradiance factor is ${factor.toFixed(3)}.`;
  const x = 48 + (lamp / 90) * 560;
  const y = 230 - factor * 190;
  cosDot.setAttribute('cx', x);
  cosDot.setAttribute('cy', y);

  const tilt = (lamp * Math.PI) / 180;
  cards.left.rotation.y = tilt;
  cards.right.rotation.y = tilt;
  const gray = Math.max(0.02, rho);
  cards.matte.color.setRGB(gray, gray * 0.98, gray * 0.94, THREE.LinearSRGBColorSpace);
  const azimuth = (view * Math.PI) / 180;
  const radius = 4.2;
  const camera = cardsScene.userData.camera;
  camera.position.set(Math.sin(azimuth) * radius, 0.15, Math.cos(azimuth) * radius);
  camera.lookAt(0, 0, 0);
  cards.key.position.set(Math.sin(-tilt) * 4, 0.3, Math.cos(tilt) * 4);
}

function bind(el) {
  el.addEventListener('input', paint);
  el.addEventListener('change', paint);
}
bind(lampEl);
bind(viewEl);
bind(rhoEl);
paint();

window.__HSW = {
  renderer: stage.renderer,
  canvas: stage.canvas,
  scenes: stage.scenes,
  heroPost,
  get frameCount() { return stage.frameCount; },
  get reducedMotion() { return stage.reducedMotion; },
  webglContexts: () => document.querySelectorAll('canvas').length,
  optics: { irradianceFactor, lambertianRadiance, hemisphericalReflectanceLambert },
  get state() {
    const lamp = Number(lampEl.value);
    const rho = Number(rhoEl.value);
    return {
      lamp,
      view: Number(viewEl.value),
      rho,
      irradiance: irradianceFactor(lamp),
      radiance: lambertianRadiance(rho, irradianceFactor(lamp)),
    };
  },
};

mountMatteUse(makeScene('[data-scene="use"]', { bg: 0x14110e, camZ: 2.8, fov: 36 }), {
  envMap: stage.envMap,
});

start();
