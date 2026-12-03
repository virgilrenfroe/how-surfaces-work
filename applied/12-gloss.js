import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { createStage, bindReadout, isPhone, frameSubject, subjectSpot } from '../assets/applied-stage.mjs';
import {
  GLOSS_FINISH,
  glossReading,
  MPI_GLOSS_LEVELS,
  mpiLevel,
} from '../assets/applied-readout.mjs';

bindReadout();

const BOOTH = 0xc5c4c0;
const stage = createStage(document.getElementById('scene'), {
  clear: BOOTH,
  exposure: 1.05,
  shotExposure: 1.25,
});
const { renderer, scene, camera, shot } = stage;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const phone = isPhone();
const motionParam = new URLSearchParams(window.location.search).get('motion');
const reduced = motionParam === 'reduce'
  || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (id) => document.getElementById(id);
const state = {
  finish: shot ? 'near40' : (reduced ? 'near40' : 'standard'),
  rough: shot ? GLOSS_FINISH.near40 : (reduced ? GLOSS_FINISH.near40 : GLOSS_FINISH.standard),
  touched: Boolean(shot) || reduced,
};

const tagEls = {
  20: document.querySelector('[data-tag="20"]'),
  60: document.querySelector('[data-tag="60"]'),
  85: document.querySelector('[data-tag="85"]'),
};
const tagPoint = new THREE.Vector3();
const tagWorld = {
  20: new THREE.Vector3(-0.18, 1.42, 0.06),
  60: new THREE.Vector3(0.02, 1.42, 0.06),
  85: new THREE.Vector3(0.22, 1.42, 0.06),
};

const subject = new THREE.Vector3(0.02, 1.08, 0.1);
const panelMat = new THREE.MeshPhysicalMaterial({
  color: 0xd8d2c6,
  roughness: 0,
  metalness: 0,
  envMapIntensity: 0.55,
  clearcoat: 0.35,
  clearcoatRoughness: 0.2,
});
const glassMat = new THREE.MeshPhysicalMaterial({
  color: 0x050608,
  roughness: 0,
  metalness: 0,
  envMapIntensity: 1.15,
  clearcoat: 1,
  clearcoatRoughness: 0.02,
});
let panelMesh = null;
let glassMesh = null;
let lamp = null;
let lampTarget = null;
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const root = '../assets/applied/';
const tex = new THREE.TextureLoader();

function loadMap(name, color = false, repeat = [1, 1]) {
  const t = tex.load(root + name);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 8;
  return t;
}

function sheenLabel(g60) {
  const levels = MPI_GLOSS_LEVELS.levels;
  for (const level of levels) {
    const band = level.g60;
    if (!band) continue;
    if (band.above != null) {
      if (g60 > band.above) return level;
      continue;
    }
    const lo = band.min == null ? -Infinity : band.min;
    const hi = band.max == null ? Infinity : band.max;
    if (g60 >= lo && g60 <= hi) return level;
  }
  return null;
}

function adviceSentence(reading) {
  const g = reading.g60;
  if (reading.advice === 20) {
    return `The 60° reading is ${g.toFixed(0)} gloss units, higher than 70, so the next measurement is 20°.`;
  }
  if (reading.advice === 85) {
    return `The 60° reading is ${g.toFixed(0)} gloss units, lower than 10, so the next measurement is 85°.`;
  }
  return `The 60° reading is ${g.toFixed(0)} gloss units. Stay at 60°.`;
}

