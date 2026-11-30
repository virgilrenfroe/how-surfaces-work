import { mountLesson } from '../lib/stage.mjs';
import {
  minimumRetroreflection,
  sheetingRatio,
  mirrorReturn,
  signReturn,
  whiteOnRedPasses,
  whiteOnRedContrast,
  MUTCD_WHITE_ON_RED,
  FHWA_TABLE1,
} from '../lib/optics.mjs';

const stage = mountLesson({ accent: '#ff5a1f', clear: 0x050505 });
const { THREE, makeScene, makeHeroPost, bindHeroPointer, fitHero, start } = stage;

const GEOM = {
  head: { observation: 0, entrance: 0, label: 'Head-on. This is not a specification angle. The mirror flash is the lesson. The sign is drawn with the 0.2° / −4° minimum so the two faces can be compared. That number is not a measurement at 0°.' },
  meter: { observation: 0.2, entrance: -4, label: 'Meter geometry from the FHWA table: 0.2° observation and −4° entrance. The eye is beside the lamp, off the mirror ray.' },
  'wide-obs': { observation: 0.5, entrance: -4, label: 'A wider observation angle at the same entrance. Type I and Type III have a pinned minimum here. Type XI does not, on this page.' },
  entrance: { observation: 0.2, entrance: 30, label: 'Entrance +30° at 0.2° observation. The lamp is far from head-on. Type I and Type III are pinned. Type XI is not.' },
  far: { observation: 0.5, entrance: 30, label: 'The widest pinned Type I and Type III cell on this page: 0.5° observation and +30° entrance.' },
};

const COLORS = {
  white: 0xf2efe6,
  yellow: 0xf0c93a,
  green: 0x1c7a42,
  red: 0xc4322f,
};

const state = {
  geom: 'meter',
  type: 'III',
  color: 'white',
};

function pose() {
  return GEOM[state.geom];
}

function pinnedAtPose() {
  const { observation, entrance } = pose();
  return minimumRetroreflection(state.type, state.color, observation, entrance);
}

function signMinimumForPicture() {
  const direct = pinnedAtPose();
  if (direct !== null) return { ra: direct, borrowed: false };
  const meter = minimumRetroreflection(state.type, state.color, 0.2, -4);
  return { ra: meter, borrowed: true };
}

function frameOrtho(camera) {
  const aspect = Math.max(0.7, camera.userData.aspect || 1.4);
  const halfH = 1.45;
  camera.left = -halfH * aspect;
  camera.right = halfH * aspect;
  camera.top = halfH;
  camera.bottom = -halfH;
  camera.updateProjectionMatrix();
}

function useOrtho(scene) {
  const camera = new THREE.OrthographicCamera(-2, 2, 1.5, -1.5, 0.1, 40);
  camera.userData.aspect = 1.4;
  scene.userData.camera = camera;
  return camera;
}

function placeRig(camera, light, bulb, entranceDeg, observationDeg) {
  const ent = (entranceDeg * Math.PI) / 180;
  const eye = ((entranceDeg + observationDeg) * Math.PI) / 180;
  const dist = 8;
  light.position.set(Math.sin(ent) * dist, 0.15, Math.cos(ent) * dist);
  light.target.position.set(0, 0.15, 0);
  light.target.updateMatrixWorld();
  camera.position.set(Math.sin(eye) * dist, 0.15, Math.cos(eye) * dist);
  camera.lookAt(0, 0.15, 0);
  camera.up.set(0, 1, 0);
  frameOrtho(camera);
  if (bulb) bulb.position.set(Math.sin(ent) * 1.55, 0.95, Math.cos(ent) * 1.55);
}

function makePlate(color, mirror) {
  const mat = new THREE.MeshPhysicalMaterial({
    color,
    metalness: mirror ? 1 : 0,
    roughness: mirror ? 0.015 : 0.55,
    envMapIntensity: 0,
    clearcoat: 0,
  });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.15, 0.06), mat);
  return { mesh, mat };
}

function pattern(kind) {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f4efe6';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = 'rgba(20,16,12,0.45)';
  if (kind === 'XI') {
    for (let y = 8; y < size; y += 18) {
      for (let x = 8; x < size; x += 18) {
        ctx.beginPath();
        ctx.moveTo(x, y + 12);
        ctx.lineTo(x + 7, y);
        ctx.lineTo(x + 14, y + 12);
        ctx.fill();
      }
    }
  } else {
    const step = kind === 'I' ? 16 : 11;
    const r = kind === 'I' ? 4.5 : 2.6;
    for (let y = step / 2; y < size; y += step) {
      for (let x = step / 2; x < size; x += step) {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

const textures = { I: pattern('I'), III: pattern('III'), XI: pattern('XI') };

function buildPair(scene, includeBulb) {
  scene.environment = null;
  const mirror = makePlate(0xd8dde6, true);
  const sign = makePlate(0xf2efe6, false);
  mirror.mesh.position.set(-0.85, 0.15, 0);
  sign.mesh.position.set(0.85, 0.15, 0);
  const light = new THREE.DirectionalLight(0xfff4e4, 8);
  scene.add(light, light.target);
  scene.add(new THREE.AmbientLight(0x221c18, 0.05));
  let bulb = null;
  if (includeBulb) {
    bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xffe1a8 })
    );
    scene.add(bulb);
  }
  scene.add(mirror.mesh, sign.mesh);
  const stand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.04, 0.04, 1.1, 8),
    new THREE.MeshStandardMaterial({ color: 0x2a2622, roughness: 0.8, metalness: 0.1 })
  );
  stand.position.set(0.85, -0.55, 0);
  const stand2 = stand.clone();
  stand2.position.x = -0.85;
  scene.add(stand, stand2);
  scene.userData.controls.enabled = false;
  scene.userData.parts = { mirror, sign, light, bulb };
  scene.userData.update = () => {
    const { observation, entrance } = pose();
    const sweep = scene.userData.heroPost
      ? (stage.reducedMotion ? -4 : null)
      : entrance;
    if (sweep === null) return;
    placeRig(scene.userData.camera, light, bulb, sweep, scene.userData.heroPost ? 0.2 : observation);
  };
  return scene.userData.parts;
}

