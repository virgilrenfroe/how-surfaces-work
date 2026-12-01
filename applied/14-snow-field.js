import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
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
  clear: 0x9aa3ad,
  exposure: 1.12,
  shotExposure: 1.58,
});
const { renderer, scene, camera, shot } = stage;
scene.background = new THREE.Color(shot ? 0xb7c0c8 : 0x8e98a2);
scene.fog = new THREE.Fog(shot ? 0xb7c0c8 : 0x8e98a2, 40, 160);

const phone = isPhone();
const layout = snowFieldCount(phone);
const state = { id: 'freshSnow', slider: null };

scene.add(new THREE.HemisphereLight(0xf4f7fb, 0x9aa0a6, shot ? 0.85 : 0.45));
const sun = new THREE.DirectionalLight(0xfff6ee, shot ? 2.6 : 1.7);
sun.position.set(-18, 28, -12);
scene.add(sun);
const bounce = new THREE.DirectionalLight(0xfff8f2, 1.4);
bounce.position.set(0, -8, 6);
scene.add(bounce);

const groundMat = new THREE.MeshStandardMaterial({ color: 0xf4f7f8, roughness: 0.92, metalness: 0 });
const ground = new THREE.Mesh(new THREE.PlaneGeometry(220, 220), groundMat);
ground.rotation.x = -Math.PI / 2;
ground.position.y = -0.02;
scene.add(ground);

const cols = layout.cols;
const rows = layout.rows;
const pitchX = 3.15;
const pitchZ = 4.5;
const dummy = new THREE.Object3D();
const frontGeo = new THREE.PlaneGeometry(1.7, 1.02);
const backGeo = new THREE.PlaneGeometry(1.62, 0.94);
const postGeo = new THREE.CylinderGeometry(0.05, 0.06, 1.3, 6);
const frontMat = new THREE.MeshStandardMaterial({ color: 0x16324c, roughness: 0.42, metalness: 0.08 });
const backMat = new THREE.MeshStandardMaterial({
  color: 0xf7f4ef,
  roughness: 0.7,
  metalness: 0,
  emissive: 0xfff6ee,
  emissiveIntensity: 1.2,
  side: THREE.DoubleSide,
});
const postMat = new THREE.MeshStandardMaterial({ color: 0x8d9298, roughness: 0.45, metalness: 0.4 });
const fronts = new THREE.InstancedMesh(frontGeo, frontMat, layout.panels);
const backs = new THREE.InstancedMesh(backGeo, backMat, layout.panels);
const posts = new THREE.InstancedMesh(postGeo, postMat, layout.panels);

