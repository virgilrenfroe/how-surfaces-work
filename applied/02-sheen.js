import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createStage, bindReadout, isPhone, frameSubject, subjectSpot } from '../assets/applied-stage.mjs';
import { sheenReading, CUSHION_VIEW, CUSHION_LAMP, SATIN_ROUGHNESS, SATIN_N } from '../assets/applied-readout.mjs';

bindReadout();

const BOOTH = 0xd2d5d9;
const stage = createStage(document.getElementById('scene'), {
  clear: BOOTH,
  exposure: 0.95,
  shotExposure: 1.2,
});
const { renderer, scene, camera, shot } = stage;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
const phone = isPhone();
const params = new URLSearchParams(window.location.search);
const state = {
  cover: params.get('cover') === 'satin' ? 'satin' : 'velvet',
  turn: Number(params.get('turn') || (shot ? 55 : 45)),
  sheen: 1,
  roughness: 0.5,
};
const $ = (id) => document.getElementById(id);
const tex = new THREE.TextureLoader();
const root = '../assets/applied/';
const rad = (d) => (d * Math.PI) / 180;

// Directions shared with the readout: azimuth about the vertical, elevation above the floor.
function dirDeg(az, el) {
  return new THREE.Vector3(Math.sin(rad(az)) * Math.cos(rad(el)), Math.sin(rad(el)), Math.cos(rad(az)) * Math.cos(rad(el)));
}

const DECK_R = 0.36;
const DECK_H = 0.035;
const CENTER = new THREE.Vector3(0, DECK_H + 0.22, 0);
const turntable = new THREE.Group();
scene.add(turntable);
let velvetMat = null;
let satinMat = null;
let cushion = null;

function paint() {
  const r = sheenReading({ turn: state.turn, sheen: state.sheen, roughness: state.roughness });
  const liveReading = r;
  $('turn-out').textContent = `${Math.round(state.turn)}°`;
  $('sheen-out').textContent = state.sheen.toFixed(2);
  $('rough-out').textContent = state.roughness.toFixed(2);
  $('view-out').textContent = `${liveReading.viewDeg.toFixed(1)}°`;
  $('lamp-out').textContent = `${liveReading.lampDeg.toFixed(1)}°`;
  $('velvet-out').textContent = `${(liveReading.velvetShare * 100).toFixed(2)}%`;
  $('satin-out').textContent = `${(liveReading.satinShare * 100).toFixed(2)}%`;
  $('m-turn').textContent = `${Math.round(state.turn)}°`;
  $('m-velvet').textContent = (liveReading.velvetShare * 100).toFixed(1);
  $('m-satin').textContent = (liveReading.satinShare * 100).toFixed(1);
  $('turn').value = String(state.turn);
  $('sheen').value = String(state.sheen);
  $('rough').value = String(state.roughness);
  let note;
  if (liveReading.viewDeg > 70) note = 'Nearly edge-on. The velvet glow climbs toward the rim. Satin has passed its one highlight.';
  else if (liveReading.satinShare > liveReading.velvetShare * 4) note = 'Here the satin highlight lines up with the lamp. The velvet face stays soft.';
  else note = 'Drag the turntable, or use the slider. The camera never moves.';
  $('sheen-note').textContent = note;
  document.querySelectorAll('[data-cover]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cover === state.cover)));
  turntable.rotation.y = rad(state.turn);
  if (velvetMat) {
    velvetMat.sheen = state.sheen;
    velvetMat.sheenRoughness = state.roughness;
  }
  if (cushion) cushion.material = state.cover === 'satin' ? satinMat : velvetMat;
}

document.querySelectorAll('[data-cover]').forEach((b) => b.addEventListener('click', () => { state.cover = b.dataset.cover; paint(); }));
$('turn').addEventListener('input', () => { state.turn = Number($('turn').value); paint(); });
$('sheen').addEventListener('input', () => { state.sheen = Number($('sheen').value); paint(); });
$('rough').addEventListener('input', () => { state.roughness = Number($('rough').value); paint(); });

// Drag on the stage turns the turntable. The camera stays where it is.
let dragX = null;
renderer.domElement.addEventListener('pointerdown', (e) => { dragX = e.clientX; renderer.domElement.setPointerCapture(e.pointerId); });
renderer.domElement.addEventListener('pointermove', (e) => {
  if (dragX === null) return;
  const dx = e.clientX - dragX;
  dragX = e.clientX;
  state.turn = Math.min(85, Math.max(0, state.turn + dx * 0.25));
  paint();
});
const endDrag = () => { dragX = null; };
renderer.domElement.addEventListener('pointerup', endDrag);
renderer.domElement.addEventListener('pointercancel', endDrag);

function loadMap(name, color = false, repeat = [1, 1]) {
  const t = tex.load(root + name);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 8;
  return t;
}

function sweepGeometry() {
  const geo = new THREE.PlaneGeometry(7, 1, 1, 48);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const v = pos.getY(i) + 0.5;
    let y;
    let z;
    if (v < 0.36) { y = 0; z = 2.2 * (1 - v / 0.36) - 0.2; }
    else if (v < 0.54) { const a = ((v - 0.36) / 0.18) * Math.PI * 0.5; y = 0.7 * (1 - Math.cos(a)); z = -0.2 - 0.7 * Math.sin(a); }
    else { y = 0.7 + ((v - 0.54) / 0.46) * 2.6; z = -0.9; }
    pos.setXYZ(i, pos.getX(i), y, z);
  }
  geo.computeVertexNormals();
  return geo;
}

