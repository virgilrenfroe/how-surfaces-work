import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { createStage, bindReadout, isPhone } from '../assets/applied-stage.mjs';
import {
  GROUND_CHOICES,
  ICE_ALBEDO,
  SNOW_ENVELOPE,
  groundChoice,
  pictureAlbedo,
  formatRange,
  snowFieldCount,
} from '../assets/applied-readout.mjs';

bindReadout();

const stage = createStage(document.getElementById('scene'), {
  clear: 0xd5dde6,
  exposure: 0.78,
  shotExposure: 1.15,
});
const { renderer, scene, camera, shot } = stage;
const phone = isPhone();
const layout = snowFieldCount(phone);
const state = { id: 'freshSnow', slider: null };

const fieldCols = phone ? 7 : 14;
const fieldRows = phone ? 4 : 8;
const moduleCount = fieldCols * fieldRows;
const pitchX = 1.2;
const pitchZ = 6.4;
const tilt = -Math.PI / 2 + (30 * Math.PI / 180);
const dummy = new THREE.Object3D();

function loadMap(url, srgb) {
  return new THREE.TextureLoader().loadAsync(url).then((tex) => {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = phone ? 4 : 8;
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  });
}

const applied = '../assets/applied/';
const road = '../assets/night-road/assets/';

function maps(prefix, names) {
  return Promise.all(names.map((name, i) => loadMap(`${prefix}${name}`, i === 0)));
}

const $ = (id) => document.getElementById(id);

