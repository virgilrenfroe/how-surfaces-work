import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { createStage, bindReadout, isPhone } from '../assets/applied-stage.mjs';
import { matteReading } from '../assets/applied-readout.mjs';

bindReadout();

const stage = createStage(document.getElementById('scene'), {
  clear: 0xc5c8cc,
  exposure: 0.98,
  shotExposure: 1.62,
});
const { renderer, scene, camera, shot } = stage;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const phone = isPhone();
const wallW = phone ? 4.6 : 5.4;
const wallH = phone ? 2.7 : 3.05;
const floorY = 0;
const span = phone ? 1.15 : 1.45;
const stripX = wallW * 0.22;
const state = { lamp: 60, walk: 0 };
const rho = 0.6;
const $ = (id) => document.getElementById(id);
let parked = Boolean(shot);

const lampNow = new THREE.Vector3();
const lampGoal = new THREE.Vector3();
let lightNow = 0.5;
let lightGoal = 0.5;
let walkApplied = 0;
const trackY = floorY + wallH + 0.08;

function showReading() {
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
    const on = parked && Number(button.dataset.lamp) === state.lamp;
    button.setAttribute('aria-pressed', String(on));
  });
  lightGoal = reading.factor;
  const travel = Math.sin(state.lamp * Math.PI / 180) * span;
  lampGoal.set(travel, trackY, 0.62);
}

function park(angle) {
  parked = true;
  state.lamp = angle;
  showReading();
}

document.querySelectorAll('[data-lamp]').forEach((button) => {
  button.addEventListener('click', () => park(Number(button.dataset.lamp)));
});
$('walk').addEventListener('input', () => { state.walk = Number($('walk').value); showReading(); });

function sculptRelief(geo) {
  const pos = geo.attributes.position;
  const halfH = wallH / 2;
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const nx = x / (wallW / 2);
    const ny = (y + halfH) / wallH;
    const cornice = Math.exp(-(((ny - 0.9) / 0.05) ** 2));
    const skirting = Math.exp(-(((ny - 0.045) / 0.04) ** 2));
    const flute = Math.sin(nx * Math.PI * 3) ** 2;
    const field = Math.sin(ny * Math.PI);
    pos.setZ(i, cornice * 0.12 + skirting * 0.07 + flute * field * 0.12);
  }
  geo.computeVertexNormals();
  geo.setAttribute('uv2', geo.getAttribute('uv'));
}

function softenPlaster(tex) {
  const image = tex.image;
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(image, 0, 0);
  const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const px = frame.data;
  for (let i = 0; i < px.length; i += 4) {
    px[i] = 196 + (px[i] - 196) * 0.42;
    px[i + 1] = 192 + (px[i + 1] - 192) * 0.42;
    px[i + 2] = 184 + (px[i + 2] - 184) * 0.42;
  }
  ctx.putImageData(frame, 0, 0);
  const out = new THREE.CanvasTexture(canvas);
  out.wrapS = out.wrapT = THREE.RepeatWrapping;
  out.repeat.copy(tex.repeat);
  out.colorSpace = THREE.SRGBColorSpace;
  out.anisotropy = tex.anisotropy;
  return out;
}

function loadMap(url, srgb) {
  return new THREE.TextureLoader().loadAsync(url).then((tex) => {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = phone ? 4 : 8;
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  });
}

function frameCamera() {
  const aspect = Math.max(0.42, camera.aspect);
  const half = Math.tan((camera.fov * Math.PI / 180) / 2);
  if (phone) {
    const dist = (wallH * 1.65) / (2 * half);
    const lookY = floorY + wallH * 0.78;
    camera.position.set(stripX * 0.15, lookY - 0.05, dist);
    controls.target.set(stripX * 0.35, lookY - 0.42, 0);
  } else {
    const fitH = wallH * 1.55;
    const fitW = wallW * 1.22;
    const dist = Math.max(fitH / (2 * half), fitW / (2 * half * aspect));
    const lookY = floorY + wallH * 0.46;
    camera.position.set(-0.05, lookY + 0.02, dist);
    controls.target.set(stripX * 0.28, lookY, 0);
  }
  controls.update();
}

