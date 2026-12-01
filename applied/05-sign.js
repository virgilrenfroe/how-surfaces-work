import * as THREE from 'three';
import {
  yawMatrix,
  apply4,
  asPoint,
  asDirection,
  unit3,
  dot3,
  reflectTravel,
  householderMatrix,
  det3,
  lambertTravel,
  waterFilmFresnelFromTravel,
  WATER_FILM_N,
  leknerWetAlbedoEnds,
  ASPHALT_MODEL_N_SOLID,
  daimonWaterN,
  ALBEDO_GUIDANCE,
  minimumRetroreflection,
  retroPictureReturn,
  RETRO_VIEW_POWER,
  FHWA_TABLE1,
} from '../assets/optics-core.mjs';
import { CAR_LOCAL, makeRetro } from '../assets/night-road/scene/shared.mjs';
import { buildNightEnvironment, loadNightSky } from '../assets/night-road/scene/environment.mjs';
import { createRoad } from '../assets/night-road/scene/road.mjs';
import { dressStreet } from '../assets/night-road/scene/street.mjs';
import { createSigns } from '../assets/night-road/scene/signs.mjs';
import { loadSedan } from '../assets/night-road/scene/car.mjs';

const CREDIT = '"Generic passenger car pack" (https://skfb.ly/6sUFy) by Comrade1280, licensed under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Sedan extracted, re-textured and recoloured for this lesson.';

const errEl = document.getElementById('err');
function showErr(text) {
  if (!errEl) return;
  errEl.hidden = false;
  errEl.style.display = 'block';
  errEl.textContent = text;
}

const $ = (id) => document.getElementById(id);
const f2 = (value) => (Math.abs(value) < 0.005 ? '0.00' : value.toFixed(2));
const f3 = (value) => value.toFixed(3);

let reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
try {
  window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', (event) => {
    reducedMotion = event.matches;
    if (reducedMotion) {
      state.live = false;
      $('live').checked = false;
    }
  });
} catch (_) {}

const phoneWidth = () => window.innerWidth < 700;
const state = {
  tx: 0,
  tz: 0,
  deg: 12,
  wet: 1,
  live: !reducedMotion && !phoneWidth(),
};

const nWater = daimonWaterN();
const dryAsphalt = ALBEDO_GUIDANCE.dryAsphalt;
const wetEnds = leknerWetAlbedoEnds(dryAsphalt[0], dryAsphalt[1], ASPHALT_MODEL_N_SOLID, nWater);
const typeI = minimumRetroreflection('I', 'white', 0.2, -4);
const typeIII = minimumRetroreflection('III', 'white', 0.2, -4);
const typeXI = minimumRetroreflection('XI', 'white', 0.2, -4);

const MOON_LOCAL = unit3([-0.48, -0.74, 0.32]);
const LAMPS_LOCAL = [
  [CAR_LOCAL[0] - 0.62, 0.63, CAR_LOCAL[2] + 1.95],
  [CAR_LOCAL[0] + 0.62, 0.63, CAR_LOCAL[2] + 1.95],
];
const HIT_LOCAL = [CAR_LOCAL[0], 0.02, CAR_LOCAL[2] + 4.4];
const SIGNS = [
  { x: 4.55, z: 8, type: 'I', ra: typeI, tile: 0 },
  { x: 4.55, z: 16, type: 'III', ra: typeIII, tile: 1 },
  { x: 4.55, z: 24, type: 'XI', ra: typeXI, tile: 2 },
  { x: 4.55, z: 32, type: 'I', ra: typeI, tile: 0 },
  { x: -4.55, z: 12, type: 'XI', ra: typeXI, tile: 2 },
];

const canvas = $('c');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false,
  });
} catch (_) {
  showErr('The 3D view could not start. Reload the page, or try another browser.');
}
if (!renderer) throw new Error('No WebGL renderer');

renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.35;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setClearColor(0x070b14, 1);

