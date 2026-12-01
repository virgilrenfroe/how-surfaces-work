import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createStage, bindReadout, isPhone } from '../assets/applied-stage.mjs';
import { matteReading } from '../assets/applied-readout.mjs';

bindReadout();

const stage = createStage(document.getElementById('scene'), {
  clear: 0x8d9196,
  exposure: 1.05,
  shotExposure: 1.48,
});
const { renderer, scene, camera, shot } = stage;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const phone = isPhone();
const cols = phone ? 4 : 5;
const rows = 3;
const pitchX = 0.78;
const pitchY = 1.02;
const tileW = 0.72;
const tileH = 0.94;
const wallW = (cols - 1) * pitchX + tileW;
const wallH = (rows - 1) * pitchY + tileH;
const floorY = 0;
const state = { lamp: 60, walk: 0 };
const rho = 0.6;
const $ = (id) => document.getElementById(id);

const lampNow = new THREE.Vector3();
const lampGoal = new THREE.Vector3();
let lightNow = 0.5;
let lightGoal = 0.5;
let walkApplied = 0;
const stripX = pitchX * 0.62;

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
  const travel = Math.sin(state.lamp * Math.PI / 180) * (phone ? 0.32 : 0.4);
  const trackY = floorY + wallH + 0.16;
  lampGoal.set(travel, trackY, phone ? 0.72 : 0.86);
  lightGoal = reading.factor;
}

document.querySelectorAll('[data-lamp]').forEach((button) => {
  button.addEventListener('click', () => { state.lamp = Number(button.dataset.lamp); paint(); });
});
$('walk').addEventListener('input', () => { state.walk = Number($('walk').value); paint(); });

function reliefTile() {
  const field = new THREE.PlaneGeometry(0.6, 0.78, phone ? 10 : 16, phone ? 12 : 20);
  field.translate(0, 0, 0.012);
  const back = new THREE.BoxGeometry(tileW, tileH, 0.05);
  back.translate(0, 0, -0.02);
  const lipH = new THREE.BoxGeometry(0.64, 0.06, 0.1);
  const lipV = new THREE.BoxGeometry(0.06, 0.82, 0.1);
  const top = lipH.clone(); top.translate(0, 0.37, 0.05);
  const bottom = lipH.clone(); bottom.translate(0, -0.37, 0.05);
  const left = lipV.clone(); left.translate(-0.29, 0, 0.05);
  const right = lipV.clone(); right.translate(0.29, 0, 0.05);
  const boss = new THREE.SphereGeometry(0.12, phone ? 14 : 22, phone ? 10 : 14, 0, Math.PI * 2, 0, Math.PI * 0.5);
  boss.rotateX(-Math.PI / 2);
  boss.scale(1, 1.2, 0.85);
  boss.translate(0, 0, 0.02);
  const wreath = new THREE.TorusGeometry(0.19, 0.034, 8, phone ? 16 : 24);
  wreath.translate(0, 0, 0.06);
  const geo = mergeGeometries([back, field, top, bottom, left, right, boss, wreath]);
  geo.setAttribute('uv2', geo.getAttribute('uv'));
  return geo;
}

function loadMap(url, srgb) {
  return new THREE.TextureLoader().loadAsync(url).then((tex) => {
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.anisotropy = phone ? 4 : 8;
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  });
}

function frameCamera() {
  const aspect = Math.max(0.4, camera.aspect);
  const half = Math.tan((camera.fov * Math.PI / 180) / 2);
  const lampY = floorY + wallH + 0.05;
  if (phone) {
    const dist = (wallH * 1.85) / (2 * half);
    camera.position.set(0.04, lampY - 0.2, dist);
    controls.target.set(0.1, lampY - 0.15, 0);
  } else {
    const fitH = wallH * 1.85;
    const fitW = wallW * 1.28;
    const dist = Math.max(fitH / (2 * half), fitW / (2 * half * aspect));
    const lookY = floorY + wallH * 0.48;
    camera.position.set(0, lookY, dist);
    controls.target.set(0.04, lookY, 0);
  }
  controls.update();
}

