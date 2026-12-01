import { mountLesson } from '../assets/stage.mjs';
import {
  daimonWaterN,
  f0FromIndex,
  fresnelUnpolarized,
  criticalAngleDeg,
  leknerTrappedFraction,
  leknerWetAlbedo,
  bodyAlbedo,
  angstromPair,
  ASPHALT_MODEL_N_SOLID,
} from '../assets/optics-core.mjs';

const stage = mountLesson({ accent: '#ff5a1f', clear: 0x050505 });
const { THREE, makeScene, addFloor, addKeyLight, makeHeroPost, bindHeroPointer, fitHero, start } = stage;

const nWater = daimonWaterN();
const TINTS = {
  example: new THREE.Color(0xc4a882),
  sand: new THREE.Color(0xb08960),
  mold: new THREE.Color(0x4a4038),
};

const slabGeo = new THREE.BoxGeometry(1.35, 0.22, 1.55);

function makeHalf(color) {
  return new THREE.Mesh(
    slabGeo,
    new THREE.MeshPhysicalMaterial({
      color,
      roughness: 0.96,
      metalness: 0,
      clearcoat: 0,
      clearcoatRoughness: 0.25,
      envMapIntensity: 0.45,
    })
  );
}

function dress(scene, left, right, { floor = true, intensity = 0.85 } = {}) {
  left.position.set(-0.78, 0, 0);
  right.position.set(0.78, 0, 0);
  scene.add(left, right);
  if (floor) addFloor(scene, -0.42, 0x14110e);
  const key = new THREE.DirectionalLight(0xfff2e6, intensity);
  key.position.set(-0.2, 2.4, 1.4);
  scene.add(key);
  scene.add(new THREE.HemisphereLight(0xfff0e4, 0x1a140f, 0.18));
  scene.userData.meshes = { left, right };
}

function applyBody(mat, tint, albedo, gloss) {
  const hue = new THREE.Color().copy(tint);
  const color = new THREE.Color();
  color.setRGB(hue.r * albedo / 0.45, hue.g * albedo / 0.45, hue.b * albedo / 0.45, THREE.LinearSRGBColorSpace);
  mat.color.copy(color);
  mat.roughness = gloss > 0.5 ? 0.08 : 0.95;
  mat.clearcoat = gloss > 0.5 ? 1 : 0;
  mat.clearcoatRoughness = 0.03;
  mat.envMapIntensity = 0;
}

const state = {
  surface: 'example',
  wetness: 1,
  dryExample: 0.45,
  nSolid: 1.5,
};

function readings() {
  const pair = state.surface === 'example' ? null : angstromPair(state.surface);
  const dry = pair ? pair.dry : state.dryExample;
  const model = leknerWetAlbedo(dry, state.nSolid, nWater);
  const picture = bodyAlbedo({
    dryAlbedo: dry,
    wetness: state.wetness,
    polished: false,
    nSolid: state.nSolid,
    nLiquid: nWater,
  });
  const shown = pair ? pair.dry + (pair.wet - pair.dry) * state.wetness : picture;
  return { pair, dry, model, picture, shown };
}

const heroPost = makeHeroPost('#ff5a1f');
const hero = makeScene('[data-scene="hero"]', { background: null, room: false, camZ: 3.6, camY: 1.15 });
hero.background = null;
{
  const left = makeHalf(0xc4a882);
  const right = makeHalf(0x8c6848);
  dress(hero, left, right, { floor: false, intensity: 1.7 });
  applyBody(left.material, TINTS.example, 0.45, 0);
  applyBody(right.material, TINTS.example, leknerWetAlbedo(0.45, 1.5, nWater), 1);
  hero.userData.heroPost = heroPost;
  hero.userData.controls.enabled = false;
  hero.userData.update = (t, dt) => {
    const camera = hero.userData.camera;
    const aspect = Math.max(0.6, camera.aspect);
    const distance = 3.1 / Math.min(1, aspect);
    camera.position.set(0, 1.55, distance);
    camera.lookAt(0, 0.05, 0);
    if (!stage.reducedMotion) {
      const yaw = Math.sin(t * 0.25) * 0.22;
      left.rotation.y = yaw;
      right.rotation.y = yaw;
    }
  };
  bindHeroPointer(hero.userData.element, heroPost);
}

const split = makeScene('[data-scene="split"]', { room: false, bg: 0x14110e, camZ: 3.15, camY: 1.45, fov: 38 });
const dryMesh = makeHalf(0xc4a882);
const wetMesh = makeHalf(0x8c6848);
dress(split, dryMesh, wetMesh);
split.userData.controls.target.set(0, 0.1, 0);

