import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { createStage, bindReadout, isPhone } from '../assets/applied-stage.mjs';
import { matteReading } from '../assets/applied-readout.mjs';

bindReadout();

const stage = createStage(document.getElementById('scene'), {
  clear: 0x8d9196,
  exposure: 0.9,
  shotExposure: 1.32,
});
const { renderer, scene, camera, shot } = stage;
const phone = isPhone();
const cols = phone ? 4 : 8;
const rows = phone ? 3 : 5;
const state = { lamp: 0, walk: 0 };
const rho = 0.6;
const $ = (id) => document.getElementById(id);

function paint() {
  const reading = matteReading(state.lamp, rho);
  $('m-lamp').textContent = `${state.lamp}°`;
  $('m-factor').textContent = reading.factor.toFixed(2);
  $('factor-out').textContent = reading.factor.toFixed(2);
  $('rad-out').textContent = reading.radiance.toFixed(3);
  $('rho-out').textContent = rho.toFixed(2);
  $('walk-out').textContent = state.walk === 0 ? 'center' : (state.walk < 0 ? 'left' : 'right');
  if (state.lamp === 0) $('matte-note').textContent = 'At 0° the wall faces the lamp. E/E₀ = 1. Walking does not change the matte radiance.';
  else if (state.lamp === 60) $('matte-note').textContent = 'At 60° the wall receives half the light. The matte radiance is half, from every place you stand.';
  else if (state.lamp === 90) $('matte-note').textContent = 'At 90° the beam skims the wall. Irradiance is 0.';
  else $('matte-note').textContent = `At ${state.lamp}° the irradiance factor is ${reading.factor.toFixed(3)}.`;
  document.querySelectorAll('[data-lamp]').forEach((button) => {
    button.setAttribute('aria-pressed', String(Number(button.dataset.lamp) === state.lamp));
  });
  const key = scene.getObjectByName('key');
  const head = scene.getObjectByName('lamp-head');
  const rad = 4.2;
  const theta = state.lamp * Math.PI / 180;
  const pos = new THREE.Vector3(Math.sin(theta) * rad, 1.6, Math.cos(theta) * rad + 0.2);
  if (key) key.position.copy(pos);
  if (head) head.position.copy(pos);
}

document.querySelectorAll('[data-lamp]').forEach((button) => {
  button.addEventListener('click', () => { state.lamp = Number(button.dataset.lamp); paint(); });
});
$('walk').addEventListener('input', () => { state.walk = Number($('walk').value); paint(); });

function loadMap(url, srgb) {
  return new THREE.TextureLoader().loadAsync(url).then((tex) => {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = phone ? 4 : 8;
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  });
}

const root = '../assets/applied/';
Promise.all([
  new RGBELoader().loadAsync(`${root}kloofendal_overcast_puresky_1k.hdr`),
  loadMap(`${root}patterned_plaster_wall_diff.webp`, true),
  loadMap(`${root}patterned_plaster_wall_nor.webp`, false),
  loadMap(`${root}patterned_plaster_wall_arm.webp`, false),
  loadMap(`${root}patterned_plaster_wall_disp.webp`, false),
]).then(([hdr, diff, nor, arm, disp]) => {
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(hdr).texture;
  pmrem.dispose();
  scene.background = new THREE.Color(0x9aa0a6);
  scene.fog = new THREE.Fog(0x9aa0a6, 8, 18);

  const tile = phone ? 1.15 : 1.05;
  const segs = phone ? 18 : 32;
  const geo = new THREE.PlaneGeometry(tile * 0.98, tile * 0.98, segs, segs);
  geo.setAttribute('uv2', geo.getAttribute('uv'));
  const plaster = new THREE.MeshStandardMaterial({
    map: diff,
    normalMap: nor,
    roughnessMap: arm,
    aoMap: arm,
    displacementMap: disp,
    displacementScale: phone ? 0.02 : 0.035,
    roughness: 1,
    metalness: 0,
    color: 0xd7d4ce,
  });
  const metal = new THREE.MeshStandardMaterial({
    color: 0xc5c8cc,
    roughness: 0.18,
    metalness: 1,
    envMapIntensity: 1.1,
  });
  const wall = new THREE.InstancedMesh(geo, plaster, cols * rows);
  const dummy = new THREE.Object3D();
  const shiny = new THREE.Mesh(new THREE.PlaneGeometry(tile * 0.22, rows * tile * 0.92), metal);
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      dummy.position.set((c - (cols - 1) / 2) * tile, (r - (rows - 1) / 2) * tile + 1.35, 0);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      wall.setMatrixAt(r * cols + c, dummy.matrix);
    }
  }
  wall.instanceMatrix.needsUpdate = true;
  shiny.position.set(tile * 1.5, 1.35, 0.03);
  scene.add(wall, shiny);
  const edge = new THREE.Mesh(
    new THREE.BoxGeometry(cols * tile + 0.04, 0.02, 0.02),
    new THREE.MeshStandardMaterial({ color: 0xff5a1f, emissive: 0xff5a1f, emissiveIntensity: 0.7 }),
  );
  edge.position.set(0, 1.35 + rows * tile * 0.5, 0.04);
  scene.add(edge);

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(14, 8),
    new THREE.MeshStandardMaterial({ color: 0x8e9296, roughness: 0.9 }),
  );
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
  const base = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.14, 0.05, 16),
    new THREE.MeshStandardMaterial({ color: 0x5e6368, metalness: 0.5, roughness: 0.45 }),
  );
  base.position.set(0, 0.025, 2.4);
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.02, 0.025, 1.5, 10),
    base.material,
  );
  pole.position.set(0, 0.75, 2.4);
  const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.12, 0.12),
    new THREE.MeshStandardMaterial({ color: 0xf3efe6, emissive: 0xfff4e4, emissiveIntensity: 0.35 }),
  );
  head.name = 'lamp-head';
  scene.add(base, pole, head);
  const key = new THREE.DirectionalLight(0xf7f5f0, shot ? 2.6 : 1.8);
  key.name = 'key';
  scene.add(key);
  scene.add(new THREE.HemisphereLight(0xd5d8dc, 0x6e6a64, 0.28));
  paint();
  stage.markReady({ lesson: 7, tiles: cols * rows });
}).catch(() => {
  const status = $('status');
  if (status) {
    status.hidden = false;
    status.textContent = 'The wall could not load. Reload the page.';
  }
});

camera.position.set(shot ? 0.4 : 0.8, shot ? 1.85 : 1.55, shot ? 7.2 : 6.2);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 1.3, 0);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.48;
controls.minDistance = 1.4;
controls.maxDistance = 8;
controls.update();
stage.setLoop(() => {
  controls.update();
  if (!shot) camera.position.x = 0.8 + state.walk * 2.4;
});