function frameCamera() {
  const view = dirDeg(CUSHION_VIEW.az, CUSHION_VIEW.el);
  frameSubject(camera, null, {
    target: CENTER,
    radius: phone && !shot ? 0.36 : 0.34,
    dir: view,
    fill: shot ? 0.78 : (phone ? 0.92 : 0.62),
    screen: shot || phone ? subjectSpot(shot) : [0.5, 0.66],
  });
}

const gltfLoader = new GLTFLoader();
Promise.all([
  new RGBELoader().loadAsync(`${root}white_studio_01_1k.hdr`),
  gltfLoader.loadAsync(`${root}throw-pillows.glb`),
]).then(([hdr, gltf]) => {
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(hdr).texture;
  scene.environmentIntensity = 1.05;
  pmrem.dispose();
  scene.background = new THREE.Color(BOOTH);

  const sweep = new THREE.Mesh(sweepGeometry(), new THREE.MeshStandardMaterial({ color: 0xbfc2c6, roughness: 0.95 }));
  sweep.receiveShadow = true;
  scene.add(sweep);

  // Turntable: a gray deck with a coral rim. It is the only thing that turns.
  const deck = new THREE.Mesh(
    new THREE.CylinderGeometry(DECK_R, DECK_R + 0.006, DECK_H, 96),
    new THREE.MeshStandardMaterial({ color: 0x5e6267, roughness: 0.9, metalness: 0 }),
  );
  deck.position.y = DECK_H / 2;
  deck.castShadow = true;
  deck.receiveShadow = true;
  turntable.add(deck);
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(DECK_R + 0.003, 0.0045, 10, 128),
    new THREE.MeshStandardMaterial({ color: 0xff5a1f, emissive: 0xff5a1f, emissiveIntensity: 0.35, roughness: 0.45 }),
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = DECK_H - 0.002;
  turntable.add(rim);
  const foot = new THREE.Mesh(
    new THREE.CylinderGeometry(DECK_R * 0.8, DECK_R * 0.82, 0.012, 64),
    new THREE.MeshStandardMaterial({ color: 0x3a3c3f, roughness: 0.5 }),
  );
  foot.position.y = -0.004;
  scene.add(foot);

  const lean = new THREE.Group();
  lean.position.set(0, DECK_H, 0);
  turntable.add(lean);

  velvetMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: loadMap('velour_velvet_diff.webp', true, [5, 5]),
    normalMap: loadMap('velour_velvet_nor.webp', false, [5, 5]),
    normalScale: new THREE.Vector2(0.3, 0.3),
    roughness: 0.9,
    specularIntensity: 0,
    sheen: state.sheen,
    sheenRoughness: state.roughness,
    sheenColor: new THREE.Color(0xc6cad1),
    envMapIntensity: 0.6,
  });
  satinMat = new THREE.MeshPhysicalMaterial({
    color: 0x5b5955,
    roughness: SATIN_ROUGHNESS,
    ior: SATIN_N,
    normalMap: loadMap('crepe_satin_nor.webp', false, [4, 4]),
    normalScale: new THREE.Vector2(0.5, 0.5),
    envMapIntensity: 0.6,
  });

  // One cushion from the model, standing as it was modeled, turned so its face looks along +z at turn 0.
  let mesh = null;
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse((o) => { if (o.isMesh && !mesh && /pillow02/.test(o.name)) mesh = o; });
  if (!mesh) gltf.scene.traverse((o) => { if (o.isMesh && !mesh) mesh = o; });
  const geo = mesh.geometry.clone();
  geo.applyMatrix4(mesh.matrixWorld);
  const p = geo.attributes.position;
  let mx = 0;
  let mz = 0;
  for (let i = 0; i < p.count; i += 1) { mx += p.getX(i); mz += p.getZ(i); }
  mx /= p.count;
  mz /= p.count;
  let sxx = 0;
  let szz = 0;
  let sxz = 0;
  for (let i = 0; i < p.count; i += 1) {
    const x = p.getX(i) - mx;
    const z = p.getZ(i) - mz;
    sxx += x * x;
    szz += z * z;
    sxz += x * z;
  }
  // the wide axis of the cushion in plan goes to x, so the thin axis (the face normal) goes to z
  const wide = 0.5 * Math.atan2(2 * sxz, sxx - szz);
  geo.translate(-mx, 0, -mz);
  geo.rotateY(wide);
  geo.computeBoundingBox();
  const gb = geo.boundingBox;
  geo.translate(-(gb.min.x + gb.max.x) / 2, -gb.min.y, -(gb.min.z + gb.max.z) / 2);
  geo.computeBoundingBox();
  geo.computeVertexNormals();
  mesh = new THREE.Mesh(geo, velvetMat);
  mesh.position.set(0, 0.002, 0);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  lean.add(mesh);
  window.__CUSHION = { size: geo.boundingBox.getSize(new THREE.Vector3()).toArray().map((v) => +v.toFixed(3)), wideDeg: +(wide * 180 / Math.PI).toFixed(1) };
  cushion = mesh;

  // Raking lamp: fixed in the room, the same direction the readout uses.
  const lampDir = dirDeg(CUSHION_LAMP.az, CUSHION_LAMP.el);
  const lamp = new THREE.SpotLight(0xfff7ef, shot ? 32 : 28, 6, 0.4, 0.85, 1.4);
  lamp.position.copy(CENTER).addScaledVector(lampDir, 1.8);
  lamp.target.position.copy(CENTER);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(phone ? 1024 : 2048, phone ? 1024 : 2048);
  lamp.shadow.bias = -0.0002;
  lamp.shadow.normalBias = 0.012;
  lamp.shadow.radius = 9;
  lamp.shadow.blurSamples = 16;
  scene.add(lamp, lamp.target);
  scene.add(new THREE.HemisphereLight(0xeef0f3, 0xa7aaae, 0.25));

  if (params.has('debug')) window.__dbg = { THREE, scene, lamp, velvetMat, satinMat, mesh, renderer };
  frameCamera();
  paint();
  stage.markReady({ lesson: 2 });
}).catch((error) => {
  console.error(String(error && error.stack ? error.stack : error));
  const status = $('status');
  if (status) {
    status.hidden = false;
    status.textContent = 'The cushion could not load. Reload the page.';
  }
});

camera.near = 0.02;
camera.far = 20;
camera.updateProjectionMatrix();
window.addEventListener('resize', frameCamera);
frameCamera();
paint();
