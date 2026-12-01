import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { createStage, bindReadout } from '../assets/applied-stage.mjs';

bindReadout();

const stage = createStage(document.getElementById('scene'), {
  clear: 0x8d9196,
  exposure: 0.95,
  shotExposure: 1.35,
});
const { renderer, scene, camera, shot } = stage;
const state = { finish: 'chrome', mode: 'pbr', coat: 0 };
const FINISH = {
  chrome: { metalness: 1, roughness: 0.05, color: 0xd5d5d5, coat: 0, note: 'Chrome keeps a tight highlight. The moving lamp drags it.' },
  satin: { metalness: 1, roughness: 0.45, color: 0xc2c2c2, coat: 0, note: 'Satin spreads that highlight. It is still metal.' },
  clay: { metalness: 0, roughness: 0.92, color: 0xb5aea6, coat: 0, note: 'Clay has almost no mirror. The body stays even as the lamp moves.' },
  paint: { metalness: 0.05, roughness: 0.4, color: 0x7a3428, coat: 0.7, note: 'Car paint keeps a colored body and a clear coat on top. Raise the coat and the lamp draws a sharper skin.' },
};

const $ = (id) => document.getElementById(id);
let kettleMat = null;
let matcapMat = null;
let kettleMeshes = [];

function matcapTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const g = canvas.getContext('2d');
  const grad = g.createRadialGradient(92, 78, 8, 128, 140, 150);
  grad.addColorStop(0, '#f7f7f7');
  grad.addColorStop(0.35, '#b9b9b9');
  grad.addColorStop(1, '#2c2c2c');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function paint() {
  const spec = FINISH[state.finish];
  if (state.finish === 'paint') state.coat = Number($('coat').value);
  else state.coat = 0;
  $('coat').disabled = state.finish !== 'paint';
  $('coat-slider').style.opacity = state.finish === 'paint' ? '1' : '0.45';
  if (state.finish === 'paint') $('coat').value = String(state.coat || spec.coat);
  $('coat-out').textContent = (state.finish === 'paint' ? Number($('coat').value) : 0).toFixed(2);
  $('m-finish').textContent = state.finish === 'paint' ? 'Car paint' : state.finish[0].toUpperCase() + state.finish.slice(1);
  $('m-mode').textContent = state.mode === 'pbr' ? 'Follows the lamp' : 'Stored highlight';
  $('finish-note').textContent = state.mode === 'matcap'
    ? 'This highlight is a stored picture of a light. Moving the lamp does not move it.'
    : spec.note;
  if (kettleMat) {
    kettleMat.color.set(spec.color);
    kettleMat.metalness = spec.metalness;
    kettleMat.roughness = spec.roughness;
    kettleMat.clearcoat = state.finish === 'paint' ? Number($('coat').value) : 0;
  }
  kettleMeshes.forEach((mesh) => {
    mesh.material = state.mode === 'matcap' ? matcapMat : kettleMat;
  });
  document.querySelectorAll('[data-finish]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.finish === state.finish));
  });
  document.querySelectorAll('[data-mode]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.mode === state.mode));
  });
}

document.querySelectorAll('[data-finish]').forEach((button) => {
  button.addEventListener('click', () => {
    state.finish = button.dataset.finish;
    if (state.finish === 'paint') $('coat').value = '0.70';
    paint();
  });
});
document.querySelectorAll('[data-mode]').forEach((button) => {
  button.addEventListener('click', () => { state.mode = button.dataset.mode; paint(); });
});
$('coat').addEventListener('input', paint);
paint();

const root = '../assets/applied/';
const gltfLoader = new GLTFLoader();
gltfLoader.setMeshoptDecoder(MeshoptDecoder);
Promise.all([
  new RGBELoader().loadAsync(`${root}kloofendal_overcast_puresky_1k.hdr`),
  gltfLoader.loadAsync(`${root}vintage-electric-kettle.glb`),
]).then(([hdr, gltf]) => {
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(hdr).texture;
  pmrem.dispose();
  scene.background = new THREE.Color(0x8d9196);

  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(2.4, 48),
    new THREE.MeshStandardMaterial({ color: 0x9a9ea3, roughness: 0.86, metalness: 0 }),
  );
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.28, 24),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.004;
  scene.add(shadow);

  let normal = null;
  gltf.scene.traverse((obj) => {
    if (obj.isMesh && obj.material && obj.material.normalMap) normal = obj.material.normalMap;
  });
  kettleMat = new THREE.MeshPhysicalMaterial({
    color: 0xd5d5d5,
    metalness: 1,
    roughness: 0.05,
    clearcoat: 0,
    clearcoatRoughness: 0.08,
    normalMap: normal,
    envMapIntensity: 1.1,
  });
  matcapMat = new THREE.MeshMatcapMaterial({ matcap: matcapTexture(), normalMap: normal });
  const kettle = gltf.scene;
  const box = new THREE.Box3().setFromObject(kettle);
  const size = box.getSize(new THREE.Vector3());
  kettle.scale.setScalar(0.32 / Math.max(size.y, 0.001));
  const fitted = new THREE.Box3().setFromObject(kettle);
  kettle.position.y -= fitted.min.y;
  kettle.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.material = kettleMat;
    kettleMeshes.push(obj);
  });
  scene.add(kettle);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.16, 0.006, 8, 32),
    new THREE.MeshStandardMaterial({ color: 0xff5a1f, emissive: 0xff5a1f, emissiveIntensity: 0.6, roughness: 0.4 }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.01;
  scene.add(ring);

  const stand = new THREE.Group();
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.1, 0.04, 16),
    new THREE.MeshStandardMaterial({ color: 0x6e7276, roughness: 0.5, metalness: 0.4 }),
  );
  base.position.set(0.85, 0.02, 0.15);
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.015, 0.018, 0.7, 10),
    base.material,
  );
  pole.position.set(0.85, 0.37, 0.15);
  const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.16, 0.1, 0.1),
    new THREE.MeshStandardMaterial({ color: 0xf4f1ea, emissive: 0xfff6e8, emissiveIntensity: 0.4, roughness: 0.4 }),
  );
  stand.add(base, pole, head);
  scene.add(stand);
  const key = new THREE.DirectionalLight(0xf7f7f5, shot ? 2.4 : 1.7);
  scene.add(key, key.target);
  scene.add(new THREE.HemisphereLight(0xd5d8dc, 0x7a756e, 0.35));

  paint();
  let tick = 0;
  stage.setLoop(() => {
    controls.update();
    tick += 1;
    const ang = tick * 0.012 + 1.15;
    head.position.set(Math.cos(ang) * 0.7, 0.72, Math.sin(ang) * 0.7);
    key.position.copy(head.position);
    key.target.position.set(0, 0.16, 0);
    key.target.updateMatrixWorld();
  });
  stage.markReady({ lesson: 1 });
}).catch(() => {
  const status = $('status');
  if (status) {
    status.hidden = false;
    status.textContent = 'The kettle could not load. Reload the page.';
  }
});

camera.position.set(shot ? 0.85 : 0.55, shot ? 0.72 : 0.42, shot ? 1.15 : 0.85);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.16, 0);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.48;
controls.minDistance = 0.45;
controls.maxDistance = 3;
controls.update();
stage.setLoop(() => controls.update());