function paint() {
  const reading = glossReading(state.rough);
  panelMat.roughness = Math.min(1, 0.04 + reading.roughness * 0.92);
  panelMat.clearcoatRoughness = Math.min(1, 0.05 + reading.roughness * 0.85);
  panelMat.needsUpdate = true;

  const fmt = (n) => n.toFixed(1);
  $('gu20').textContent = fmt(reading.g20);
  $('gu60').textContent = fmt(reading.g60);
  $('gu85').textContent = fmt(reading.g85);
  $('m-gu60').textContent = fmt(reading.g60);
  $('m-advice').textContent = `${reading.advice}°`;
  $('finish-out').textContent = reading.roughness.toFixed(2);
  if ($('finish')) $('finish').value = String(reading.roughness);
  $('advice').textContent = adviceSentence(reading);

  document.querySelectorAll('[data-row]').forEach((row) => {
    const angle = Number(row.dataset.row);
    row.querySelector('td:last-child').classList.toggle('watch', angle === reading.advice);
  });
  Object.entries(tagEls).forEach(([angle, el]) => {
    if (!el) return;
    el.querySelector('[data-out]').textContent = fmt(reading[{ 20: 'g20', 60: 'g60', 85: 'g85' }[angle]]);
    el.classList.toggle('mine', Number(angle) === reading.advice);
  });

  const level = sheenLabel(reading.g60);
  if (reading.standard) {
    $('sheen-note').textContent = 'Black-glass standard. Every meter reads 100 because the published reflectance at that angle is defined as 100, not because F0 × 100 is 100.';
  } else if (level) {
    const band = level.g60;
    const bandText = band.above != null
      ? `above ${band.above}`
      : band.min != null && band.max != null
        ? `${band.min}–${band.max}`
        : band.max != null
          ? `${band.max} maximum`
          : `${band.min} minimum`;
    $('sheen-note').textContent = `This 60° reading sits with MPI ${level.mpi} ${level.label} (${bandText} at 60°). ${MPI_GLOSS_LEVELS.source}`;
  } else {
    $('sheen-note').textContent = MPI_GLOSS_LEVELS.source;
  }

  document.querySelectorAll('[data-finish]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.finish === state.finish));
  });
  return reading;
}

function setFinish(id, rough) {
  state.finish = id;
  state.rough = rough;
  state.touched = true;
  paint();
}

document.querySelectorAll('[data-finish]').forEach((button) => {
  button.addEventListener('click', () => {
    const id = button.dataset.finish;
    setFinish(id, GLOSS_FINISH[id]);
  });
});
$('finish').addEventListener('input', () => {
  const rough = Number($('finish').value);
  let id = 'custom';
  for (const [key, value] of Object.entries(GLOSS_FINISH)) {
    if (Math.abs(value - rough) < 0.005) id = key;
  }
  setFinish(id, rough);
});

function placeTags() {
  const w = shot === 'og' ? 1200 : window.innerWidth;
  const h = shot === 'og' ? 630 : window.innerHeight;
  Object.entries(tagEls).forEach(([angle, el]) => {
    if (!el) return;
    tagPoint.copy(tagWorld[angle]).project(camera);
    const x = (tagPoint.x * 0.5 + 0.5) * w;
    const y = (-tagPoint.y * 0.5 + 0.5) * h;
    el.style.transform = `translate(-50%, -100%) translate(${x}px, ${y}px)`;
    el.classList.toggle('on', tagPoint.z < 1);
  });
}

function frameCamera() {
  const spot = shot ? [0.5, 0.5] : (phone ? [0.5, 0.48] : subjectSpot(shot));
  frameSubject(camera, controls, {
    target: phone && !shot ? new THREE.Vector3(0.08, 1.18, 0.05) : subject,
    radius: phone ? 1.05 : 0.9,
    dir: new THREE.Vector3(0.55, 0.32, 1.2),
    fill: shot ? 0.9 : (phone ? 0.72 : 0.7),
    screen: spot,
  });
  if (shot === 'still') {
    camera.position.set(1.25, 1.32, 2.15);
    controls.target.set(0.12, 1.05, 0.02);
    controls.update();
  }
  if (shot === 'og') {
    camera.position.set(1.15, 1.25, 1.95);
    controls.target.set(0.12, 1.0, 0.02);
    controls.update();
  }
}

