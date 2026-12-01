import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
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

const cols = layout.cols;
const rows = layout.rows;
const pitchX = 2.05;
const pitchZ = 5.6;
const tilt = -Math.PI / 2 + 0.48;
const dummy = new THREE.Object3D();

function backsheet() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 304;
  const g = canvas.getContext('2d');
  g.fillStyle = '#f4f1ea';
  g.fillRect(0, 0, 512, 304);
  g.strokeStyle = '#d9d3c8';
  g.lineWidth = 2;
  for (let y = 24; y < 290; y += 28) g.strokeRect(18, y, 476, 2);
  g.fillStyle = '#c5bfb4';
  g.fillRect(196, 118, 120, 78);
  g.strokeStyle = '#8d877c';
  g.strokeRect(196, 118, 120, 78);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function cells() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 304;
  const g = canvas.getContext('2d');
  g.fillStyle = '#05070a';
  g.fillRect(0, 0, 512, 304);
  const colsN = 6;
  const rowsN = 10;
  const gap = 5;
  const margin = 10;
  const cw = (512 - margin * 2 - gap * (colsN - 1)) / colsN;
  const ch = (304 - margin * 2 - gap * (rowsN - 1)) / rowsN;
  for (let y = 0; y < rowsN; y += 1) {
    for (let x = 0; x < colsN; x += 1) {
      const px = margin + x * (cw + gap);
      const py = margin + y * (ch + gap);
      const shade = 14 + ((x * 3 + y) % 5) * 3;
      g.fillStyle = `rgb(${shade}, ${shade + 10}, ${shade + 28})`;
      g.fillRect(px, py, cw, ch);
      g.strokeStyle = '#c5ced6';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(px + 2, py + ch * 0.33);
      g.lineTo(px + cw - 2, py + ch * 0.33);
      g.moveTo(px + 2, py + ch * 0.66);
      g.lineTo(px + cw - 2, py + ch * 0.66);
      g.stroke();
      g.fillStyle = '#d5dee6';
      g.fillRect(px + cw * 0.5 - 0.8, py + 1, 1.6, ch - 2);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return texture;
}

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
]).then(([snow, asphalt, concrete, grass, hdr]) => {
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

  const metal = new THREE.MeshStandardMaterial({
    color: 0xb5bcc3,
    roughness: 0.34,
    metalness: 0.9,
    envMapIntensity: 1,
  });
  const backMat = new THREE.MeshStandardMaterial({
    map: backsheet(),
    color: 0xf3f0ea,
    roughness: 0.78,
    metalness: 0,
    emissive: 0xfff4e8,
    emissiveIntensity: 0.35,
    side: THREE.DoubleSide,
  });
  const frontMat = new THREE.MeshPhysicalMaterial({
    map: cells(),
    color: 0xffffff,
    roughness: 0.08,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
    envMapIntensity: 1.35,
  });

  const backGeo = new THREE.PlaneGeometry(1.58, 0.92);
  backGeo.translate(0, 0, -0.016);
  const frontGeo = new THREE.PlaneGeometry(1.5, 0.86);
  frontGeo.translate(0, 0, 0.012);
  const railLong = new THREE.BoxGeometry(1.72, 0.04, 0.028);
  const railShort = new THREE.BoxGeometry(0.04, 0.96, 0.028);
  railLong.translate(0, 0.5, 0);
  const railLongB = railLong.clone();
  railLongB.translate(0, -1, 0);
  railShort.translate(0.84, 0, 0);
  const railShortB = railShort.clone();
  railShortB.translate(-1.68, 0, 0);

  const fronts = new THREE.InstancedMesh(frontGeo, frontMat, layout.panels);
  const backs = new THREE.InstancedMesh(backGeo, backMat, layout.panels);
  const frameA = new THREE.InstancedMesh(railLong, metal, layout.panels);
  const frameB = new THREE.InstancedMesh(railLongB, metal, layout.panels);
  const frameC = new THREE.InstancedMesh(railShort, metal, layout.panels);
  const frameD = new THREE.InstancedMesh(railShortB, metal, layout.panels);

  let watchX = 0;
  let watchZ = 0;
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const i = r * cols + c;
      const x = (c - (cols - 1) / 2) * pitchX;
      const z = -r * pitchZ;
      if (r === 1 && c === Math.floor(cols / 2)) {
        watchX = x;
        watchZ = z;
      }
      dummy.position.set(x, 1.22, z);
      dummy.rotation.set(tilt, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      backs.setMatrixAt(i, dummy.matrix);
      fronts.setMatrixAt(i, dummy.matrix);
      frameA.setMatrixAt(i, dummy.matrix);
      frameB.setMatrixAt(i, dummy.matrix);
      frameC.setMatrixAt(i, dummy.matrix);
      frameD.setMatrixAt(i, dummy.matrix);
    }
  }
  scene.add(backs, fronts, frameA, frameB, frameC, frameD);

  const postGeo = new THREE.CylinderGeometry(0.045, 0.05, 1.05, 8);
  const posts = new THREE.InstancedMesh(postGeo, metal, rows * 3);
  const tubeGeo = new THREE.CylinderGeometry(0.04, 0.04, (cols - 1) * pitchX + 1.7, 8);
  tubeGeo.rotateZ(Math.PI / 2);
  const tubes = new THREE.InstancedMesh(tubeGeo, metal, rows);
  const purlinGeo = new THREE.BoxGeometry((cols - 1) * pitchX + 1.7, 0.04, 0.06);
  const purlins = new THREE.InstancedMesh(purlinGeo, metal, rows * 2);
  let postIndex = 0;
  const half = ((cols - 1) * pitchX) / 2;
  for (let r = 0; r < rows; r += 1) {
    const z = -r * pitchZ;
    const tube = new THREE.Object3D();
    tube.position.set(0, 0.95, z);
    tube.updateMatrix();
    tubes.setMatrixAt(r, tube.matrix);
    for (const [dz, y] of [[0.42, 0.86], [-0.28, 1.08]]) {
      const rail = new THREE.Object3D();
      rail.position.set(0, y, z + dz);
      rail.updateMatrix();
      purlins.setMatrixAt(r * 2 + (dz > 0 ? 0 : 1), rail.matrix);
    }
    for (const x of [-half, 0, half]) {
      dummy.position.set(x, 0.52, z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      posts.setMatrixAt(postIndex, dummy.matrix);
      postIndex += 1;
    }
  }
  scene.add(posts, tubes, purlins);

  const watch = new THREE.Group();
  watch.position.set(watchX, 1.22, watchZ);
  watch.rotation.set(tilt, 0, 0);
  const coral = new THREE.MeshStandardMaterial({
    color: 0xff5a1f,
    emissive: 0xff5a1f,
    emissiveIntensity: 0.85,
    roughness: 0.45,
  });
  function rim(w, h, x, y) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.02), coral);
    bar.position.set(x, y, 0.03);
    watch.add(bar);
  }
  rim(1.7, 0.025, 0, 0.5);
  rim(1.7, 0.025, 0, -0.5);
  rim(0.025, 1.02, 0.84, 0);
  rim(0.025, 1.02, -0.84, 0);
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
    backMat.color.setScalar(0.16 + rho * 0.84);
    backMat.emissive.setScalar(rho * 0.1);
    backMat.emissiveIntensity = shot ? 0.22 : 0.1;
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

camera.position.set(shot ? 3.6 : 1.7, shot ? 3.1 : 2.35, shot ? 6.8 : 4.4);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(shot ? -0.3 : 0.05, shot ? 0.95 : 1.05, shot ? -7 : -2.2);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.48;
controls.minDistance = 2;
controls.maxDistance = 70;
controls.update();

stage.setLoop(() => {
  controls.update();
});