let watchX = 0;
let watchZ = 2;
for (let r = 0; r < rows; r += 1) {
  for (let c = 0; c < cols; c += 1) {
    const i = r * cols + c;
    const x = (c - (cols - 1) / 2) * pitchX;
    const z = 2 + r * pitchZ;
    if (r === 0 && c === Math.floor(cols / 2)) {
      watchX = x;
      watchZ = z;
    }
    dummy.position.set(x, 1.28, z);
    dummy.rotation.set(-0.7, 0.2, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    dummy.translateZ(0.03);
    dummy.updateMatrix();
    fronts.setMatrixAt(i, dummy.matrix);
    dummy.position.set(x, 1.28, z);
    dummy.rotation.set(-0.7, 0.2, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    dummy.translateZ(-0.05);
    dummy.updateMatrix();
    backs.setMatrixAt(i, dummy.matrix);
    dummy.position.set(x, 0.64, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    posts.setMatrixAt(i, dummy.matrix);
  }
}
scene.add(fronts, backs, posts);

const watch = new THREE.Group();
watch.position.set(watchX, 1.28, watchZ);
watch.rotation.set(-0.7, 0.2, 0);
const coral = new THREE.MeshStandardMaterial({
  color: 0xff5a1f,
  emissive: 0xff5a1f,
  emissiveIntensity: 0.85,
  roughness: 0.4,
});
function rim(w, h, d, x, y, z) {
  const bar = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), coral);
  bar.position.set(x, y, z);
  watch.add(bar);
}
rim(1.78, 0.035, 0.04, 0, 0.54, -0.07);
rim(1.78, 0.035, 0.04, 0, -0.54, -0.07);
rim(0.035, 1.12, 0.04, 0.86, 0, -0.07);
rim(0.035, 1.12, 0.04, -0.86, 0, -0.07);
scene.add(watch);

function scatter(count, geo, mat, place) {
  const mesh = new THREE.InstancedMesh(geo, mat, count);
  for (let i = 0; i < count; i += 1) {
    place(dummy, i, count);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  scene.add(mesh);
  return mesh;
}

const field = Math.max(cols * pitchX, rows * pitchZ);
const snowMat = new THREE.MeshStandardMaterial({ color: 0xf7f8f6, roughness: 0.9, metalness: 0 });
const snow = scatter(layout.clumps, new THREE.SphereGeometry(0.28, 6, 5), snowMat, (obj, i) => {
  const j = (i * 97) % 1000 / 1000;
  const k = (i * 57) % 1000 / 1000;
  obj.position.set((j - 0.5) * field * 1.05, 0.08, (k - 0.08) * field);
  obj.rotation.set(0, j * 6, 0);
  obj.scale.setScalar(0.45 + ((i * 19) % 10) * 0.12);
});
const grassMat = new THREE.MeshStandardMaterial({ color: 0x3f6b32, roughness: 0.9, metalness: 0 });
const grass = scatter(layout.clumps, new THREE.ConeGeometry(0.05, 0.42, 4), grassMat, (obj, i) => {
  const j = (i * 53) % 1000 / 1000;
  const k = (i * 29) % 1000 / 1000;
  obj.position.set((j - 0.5) * field, 0.16, k * field);
  obj.rotation.set(0, j * 4, ((i % 7) - 3) * 0.08);
  obj.scale.set(1, 0.7 + (i % 5) * 0.12, 1);
});
const chipMat = new THREE.MeshStandardMaterial({ color: 0x2a2a2c, roughness: 0.84, metalness: 0.04 });
const chips = scatter(Math.max(400, Math.floor(layout.clumps * 0.45)), new THREE.DodecahedronGeometry(0.12, 0), chipMat, (obj, i) => {
  const j = (i * 41) % 1000 / 1000;
  const k = (i * 17) % 1000 / 1000;
  obj.position.set((j - 0.5) * field * 0.9, 0.04, k * field * 0.95);
  obj.rotation.set(j, k, 0);
  obj.scale.setScalar(0.4 + (i % 6) * 0.1);
});
const slabMat = new THREE.MeshStandardMaterial({ color: 0xc8c6c2, roughness: 0.78, metalness: 0.02 });
const slabCount = phone ? 180 : 520;
const slabs = scatter(slabCount, new THREE.BoxGeometry(1.4, 0.08, 1.4), slabMat, (obj, i, n) => {
  const side = Math.ceil(Math.sqrt(n));
  const c = i % side;
  const r = Math.floor(i / side);
  obj.position.set((c - side / 2) * 1.55, 0.02, r * 1.55);
  obj.rotation.set(0, ((i % 3) - 1) * 0.04, 0);
  obj.scale.set(1, 1, 1);
});
grass.visible = false;
chips.visible = false;
slabs.visible = false;

const plinth = new THREE.Mesh(
  new THREE.CylinderGeometry(0.55, 0.62, 0.2, 20),
  new THREE.MeshStandardMaterial({ color: 0x3a3a3c, roughness: 0.6, metalness: 0.25 }),
);
plinth.position.set(watchX + 1.55, 0.1, watchZ - 0.15);
scene.add(plinth);
const ice = new THREE.Mesh(
  new THREE.BoxGeometry(0.7, 0.48, 0.46),
  new THREE.MeshPhysicalMaterial({
    color: 0xd5e4ee,
    roughness: 0.08,
    metalness: 0,
    transmission: 1,
    thickness: 0.5,
    ior: 1.31,
    transparent: true,
  }),
);
ice.position.set(watchX + 1.55, 0.55, watchZ - 0.15);
ice.scale.set(1.35, 1.35, 1.35);
scene.add(ice);
if (ICE_ALBEDO !== null) ice.visible = false;

const $ = (id) => document.getElementById(id);
const guide = $('guide-rows');
guide.innerHTML = GROUND_CHOICES.map((choice) => (
  `<tr data-ground="${choice.id}"><td>${choice.label}</td><td>${formatRange(choice)}</td></tr>`
)).join('');
$('envelope-note').textContent = `Fresh snow ${GROUND_CHOICES[0].value.toFixed(2)} sits inside ${SNOW_ENVELOPE.min.toFixed(2)}–${SNOW_ENVELOPE.max.toFixed(2)}. The ice block has no albedo number.`;

const LOOK = {
  freshSnow: { color: 0xf7f8f6, rough: 0.94 },
  wetSnow: { color: 0xd5d8dc, rough: 0.42 },
  dryAsphalt: { color: 0x2c2c2e, rough: 0.86 },
  concrete: { color: 0xc9c7c2, rough: 0.74 },
  grass: { color: 0x3d6a34, rough: 0.92 },
};

function paint() {
  const choice = groundChoice(state.id);
  if (!choice.range) state.slider = choice.value;
  else if (!Number.isFinite(state.slider) || state.slider < choice.range[0] || state.slider > choice.range[1]) {
    state.slider = choice.range[0];
  }
  const rho = pictureAlbedo(choice, state.slider);
  const look = LOOK[choice.id];
  groundMat.color.set(look.color);
  groundMat.roughness = look.rough;
  snowMat.color.set(look.color);
  snowMat.roughness = look.rough;
  snow.visible = choice.id === 'freshSnow' || choice.id === 'wetSnow';
  grass.visible = choice.id === 'grass';
  chips.visible = choice.id === 'dryAsphalt';
  slabs.visible = choice.id === 'concrete';
  backMat.color.setScalar(0.12 + rho * 0.88);
  backMat.emissive.setScalar(0.2 + rho * 0.8);
  backMat.emissiveIntensity = (shot ? 1.7 : 0.85) + rho * (shot ? 1.8 : 1.35);
  bounce.intensity = rho * (shot ? 4.2 : 2.6);
  bounce.color.set(look.color);
  const slider = $('rho');
  const wrap = $('range-slider');
  if (choice.range) {
    slider.disabled = false;
    slider.min = String(choice.range[0]);
    slider.max = String(choice.range[1]);
    slider.step = '0.01';
    slider.value = rho.toFixed(2);
    wrap.style.display = '';
  } else {
    slider.disabled = true;
    slider.min = rho.toFixed(2);
    slider.max = rho.toFixed(2);
    slider.value = rho.toFixed(2);
    wrap.style.display = '';
  }
  $('slider-out').textContent = rho.toFixed(2);
  $('m-ground').textContent = choice.label;
  $('m-fraction').textContent = formatRange(choice);
  $('swatch-n').textContent = choice.range ? `${formatRange(choice)} · picture ${rho.toFixed(2)}` : rho.toFixed(2);
  $('swatch').style.background = `rgb(${Math.round((0.12 + rho * 0.88) * 255)}, ${Math.round((0.12 + rho * 0.88) * 250)}, ${Math.round((0.12 + rho * 0.88) * 242)})`;
  $('ground-note').textContent = choice.range
    ? `${choice.label} is ${formatRange(choice)}. The picture uses ${rho.toFixed(2)}, a point inside that range. The range is not a measured midpoint.`
    : `${choice.label} guidance is ${choice.value.toFixed(2)}. It is a single guidance value, not a range.`;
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

camera.position.set(shot ? watchX + 6.5 : watchX - 2.1, shot ? 5.2 : 2.35, shot ? watchZ - 8 : watchZ - 3.1);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(watchX + 0.15, 1.2, watchZ + (shot ? 4 : 0.35));
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.48;
controls.minDistance = 2;
controls.maxDistance = 80;
controls.update();

let frames = 0;
let stamp = performance.now();
let ready = false;
stage.setLoop(() => {
  controls.update();
  frames += 1;
  const now = performance.now();
  if (now - stamp > 500) {
    $('fps').textContent = `${Math.round((frames * 1000) / (now - stamp))} fps`;
    frames = 0;
    stamp = now;
  }
  if (!ready) {
    ready = true;
    stage.markReady({ lesson: 14, panels: layout.panels, clumps: layout.clumps, ice: ICE_ALBEDO });
  }
});