const heroPost = makeHeroPost('#ff5a1f');
const hero = makeScene('[data-scene="hero"]', { room: false, background: null, camZ: 4.4, fov: 36 });
hero.background = null;
buildPair(hero, true);
hero.userData.heroPost = heroPost;
useOrtho(hero);
hero.userData.update = (t) => {
  const sweep = stage.reducedMotion ? -4 : Math.sin(t * 0.45) * 22;
  const parts = hero.userData.parts;
  const camera = hero.userData.camera;
  const ent = (sweep * Math.PI) / 180;
  camera.position.set(Math.sin(ent) * 8, 0.15, Math.cos(ent) * 8);
  camera.lookAt(0, 0.15, 0);
  frameOrtho(camera);
  parts.light.position.set(Math.sin(ent) * 8, 0.15, Math.cos(ent) * 8);
  parts.light.target.position.set(0, 0.15, 0);
  parts.light.target.updateMatrixWorld();
  if (parts.bulb) parts.bulb.position.set(Math.sin(ent) * 1.7, 0.95, Math.cos(ent) * 1.7);
  const mirror = mirrorReturn(sweep, 0);
  const ra = minimumRetroreflection('XI', 'white', 0.2, -4);
  parts.sign.mat.color.setHex(COLORS.white);
  parts.sign.mat.emissive.setHex(COLORS.white);
  parts.sign.mat.emissiveIntensity = 0.28 + 0.45 * signReturn(ra);
  parts.sign.mat.roughness = 0.45;
  parts.light.intensity = 1.4 + mirror * 6;
};
bindHeroPointer(hero.userData.element, heroPost);

const compare = makeScene('[data-scene="compare"]', { room: false, bg: 0x100e0c, camZ: 4.6, fov: 36 });
useOrtho(compare);
buildPair(compare, true);

const sheet = makeScene('[data-scene="sheet"]', { room: false, bg: 0x100e0c, camZ: 3.3, camY: 0.4, fov: 36 });
sheet.environment = null;
sheet.userData.controls.enabled = false;
const face = new THREE.Mesh(
  new THREE.BoxGeometry(1.5, 1.5, 0.07),
  new THREE.MeshPhysicalMaterial({
    color: 0xf2efe6,
    roughness: 0.5,
    metalness: 0,
    envMapIntensity: 0,
    map: textures.III,
  })
);
sheet.add(face);
sheet.add(new THREE.AmbientLight(0xffffff, 0.25));
const sheetLight = new THREE.DirectionalLight(0xfff4e4, 2);
sheetLight.position.set(0.4, 1.4, 3);
sheet.add(sheetLight);
sheet.userData.update = () => {
  fitHero(sheet, 1.15);
  sheet.userData.camera.position.y += 0.05;
};

const mirrorOut = document.getElementById('mirror-out');
const signOut = document.getElementById('sign-out');
const poseNote = document.getElementById('pose-note');
const raOut = document.getElementById('ra-out');
const ratioOut = document.getElementById('ratio-out');
const raNote = document.getElementById('ra-note');