const roughScene = makeScene('[data-scene="rough"]', { room: false, bg: 0x14110e, camZ: 3.1, camY: 1.05 });
const roughMesh = makeHalf(0x8c6848);
roughMesh.scale.set(1.35, 1, 1.15);
roughScene.add(roughMesh);
addFloor(roughScene, -0.55, 0x14110e);
roughScene.add(new THREE.DirectionalLight(0xfff2e6, 0.7).translateX(-0.4).translateY(2.2).translateZ(1.6));
roughScene.add(new THREE.HemisphereLight(0xfff0e4, 0x1a140f, 0.16));

const polishScene = makeScene('[data-scene="polish"]', { room: false, bg: 0x14110e, camZ: 3.1, camY: 1.05 });
const polishMesh = makeHalf(0xc4a882);
polishMesh.scale.set(1.35, 1, 1.15);
polishMesh.material.roughness = 0.08;
polishScene.add(polishMesh);
addFloor(polishScene, -0.55, 0x14110e);
polishScene.add(new THREE.DirectionalLight(0xfff2e6, 0.7).translateX(-0.4).translateY(2.2).translateZ(1.6));
polishScene.add(new THREE.HemisphereLight(0xfff0e4, 0x1a140f, 0.16));

const wetnessEl = document.getElementById('wetness');
const wetnessOut = document.getElementById('wetness-out');
const dryEl = document.getElementById('dry-albedo');
const dryOut = document.getElementById('dry-albedo-out');
const nEl = document.getElementById('n-solid');
const nOut = document.getElementById('n-solid-out');
const dryStat = document.getElementById('dry-out');
const wetStat = document.getElementById('wet-out');
const modelNote = document.getElementById('model-note');
const measuredNote = document.getElementById('measured-note');
const controlRead = document.getElementById('control-read');

function sync() {
  state.wetness = Number(wetnessEl.value);
  state.dryExample = Number(dryEl.value);
  state.nSolid = Number(nEl.value);
  wetnessOut.textContent = state.wetness.toFixed(2);
  dryOut.textContent = state.dryExample.toFixed(2);
  nOut.textContent = state.nSolid.toFixed(1);
  dryEl.disabled = state.surface !== 'example';

  const { pair, dry, model, shown } = readings();
  const tint = TINTS[state.surface];
  const gloss = state.wetness;
  applyBody(dryMesh.material, tint, dry, 0);
  applyBody(wetMesh.material, tint, shown, gloss);
  const soaked = pair ? pair.wet : model;
  applyBody(roughMesh.material, tint, soaked, 1);
  applyBody(polishMesh.material, tint, dry, 1);
  polishMesh.material.roughness = 0.05;

  dryStat.textContent = dry.toFixed(3);
  wetStat.textContent = shown.toFixed(3);
  if (pair) {
    measuredNote.textContent = `${pair.note} The picture uses that measured wet albedo, ${pair.wet.toFixed(3)}, scaled by the wetness slider.`;
    modelNote.textContent = `The Lekner and Dorf model, with solid index ${state.nSolid.toFixed(1)} and this water, predicts a soaked albedo of ${model.toFixed(3)}. That prediction is not a substitute for the measured ${pair.wet.toFixed(3)}.`;
  } else {
    measuredNote.textContent = 'This dry albedo is a worked example input. It is not a measured coupon.';
    modelNote.textContent = `Soaked model albedo ${model.toFixed(3)}, from the Lekner and Dorf formulas with solid index ${state.nSolid.toFixed(1)}. The wet half of the slab uses that result.`;
  }

  const polishBody = bodyAlbedo({
    dryAlbedo: dry, wetness: 1, polished: true, nSolid: state.nSolid, nLiquid: nWater,
  });
  if (pair) {
    controlRead.textContent = `The rough plate uses the measured wet albedo ${pair.wet.toFixed(3)}. The polished plate keeps the dry body albedo ${polishBody.toFixed(3)} and only adds the film’s gloss. The model prediction for this pair is ${model.toFixed(3)}, and it is not substituted for the measurement.`;
  } else {
    controlRead.textContent = `The rough plate uses the model albedo ${model.toFixed(3)}. The polished plate keeps the example dry albedo ${polishBody.toFixed(3)}. Same water index, ${nWater.toFixed(5)}.`;
  }
}

document.querySelectorAll('[data-surface]').forEach((button) => {
  button.addEventListener('click', () => {
    state.surface = button.dataset.surface;
    document.querySelectorAll('[data-surface]').forEach((other) => {
      other.setAttribute('aria-pressed', String(other === button));
    });
    sync();
  });
});
for (const el of [wetnessEl, dryEl, nEl]) {
  el.addEventListener('input', sync);
  el.addEventListener('change', sync);
}

