import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { createStage, bindReadout } from '../assets/applied-stage.mjs';
import { f0FromIndex } from '../assets/optics.mjs';
import {
  TEACHING_DIAMOND_N,
  indexPreset,
  fresnelPair,
} from '../assets/applied-readout.mjs';

bindReadout();

const stage = createStage(document.getElementById('scene'), {
  clear: 0x8d9196,
  exposure: 1,
  shotExposure: 1.4,
});
const { renderer, scene, camera, shot } = stage;
const state = { id: 'glass', angle: 0 };
const $ = (id) => document.getElementById(id);
let lensMat = null;

function formatF0(value) {
  return value.toFixed(5);
}

function paint() {
  const preset = indexPreset(state.id);
  const cos = Math.cos((state.angle * Math.PI) / 180);
  const pair = fresnelPair(preset.n, cos);
  const teach = f0FromIndex(TEACHING_DIAMOND_N);
  $('m-name').textContent = preset.label;
  $('m-f0').textContent = formatF0(pair.f0);
  $('n-out').textContent = preset.n.toFixed(5);
  $('f0-out').textContent = formatF0(pair.f0);
  $('exact-out').textContent = pair.exact.toFixed(4);
  $('fit-out').textContent = pair.fit.toFixed(4);
  $('teach-out').textContent = teach.toFixed(4);
  $('angle-out').textContent = `${state.angle}°`;
  if (state.id === 'diamond') {
    $('index-note').textContent = `This chip uses the catalog diamond index. A separate teaching index, ${TEACHING_DIAMOND_N.toFixed(2)}, gives F0 ${teach.toFixed(4)}.`;
  } else if (state.id === 'water') {
    $('index-note').textContent = 'Water uses the pinned index for distilled water at 20 °C. Straight-on glare is 0.02041.';
  } else if (state.id === 'glass') {
    $('index-note').textContent = 'Classroom glass is n = 1.5. Straight-on glare is exactly 0.04000.';
  } else {
    $('index-note').textContent = 'Crown glass uses the catalog index 1.51680. The face is a little above four percent.';
  }
  if (lensMat) {
    lensMat.ior = preset.n;
    lensMat.thickness = 0.04;
    lensMat.transmission = 1;
    lensMat.roughness = 0.02;
    lensMat.envMapIntensity = 1.3;
  }
  document.querySelectorAll('[data-index]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.index === state.id));
  });
}

document.querySelectorAll('[data-index]').forEach((button) => {
  button.addEventListener('click', () => { state.id = button.dataset.index; paint(); });
});
$('angle').addEventListener('input', () => { state.angle = Number($('angle').value); paint(); });
paint();

const root = '../assets/applied/';
const gltfLoader = new GLTFLoader();
gltfLoader.setMeshoptDecoder(MeshoptDecoder);
Promise.all([
  new RGBELoader().loadAsync(`${root}kloofendal_overcast_puresky_1k.hdr`),
  gltfLoader.loadAsync(`${root}camera-01.glb`),
]).then(([hdr, gltf]) => {
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(hdr).texture;
  pmrem.dispose();
  scene.background = new THREE.Color(0x8d9196);
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(1.6, 40),
    new THREE.MeshStandardMaterial({ color: 0x9a9ea3, roughness: 0.88 }),
  );
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  const body = gltf.scene;
  const box = new THREE.Box3().setFromObject(body);
  const size = box.getSize(new THREE.Vector3());
  body.scale.setScalar(0.22 / Math.max(size.y, 0.001));
  const fitted = new THREE.Box3().setFromObject(body);
  body.position.y -= fitted.min.y;
  body.traverse((obj) => {
    if (obj.isMesh && obj.material && /lens$/i.test(obj.material.name || '')) lensMat = obj.material;
  });
  scene.add(body);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.045, 0.0035, 8, 28),
    new THREE.MeshStandardMaterial({ color: 0xff5a1f, emissive: 0xff5a1f, emissiveIntensity: 0.7, roughness: 0.35 }),
  );
  ring.position.set(0, fitted.getSize(new THREE.Vector3()).y * 0.55, 0.12);
  scene.add(ring);
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.16, 20),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.3, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.004;
  scene.add(shadow);
  scene.add(new THREE.HemisphereLight(0xd8dbe0, 0x7c786f, 0.4));
  const key = new THREE.DirectionalLight(0xf6f6f4, shot ? 2.2 : 1.5);
  key.position.set(1.2, 1.6, 1.4);
  scene.add(key);
  paint();
  stage.markReady({ lesson: 3 });
}).catch(() => {
  const status = $('status');
  if (status) {
    status.hidden = false;
    status.textContent = 'The camera could not load. Reload the page.';
  }
});

camera.position.set(shot ? 0.42 : 0.28, shot ? 0.32 : 0.2, shot ? 0.55 : 0.42);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.1, 0);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.49;
controls.minDistance = 0.2;
controls.maxDistance = 2;
controls.update();
stage.setLoop(() => controls.update());
