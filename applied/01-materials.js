import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { createStage, bindReadout } from '../assets/applied-stage.mjs';

bindReadout();
RectAreaLightUniformsLib.init();

const stage = createStage(document.getElementById('scene'), {
  clear: 0xd4d7db,
  exposure: 1.05,
  shotExposure: 1.4,
});
const { renderer, scene, camera, shot } = stage;
const state = { finish: 'chrome', mode: 'pbr', coat: 0 };
const FINISH = {
  chrome: { metalness: 1, roughness: 0.045, color: 0xf2f2f2, coat: 0, note: 'Chrome keeps a tight highlight. The moving lamp drags it.' },
  satin: { metalness: 1, roughness: 0.42, color: 0xc8c8c8, coat: 0, note: 'Satin spreads that highlight. It is still metal.' },
  clay: { metalness: 0, roughness: 0.92, color: 0xb5aea6, coat: 0, note: 'Clay has almost no mirror. The body stays even as the lamp moves.' },
  paint: { metalness: 0.04, roughness: 0.38, color: 0x7a3428, coat: 0.7, note: 'Car paint keeps a colored body and a clear coat on top. Raise the coat and the lamp draws a sharper skin.' },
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
  const grad = g.createRadialGradient(118, 108, 8, 128, 132, 140);
  grad.addColorStop(0, '#8a8e92');
  grad.addColorStop(0.45, '#3a3e42');
  grad.addColorStop(1, '#1a1c1e');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#f4f1ea';
  g.fillRect(36, 28, 78, 22);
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
    kettleMat.envMapIntensity = state.finish === 'chrome' ? 0.55 : 0.85;
    const dent = state.finish === 'chrome' ? 0.06 : 0.4;
    kettleMat.normalScale.set(dent, dent);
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

function sweepGeometry() {
  const geo = new THREE.PlaneGeometry(4.6, 1, 1, 48);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i += 1) {
    const v = pos.getY(i) + 0.5;
    let y;
    let z;
    if (v < 0.36) {
      const u = v / 0.36;
      y = 0;
      z = 1.45 * (1 - u);
    } else if (v < 0.54) {
      const u = (v - 0.36) / 0.18;
      const a = u * Math.PI * 0.5;
      y = 0.58 * (1 - Math.cos(a));
      z = -0.58 * Math.sin(a);
    } else {
      const u = (v - 0.54) / 0.46;
      y = 0.58 + u * 1.9;
      z = -0.58;
    }
    pos.setXYZ(i, pos.getX(i), y, z);
  }
  const shade = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i += 1) {
    const y = pos.getY(i);
    const tone = y < 0.02 ? 0.84 : (y < 0.7 ? 0.9 : 0.98);
    shade[i * 3] = tone;
    shade[i * 3 + 1] = tone;
    shade[i * 3 + 2] = tone;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(shade, 3));
  geo.computeVertexNormals();
  return geo;
}