function buildHallway() {
  const plasterDiff = loadMap('painted_plaster_wall_diff.webp', true, [2.2, 1.6]);
  const plasterNor = loadMap('painted_plaster_wall_nor.webp', false, [2.2, 1.6]);

  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xb7b3aa,
    roughness: 0.92,
    metalness: 0,
    map: plasterDiff,
    normalMap: plasterNor,
    normalScale: new THREE.Vector2(0.35, 0.35),
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x8a8680, roughness: 0.7, metalness: 0.05 });
  const floorMat = new THREE.MeshStandardMaterial({ color: 0x6e6a64, roughness: 0.88, metalness: 0 });
  const rackMat = new THREE.MeshStandardMaterial({ color: 0x4a4d52, roughness: 0.55, metalness: 0.4 });

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6.5, 5.2), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0.2, 0, -0.4);
  floor.receiveShadow = true;
  scene.add(floor);

  const wall = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.7), wallMat);
  wall.position.set(0.1, 1.35, -0.55);
  wall.receiveShadow = true;
  scene.add(wall);

  const skirting = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.1, 0.04), trimMat);
  skirting.position.set(0.1, 0.05, -0.52);
  skirting.castShadow = true;
  scene.add(skirting);

  const door = new THREE.Group();
  const jambL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.15, 0.1), trimMat);
  const jambR = jambL.clone();
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 0.1), trimMat);
  jambL.position.set(-0.42, 1.075, 0);
  jambR.position.set(0.42, 1.075, 0);
  lintel.position.set(0, 2.15, 0);
  const doorLeaf = new THREE.Mesh(
    new THREE.BoxGeometry(0.78, 2.05, 0.04),
    new THREE.MeshStandardMaterial({ color: 0x9a968f, roughness: 0.78, metalness: 0 }),
  );
  doorLeaf.position.set(0, 1.025, -0.02);
  door.add(jambL, jambR, lintel, doorLeaf);
  door.position.set(-1.55, 0, -0.48);
  scene.add(door);

  panelMesh = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.95, 0.03), panelMat);
  panelMesh.position.set(0.08, 1.15, -0.48);
  panelMesh.castShadow = true;
  panelMesh.receiveShadow = true;
  scene.add(panelMesh);

  // Quiet steel edge on the panel under test.
  const edge = new THREE.Mesh(
    new THREE.BoxGeometry(0.74, 0.012, 0.012),
    new THREE.MeshStandardMaterial({ color: 0x5b7088, emissive: 0x5b7088, emissiveIntensity: 0.45, roughness: 0.45 }),
  );
  edge.position.set(0.08, 0.67, -0.46);
  scene.add(edge);

  glassMesh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.02), glassMat);
  glassMesh.position.set(0.58, 0.92, -0.47);
  glassMesh.castShadow = true;
  scene.add(glassMesh);
  const glassBase = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.03, 0.08), trimMat);
  glassBase.position.set(0.58, 0.795, -0.46);
  scene.add(glassBase);

  // Three meter bodies on the panel face.
  const meterBody = new THREE.BoxGeometry(0.11, 0.07, 0.05);
  const meterMat = new THREE.MeshStandardMaterial({ color: 0x2c2f33, roughness: 0.45, metalness: 0.55 });
  const meters = new THREE.InstancedMesh(meterBody, meterMat, 3);
  const dummy = new THREE.Object3D();
  [-0.18, 0.02, 0.22].forEach((x, i) => {
    dummy.position.set(0.08 + x, 1.48, -0.45);
    dummy.updateMatrix();
    meters.setMatrixAt(i, dummy.matrix);
  });
  meters.instanceMatrix.needsUpdate = true;
  meters.castShadow = true;
  scene.add(meters);

  // Rack of repeated test panels.
  const rack = new THREE.Group();
  rack.position.set(1.15, 0, 0.05);
  rack.rotation.y = -0.45;
  const postGeo = new THREE.BoxGeometry(0.04, 1.55, 0.04);
  const railGeo = new THREE.BoxGeometry(0.9, 0.03, 0.03);
  for (const x of [-0.4, 0.4]) {
    const post = new THREE.Mesh(postGeo, rackMat);
    post.position.set(x, 0.775, 0);
    post.castShadow = true;
    rack.add(post);
  }
  [0.35, 0.75, 1.15].forEach((y) => {
    const rail = new THREE.Mesh(railGeo, rackMat);
    rail.position.set(0, y, 0);
    rack.add(rail);
  });
  const sampleGeo = new THREE.BoxGeometry(0.18, 0.26, 0.02);
  const sampleMat = new THREE.MeshPhysicalMaterial({
    color: 0xcfc8bb,
    roughness: 0.35,
    metalness: 0,
    envMapIntensity: 0.5,
    clearcoat: 0.2,
  });
  const samples = new THREE.InstancedMesh(sampleGeo, sampleMat, 9);
  let n = 0;
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 3; col += 1) {
      dummy.position.set(-0.3 + col * 0.3, 0.52 + row * 0.4, 0.04);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      samples.setMatrixAt(n, dummy.matrix);
      n += 1;
    }
  }
  samples.instanceMatrix.needsUpdate = true;
  samples.castShadow = true;
  rack.add(samples);
  scene.add(rack);
}

