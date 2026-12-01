import { mountLesson } from '../../assets/stage.mjs';
import { mountThicknessUse } from '../../assets/use-it.mjs';
import {
  beerLambertTransmittance,
  absorptionCoefficient,
  EXAMPLE_TINTED_GLASS,
  NBK7_EXTINCTION,
} from '../../assets/optics.mjs';

const stage = mountLesson({ accent: '#ff5a1f', clear: 0x050505 });
const { THREE, makeScene, makeHeroPost, bindHeroPointer, fitHero, start } = stage;

const bands = Object.fromEntries(EXAMPLE_TINTED_GLASS.bands.map((band) => [band.name, band]));

function transmittanceNm(band, thicknessMm) {
  const thicknessNm = thicknessMm * 1e6;
  return beerLambertTransmittance(band.k, band.wavelengthNm, thicknessNm);
}

function glassMaterial(thicknessMm) {
  const tb = transmittanceNm(bands.blue, thicknessMm);
  const tg = transmittanceNm(bands.green, thicknessMm);
  const tr = transmittanceNm(bands.red, thicknessMm);
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0,
    roughness: 0.04,
    transmission: 1,
    thickness: Math.max(0.05, thicknessMm / 10),
    ior: 1.5,
    transparent: true,
    envMapIntensity: 0.4,
  });
  mat.attenuationDistance = Math.max(0.05, thicknessMm / 10);
  mat.attenuationColor.setRGB(tr, tg, tb, THREE.LinearSRGBColorSpace);
  return mat;
}

const cardTex = (() => {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  function paintCard() {
    ctx.fillStyle = '#100e0c';
    ctx.fillRect(0, 0, 1024, 1024);
    const x = 112;
    const y = 280;
    const w = 800;
    const h = 464;
    ctx.fillStyle = '#f4efe6';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#ff5a1f';
    ctx.fillRect(x, y, w, 36);
    ctx.fillStyle = '#050505';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 248px sans-serif';
    ctx.fillText('READ', 512, 500);
    ctx.font = '600 48px sans-serif';
    ctx.fillText('THROUGH THE GLASS', 512, 660);
  }
  paintCard();
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  if (document.fonts?.ready) {
    document.fonts.ready.then(() => {
      paintCard();
      tex.needsUpdate = true;
    });
  }
  return tex;
})();

function addCard(scene) {
  const card = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 1.5),
    new THREE.MeshBasicMaterial({ map: cardTex })
  );
  card.position.z = -0.35;
  scene.add(card);
}

function addSlab(scene, thicknessMm, scale = 1) {
  const mat = glassMaterial(thicknessMm);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.35, 0.18), mat);
  mesh.scale.setScalar(scale);
  scene.add(mesh);
  addCard(scene);
  const key = new THREE.DirectionalLight(0xfff6ee, 2.2);
  key.position.set(1.4, 2.2, 3);
  scene.add(key);
  scene.add(new THREE.AmbientLight(0xffffff, 0.85));
  scene.userData.meshes.slab = mesh;
  scene.userData.meshes.mat = mat;
  return mat;
}

const heroPost = makeHeroPost('#ff5a1f');
const hero = makeScene('[data-scene="hero"]', { background: null, room: false, camZ: 3.1 });
hero.background = null;
{
  addSlab(hero, 18, 1.05);
  hero.userData.heroPost = heroPost;
  hero.userData.controls.enabled = false;
  hero.userData.update = (t, dt) => {
    fitHero(hero, 1.15);
    if (!stage.reducedMotion) hero.userData.meshes.slab.rotation.y = 0.25 * Math.sin(t * 0.4);
  };
  bindHeroPointer(hero.userData.element, heroPost);
}

const slabScene = makeScene('[data-scene="slab"]', { bg: 0x14110e, room: false, camZ: 2.7 });
const slabMat = addSlab(slabScene, 10);
const chipScene = makeScene('[data-scene="chip"]', { bg: 0x14110e, room: false, camZ: 2.6 });
const chipMat = addSlab(chipScene, 10, 0.92);
const blockScene = makeScene('[data-scene="block"]', { bg: 0x14110e, room: false, camZ: 2.8 });
const blockMat = addSlab(blockScene, 20, 0.92);
chipScene.userData.controls.enableZoom = false;
blockScene.userData.controls.enableZoom = false;