Promise.all([
  maps(applied, ['snow_01_diff.webp', 'snow_01_nor.webp', 'snow_01_arm.webp', 'snow_01_disp.webp']),
  maps(road, ['asphalt_02_diff.webp', 'asphalt_02_nor.webp', 'asphalt_02_arm.webp']),
  maps(road, ['concrete_pavement_diff.webp', 'concrete_pavement_nor.webp', 'concrete_pavement_arm.webp']),
  maps(road, ['sparse_grass_diff.webp', 'sparse_grass_nor.webp', 'sparse_grass_arm.webp']),
  new RGBELoader().loadAsync(`${applied}horn_koppe_snow_1k.hdr`),
]).then(async ([snow, asphalt, concrete, grass, hdr]) => {
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(hdr).texture;
  pmrem.dispose();
  scene.background = hdr;
  scene.environmentRotation.y = -0.6;
  scene.backgroundRotation.y = -0.6;
  scene.fog = new THREE.Fog(0xd7e0e8, 28, 95);

  const groundW = phone ? 48 : 100;
  const groundD = phone ? 70 : 170;
  const groundGeo = new THREE.PlaneGeometry(
    groundW,
    groundD,
    phone ? 40 : 100,
    phone ? 56 : 150,
  );
  groundGeo.setAttribute('uv2', groundGeo.getAttribute('uv'));
  const groundMat = new THREE.MeshStandardMaterial({
    map: snow[0],
    normalMap: snow[1],
    roughnessMap: snow[2],
    aoMap: snow[2],
    aoMapIntensity: 0.7,
    displacementMap: snow[3],
    displacementScale: phone ? 0.05 : 0.09,
    roughness: 1,
    metalness: 0,
  });
  groundMat.normalScale.set(1.1, 1.1);
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.position.z = phone ? -18 : -50;
  scene.add(ground);

  const sets = {
    freshSnow: { tex: snow, color: 0xffffff, rough: 1, disp: phone ? 0.05 : 0.09, repeat: [groundW / 2, groundD / 2] },
    wetSnow: { tex: snow, color: 0x8d949b, rough: 0.34, disp: phone ? 0.04 : 0.07, repeat: [groundW / 2, groundD / 2] },
    dryAsphalt: { tex: asphalt, color: 0xffffff, rough: 0.92, disp: 0, repeat: [groundW / 4, groundD / 4] },
    concrete: { tex: concrete, color: 0xffffff, rough: 0.84, disp: 0, repeat: [groundW / 3, groundD / 3] },
    grass: { tex: grass, color: 0xffffff, rough: 1, disp: 0, repeat: [groundW / 3, groundD / 3] },
  };

  function showGround(id) {
    const set = sets[id];
    [set.tex[0], set.tex[1], set.tex[2]].forEach((tex) => tex.repeat.set(set.repeat[0], set.repeat[1]));
    if (set.tex[3]) set.tex[3].repeat.set(set.repeat[0], set.repeat[1]);
    groundMat.map = set.tex[0];
    groundMat.normalMap = set.tex[1];
    groundMat.roughnessMap = set.tex[2];
    groundMat.aoMap = set.tex[2];
    groundMat.displacementMap = set.disp > 0 ? set.tex[3] : null;
    groundMat.displacementScale = set.disp;
    groundMat.color.set(set.color);
    groundMat.roughness = set.rough;
    groundMat.needsUpdate = true;
  }

  const steel = new THREE.MeshStandardMaterial({
    color: 0x8e969c,
    roughness: 0.42,
    metalness: 0.78,
    envMapIntensity: 0.8,
  });
  const rearMats = [];
  const gltfLoader = new GLTFLoader();
  gltfLoader.setMeshoptDecoder(MeshoptDecoder);
  const moduleGltf = await gltfLoader.loadAsync(`${applied}bifacial-module.glb`);
  const partMeshes = [];
  let partOrder = 0;
  moduleGltf.scene.traverse((obj) => {
    if (!obj.isMesh) return;
    const geo = obj.geometry.clone();
    geo.translate(0, -1.139, 0);
    const mat = obj.material;
    mat.polygonOffset = true;
    mat.polygonOffsetFactor = partOrder;
    mat.polygonOffsetUnits = partOrder;
    partOrder += 1;
    mat.envMapIntensity = 1.15;
    if (/glass/i.test(mat.name || '')) {
      mat.roughness = 0.05;
      mat.envMapIntensity = 1.45;
    }
    if (/rear/i.test(mat.name || '')) rearMats.push(mat);
    partMeshes.push(new THREE.InstancedMesh(geo, mat, moduleCount));
  });
  const snowDust = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1.02, 0.045, 0.012),
    new THREE.MeshStandardMaterial({ color: 0xf4f7f8, roughness: 0.92, metalness: 0 }),
    moduleCount,
  );
  snowDust.geometry.translate(0, -1.08, 0.012);

  let watchX = 0;
  let watchZ = 0;
  const places = [];
  for (let r = 0; r < fieldRows; r += 1) {
    for (let c = 0; c < fieldCols; c += 1) {
      const i = r * fieldCols + c;
      const x = (c - (fieldCols - 1) / 2) * pitchX;
      const z = 1.6 + r * pitchZ;
      if (r === 0 && c === Math.floor(fieldCols / 2)) {
        watchX = x;
        watchZ = z;
      }
      dummy.position.set(x, 1.35, z);
      dummy.rotation.set(tilt, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      partMeshes.forEach((mesh) => mesh.setMatrixAt(i, dummy.matrix));
      snowDust.setMatrixAt(i, dummy.matrix);
      places.push({ x, z });
    }
  }
  partMeshes.forEach((mesh) => { mesh.instanceMatrix.needsUpdate = true; });
  snowDust.instanceMatrix.needsUpdate = true;
  scene.add(...partMeshes, snowDust);

  const rowSpan = (fieldCols - 1) * pitchX + 1.4;
  const tubeGeo = new THREE.CylinderGeometry(0.055, 0.055, rowSpan, 10);
  tubeGeo.rotateZ(Math.PI / 2);
  const tubes = new THREE.InstancedMesh(tubeGeo, steel, fieldRows);
  const purlinGeo = new THREE.BoxGeometry(rowSpan, 0.035, 0.05);
  const purlins = new THREE.InstancedMesh(purlinGeo, steel, fieldRows * 2);
  const bays = Math.ceil(fieldCols / 3);
  const legGeo = new THREE.CylinderGeometry(0.035, 0.04, 1.55, 7);
  const legs = new THREE.InstancedMesh(legGeo, steel, fieldRows * bays * 2);
  const moundGeo = new THREE.SphereGeometry(0.42, 12, 8);
  moundGeo.scale(1.35, 0.42, 1.15);
  const mounds = new THREE.InstancedMesh(
    moundGeo,
    new THREE.MeshStandardMaterial({ color: 0xe7eef2, roughness: 0.95 }),
    fieldRows * bays * 2,
  );
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 64;
  shadowCanvas.height = 64;
  const sg = shadowCanvas.getContext('2d');
  const grad = sg.createRadialGradient(32, 32, 4, 32, 32, 32);
  grad.addColorStop(0, 'rgba(0,0,0,0.45)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  sg.fillStyle = grad;
  sg.fillRect(0, 0, 64, 64);
  const shadowTex = new THREE.CanvasTexture(shadowCanvas);
  const shadows = new THREE.InstancedMesh(
    new THREE.CircleGeometry(0.42, 12),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
    fieldRows * bays * 2,
  );
  let legIndex = 0;
  for (let r = 0; r < fieldRows; r += 1) {
    const z = 1.6 + r * pitchZ;
    const tube = new THREE.Object3D();
    tube.position.set(0, 1.22, z);
    tube.updateMatrix();
    tubes.setMatrixAt(r, tube.matrix);
    for (const dz of [-0.42, 0.38]) {
      const rail = new THREE.Object3D();
      rail.position.set(0, 1.28, z + dz);
      rail.updateMatrix();
      purlins.setMatrixAt(r * 2 + (dz < 0 ? 0 : 1), rail.matrix);
    }
    for (let b = 0; b < bays; b += 1) {
      const x = -rowSpan / 2 + 0.4 + b * (rowSpan / bays);
      for (const side of [-1, 1]) {
        dummy.position.set(x + side * 0.22, 0.62, z + side * 0.12);
        dummy.rotation.set(0, 0, side * 0.22);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        legs.setMatrixAt(legIndex, dummy.matrix);
        dummy.position.set(x + side * 0.42, 0.06, z + side * 0.28);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        mounds.setMatrixAt(legIndex, dummy.matrix);
        dummy.position.set(x + side * 0.42, 0.02, z + side * 0.28);
        dummy.rotation.set(-Math.PI / 2, 0, 0);
        dummy.updateMatrix();
        shadows.setMatrixAt(legIndex, dummy.matrix);
        legIndex += 1;
      }
    }
  }
  scene.add(tubes, purlins, legs, mounds, shadows);

  const watch = new THREE.Group();
  watch.position.set(watchX, 1.35, watchZ);
  watch.rotation.set(tilt, 0, 0);
  const rimSteel = new THREE.MeshStandardMaterial({
    color: 0x5b7088,
    emissive: 0x5b7088,
    emissiveIntensity: 0.8,
    roughness: 0.4,
  });
  function rim(w, h, x, y) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.012), rimSteel);
    bar.position.set(x, y, -0.02);
    watch.add(bar);
  }
  rim(1.18, 0.018, 0, 1.15);
  rim(1.18, 0.018, 0, -1.15);
  rim(0.018, 2.32, 0.58, 0);
  rim(0.018, 2.32, -0.58, 0);
  scene.add(watch);

  scene.add(new THREE.HemisphereLight(0xe7eef5, 0x9aa3ab, 0.35));
  const sun = new THREE.DirectionalLight(0xfff6ee, shot ? 1.8 : 1.25);
  sun.position.set(12, 18, 8);
  scene.add(sun);
  const bounce = new THREE.DirectionalLight(0xfff8f2, 1.2);
  bounce.position.set(0, -8, 4);
  scene.add(bounce);

  const guide = $('guide-rows');
  guide.innerHTML = GROUND_CHOICES.map((choice) => (
    `<tr data-ground="${choice.id}"><td>${choice.label}</td><td>${formatRange(choice)}</td></tr>`
  )).join('');
  $('envelope-note').textContent = `Fresh snow guidance is the single value 0.82. It lies inside a separate late-winter description of snow, ${SNOW_ENVELOPE.min.toFixed(2)}–${SNOW_ENVELOPE.max.toFixed(2)}.`;

  function paint() {
    const choice = groundChoice(state.id);
    if (!choice.range) state.slider = choice.value;
    else if (!Number.isFinite(state.slider) || state.slider < choice.range[0] || state.slider > choice.range[1]) {
      state.slider = choice.range[0];
    }
    const rho = pictureAlbedo(choice, state.slider);
    showGround(choice.id);
    rearMats.forEach((mat) => {
      mat.emissive.setRGB(0.35, 0.4, 0.46);
      mat.emissiveIntensity = 0.02 + rho * (shot ? 0.28 : 0.16);
    });
    bounce.intensity = rho * (shot ? 3.2 : 2.1);
    bounce.color.set(sets[choice.id].color);
    const slider = $('rho');
    if (choice.range) {
      slider.disabled = false;
      slider.min = String(choice.range[0]);
      slider.max = String(choice.range[1]);
      slider.step = '0.01';
      slider.value = rho.toFixed(2);
    } else {
      slider.disabled = true;
      slider.min = rho.toFixed(2);
      slider.max = rho.toFixed(2);
      slider.value = rho.toFixed(2);
    }
    $('slider-out').textContent = rho.toFixed(2);
    $('m-ground').textContent = choice.label;
    $('m-fraction').textContent = formatRange(choice);
    $('swatch-n').textContent = choice.range ? `${formatRange(choice)} · picture ${rho.toFixed(2)}` : rho.toFixed(2);
    $('swatch').style.background = `rgb(${Math.round((0.16 + rho * 0.84) * 255)}, ${Math.round((0.16 + rho * 0.84) * 250)}, ${Math.round((0.16 + rho * 0.84) * 242)})`;
    $('ground-note').textContent = choice.range
      ? `${choice.label} is ${formatRange(choice)}. The picture uses ${rho.toFixed(2)}, a point inside that range. The range is not a measured midpoint.`
      : `${choice.label} guidance is ${choice.value.toFixed(2)}, one value in the table.`;
    document.querySelectorAll('[data-ground]').forEach((button) => {
      const on = button.dataset.ground === choice.id;
      if (button.tagName === 'BUTTON') button.setAttribute('aria-pressed', String(on));
      if (button.tagName === 'TR') button.querySelector('td:last-child').classList.toggle('watch', on);
    });
  }

  document.querySelectorAll('button[data-ground]').forEach((button) => {
    button.addEventListener('click', () => {
      state.id = button.dataset.ground;
      state.slider = null;
      paint();
    });
  });
  $('rho').addEventListener('input', () => {
    state.slider = Number($('rho').value);
    paint();
  });
  paint();
  stage.markReady({ lesson: 14, panels: layout.panels, clumps: layout.clumps, ice: ICE_ALBEDO });
}).catch(() => {
  const status = $('status');
  if (status) {
    status.hidden = false;
    status.textContent = 'The field could not load. Reload the page.';
  }
});

camera.position.set(shot ? 2.8 : 1.35, shot ? 1.7 : 0.95, shot ? -4.2 : -2.6);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0.2, 1.25, shot ? 6 : 3.6);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.48;
controls.minDistance = 2;
controls.maxDistance = 70;
controls.update();

stage.setLoop(() => {
  controls.update();
});