const root = '../assets/applied/';
Promise.all([
  new RGBELoader().loadAsync(`${root}kloofendal_overcast_puresky_1k.hdr`),
  loadMap(`${root}white_rough_plaster_diff.webp`, true),
  loadMap(`${root}white_rough_plaster_nor.webp`, false),
  loadMap(`${root}white_rough_plaster_arm.webp`, false),
  loadMap(`${root}white_rough_plaster_disp.webp`, false),
]).then(([hdr, diff, nor, arm, disp]) => {
  const repeat = new THREE.Vector2(phone ? 2.2 : 2.6, 1.7);
  [diff, nor, arm, disp].forEach((tex) => tex.repeat.copy(repeat));
  const plasterMap = softenPlaster(diff);
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(hdr).texture;
  scene.environmentIntensity = 0.22;
  pmrem.dispose();
  scene.background = new THREE.Color(0xc9ccd0);

  const segsX = phone ? 70 : 150;
  const segsY = phone ? 42 : 86;
  const geo = new THREE.PlaneGeometry(wallW, wallH, segsX, segsY);
  sculptRelief(geo);
  const plaster = new THREE.MeshStandardMaterial({
    map: plasterMap,
    normalMap: nor,
    roughnessMap: arm,
    aoMap: arm,
    displacementMap: disp,
    displacementScale: phone ? 0.04 : 0.06,
    displacementBias: -0.01,
    roughness: 1,
    metalness: 0,
    color: 0xf7f4ef,
  });
  plaster.normalScale.set(1.35, 1.35);
  const wall = new THREE.Mesh(geo, plaster);
  wall.position.set(0, floorY + wallH / 2, 0);
  wall.castShadow = true;
  wall.receiveShadow = true;
  scene.add(wall);

  const metal = new THREE.MeshPhysicalMaterial({
    color: 0xd5dae0,
    roughness: 0.045,
    metalness: 1,
    anisotropy: 0.85,
    anisotropyRotation: Math.PI / 2,
    envMapIntensity: 0.45,
  });
  const strip = new THREE.Mesh(new THREE.BoxGeometry(0.055, wallH * 0.78, 0.018), metal);
  strip.position.set(stripX, floorY + wallH * 0.48, 0.12);
  strip.rotation.y = -0.12;
  strip.castShadow = true;
  strip.receiveShadow = true;
  scene.add(strip);

  const edgeSteel = new THREE.MeshStandardMaterial({
    color: 0x5b7088,
    emissive: 0x5b7088,
    emissiveIntensity: 0.45,
    roughness: 0.45,
  });
  const edge = new THREE.Mesh(new THREE.BoxGeometry(wallW, 0.01, 0.01), edgeSteel);
  edge.position.set(0, floorY + wallH - 0.02, 0.06);
  scene.add(edge);

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 12),
    new THREE.MeshStandardMaterial({ color: 0xd2d5d8, roughness: 0.9, metalness: 0 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  scene.add(floor);
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 8;
  shadowCanvas.height = 64;
  const shadowCtx = shadowCanvas.getContext('2d');
  const shadowGrad = shadowCtx.createLinearGradient(0, 0, 0, 64);
  shadowGrad.addColorStop(0, 'rgba(30,32,34,0.35)');
  shadowGrad.addColorStop(1, 'rgba(30,32,34,0)');
  shadowCtx.fillStyle = shadowGrad;
  shadowCtx.fillRect(0, 0, 8, 64);
  const contact = new THREE.Mesh(
    new THREE.PlaneGeometry(wallW * 1.02, 0.42),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(shadowCanvas), transparent: true, depthWrite: false }),
  );
  contact.rotation.x = -Math.PI / 2;
  contact.position.set(0, 0.004, 0.2);
  scene.add(contact);

  const steel = new THREE.MeshStandardMaterial({ color: 0x3a3e42, roughness: 0.4, metalness: 0.75 });
  const track = new THREE.Mesh(new THREE.BoxGeometry(wallW * 0.96, 0.028, 0.04), steel);
  track.position.set(0, trackY, 0.34);
  scene.add(track);
  const head = new THREE.Group();
  head.name = 'lamp-head';
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.16, 8), steel);
  stem.position.y = 0.08;
  const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.12, 20), steel);
  housing.rotation.x = 1.05;
  housing.position.set(0, -0.06, 0.04);
  const lampFace = new THREE.Mesh(
    new THREE.CircleGeometry(0.062, 20),
    new THREE.MeshStandardMaterial({
      color: 0xfff6ea,
      emissive: 0xfff1dc,
      emissiveIntensity: shot ? 2.2 : 1.5,
      roughness: 0.4,
    }),
  );
  lampFace.position.set(0, -0.1, 0.09);
  lampFace.rotation.x = 0.4;
  head.add(stem, housing, lampFace);
  scene.add(head);

  const key = new THREE.SpotLight(0xfff4e6, 0, 16, 1.05, 0.75, 1.15);
  key.castShadow = true;
  key.shadow.mapSize.set(phone ? 512 : 1024, phone ? 512 : 1024);
  key.shadow.bias = -0.001;
  key.shadow.normalBias = 0.04;
  key.shadow.camera.near = 0.15;
  key.shadow.camera.far = 14;
  scene.add(key, key.target);
  scene.add(new THREE.HemisphereLight(0xe7e9ec, 0xb7bbb8, 0.16));

  showReading();
  lampNow.copy(lampGoal);
  lightNow = lightGoal;
  const baseIntensity = shot ? 48 : 36;
  stage.setLoop(() => {
    controls.update();
    const want = state.walk * (phone ? 0.28 : 0.45);
    const dx = want - walkApplied;
    camera.position.x += dx;
    controls.target.x += dx;
    walkApplied = want;
    if (!parked) {
      const travel = Math.sin(performance.now() * 0.00055) * span;
      const incidence = Math.abs(Math.asin(Math.max(-1, Math.min(1, travel / span)))) * 180 / Math.PI;
      state.lamp = Math.round(incidence);
      showReading();
      lampGoal.set(travel, trackY, 0.62);
      lampNow.copy(lampGoal);
      lightNow = lightGoal;
    } else {
      lampNow.lerp(lampGoal, 0.14);
      lightNow += (lightGoal - lightNow) * 0.14;
    }
    head.position.set(lampNow.x, lampNow.y - 0.16, 0.42);
    const lit = Math.max(0, lightNow);
    key.position.set(lampNow.x, floorY + wallH * 0.78, 0.72);
    key.target.position.set(0, floorY + wallH * 0.42, 0);
    key.target.updateMatrixWorld();
    key.intensity = baseIntensity * lit;
    lampFace.material.emissiveIntensity = (shot ? 2.2 : 1.5) * (0.4 + lit);
  });
  stage.markReady({ lesson: 7, surface: 1 });
}).catch(() => {
  const status = $('status');
  if (status) {
    status.hidden = false;
    status.textContent = 'The wall could not load. Reload the page.';
  }
});

camera.position.set(0, 1.4, 6);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 1.2, 0);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.48;
controls.minDistance = 1.8;
controls.maxDistance = phone ? 12 : 9;
controls.update();
frameCamera();
window.addEventListener('resize', frameCamera);
stage.setLoop(() => controls.update());
showReading();