const root = '../assets/applied/';
const gltfLoader = new GLTFLoader();
gltfLoader.setMeshoptDecoder(MeshoptDecoder);
Promise.all([
  new RGBELoader().loadAsync(`${root}white_studio_01_1k.hdr`),
  gltfLoader.loadAsync(`${root}vintage-electric-kettle.glb`),
]).then(([hdr, gltf]) => {
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(hdr).texture;
  pmrem.dispose();
  scene.background = new THREE.Color(0xd4d7db);

  const sweepMat = new THREE.MeshStandardMaterial({ color: 0xd4d7db, roughness: 0.96, metalness: 0, vertexColors: true });
  const sweep = new THREE.Mesh(sweepGeometry(), sweepMat);
  sweep.receiveShadow = true;
  scene.add(sweep);

  let normal = null;
  gltf.scene.traverse((obj) => {
    if (obj.isMesh && obj.material && obj.material.normalMap) normal = obj.material.normalMap;
  });
  kettleMat = new THREE.MeshPhysicalMaterial({
    color: 0xf2f2f2,
    metalness: 1,
    roughness: 0.045,
    clearcoat: 0,
    clearcoatRoughness: 0.04,
    normalMap: normal,
    normalScale: new THREE.Vector2(0.06, 0.06),
    envMapIntensity: 0.55,
  });
  matcapMat = new THREE.MeshMatcapMaterial({ matcap: matcapTexture() });
  const kettle = gltf.scene;
  const box = new THREE.Box3().setFromObject(kettle);
  const size = box.getSize(new THREE.Vector3());
  kettle.scale.setScalar(0.36 / Math.max(size.y, 0.001));
  const fitted = new THREE.Box3().setFromObject(kettle);
  kettle.position.y -= fitted.min.y;
  kettle.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.material = kettleMat;
    obj.castShadow = true;
    kettleMeshes.push(obj);
  });
  scene.add(kettle);
  const foot = new THREE.Box3().setFromObject(kettle);
  const footSize = foot.getSize(new THREE.Vector3());
  const rimRadius = Math.max(footSize.x, footSize.z) * 0.56;

  const deck = new THREE.Mesh(
    new THREE.CylinderGeometry(rimRadius, rimRadius, 0.008, 48),
    new THREE.MeshStandardMaterial({ color: 0xb7bbc0, roughness: 0.78, metalness: 0.05 }),
  );
  deck.position.y = 0.006;
  deck.receiveShadow = true;
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(rimRadius, 0.0032, 8, 64),
    new THREE.MeshStandardMaterial({ color: 0xff5a1f, emissive: 0xff5a1f, emissiveIntensity: 0.5, roughness: 0.4 }),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.014;
  scene.add(deck, ring);

  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(rimRadius * 0.72, 32),
    new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.48, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.008;
  shadow.scale.set(1, 0.72, 1);
  scene.add(shadow);

  const standMat = new THREE.MeshStandardMaterial({ color: 0x2c2e30, roughness: 0.45, metalness: 0.55 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.014, 16), standMat);
  base.position.set(0.32, 0.007, 0.18);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.011, 0.26, 10), standMat);
  pole.position.set(0.32, 0.14, 0.18);
  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1, 8), standMat);
  const head = new THREE.Group();
  const face = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.18, 0.016),
    new THREE.MeshStandardMaterial({
      color: 0xfffaf4,
      emissive: 0xfff6ee,
      emissiveIntensity: shot ? 3.2 : 2.2,
      roughness: 0.4,
    }),
  );
  const barn = new THREE.Mesh(
    new THREE.BoxGeometry(0.1, 0.21, 0.012),
    standMat,
  );
  barn.position.z = 0.012;
  head.add(barn, face);
  scene.add(base, pole, boom, head);

  const rect = new THREE.RectAreaLight(0xfff6ee, shot ? 30 : 20, 0.09, 0.24);
  scene.add(rect);
  const spot = new THREE.SpotLight(0xfff4e8, shot ? 8 : 5.5, 3.2, 0.55, 0.7, 1.2);
  scene.add(spot, spot.target);
  scene.add(new THREE.HemisphereLight(0xe4e6e8, 0x9a9690, 0.22));

  paint();
  const up = new THREE.Vector3(0, 1, 0);
    const pivot = new THREE.Vector3(0.32, 0.28, 0.18);
    stage.setLoop(() => {
      controls.update();
      const ang = Math.sin(performance.now() * 0.0011) * 0.5;
      head.position.set(0.22 + Math.sin(ang) * 0.04, 0.2, 0.1);
    head.lookAt(0, 0.16, 0);
    const mid = pivot.clone().lerp(head.position, 0.5);
    boom.position.copy(mid);
    boom.scale.y = pivot.distanceTo(head.position);
    boom.quaternion.setFromUnitVectors(up, head.position.clone().sub(pivot).normalize());
    rect.position.copy(head.position);
    rect.lookAt(0, 0.16, 0);
    spot.position.copy(head.position);
    spot.target.position.set(0, 0.16, 0);
    spot.target.updateMatrixWorld();
  });
  stage.markReady({ lesson: 1 });
}).catch(() => {
  const status = $('status');
  if (status) {
    status.hidden = false;
    status.textContent = 'The kettle could not load. Reload the page.';
  }
});

camera.position.set(shot ? 0.78 : 0.62, shot ? 0.4 : 0.32, shot ? 1.32 : 1.18);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 0.16, 0);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.48;
controls.minDistance = 0.55;
controls.maxDistance = 3.2;
controls.update();
stage.setLoop(() => controls.update());