function onPointer(event) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  if (!glassMesh) return;
  const hits = raycaster.intersectObject(glassMesh, false);
  if (hits.length) setFinish('standard', GLOSS_FINISH.standard);
}

renderer.domElement.addEventListener('pointerdown', onPointer);

camera.position.set(1.2, 1.4, 2.2);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.copy(subject);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.49;
controls.minDistance = 0.7;
controls.maxDistance = 3.2;
controls.update();

Promise.all([
  new RGBELoader().setDataType(THREE.FloatType).loadAsync(`${root}studio_small_09_1k.hdr`),
]).then(([hdr]) => {
  const ROOM_CAP = 4;
  const px = hdr.image.data;
  for (let k = 0; k < px.length; k += 1) if (px[k] > ROOM_CAP) px[k] = ROOM_CAP;
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(hdr).texture;
  scene.environmentIntensity = 0.55;
  pmrem.dispose();
  scene.background = new THREE.Color(BOOTH);

  buildHallway();

  scene.add(new THREE.HemisphereLight(0xf2f1ee, 0x6a6762, 0.45));
  lamp = new THREE.SpotLight(0xfff4e8, shot ? 28 : 22, 12, 0.42, 0.35, 1.1);
  lamp.position.set(1.1, 2.35, 1.4);
  lampTarget = new THREE.Object3D();
  lampTarget.position.copy(subject);
  scene.add(lamp, lampTarget);
  lamp.target = lampTarget;
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(phone ? 1024 : 2048, phone ? 1024 : 2048);
  lamp.shadow.bias = -0.0003;
  const fill = new THREE.DirectionalLight(0xe8e6e1, 0.55);
  fill.position.set(-1.2, 1.6, 0.8);
  scene.add(fill);

  frameCamera();
  paint();
  placeTags();
  stage.markReady({
    lesson: 12,
    gloss: glossReading(state.rough),
    setFinish,
    glossReading,
    GLOSS_FINISH,
    mpiLevel,
  });
}).catch((error) => {
  console.error(error && error.stack ? error.stack : String(error));
  const status = $('status');
  if (status) {
    status.hidden = false;
    status.textContent = 'The hallway could not load. Reload the page.';
  }
});

window.addEventListener('resize', () => {
  document.body.classList.toggle('card-open', phone && $('card')?.classList.contains('open'));
  frameCamera();
  placeTags();
});
$('card')?.addEventListener('click', () => {
  requestAnimationFrame(() => {
    document.body.classList.toggle('card-open', phone && $('card').classList.contains('open'));
  });
});
stage.setLoop((frame) => {
  if (!reduced && !shot && lamp) {
    const t = frame * 0.016;
    const z = 1.25 + 0.22 * Math.sin(t * 0.35);
    lamp.position.z = z;
    lamp.position.x = 1.05 + 0.12 * Math.cos(t * 0.28);
  }
  controls.update();
  placeTags();
});

paint();