const waxScene = makeScene('[data-scene="wax"]', { bg: 0x14110e, room: true, camZ: 3.1 });
{
  const wax = new THREE.Mesh(
    new THREE.SphereGeometry(0.72, 48, 36),
    new THREE.MeshPhysicalMaterial({
      color: 0xf0d7b0,
      roughness: 0.45,
      transmission: 0.85,
      thickness: 1.4,
      ior: 1.45,
      attenuationColor: new THREE.Color(0xffc48a),
      attenuationDistance: 0.45,
      transparent: true,
    })
  );
  waxScene.add(wax);
  waxScene.add(new THREE.AmbientLight(0xfff1e2, 0.7));
  const key = new THREE.DirectionalLight(0xffe6cc, 2);
  key.position.set(2, 2.4, 2);
  waxScene.add(key);
  waxScene.userData.meshes.ball = wax;
  waxScene.userData.update = (t, dt) => {
    if (!stage.reducedMotion) wax.rotation.y += dt * 0.2;
  };
}

const thickEl = document.getElementById('thick');
const thickOut = document.getElementById('thick-out');
const tb = document.getElementById('tb');
const tg = document.getElementById('tg');
const tr = document.getElementById('tr');
const doubleOut = document.getElementById('double');
const exampleNote = document.getElementById('example-note');
const nbk7Note = document.getElementById('nbk7-note');

function apply(mat, thicknessMm) {
  const next = glassMaterial(thicknessMm);
  mat.thickness = next.thickness;
  mat.attenuationDistance = next.attenuationDistance;
  mat.attenuationColor.copy(next.attenuationColor);
  next.dispose();
}

function paint() {
  const mm = Number(thickEl.value);
  const blue = transmittanceNm(bands.blue, mm);
  const green = transmittanceNm(bands.green, mm);
  const red = transmittanceNm(bands.red, mm);
  const green2 = transmittanceNm(bands.green, mm * 2);
  const ratio = green2 / (green * green);
  thickOut.textContent = `${mm} mm`;
  tb.textContent = blue.toFixed(3);
  tg.textContent = green.toFixed(3);
  tr.textContent = red.toFixed(3);
  doubleOut.textContent = ratio.toFixed(3);
  exampleNote.textContent = `${EXAMPLE_TINTED_GLASS.label} Green k = ${bands.green.k} at ${bands.green.wavelengthNm} nm. α = ${absorptionCoefficient(bands.green.k, bands.green.wavelengthNm).toExponential(3)} per nm.`;
  const clearT = beerLambertTransmittance(NBK7_EXTINCTION.k, NBK7_EXTINCTION.wavelengthNm, mm * 1e6);
  nbk7Note.textContent = `Published clear glass, k = ${NBK7_EXTINCTION.k} at ${NBK7_EXTINCTION.wavelengthNm} nm, transmits ${clearT.toFixed(4)} at ${mm} mm. It is not this tint.`;
  apply(slabMat, mm);
  apply(chipMat, mm);
  apply(blockMat, mm * 2);
  slabScene.userData.meshes.slab.scale.z = 0.65 + mm / 28;
}

function onThick() { paint(); }
thickEl.addEventListener('input', onThick);
thickEl.addEventListener('change', onThick);
paint();

window.__HSW = {
  renderer: stage.renderer,
  canvas: stage.canvas,
  scenes: stage.scenes,
  heroPost,
  get frameCount() { return stage.frameCount; },
  get reducedMotion() { return stage.reducedMotion; },
  webglContexts: () => document.querySelectorAll('canvas').length,
  optics: { beerLambertTransmittance, EXAMPLE_TINTED_GLASS, NBK7_EXTINCTION },
  get state() {
    const mm = Number(thickEl.value);
    const green = transmittanceNm(bands.green, mm);
    return {
      mm,
      green,
      doubled: transmittanceNm(bands.green, mm * 2),
      example: EXAMPLE_TINTED_GLASS.measured === false,
    };
  },
};

mountThicknessUse(makeScene('[data-scene="use"]', { bg: 0x14110e, camZ: 2.6, fov: 36 }), {
  envMap: stage.envMap,
});

start();
