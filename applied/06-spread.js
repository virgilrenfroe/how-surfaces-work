import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createStage, bindReadout, isPhone } from '../assets/applied-stage.mjs';
import { spreadTrio } from '../assets/applied-readout.mjs';

bindReadout();

const BOOTH = 0x3a3c3f;
const stage = createStage(document.getElementById('scene'), {
  clear: BOOTH,
  exposure: 1,
  shotExposure: 1.45,
});
const { renderer, scene, camera, shot } = stage;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const phone = isPhone();
const $ = (id) => document.getElementById(id);
const state = { rough: 0.4, remap: true };
const mats = [];
const tagEls = [...document.querySelectorAll('[data-tag]')];

const SCALE = 7;
const GAP = phone ? 0.66 : 0.86;
const SPOTS = [-GAP, 0, GAP];
const BAR_LOW = 0.5;
const BAR_HIGH = 200;

function barWidth(peak) {
  const t = Math.log(peak / BAR_LOW) / Math.log(BAR_HIGH / BAR_LOW);
  return `${Math.round(Math.min(1, Math.max(0.02, t)) * 100)}%`;
}

function showReading() {
  const trio = spreadTrio(state.rough, state.remap);
  trio.forEach((row, i) => {
    if (mats[i]) mats[i].roughness = row.renderRoughness;
    $(`a-${i}`).textContent = row.alpha.toFixed(3);
    $(`d-${i}`).textContent = row.peak.toFixed(2);
    $(`bar-${i}`).style.width = barWidth(row.peak);
    const tag = tagEls[i];
    tag.querySelector('[data-a]').textContent = row.alpha.toFixed(row.alpha < 0.1 ? 2 : 2);
    tag.querySelector('.mini s').style.width = barWidth(row.peak);
    tag.querySelector('[data-d]').textContent = row.peak >= 100 ? row.peak.toFixed(0) : row.peak.toFixed(1);
  });
  const mine = trio[1];
  $('rough-out').textContent = state.rough.toFixed(2);
  $('m-rough').textContent = state.rough.toFixed(2);
  $('m-peak').textContent = mine.peak >= 100 ? mine.peak.toFixed(0) : mine.peak.toFixed(1);
  $('remap-on').setAttribute('aria-pressed', String(state.remap));
  $('remap-off').setAttribute('aria-pressed', String(!state.remap));
  $('spread-note').textContent = state.remap
    ? `Roughness ${state.rough.toFixed(2)} is α = ${mine.alpha.toFixed(3)}. The peak is ${mine.peak.toFixed(2)}, ${mine.peak > trio[2].peak ? 'taller' : 'shorter'} than the dusty pitcher's ${trio[2].peak.toFixed(2)}.`
    : `The remap is off, so α is the slider itself, ${mine.alpha.toFixed(3)}. The same slider position now gives a wider, lower highlight.`;
}

$('rough').addEventListener('input', () => { state.rough = Number($('rough').value); showReading(); });
$('remap-on').addEventListener('click', () => { state.remap = true; showReading(); });
$('remap-off').addEventListener('click', () => { state.remap = false; showReading(); });
showReading();