function asphaltMaps() {
  const size = 192;
  const height = new Float32Array(size * size);
  let seed = 19;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 220; i += 1) {
    const cx = rand() * size;
    const cy = rand() * size;
    const rx = 2 + rand() * 8;
    const ry = 2 + rand() * 6;
    const amp = 0.25 + rand() * 0.75;
    const y0 = Math.max(0, Math.floor(cy - ry));
    const y1 = Math.min(size, Math.ceil(cy + ry));
    const x0 = Math.max(0, Math.floor(cx - rx));
    const x1 = Math.min(size, Math.ceil(cx + rx));
    for (let y = y0; y < y1; y += 1) {
      for (let x = x0; x < x1; x += 1) {
        const dx = (x - cx) / rx;
        const dy = (y - cy) / ry;
        const fall = 1 - (dx * dx + dy * dy);
        if (fall > 0) height[y * size + x] += amp * fall;
      }
    }
  }
  const normalCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  normalCanvas.width = roughCanvas.width = size;
  normalCanvas.height = roughCanvas.height = size;
  const nctx = normalCanvas.getContext('2d');
  const rctx = roughCanvas.getContext('2d');
  const nimg = nctx.createImageData(size, size);
  const rimg = rctx.createImageData(size, size);
  const at = (x, y) => height[Math.min(size - 1, Math.max(0, y)) * size + Math.min(size - 1, Math.max(0, x))];
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = at(x + 1, y) - at(x - 1, y);
      const dy = at(x, y + 1) - at(x, y - 1);
      const nx = -dx * 1.6;
      const ny = -dy * 1.6;
      const nz = 1;
      const len = Math.hypot(nx, ny, nz);
      const i = (y * size + x) * 4;
      nimg.data[i] = (nx / len * 0.5 + 0.5) * 255;
      nimg.data[i + 1] = (ny / len * 0.5 + 0.5) * 255;
      nimg.data[i + 2] = (nz / len * 0.5 + 0.5) * 255;
      nimg.data[i + 3] = 255;
      const stone = Math.min(1, at(x, y) / 1.4);
      const rough = Math.round(210 - stone * 90);
      rimg.data[i] = rimg.data[i + 1] = rimg.data[i + 2] = rough;
      rimg.data[i + 3] = 255;
    }
  }
  nctx.putImageData(nimg, 0, 0);
  rctx.putImageData(rimg, 0, 0);
  const normalMap = new THREE.CanvasTexture(normalCanvas);
  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  normalMap.wrapS = normalMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  normalMap.repeat.set(5, 4);
  roughnessMap.repeat.set(5, 4);
  return { normalMap, roughnessMap };
}