function sync() {
  const { observation, entrance, label } = pose();
  const parts = compare.userData.parts;
  placeRig(compare.userData.camera, parts.light, parts.bulb, entrance, observation);
  const mirror = mirrorReturn(entrance, observation);
  const picture = signMinimumForPicture();
  const sign = signReturn(picture.ra);
  parts.mirror.mat.color.set(0xd5dbe4);
  parts.sign.mat.color.setHex(COLORS[state.color]);
  parts.sign.mat.emissive.setHex(COLORS[state.color]);
  parts.sign.mat.emissiveIntensity = 0.15 + 2.8 * sign;
  parts.sign.mat.map = textures[state.type];
  parts.sign.mat.roughness = state.type === 'XI' ? 0.35 : 0.62;
  mirrorOut.textContent = mirror.toFixed(2);
  signOut.textContent = sign.toFixed(2);

  const direct = pinnedAtPose();
  if (direct === null) {
    poseNote.textContent = `${label} No pinned minimum for Type ${state.type} ${state.color} at this pose. The sign is using ${picture.ra} cd/lx/m² from the 0.2° / −4° cell, and the readout says so.`;
  } else {
    poseNote.textContent = `${label} Pinned minimum for this type and color: ${direct} cd/lx/m². Mirror return ${mirror.toFixed(3)}. Sign picture ${sign.toFixed(3)}, scaled so Type XI white at its pinned minimum is 1.`;
  }

  const meterWhiteI = minimumRetroreflection('I', 'white', 0.2, -4);
  const meterWhiteIII = minimumRetroreflection('III', 'white', 0.2, -4);
  const meterHere = minimumRetroreflection(state.type, state.color, 0.2, -4);
  ratioOut.textContent = sheetingRatio(meterWhiteIII, meterWhiteI).toFixed(2);
  if (state.geom === 'meter' || direct !== null) {
    raOut.textContent = direct === null ? '—' : String(direct);
  } else {
    raOut.textContent = '—';
  }
  if (direct === null) {
    raNote.textContent = `Type ${state.type} ${state.color} has no pinned cell at ${observation}° / ${entrance}°. Its 0.2° / −4° minimum is ${meterHere} cd/lx/m². Type III white over Type I white is ${meterWhiteIII}/${meterWhiteI}.`;
  } else {
    raNote.textContent = `Minimum R_A = ${direct} cd/lx/m² for Type ${state.type} ${state.color} at ${observation}° observation and ${entrance}° entrance. Units stay cd/lx/m². Type III / Type I white at the meter geometry is ${meterWhiteIII} / ${meterWhiteI}.`;
  }

  face.material.color.setHex(COLORS[state.color]);
  face.material.emissive.setHex(COLORS[state.color]);
  face.material.map = textures[state.type];
  const faceRa = direct === null ? meterHere : direct;
  face.material.emissiveIntensity = 0.12 + 2.4 * signReturn(faceRa);

  document.querySelectorAll('[data-geom]').forEach((button) => {
    const offAxis = button.dataset.geom !== 'head' && button.dataset.geom !== 'meter';
    const blocked = state.type === 'XI' && offAxis;
    button.disabled = blocked;
    button.setAttribute('aria-pressed', String(button.dataset.geom === state.geom));
  });
}

document.querySelectorAll('[data-geom]').forEach((button) => {
  button.addEventListener('click', () => {
    if (button.disabled) return;
    state.geom = button.dataset.geom;
    sync();
  });
});
document.querySelectorAll('[data-type]').forEach((button) => {
  button.addEventListener('click', () => {
    state.type = button.dataset.type;
    if (state.type === 'XI' && state.geom !== 'head' && state.geom !== 'meter') state.geom = 'meter';
    document.querySelectorAll('[data-type]').forEach((other) => {
      other.setAttribute('aria-pressed', String(other === button));
    });
    sync();
  });
});
document.querySelectorAll('[data-color]').forEach((button) => {
  button.addEventListener('click', () => {
    state.color = button.dataset.color;
    document.querySelectorAll('[data-color]').forEach((other) => {
      other.setAttribute('aria-pressed', String(other === button));
    });
    sync();
  });
});

const pass = whiteOnRedPasses(MUTCD_WHITE_ON_RED.whiteMin, MUTCD_WHITE_ON_RED.redMin);
const fail = whiteOnRedPasses(20, MUTCD_WHITE_ON_RED.redMin);
document.getElementById('contrast-ok').textContent = whiteOnRedContrast(35, 7).toFixed(2);
document.getElementById('contrast-bad').textContent = whiteOnRedContrast(20, 7).toFixed(2);
document.getElementById('contrast-pass').textContent = pass ? 'Pass' : 'Fail';
document.getElementById('contrast-pass').className = pass ? 'pass' : 'fail';
document.getElementById('contrast-fail').textContent = fail ? 'Pass' : 'Fail';
document.getElementById('contrast-fail').className = fail ? 'pass' : 'fail';
document.getElementById('mutcd-note').textContent = `Maintained floors ${MUTCD_WHITE_ON_RED.whiteMin} and ${MUTCD_WHITE_ON_RED.redMin}, contrast at least ${MUTCD_WHITE_ON_RED.contrastMin}:1. White 35 over red 7 is ${whiteOnRedContrast(35, 7).toFixed(2)}, so it passes. White 20 over red 7 is ${whiteOnRedContrast(20, 7).toFixed(2)}, so it fails. Black-on-white white floor is ${MUTCD_WHITE_ON_RED.blackOnWhiteMin}. Source: ${FHWA_TABLE1.source}`;

sync();

window.__HSW = {
  renderer: stage.renderer,
  canvas: stage.canvas,
  scenes: stage.scenes,
  heroPost,
  get frameCount() { return stage.frameCount; },
  get reducedMotion() { return stage.reducedMotion; },
  webglContexts: () => document.querySelectorAll('canvas').length,
  state,
  mirrorReturn,
  signReturn,
  minimumRetroreflection,
  pinnedAtPose,
};

start();