function pixelRatio() {
  const dpr = window.devicePixelRatio || 1;
  const mobile = phoneWidth() || window.matchMedia('(pointer: coarse)').matches;
  return mobile ? Math.min(dpr, 1.5) : Math.min(dpr, 2);
}

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x0a0f18, 0.028);
scene.environmentIntensity = 1.6;
scene.backgroundIntensity = 0.05;
scene.backgroundRotation = new THREE.Euler(0, 2.6, 0);
scene.add(new THREE.HemisphereLight(0x8aa4c8, 0x1a140e, 0.82));
const fill = new THREE.DirectionalLight(0xd5e4f5, 0.55);
fill.position.set(-8, 4.5, 9);
scene.add(fill);
const bounce = new THREE.DirectionalLight(0x6d7c94, 0.28);
bounce.position.set(6, 3.2, -4);
scene.add(bounce);

const far = new THREE.Mesh(
  new THREE.PlaneGeometry(400, 400),
  new THREE.MeshStandardMaterial({ color: 0x0c0e10, roughness: 1 }),
);
far.rotation.x = -Math.PI / 2;
far.position.y = -0.02;
far.receiveShadow = true;
scene.add(far);

const block = new THREE.Group();
block.matrixAutoUpdate = false;
scene.add(block);

const retro = makeRetro();
retro.uEye.value = new THREE.Vector3();
retro.uLampA.value = new THREE.Vector3();
retro.uLampB.value = new THREE.Vector3();
retro.uAim.value = new THREE.Vector3(0, 0, 1);
retro.uWet.value = state.wet;

const manager = new THREE.LoadingManager();
const texLoader = new THREE.TextureLoader(manager);
const phoneNow = phoneWidth();
const road = createRoad({ block, loader: texLoader, retro, phone: phoneNow, renderer });
const street = dressStreet({ block, loader: texLoader, retro, phone: phoneNow, manager });
createSigns({ block, signs: SIGNS, retro, power: RETRO_VIEW_POWER, xi: typeXI });

const car = new THREE.Group();
car.position.set(CAR_LOCAL[0], CAR_LOCAL[1], CAR_LOCAL[2]);
block.add(car);

const moon = new THREE.DirectionalLight(0xa9bcff, 0.72);
moon.castShadow = true;
const shadowSize = phoneNow ? 1024 : 2048;
moon.shadow.mapSize.set(shadowSize, shadowSize);
moon.shadow.camera.left = -14;
moon.shadow.camera.right = 14;
moon.shadow.camera.top = 14;
moon.shadow.camera.bottom = -14;
moon.shadow.camera.near = 1;
moon.shadow.camera.far = 70;
moon.shadow.bias = -0.0004;
moon.shadow.normalBias = 0.02;
scene.add(moon, moon.target);

const lamps = [0, 1].map(() => {
  const spot = new THREE.SpotLight(0xfff1dc, 220, 36, 0.42, 0.5, 1.4);
  spot.castShadow = false;
  scene.add(spot, spot.target);
  return spot;
});

function glowTexture() {
  const canvasEl = document.createElement('canvas');
  canvasEl.width = canvasEl.height = 128;
  const g = canvasEl.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)');
  r.addColorStop(0.18, 'rgba(255,255,255,0.45)');
  r.addColorStop(0.45, 'rgba(255,255,255,0.08)');
  r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvasEl);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
const glowMap = glowTexture();
function makeGlow(color, size) {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowMap,
    color,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  }));
  sprite.scale.setScalar(size);
  scene.add(sprite);
  return sprite;
}
const headGlows = [makeGlow(0xfff4e6, 0.85), makeGlow(0xfff4e6, 0.85)];
const lampGlows = street.lampLights.map(() => makeGlow(0xffc27a, 1.15));

const beamMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  side: THREE.DoubleSide,
  uniforms: { uCol: { value: new THREE.Color(1, 0.94, 0.82) } },
  vertexShader: `varying float vT; varying vec3 vN; varying vec3 vV;
    void main(){ vT = 1.0 - (position.y/12.0 + 0.5); vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
  fragmentShader: `uniform vec3 uCol; varying float vT; varying vec3 vN; varying vec3 vV;
    void main(){ float rim = pow(abs(dot(normalize(vN),normalize(vV))),1.2); float a = 0.12*rim*(1.0-vT); gl_FragColor = vec4(uCol*a, 1.0); }`,
});
const beamGeo = new THREE.ConeGeometry(1.15, 16, 18, 1, true);
beamGeo.rotateX(-Math.PI / 2);
beamGeo.translate(0, 0, 8);
const beams = [0, 1].map(() => {
  const mesh = new THREE.Mesh(beamGeo, beamMat);
  mesh.renderOrder = 3;
  scene.add(mesh);
  return mesh;
});
function poolTexture() {
  const canvasEl = document.createElement('canvas');
  canvasEl.width = 128;
  canvasEl.height = 512;
  const g = canvasEl.getContext('2d');
  const img = g.createImageData(128, 512);
  for (let y = 0; y < 512; y += 1) {
    for (let x = 0; x < 128; x += 1) {
      const u = (x - 64) / 46;
      const v = y / 512;
      const fall = Math.exp(-u * u) * Math.exp(-v * 1.6) * (1 - v);
      const i = (y * 128 + x) * 4;
      img.data[i] = 255;
      img.data[i + 1] = 236;
      img.data[i + 2] = 196;
      img.data[i + 3] = Math.max(0, Math.min(255, fall * 160));
    }
  }
  g.putImageData(img, 0, 0);
  const texture = new THREE.CanvasTexture(canvasEl);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
const poolMat = new THREE.MeshBasicMaterial({
  map: poolTexture(),
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  opacity: 0.22,
});
const poolGeo = new THREE.PlaneGeometry(1.05, 6.5);
poolGeo.translate(0, 4.5, 0);
const pools = [0, 1].map(() => {
  const mesh = new THREE.Mesh(poolGeo, poolMat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = 2;
  scene.add(mesh);
  return mesh;
});

let hdrTex = null;
let envMap = null;
let envBuilt = false;
function rebuildEnvironment() {
  if (!hdrTex || !renderer) return;
  if (envMap) envMap.dispose();
  envMap = buildNightEnvironment(renderer, {
    hdr: hdrTex,
    lampHeads: street.lampHeads,
    carPos: new THREE.Vector3(CAR_LOCAL[0], 0, CAR_LOCAL[2]),
  });
  scene.environment = envMap;
  scene.background = hdrTex;
  envBuilt = true;
}
loadNightSky(manager).then((texture) => {
  hdrTex = texture;
}).catch(() => {});

loadSedan({
  manager,
  carGroup: car,
  block,
  url: new URL('../assets/night-road/sedan.glb', import.meta.url).href,
}).then(({ lamps: measured }) => {
  measured.forEach((point, index) => {
    LAMPS_LOCAL[index][0] = point[0];
    LAMPS_LOCAL[index][1] = point[1];
    LAMPS_LOCAL[index][2] = point[2];
  });
}).catch(() => showErr('The car could not be loaded. Reload the page.'));

const camera = new THREE.PerspectiveCamera(36, 1, 0.15, 220);
function frameCamera(width, height) {
  const aspect = width / Math.max(1, height);
  const rest = yawMatrix(0, 0, 0, state.deg);
  const focus = apply4(rest, asPoint([CAR_LOCAL[0], 0.55, CAR_LOCAL[2]]));
  if (aspect < 0.85) {
    camera.fov = 48;
    camera.position.set(focus[0] - 3.5, 1.8, focus[2] + 8.6);
    camera.lookAt(focus[0] + 0.85, 0.62, focus[2] + 1.6);
    camera.clearViewOffset();
  } else {
    camera.fov = 33;
    camera.position.set(focus[0] - 7.8, 2.15, focus[2] + 9.8);
    camera.lookAt(focus[0] + 4.6, 0.55, focus[2] + 0.5);
    camera.clearViewOffset();
  }
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
}

function resize() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  renderer.setPixelRatio(pixelRatio());
  renderer.setSize(width, height, false);
  frameCamera(width, height);
  road.resizePuddle();
}
window.addEventListener('resize', resize);
resize();

const vecRows = $('vec-rows');
vecRows.innerHTML = [
  ['lamp', 'Headlight', '1'],
  ['moon', 'Moonlight', '0'],
  ['bounce', 'Bounce r', '0'],
].map(([key, label, w]) => `<tr data-k="${key}"><td>${label}</td><td>${w}</td><td></td></tr>`).join('');
const cell = (key) => vecRows.querySelector(`tr[data-k="${key}"] td:last-child`);

function fill4(table, matrix) {
  const rows = table.tBodies[0].rows;
  for (let r = 0; r < 4; r += 1) {
    for (let c = 0; c < 4; c += 1) rows[r].cells[c].textContent = f2(matrix[c * 4 + r]);
  }
}
function fill3(table, matrix) {
  const rows = table.tBodies[0].rows;
  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 3; c += 1) rows[r].cells[c].textContent = f2(matrix[c * 3 + r]);
  }
}

function syncSliders() {
  $('tx').value = state.tx;
  $('tz').value = state.tz;
  $('deg').value = state.deg;
  $('wet').value = state.wet;
  $('tx-out').textContent = f2(state.tx);
  $('tz-out').textContent = f2(state.tz);
  $('deg-out').textContent = `${Math.round(state.deg)}°`;
  $('wet-out').textContent = state.wet.toFixed(2);
}
['tx', 'tz', 'deg', 'wet'].forEach((key) => {
  $(key).addEventListener('input', () => {
    state[key] = Number($(key).value);
    state.live = false;
    $('live').checked = false;
    syncSliders();
  });
  $(key).addEventListener('change', () => {
    state[key] = Number($(key).value);
    syncSliders();
  });
});
$('live').checked = state.live;
$('live').addEventListener('change', () => { state.live = $('live').checked && !reducedMotion; });

const reading = {
  det: -1,
  fresnel: 0,
  albedo: [dryAsphalt[0], dryAsphalt[1]],
  moon: MOON_LOCAL,
  lamp: LAMPS_LOCAL[0],
  calls: 0,
  tris: 0,
  dpr: pixelRatio(),
};

function apply() {
  const matrix = yawMatrix(state.tx, 0, state.tz, state.deg);
  block.matrix.fromArray(matrix);
  block.matrixWorldNeedsUpdate = true;
  block.updateMatrixWorld(true);

  const origin = apply4(matrix, asPoint([0, 0, 0]));
  const moonWorld = unit3(apply4(matrix, asDirection(MOON_LOCAL)));
  const center = new THREE.Vector3(origin[0], 0.4, origin[2]);
  moon.target.position.copy(center);
  moon.position.set(center.x - moonWorld[0] * 28, -moonWorld[1] * 28, center.z - moonWorld[2] * 28);
  moon.target.updateMatrixWorld();

  const lampWorld = LAMPS_LOCAL.map((local) => apply4(matrix, asPoint(local)));
  const aim = apply4(matrix, asDirection([0, -0.08, 1]));
  const aimLen = Math.hypot(aim[0], aim[1], aim[2]) || 1;
  retro.uAim.value.set(aim[0] / aimLen, aim[1] / aimLen, aim[2] / aimLen);
  lampWorld.forEach((world, index) => {
    lamps[index].position.set(world[0], world[1], world[2]);
    lamps[index].target.position.set(world[0] + aim[0] * 18, world[1] + aim[1] * 18, world[2] + aim[2] * 18);
    lamps[index].target.updateMatrixWorld();
    headGlows[index].position.set(world[0], world[1], world[2]);
    beams[index].position.set(world[0], world[1], world[2]);
    beams[index].lookAt(lamps[index].target.position);
    const flat = Math.hypot(aim[0], aim[2]) || 1;
    pools[index].position.set(world[0], origin[1] + 0.03, world[2]);
    pools[index].rotation.y = Math.atan2(aim[0] / flat, aim[2] / flat);
  });
  street.lampLights.forEach((spot, index) => {
    spot.getWorldPosition(lampGlows[index].position);
  });

  const hit = apply4(matrix, asPoint(HIT_LOCAL));
  const normal = unit3(apply4(matrix, asDirection([0, 1, 0])));
  const travel = unit3([
    hit[0] - lampWorld[0][0],
    hit[1] - lampWorld[0][1],
    hit[2] - lampWorld[0][2],
  ]);
  const reflected = reflectTravel(travel, normal);
  const house = householderMatrix(normal);
  const eyeTravel = [
    hit[0] - camera.position.x,
    hit[1] - camera.position.y,
    hit[2] - camera.position.z,
  ];
  const fresnel = waterFilmFresnelFromTravel(normal, eyeTravel);
  retro.uWet.value = state.wet;
  retro.uEye.value.copy(camera.position);
  retro.uLampA.value.set(lampWorld[0][0], lampWorld[0][1], lampWorld[0][2]);
  retro.uLampB.value.set(lampWorld[1][0], lampWorld[1][1], lampWorld[1][2]);

  const low = dryAsphalt[0] + (wetEnds.lowDry - dryAsphalt[0]) * state.wet;
  const high = dryAsphalt[1] + (wetEnds.highDry - dryAsphalt[1]) * state.wet;

  fill4($('matrix'), matrix);
  cell('lamp').textContent = `${f2(lampWorld[0][0])}, ${f2(lampWorld[0][1])}, ${f2(lampWorld[0][2])}`;
  cell('moon').textContent = `${f2(moonWorld[0])}, ${f2(moonWorld[1])}, ${f2(moonWorld[2])}`;
  cell('bounce').textContent = `${f2(reflected[0])}, ${f2(reflected[1])}, ${f2(reflected[2])}`;
  fill3($('house'), house);
  const determinant = det3(house);
  $('det').textContent = f2(determinant);
  $('film').textContent = `n = ${WATER_FILM_N.toFixed(2)} · ${f3(fresnel)}`;
  $('albedo').textContent = `${f3(low)}–${f3(high)}`;
  $('albedo-note').textContent = state.wet > 0
    ? `Model on ${dryAsphalt[0].toFixed(2)}–${dryAsphalt[1].toFixed(2)}, solid index ${ASPHALT_MODEL_N_SOLID}. Picture uses the low end. Not a measured wet asphalt.`
    : `Dry guidance ${dryAsphalt[0].toFixed(2)}–${dryAsphalt[1].toFixed(2)}. Picture uses the low end.`;

  const best = { I: 0, III: 0, XI: 0 };
  SIGNS.forEach((sign) => {
    const world = apply4(matrix, asPoint([sign.x, 2.05, sign.z]));
    const toEye = unit3([
      camera.position.x - world[0],
      camera.position.y - world[1],
      camera.position.z - world[2],
    ]);
    let align = 0;
    lampWorld.forEach((lamp) => {
      const toLamp = unit3([lamp[0] - world[0], lamp[1] - world[1], lamp[2] - world[2]]);
      align = Math.max(align, Math.max(0, dot3(toEye, toLamp)));
    });
    best[sign.type] = Math.max(best[sign.type], retroPictureReturn(sign.ra, align));
  });
  $('signs').textContent = `Type I ${typeI} · III ${typeIII} · XI ${typeXI} ${FHWA_TABLE1.unit}. Picture I ${f2(best.I)} · III ${f2(best.III)} · XI ${f2(best.XI)}.`;
  $('sheet-summary').textContent = `Headlights move. Moonlight holds. Film ${f2(fresnel)}.`;
  $('sources').textContent = `Headlights are points (w = 1) and moonlight is a direction (w = 0), placed from this matrix rather than parented to the car. Bounce: r = d − 2(d·n)n, with d the way the light travels, so Lambert brightness is max(0, −n·d) = ${f2(lambertTravel(normal, travel))}. Film: unpolarized Fresnel at n = ${WATER_FILM_N}, the three-digit water index. The wet lesson’s pinned water is ${nWater.toFixed(5)}. Asphalt: the dry guidance range ${dryAsphalt[0].toFixed(2)}–${dryAsphalt[1].toFixed(2)} from the albedo lesson. No measured wet-asphalt albedo is used. Signs: FHWA Table 1 and ASTM D4956, white minima ${typeI} / ${typeIII} / ${typeXI} ${FHWA_TABLE1.unit} at 0.2° and −4°. The picture shrinks as the headlight leaves your eye. It is not a new table cell. The near row is Type I, then III, then XI. Cabin glass uses index 1.5, so straight-on reflectance is 0.04. The paint carries a clear coat. ${CREDIT} Road, lamps, plants, walls, and the night sky are CC0.`;

  reading.det = determinant;
  reading.fresnel = fresnel;
  reading.albedo = [low, high];
  reading.moon = moonWorld;
  reading.lamp = lampWorld[0];
  reading.lampsLocal = LAMPS_LOCAL.map((point) => point.slice());
  reading.normal = normal;
  reading.travel = travel;
  reading.reflected = reflected;
  reading.best = best;
}

function livePose(t) {
  state.tx = 1.1 * Math.sin(t * 0.33);
  state.tz = 0.45 * Math.sin(t * 0.21 + 0.6);
  state.deg = 16 * Math.sin(t * 0.17);
  syncSliders();
}

let contextLost = false;
let visible = !document.hidden;
let frames = 0;

function loop(now) {
  if (!visible || contextLost) return;
  const t = now * 0.001;
  if (state.live && !reducedMotion) livePose(t);
  if (hdrTex && !envBuilt) rebuildEnvironment();
  apply();
  renderer.render(scene, camera);
  reading.calls = renderer.info.render.calls;
  reading.tris = renderer.info.render.triangles;
  reading.dpr = renderer.getPixelRatio();
  frames += 1;
}

canvas.addEventListener('webglcontextlost', (event) => {
  event.preventDefault();
  contextLost = true;
  renderer.setAnimationLoop(null);
  showErr('The picture stopped. Reload the page.');
});
canvas.addEventListener('webglcontextrestored', () => {
  contextLost = false;
  envBuilt = false;
  resize();
  renderer.setAnimationLoop(loop);
});
document.addEventListener('visibilitychange', () => {
  visible = !document.hidden;
  if (visible && !contextLost) renderer.setAnimationLoop(loop);
  else renderer.setAnimationLoop(null);
});

const sheetToggle = $('sheet-toggle');
sheetToggle.addEventListener('click', () => {
  const open = !document.getElementById('card').classList.contains('is-open');
  document.getElementById('card').classList.toggle('is-open', open);
  sheetToggle.setAttribute('aria-expanded', String(open));
});

syncSliders();
apply();
renderer.setAnimationLoop(loop);

window.__HSW = {
  renderer,
  canvas,
  scene,
  get frameCount() { return frames; },
  get reducedMotion() { return reducedMotion; },
  get contextLost() { return contextLost; },
  webglContexts: () => document.querySelectorAll('canvas').length,
  state,
  reading,
  lightsAreParented: () => lamps.some((light) => light.parent === block) || moon.parent === block,
};