if (document.querySelector('[data-scene="use"]')) {
const useScene = makeScene('[data-scene="use"]', { room: false, bg: 0x100e0c, camZ: 2.6, camY: 1.5, fov: 38 });
const aggregate = asphaltMaps();
const useMat = new THREE.MeshStandardMaterial({
  color: 0x8a7b6c,
  roughness: 0.94,
  metalness: 0,
  normalMap: aggregate.normalMap,
  roughnessMap: aggregate.roughnessMap,
  normalScale: new THREE.Vector2(1.35, 1.35),
});
const usePatch = new THREE.Mesh(new THREE.PlaneGeometry(5.4, 3.8, 1, 1), useMat);
usePatch.rotation.x = -Math.PI / 2;
useScene.add(usePatch);
const useFilm = new THREE.Mesh(
  new THREE.PlaneGeometry(5.4, 3.8),
  new THREE.MeshBasicMaterial({ color: 0xf4f7fb, transparent: true, opacity: 0, depthWrite: false }),
);
useFilm.rotation.x = -Math.PI / 2;
useFilm.position.y = 0.012;
useScene.add(useFilm);
addFloor(useScene, -0.55, 0x100e0c);
const useKey = new THREE.DirectionalLight(0xfff2e6, 0.28);
useKey.position.set(0.2, 2.2, 0.4);
useScene.add(useKey);
const street = new THREE.SpotLight(0xffd7a1, 18, 9, 0.62, 0.35, 1);
street.position.set(-2.2, 1.15, 1.7);
const streetTarget = new THREE.Object3D();
streetTarget.position.set(0.6, 0, -0.8);
useScene.add(street, streetTarget);
street.target = streetTarget;
const lampHead = new THREE.Mesh(
  new THREE.SphereGeometry(0.06, 12, 8),
  new THREE.MeshBasicMaterial({ color: 0xffe1b0 }),
);
lampHead.position.copy(street.position);
useScene.add(lampHead);
useScene.add(new THREE.HemisphereLight(0xb9c4d4, 0x1a140f, 0.16));
useScene.userData.controls.enabled = false;

const useState = { wet: false, angle: 28 };
const useAngleEl = document.getElementById('use-angle');

function placeUseCamera() {
  const camera = useScene.userData.camera;
  const rad = (useState.angle * Math.PI) / 180;
  const dist = 2.15;
  camera.position.set(Math.sin(rad) * 1.15, Math.cos(rad) * dist + 0.08, Math.sin(rad) * dist);
  camera.lookAt(0, 0, -0.15);
  camera.up.set(0, 1, 0);
}

function paintUse() {
  useState.angle = Number(useAngleEl.value);
  const body = useState.wet ? 0.091 : 0.182;
  const tint = new THREE.Color(0x9a8b7c);
  useMat.color.setRGB(
    (tint.r * body) / 0.182,
    (tint.g * body) / 0.182,
    (tint.b * body) / 0.182,
    THREE.LinearSRGBColorSpace,
  );
  useMat.roughness = useState.wet ? 0.34 : 0.96;
  useMat.normalScale.set(useState.wet ? 0.28 : 1.35, useState.wet ? 0.28 : 1.35);
  const fresnel = fresnelUnpolarized(1, nWater, Math.cos((useState.angle * Math.PI) / 180));
  useFilm.material.opacity = useState.wet ? Math.min(0.94, fresnel) : 0;
  document.getElementById('use-body').textContent = body.toFixed(3);
  document.getElementById('use-fresnel').textContent = fresnel.toFixed(3);
  document.getElementById('use-angle-out').textContent = `${useState.angle}°`;
  const model = leknerWetAlbedo(0.182, ASPHALT_MODEL_N_SOLID, nWater);
  document.getElementById('use-model').textContent = useState.wet
    ? `Measured wet sand is 0.091. The wet-albedo model for dry sand 0.182, with solid index ${ASPHALT_MODEL_N_SOLID}, predicts ${model.toFixed(3)}. The patch uses the measured 0.091.`
    : `Measured dry sand is 0.182. Measured wet sand is 0.091. The soaked model predicts ${model.toFixed(3)}. It is not a substitute for the measured wet value.`;
  document.getElementById('use-source').textContent = `Body: the 1925 sand table in the sources on this page, 0.182 dry and 0.091 wet. Model: the wet-albedo formulas on this page, solid index ${ASPHALT_MODEL_N_SOLID} (the index in that paper’s Figure 3), and water n = ${nWater.toFixed(5)} from the water source on this page. Glare: unpolarized Fresnel reflectance of that water at ${useState.angle}° from the normal.`;
  document.getElementById('use-dry').setAttribute('aria-pressed', String(!useState.wet));
  document.getElementById('use-wet').setAttribute('aria-pressed', String(useState.wet));
  placeUseCamera();
}

useScene.userData.update = () => placeUseCamera();
document.getElementById('use-dry').addEventListener('click', () => { useState.wet = false; paintUse(); });
document.getElementById('use-wet').addEventListener('click', () => { useState.wet = true; paintUse(); });
useAngleEl.addEventListener('input', paintUse);
useAngleEl.addEventListener('change', paintUse);
paintUse();
}

const waterNEl = document.getElementById('water-n');
const waterF0El = document.getElementById('water-f0');
const thetaEl = document.getElementById('theta-c');
const trapEl = document.getElementById('trap-p');
const trapNote = document.getElementById('trap-note');
const theta = criticalAngleDeg(nWater, 1);
const p = leknerTrappedFraction(nWater);
waterNEl.textContent = nWater.toFixed(5);
waterF0El.textContent = f0FromIndex(nWater).toFixed(5);
thetaEl.textContent = `${theta.toFixed(2)}°`;
trapEl.textContent = p.toFixed(3);
trapNote.textContent = `For this water, F0 is ${f0FromIndex(nWater).toFixed(5)} and the critical angle is ${theta.toFixed(2)}°. Lekner and Dorf’s trapped fraction is ${p.toFixed(3)}. Ångström’s cone estimate, 1 − 1/n², is lower. Any ray at or beyond the critical angle reflects completely on the way back to air.`;

sync();

window.__HSW = {
  renderer: stage.renderer,
  canvas: stage.canvas,
  scenes: stage.scenes,
  heroPost,
  get frameCount() { return stage.frameCount; },
  get reducedMotion() { return stage.reducedMotion; },
  webglContexts: () => document.querySelectorAll('canvas').length,
  readings,
  bodyAlbedo,
};

start();
