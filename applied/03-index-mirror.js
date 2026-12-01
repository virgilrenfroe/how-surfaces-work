import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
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
  exposure: 1.05,
  shotExposure: 1.42,
});
const { renderer, scene, camera, shot } = stage;
const state = { id: 'glass', angle: 0 };
const $ = (id) => document.getElementById(id);
let lensMat = null;
let lensCenter = null;
let controls = null;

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
    lensMat.thickness = 0.025;
    lensMat.transmission = 1;
    lensMat.roughness = 0.02;
    lensMat.envMapIntensity = 1.6;
  }
  if (lensCenter && controls) {
    const gaze = state.angle * Math.PI / 180;
    const dist = (shot ? 0.44 : 0.34) * (1 - 0.28 * Math.sin(gaze));
    camera.position.set(
      lensCenter.x + Math.sin(gaze) * dist * 0.72,
      lensCenter.y + 0.008 + Math.sin(gaze) * 0.03,
      lensCenter.z + Math.cos(gaze) * dist,
    );
    controls.target.copy(lensCenter);
    controls.update();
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
gltfLoader.loadAsync(`${root}camera-01.glb`).then((gltf) => {
  scene.background = new THREE.Color(0x9aa0a6);
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(1.6, 40),
    new THREE.MeshStandardMaterial({ color: 0x9a9ea3, roughness: 0.9 }),
  );
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);

  const body = gltf.scene;
  const box = new THREE.Box3().setFromObject(body);
  const size = box.getSize(new THREE.Vector3());
  body.scale.setScalar(0.22 / Math.max(size.y, 0.001));
  const fitted = new THREE.Box3().setFromObject(body);
  body.position.y -= fitted.min.y;
  let lensMesh = null;
  body.traverse((obj) => {
    if (obj.isMesh && obj.material && /_lens$/i.test(obj.material.name || '')) lensMesh = obj;
  });
  scene.add(body);
  body.updateMatrixWorld(true);

  const lensBox = new THREE.Box3();
  if (lensMesh) lensBox.setFromObject(lensMesh);
  else lensBox.setFromObject(body);
  const frontPts = [];
  if (lensMesh && lensMesh.geometry) {
    const attr = lensMesh.geometry.attributes.position;
    const probe = new THREE.Vector3();
    let maxZ = -Infinity;
    const all = [];
    for (let i = 0; i < attr.count; i += 1) {
      probe.fromBufferAttribute(attr, i).applyMatrix4(lensMesh.matrixWorld);
      all.push(probe.clone());
      if (probe.z > maxZ) maxZ = probe.z;
    }
    const span = Math.max(0.004, lensBox.max.z - lensBox.min.z);
    const slab = maxZ - Math.max(0.006, span * 0.22);
    all.forEach((p) => { if (p.z >= slab) frontPts.push(p); });
  }
  const rimPts = frontPts.length ? frontPts : [lensBox.getCenter(new THREE.Vector3())];
  const rimCenter = rimPts.reduce((acc, p) => acc.add(p), new THREE.Vector3()).multiplyScalar(1 / rimPts.length);
  let ringRadius = 0.02;
  rimPts.forEach((p) => {
    ringRadius = Math.max(ringRadius, Math.hypot(p.x - rimCenter.x, p.y - rimCenter.y));
  });
  lensCenter = rimCenter.clone();
  const tube = Math.max(ringRadius * 0.035, 0.0014);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(ringRadius * 0.98, tube, 8, 72),
    new THREE.MeshStandardMaterial({ color: 0xff5a1f, emissive: 0xff5a1f, emissiveIntensity: 0.85, roughness: 0.32 }),
  );
  ring.position.set(rimCenter.x, rimCenter.y, lensBox.max.z + tube * 0.35);
  scene.add(ring);

  lensMat = new THREE.MeshPhysicalMaterial({
    color: 0xf4f6f8,
    metalness: 0,
    roughness: 0.02,
    transmission: 1,
    thickness: 0.025,
    ior: 1.5,
    attenuationColor: new THREE.Color(0x050608),
    attenuationDistance: 0.08,
    envMapIntensity: 1.6,
    transparent: false,
  });
  if (lensMesh) lensMesh.material = lensMat;

  const studio = new THREE.Scene();
  const room = new THREE.Mesh(
    new THREE.SphereGeometry(3.2, 28, 18),
    new THREE.MeshBasicMaterial({ color: 0x8e9398, side: THREE.BackSide }),
  );
  const windowMat = new THREE.MeshStandardMaterial({
    color: 0x111111,
    emissive: 0xfff8f2,
    emissiveIntensity: 12,
    roughness: 1,
    side: THREE.DoubleSide,
  });
  const softbox = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.62), windowMat);
  softbox.position.set(lensCenter.x + 0.05, lensCenter.y + 0.16, lensCenter.z + 0.85);
  softbox.lookAt(lensCenter.x, lensCenter.y, lensCenter.z);
  studio.add(room, softbox);
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(studio, 0.04).texture;
  pmrem.dispose();

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.16, 24),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.004;
  scene.add(shadow);
  scene.add(new THREE.HemisphereLight(0xd8dbe0, 0x7c786f, 0.35));
  const key = new THREE.DirectionalLight(0xf7f4ee, shot ? 1.6 : 1.15);
  key.position.set(0.4, 1.1, 1.2);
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
controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.1, 0);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.49;
controls.minDistance = 0.18;
controls.maxDistance = 2;
controls.update();
stage.setLoop(() => controls.update());