function sweepGeometry() {
  const geo = new THREE.PlaneGeometry(16, 1, 1, 48);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const v = pos.getY(i) + 0.5;
    let y;
    let z;
    if (v < 0.4) {
      const u = v / 0.4;
      y = 0;
      z = 6 * (1 - u) - 0.2 * u;
    } else if (v < 0.52) {
      const u = (v - 0.4) / 0.12;
      const a = u * Math.PI * 0.5;
      y = 0.8 * (1 - Math.cos(a));
      z = -0.2 - 0.8 * Math.sin(a);
    } else {
      const u = (v - 0.52) / 0.48;
      y = 0.8 + u * 5;
      z = -1.0;
    }
    pos.setXYZ(i, pos.getX(i), y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

const root = '../assets/applied/';
const gltfLoader = new GLTFLoader();
const key = new THREE.SpotLight(0xfff3e4, 0, 40, 0.95, 1, 2);
const lampHome = new THREE.Vector3(-3.7, 0.2, 3.9);
const aim = new THREE.Vector3(0, 0.55, 0);
let lampHead = null;

Promise.all([
  new RGBELoader().loadAsync(`${root}kloofendal_overcast_puresky_1k.hdr`),
  gltfLoader.loadAsync(`${root}pitcher-04.glb`),
]).then(([hdr, gltf]) => {
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(hdr).texture;
  scene.environmentIntensity = shot ? 0.07 : 0.12;
  pmrem.dispose();
  scene.background = new THREE.Color(BOOTH);

  const sweep = new THREE.Mesh(
    sweepGeometry(),
    new THREE.MeshStandardMaterial({ color: shot ? 0xa4a6a9 : 0x8b8d90, roughness: 0.92, metalness: 0 }),
  );
  sweep.receiveShadow = true;
  scene.add(sweep);

  let source = null;
  gltf.scene.traverse((obj) => { if (obj.isMesh && !source) source = obj; });
  const geo = source.geometry;
  geo.computeBoundingBox();
  const size = geo.boundingBox.getSize(new THREE.Vector3());
  const lift = -geo.boundingBox.min.y;

  SPOTS.forEach((x, i) => {
    const mat = new THREE.MeshStandardMaterial({
      color: 0xdfe2e6,
      metalness: 1,
      roughness: 0.4,
      envMapIntensity: 1,
      side: THREE.DoubleSide,
    });
    mats.push(mat);
    const pitcher = new THREE.Mesh(geo, mat);
    pitcher.scale.setScalar(SCALE);
    pitcher.position.set(x, lift * SCALE, 0);
    pitcher.rotation.y = -1.05;
    pitcher.castShadow = true;
    pitcher.receiveShadow = true;
    scene.add(pitcher);

    const contact = new THREE.Mesh(
      new THREE.CircleGeometry(0.34, 32),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.4, depthWrite: false }),
    );
    contact.rotation.x = -Math.PI / 2;
    contact.position.set(x, 0.004, 0);
    scene.add(contact);
  });
  showReading();

  const steel = new THREE.MeshStandardMaterial({ color: 0x2c2e30, roughness: 0.45, metalness: 0.6 });
  lampHead = new THREE.Group();
  const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, 0.42, 28), steel);
  housing.rotation.x = Math.PI / 2;
  const face = new THREE.Mesh(
    new THREE.CircleGeometry(0.235, 28),
    new THREE.MeshStandardMaterial({ color: 0xfffaf2, emissive: 0xfff3e0, emissiveIntensity: shot ? 2.4 : 1.8, roughness: 0.4 }),
  );
  face.position.z = 0.215;
  lampHead.add(housing, face);
  scene.add(lampHead);

  key.castShadow = false;
  scene.add(key, key.target);
  key.target.position.copy(aim);
  scene.add(new THREE.HemisphereLight(0xe4e6e8, 0x6a6c6e, 0.35));

  const baseIntensity = shot ? 38 : 24;
  stage.setLoop(() => {
    controls.update();
    const sway = shot ? 0 : Math.sin(performance.now() * 0.0004) * 0.07;
    const c = Math.cos(sway);
    const s = Math.sin(sway);
    key.position.set(lampHome.x * c + lampHome.z * s, lampHome.y, -lampHome.x * s + lampHome.z * c);
    key.intensity = baseIntensity;
    lampHead.position.copy(key.position);
    lampHead.lookAt(aim);
    key.target.updateMatrixWorld();
    placeTags();
  });
  stage.markReady({ lesson: 6, pitchers: 3 });
}).catch((err) => {
  console.error(err);
  const status = $('status');
  if (status) {
    status.hidden = false;
    status.textContent = 'The pitchers could not load. Reload the page.';
  }
});

const tagPoint = new THREE.Vector3();
function placeTags() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  SPOTS.forEach((x, i) => {
    tagPoint.set(x, 1.38, 0).project(camera);
    const el = tagEls[i];
    const px = (tagPoint.x * 0.5 + 0.5) * (shot === 'og' ? 1200 : w);
    const py = (-tagPoint.y * 0.5 + 0.5) * (shot === 'og' ? 630 : h);
    el.style.transform = `translate(${px}px, ${py}px) translate(-50%, -100%)`;
    el.classList.add('on');
  });
}

camera.position.set(0.15, 1, 4.8);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.62, 0);
controls.enableDamping = true;
controls.enablePan = false;
controls.maxPolarAngle = Math.PI * 0.5;
controls.minPolarAngle = Math.PI * 0.32;
controls.minAzimuthAngle = -0.7;
controls.maxAzimuthAngle = 0.7;
controls.minDistance = 2.2;
controls.maxDistance = phone ? 11 : 9;
controls.update();

function frameCamera() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const aspect = Math.max(0.3, w / h);
  const half = Math.tan((camera.fov * Math.PI / 180) / 2);
  const rowW = GAP * 2 + 0.9;
  const cardOpen = phone && document.body.classList.contains('card-open');
  const heightShare = shot === 'still' ? 0.68 : shot ? 0.56 : (cardOpen ? 0.22 : (phone ? 0.3 : 0.36));
  const widthShare = shot ? 0.86 : (phone ? 0.97 : 0.6);
  const dist = Math.max((1.2 / heightShare) / (2 * half), rowW / (widthShare * 2 * half * aspect));
  const spot = shot === 'still' ? [0.5, 0.56] : shot ? [0.5, 0.6] : (cardOpen ? [0.5, 0.345] : (phone ? [0.5, 0.64] : [0.4, 0.73]));
  camera.position.set(0.12 * dist * 0.2, 0.6 + 0.0775 * dist, dist);
  const fullW = 1000 * aspect;
  camera.setViewOffset(fullW, 1000, (0.5 - spot[0]) * fullW, (0.5 - spot[1]) * 1000, fullW, 1000);
  camera.updateProjectionMatrix();
  controls.target.set(0, 0.6, 0);
  controls.update();
}
frameCamera();
window.addEventListener('resize', frameCamera);
new MutationObserver(() => {
  document.body.classList.toggle('card-open', $('card').classList.contains('open'));
  frameCamera();
}).observe($('card'), { attributes: true, attributeFilter: ['class'] });
stage.setLoop(() => controls.update());