const root = '../assets/applied/';
Promise.all([
  new RGBELoader().loadAsync(`${root}kloofendal_overcast_puresky_1k.hdr`),
  loadMap(`${root}white_rough_plaster_nor.webp`, false),
  loadMap(`${root}white_rough_plaster_arm.webp`, false),
]).then(([hdr, nor, arm]) => {
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(hdr).texture;
  scene.environmentIntensity = 0;
  pmrem.dispose();
  scene.background = new THREE.Color(0xb7bcc2);

  const plaster = new THREE.MeshStandardMaterial({
    normalMap: nor,
    roughnessMap: arm,
    roughness: 0.94,
    metalness: 0,
    color: 0xe6e0d6,
  });
  plaster.normalScale.set(0.45, 0.45);
  const tiles = new THREE.InstancedMesh(reliefTile(), plaster, cols * rows);
  tiles.name = 'relief';
  tiles.castShadow = true;
  tiles.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const originY = floorY + tileH / 2;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      dummy.position.set(
        (c - (cols - 1) / 2) * pitchX,
        originY + r * pitchY,
        0,
      );
      dummy.updateMatrix();
      tiles.setMatrixAt(r * cols + c, dummy.matrix);
    }
  }
  tiles.instanceMatrix.needsUpdate = true;
  scene.add(tiles);

  const metal = new THREE.MeshPhysicalMaterial({
    color: 0xa8b0b8,
    roughness: 0.28,
    metalness: 1,
    anisotropy: 0.8,
    anisotropyRotation: Math.PI / 2,
    envMapIntensity: 0.35,
  });
  const strip = new THREE.Mesh(new THREE.BoxGeometry(0.09, wallH * 0.88, 0.045), metal);
  strip.position.set(stripX, floorY + wallH * 0.5, 0.11);
  strip.castShadow = true;
  strip.receiveShadow = true;
  scene.add(strip);

  const coral = new THREE.MeshStandardMaterial({
    color: 0xff5a1f,
    emissive: 0xff5a1f,
    emissiveIntensity: 0.55,
    roughness: 0.4,
  });
  const edge = new THREE.Mesh(new THREE.BoxGeometry(wallW + 0.04, 0.012, 0.012), coral);
  edge.position.set(0, floorY + wallH + 0.012, 0.06);
  scene.add(edge);

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(16, 10),
    new THREE.MeshStandardMaterial({ color: 0xa7acb1, roughness: 0.92 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = floorY;
  floor.receiveShadow = true;
  scene.add(floor);
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 8;
  shadowCanvas.height = 64;
  const shadowCtx = shadowCanvas.getContext('2d');
  const shadowGrad = shadowCtx.createLinearGradient(0, 0, 0, 64);
  shadowGrad.addColorStop(0, 'rgba(0,0,0,0.7)');
  shadowGrad.addColorStop(1, 'rgba(0,0,0,0)');
  shadowCtx.fillStyle = shadowGrad;
  shadowCtx.fillRect(0, 0, 8, 64);
  const shadowTex = new THREE.CanvasTexture(shadowCanvas);
  const contact = new THREE.Mesh(
    new THREE.PlaneGeometry(wallW * 0.98, 0.55),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
  );
  contact.rotation.x = -Math.PI / 2;
  contact.position.set(0, 0.004, 0.22);
  scene.add(contact);

  const steel = new THREE.MeshStandardMaterial({ color: 0x3c4044, roughness: 0.42, metalness: 0.72 });
  const track = new THREE.Mesh(new THREE.BoxGeometry(wallW * 0.92, 0.04, 0.05), steel);
  track.position.set(0, floorY + wallH + 0.16, 0.58);
  track.castShadow = true;
  const head = new THREE.Group();
  head.name = 'lamp-head';
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.22, 8), steel);
  stem.position.y = -0.12;
  const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.16, 20), steel);
  housing.rotation.x = Math.PI / 2;
  housing.position.set(0, -0.26, 0.04);
  const lampFace = new THREE.Mesh(
    new THREE.CircleGeometry(0.085, 20),
    new THREE.MeshStandardMaterial({
      color: 0xfff6ea,
      emissive: 0xfff1dc,
      emissiveIntensity: shot ? 2.4 : 1.6,
      roughness: 0.35,
    }),
  );
  lampFace.position.set(0, -0.26, 0.125);
  head.add(stem, housing, lampFace);
  scene.add(track, head);

  const key = new THREE.SpotLight(0xfff3e4, 0, 18, 1.05, 0.65, 1.2);
  const wash = new THREE.DirectionalLight(0xfff1e4, 0);
  key.name = 'key';
  key.castShadow = true;
  key.shadow.mapSize.set(phone ? 512 : 1024, phone ? 512 : 1024);
  key.shadow.bias = -0.0008;
  key.shadow.normalBias = 0.035;
  key.shadow.camera.near = 0.2;
  key.shadow.camera.far = 16;
  scene.add(key, key.target, wash, wash.target);
  scene.add(new THREE.HemisphereLight(0xe4e6ea, 0x9a9690, 0.18));

  paint();
  lampNow.copy(lampGoal);
  lightNow = lightGoal;
  const baseIntensity = shot ? 16 : 12;
  stage.setLoop(() => {
    controls.update();
    const want = state.walk * (phone ? 0.35 : 0.55);
    const dx = want - walkApplied;
    camera.position.x += dx;
    controls.target.x += dx;
    walkApplied = want;
    lampNow.lerp(lampGoal, 0.22);
    lightNow += (lightGoal - lightNow) * 0.22;
    head.position.set(lampNow.x, lampNow.y - 0.2, lampNow.z + 0.05);
    head.rotation.set(0.9, 0, 0);
    key.position.set(lampNow.x, lampNow.y - 0.26, lampNow.z + 0.12);
    key.target.position.set(lampNow.x * 0.25, floorY + wallH * 0.42, 0);
    key.target.updateMatrixWorld();
    const lit = Math.max(0, lightNow);
    key.intensity = baseIntensity * lit;
    wash.position.set(0, floorY + wallH * 0.62, 3.4);
    wash.target.position.set(0, floorY + wallH * 0.45, 0);
    wash.target.updateMatrixWorld();
    wash.intensity = (shot ? 1.85 : 1.45) * lit;
    lampFace.material.emissiveIntensity = (shot ? 2.4 : 1.6) * (0.35 + Math.max(0, lightNow));
  });
  stage.markReady({ lesson: 7, tiles: cols * rows });
}).catch(() => {
  const status = $('status');
  if (status) {
    status.hidden = false;
    status.textContent = 'The wall could not load. Reload the page.';
  }
});

camera.position.set(0.2, 1.4, 6);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 1.1, 0);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.48;
controls.minDistance = 1.6;
controls.maxDistance = phone ? 14 : 9;
controls.update();
frameCamera();
window.addEventListener('resize', frameCamera);
stage.setLoop(() => controls.update());
paint();
