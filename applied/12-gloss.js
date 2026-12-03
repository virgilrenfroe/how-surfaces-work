import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { createStage, bindReadout, isPhone, frameSubject, subjectSpot } from '../assets/applied-stage.mjs';
import {
  GLOSS_FINISH,
  glossReading,
  MPI_GLOSS_LEVELS,
  mpiLevel,
} from '../assets/applied-readout.mjs';

bindReadout();

const BOOTH = 0xc5c4c0;
const stage = createStage(document.getElementById('scene'), {
  clear: BOOTH,
  exposure: 1.05,
  shotExposure: 1.25,
});
const { renderer, scene, camera, shot } = stage;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const phone = isPhone();
const params = new URLSearchParams(window.location.search);
const motionParam = params.get('motion');
const finishParam = params.get('finish');
const reduced = motionParam === 'reduce'
  || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (id) => document.getElementById(id);
const startFinish = (finishParam && GLOSS_FINISH[finishParam] != null)
  ? finishParam
  : (shot ? 'near80' : (reduced ? 'near40' : 'standard'));
const state = {
  finish: startFinish,
  rough: GLOSS_FINISH[startFinish] ?? GLOSS_FINISH.standard,
  touched: Boolean(shot) || reduced || Boolean(finishParam),
};

const ANGLES = [20, 60, 85];
const tagEls = {
  20: document.querySelector('[data-tag="20"]'),
  60: document.querySelector('[data-tag="60"]'),
  85: document.querySelector('[data-tag="85"]'),
};
const leadersSvg = document.getElementById('tag-leaders');
const tagStack = document.getElementById('tag-stack');
const leaderPaths = {};
ANGLES.forEach((angle) => {
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.dataset.tag = String(angle);
  leadersSvg.appendChild(path);
  leaderPaths[angle] = path;
});
const tagPoint = new THREE.Vector3();
const tagWorld = {
  20: new THREE.Vector3(-0.1, 1.48, -0.42),
  60: new THREE.Vector3(0.1, 1.48, -0.42),
  85: new THREE.Vector3(0.3, 1.48, -0.42),
};
const panelCenter = new THREE.Vector3(0.08, 1.15, -0.48);

const subject = new THREE.Vector3(0.18, 1.12, 0.05);
const panelMat = new THREE.MeshPhysicalMaterial({
  color: 0xc8c2b6,
  roughness: 0.04,
  metalness: 0,
  envMapIntensity: 1.55,
  clearcoat: 1,
  clearcoatRoughness: 0.04,
  reflectivity: 0.65,
});
const glassMat = new THREE.MeshPhysicalMaterial({
  color: 0x050608,
  roughness: 0,
  metalness: 0,
  envMapIntensity: 1.25,
  clearcoat: 1,
  clearcoatRoughness: 0.02,
});
let panelMesh = null;
let glassMesh = null;
let sheenMesh = null;
let sheenUniforms = null;
let lamp = null;
let lampTarget = null;
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const root = '../assets/applied/';
const tex = new THREE.TextureLoader();

function loadMap(name, color = false, repeat = [1, 1]) {
  const t = tex.load(root + name);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 8;
  return t;
}

function sheenLabel(g60) {
  const levels = MPI_GLOSS_LEVELS.levels;
  for (const level of levels) {
    const band = level.g60;
    if (!band) continue;
    if (band.above != null) {
      if (g60 > band.above) return level;
      continue;
    }
    const lo = band.min == null ? -Infinity : band.min;
    const hi = band.max == null ? Infinity : band.max;
    if (g60 >= lo && g60 <= hi) return level;
  }
  return null;
}

function adviceSentence(reading) {
  const g = reading.g60;
  if (reading.advice === 20) {
    return `The 60° reading is ${g.toFixed(0)} gloss units, higher than 70, so the next measurement is 20°.`;
  }
  if (reading.advice === 85) {
    return `The 60° reading is ${g.toFixed(0)} gloss units, lower than 10, so the next measurement is 85°.`;
  }
  return `The 60° reading is ${g.toFixed(0)} gloss units. Stay at 60°.`;
}

/** Visual gloss amount for the overlay: near-mirror at low roughness, gone when matte. */
function sheenAmount(roughness) {
  // Near 80 (~0.16) stays bright; Near 40 softens; Near 5 (~0.59) is nearly gone.
  if (roughness < 0.02) return 1;
  if (roughness < 0.22) return 0.92; // near80 band
  if (roughness < 0.42) return 0.48; // near40 band
  return Math.max(0, 1 - (roughness - 0.42) / 0.28) * 0.12;
}

function paint() {
  const reading = glossReading(state.rough);
  const r = reading.roughness;
  const shine = sheenAmount(r);

  panelMat.roughness = Math.min(1, 0.04 + r * 0.96);
  panelMat.clearcoat = Math.max(0, shine * 1.0);
  panelMat.clearcoatRoughness = Math.min(1, 0.02 + r * 0.95);
  panelMat.envMapIntensity = 0.12 + shine * 1.7;
  panelMat.normalScale.set(0.12 + (1 - shine) * 0.28, 0.12 + (1 - shine) * 0.28);
  panelMat.needsUpdate = true;
  if (sheenUniforms) {
    sheenUniforms.uAmount.value = shine;
    sheenUniforms.uSharp.value = Math.pow(shine, 1.15);
  }

  const fmt = (n) => n.toFixed(1);
  $('gu20').textContent = fmt(reading.g20);
  $('gu60').textContent = fmt(reading.g60);
  $('gu85').textContent = fmt(reading.g85);
  $('m-gu60').textContent = fmt(reading.g60);
  $('m-advice').textContent = `${reading.advice}°`;
  $('finish-out').textContent = reading.roughness.toFixed(2);
  if ($('finish')) $('finish').value = String(reading.roughness);
  $('advice').textContent = adviceSentence(reading);

  document.querySelectorAll('[data-row]').forEach((row) => {
    const angle = Number(row.dataset.row);
    row.querySelector('td:last-child').classList.toggle('watch', angle === reading.advice);
  });
  Object.entries(tagEls).forEach(([angle, el]) => {
    if (!el) return;
    el.querySelector('[data-out]').textContent = fmt(reading[{ 20: 'g20', 60: 'g60', 85: 'g85' }[angle]]);
    el.classList.toggle('mine', Number(angle) === reading.advice);
    leaderPaths[angle]?.classList.toggle('mine', Number(angle) === reading.advice);
  });

  const level = sheenLabel(reading.g60);
  if (reading.standard) {
    $('sheen-note').textContent = 'Black-glass standard. Every meter reads 100 because the published reflectance at that angle is defined as 100, not because F0 × 100 is 100.';
  } else if (level) {
    const band = level.g60;
    const bandText = band.above != null
      ? `above ${band.above}`
      : band.min != null && band.max != null
        ? `${band.min}–${band.max}`
        : band.max != null
          ? `${band.max} maximum`
          : `${band.min} minimum`;
    $('sheen-note').textContent = `This 60° reading sits with MPI ${level.mpi} ${level.label} (${bandText} at 60°).`;
  } else {
    $('sheen-note').textContent = '';
  }

  document.querySelectorAll('[data-finish]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.finish === state.finish));
  });
  return reading;
}

function setFinish(id, rough) {
  state.finish = id;
  state.rough = rough;
  state.touched = true;
  paint();
}

document.querySelectorAll('[data-finish]').forEach((button) => {
  button.addEventListener('click', () => {
    const id = button.dataset.finish;
    setFinish(id, GLOSS_FINISH[id]);
  });
});
$('finish').addEventListener('input', () => {
  const rough = Number($('finish').value);
  let id = 'custom';
  for (const [key, value] of Object.entries(GLOSS_FINISH)) {
    if (Math.abs(value - rough) < 0.005) id = key;
  }
  setFinish(id, rough);
});

function placeTags() {
  const w = shot === 'og' ? 1200 : window.innerWidth;
  const h = shot === 'og' ? 630 : window.innerHeight;
  const anchors = {};
  let panelX = 0;
  let panelY = 0;
  let visible = true;

  ANGLES.forEach((angle) => {
    tagPoint.copy(tagWorld[angle]).project(camera);
    const x = (tagPoint.x * 0.5 + 0.5) * w;
    const y = (-tagPoint.y * 0.5 + 0.5) * h;
    anchors[angle] = { x, y, z: tagPoint.z };
    if (tagPoint.z >= 1) visible = false;
  });
  tagPoint.copy(panelCenter).project(camera);
  panelX = (tagPoint.x * 0.5 + 0.5) * w;
  panelY = (-tagPoint.y * 0.5 + 0.5) * h;

  if (!tagStack) return;
  // Show the stack so layout sizes are real, then park it clear of the panel.
  tagStack.classList.toggle('on', visible);
  tagStack.style.visibility = 'hidden';
  tagStack.style.transform = 'translate(0, 0)';
  const stackBox = tagStack.getBoundingClientRect();
  const stackW = Math.max(stackBox.width || 0, phone ? 96 : 112);
  const stackH = Math.max(stackBox.height || 0, phone ? 120 : 160);
  const margin = phone ? 8 : 14;
  const bottomClear = phone ? 84 : 52;
  // Panel bottom in screen space — used when the stack must sit under the board.
  tagPoint.set(panelCenter.x, 0.67, panelCenter.z).project(camera);
  const panelBottom = (-tagPoint.y * 0.5 + 0.5) * h;
  tagPoint.set(panelCenter.x - 0.36, panelCenter.y, panelCenter.z).project(camera);
  const panelLeft = (tagPoint.x * 0.5 + 0.5) * w;

  let stackX;
  let stackTop;
  let leadersFrom = 'left';
  if (phone) {
    const besideX = panelLeft - stackW - 12;
    const canBeside = besideX >= margin && panelLeft - margin >= stackW + 12;
    if (canBeside) {
      stackX = Math.min(besideX, w * 0.34);
      stackTop = Math.min(
        Math.max(panelY - stackH / 2, h * 0.24),
        h - stackH - bottomClear,
      );
      leadersFrom = 'left';
    } else {
      // Narrow portrait: stack under the panel so the board and glass keep ≥8px margins.
      const underX = Math.max(panelLeft, margin) + 4;
      stackX = Math.max(margin, Math.min(underX, w - stackW - margin));
      stackTop = Math.min(
        Math.max(panelBottom + 10, h * 0.48),
        h - stackH - bottomClear,
      );
      leadersFrom = 'below';
    }
  } else {
    stackTop = Math.min(
      Math.max(panelY - stackH / 2, h * 0.14),
      h - stackH - bottomClear,
    );
    stackX = Math.max(margin, Math.min(panelX - stackW - 36, w * 0.34));
  }
  tagStack.style.visibility = '';
  tagStack.style.transform = `translate(${stackX}px, ${stackTop}px)`;

  ANGLES.forEach((angle) => {
    const el = tagEls[angle];
    if (!el) return;
    el.classList.add('on');
    const box = el.getBoundingClientRect();
    const ax = anchors[angle].x;
    const ay = anchors[angle].y;
    const path = leaderPaths[angle];
    if (path) {
      if (leadersFrom === 'below') {
        const midX = box.left + box.width / 2;
        const topY = box.top;
        const elbow = topY - Math.max(10, (topY - ay) * 0.35);
        path.setAttribute('d', `M ${midX} ${topY} L ${midX} ${elbow} L ${ax} ${ay}`);
      } else {
        const y = box.top + box.height / 2;
        const midX = box.right;
        const elbow = midX + Math.max(8, (ax - midX) * 0.4);
        path.setAttribute('d', `M ${midX} ${y} L ${elbow} ${y} L ${ax} ${ay}`);
      }
      path.style.opacity = visible ? '1' : '0';
    }
  });
}

function frameCamera() {
  if (phone && !shot) {
    // Pull back so panel + black-glass tile clear ≥8px; bias slightly right
    // for the left frame, tags park under the board on portrait.
    frameSubject(camera, controls, {
      target: new THREE.Vector3(0.2, 1.1, 0.0),
      radius: 2.6,
      dir: new THREE.Vector3(0.18, 0.3, 1.62),
      fill: 0.225,
      screen: [0.5, 0.46],
    });
    return;
  }
  const spot = shot ? [0.5, 0.5] : subjectSpot(shot);
  frameSubject(camera, controls, {
    target: subject,
    radius: 1.12,
    dir: new THREE.Vector3(0.48, 0.28, 1.2),
    fill: shot ? 0.86 : 0.64,
    screen: spot,
  });
  if (shot === 'still') {
    camera.position.set(1.15, 1.26, 2.0);
    controls.target.set(0.16, 1.08, 0.0);
    controls.update();
  }
  if (shot === 'og') {
    camera.position.set(1.05, 1.2, 1.82);
    controls.target.set(0.14, 1.04, 0.0);
    controls.update();
  }
}

function sheenMaterial() {
  sheenUniforms = {
    uAmount: { value: 1 },
    uSharp: { value: 0.9 },
  };
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.NormalBlending,
    toneMapped: false,
    uniforms: sheenUniforms,
    vertexShader: `varying vec2 vUv; varying vec3 vView; varying vec3 vNormal;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vView = -mv.xyz;
        vNormal = normalMatrix * normal;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `varying vec2 vUv; varying vec3 vView; varying vec3 vNormal;
      uniform float uAmount; uniform float uSharp;
      void main() {
        if (uAmount < 0.03) discard;
        float fres = 0.08 + 0.92 * pow(1.0 - clamp(abs(dot(normalize(vNormal), normalize(vView))), 0.0, 1.0), 3.0);
        // Lamp hotspot: tight mirror streak when sharp, soft wash when dull.
        float sx = 0.045 + (1.0 - uSharp) * 0.32;
        float sy = 0.035 + (1.0 - uSharp) * 0.26;
        float lamp = exp(-pow((vUv.x - 0.58) / sx, 2.0) - pow((vUv.y - 0.68) / sy, 2.0));
        float streak = exp(-pow((vUv.x - 0.52) / (sx * 2.2), 2.0) - pow((vUv.y - 0.5) / (sy * 3.0), 2.0));
        // Vertical door-frame reflection (two jambs + lintel hint) on the left.
        float jambL = exp(-pow((vUv.x - 0.14) / (0.012 + (1.0 - uSharp) * 0.04), 2.0));
        float jambR = exp(-pow((vUv.x - 0.26) / (0.014 + (1.0 - uSharp) * 0.05), 2.0));
        float lintel = exp(-pow((vUv.y - 0.82) / (0.02 + (1.0 - uSharp) * 0.06), 2.0))
          * smoothstep(0.08, 0.14, vUv.x) * (1.0 - smoothstep(0.28, 0.34, vUv.x));
        float door = (jambL * 1.1 + jambR * 0.85 + lintel * 0.7)
          * smoothstep(0.06, 0.16, vUv.y) * (1.0 - smoothstep(0.9, 0.99, vUv.y));
        door *= mix(0.15, 1.0, uSharp);
        float band = lamp * (2.1 + 1.8 * uSharp) + streak * (0.7 + 1.0 * uSharp) + door * (1.0 + 1.2 * uSharp);
        band *= 0.45 + 0.9 * fres;
        float a = clamp(band * uAmount, 0.0, 1.0);
        // Bright cool highlight over the painted face — strong enough to read on Near 80.
        vec3 col = mix(vec3(0.94, 0.92, 0.86), vec3(1.0, 0.995, 0.97), uSharp);
        gl_FragColor = vec4(col, a * (0.72 + 0.28 * uSharp));
      }`,
  });
}

function buildHallway() {
  const plasterDiff = loadMap('painted_plaster_wall_diff.webp', true, [2.2, 1.6]);
  const plasterNor = loadMap('painted_plaster_wall_nor.webp', false, [2.2, 1.6]);
  const panelDiff = loadMap('painted_plaster_wall_diff.webp', true, [1.1, 1.4]);
  const panelNor = loadMap('painted_plaster_wall_nor.webp', false, [1.1, 1.4]);
  panelMat.map = panelDiff;
  panelMat.normalMap = panelNor;
  panelMat.normalScale = new THREE.Vector2(0.22, 0.22);

  const wallMat = new THREE.MeshStandardMaterial({
    color: 0xb7b3aa,
    roughness: 0.92,
    metalness: 0,
    map: plasterDiff,
    normalMap: plasterNor,
    normalScale: new THREE.Vector2(0.35, 0.35),
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x8a8680, roughness: 0.7, metalness: 0.05 });
  const floorMat = new THREE.MeshStandardMaterial({ color: 0x6e6a64, roughness: 0.88, metalness: 0 });
  const rackMat = new THREE.MeshStandardMaterial({ color: 0x4a4d52, roughness: 0.55, metalness: 0.4 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x6a6660, roughness: 0.55, metalness: 0.12 });

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6.5, 5.2), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0.2, 0, -0.4);
  floor.receiveShadow = true;
  scene.add(floor);

  const wall = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.7), wallMat);
  wall.position.set(0.1, 1.35, -0.55);
  wall.receiveShadow = true;
  scene.add(wall);

  const skirting = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.1, 0.04), trimMat);
  skirting.position.set(0.1, 0.05, -0.52);
  skirting.castShadow = true;
  scene.add(skirting);

  const door = new THREE.Group();
  const jambL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.15, 0.1), trimMat);
  const jambR = jambL.clone();
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.08, 0.1), trimMat);
  jambL.position.set(-0.42, 1.075, 0);
  jambR.position.set(0.42, 1.075, 0);
  lintel.position.set(0, 2.15, 0);
  const doorLeaf = new THREE.Mesh(
    new THREE.BoxGeometry(0.78, 2.05, 0.04),
    new THREE.MeshStandardMaterial({ color: 0x9a968f, roughness: 0.78, metalness: 0 }),
  );
  doorLeaf.position.set(0, 1.025, -0.02);
  door.add(jambL, jambR, lintel, doorLeaf);
  door.position.set(-1.55, 0, -0.48);
  scene.add(door);

  panelMesh = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.95, 0.03), panelMat);
  panelMesh.position.set(0.08, 1.15, -0.48);
  panelMesh.castShadow = true;
  panelMesh.receiveShadow = true;
  scene.add(panelMesh);

  // Slight frame / bevel around the sample so the face reads as a painted panel.
  const frameGroup = new THREE.Group();
  frameGroup.position.copy(panelMesh.position);
  const bevelMat = new THREE.MeshStandardMaterial({ color: 0x8a857c, roughness: 0.42, metalness: 0.18 });
  const frameBits = [
    [0.76, 0.022, 0.04, 0, 0.486, 0.004],
    [0.76, 0.022, 0.04, 0, -0.486, 0.004],
    [0.022, 0.972, 0.04, 0.379, 0, 0.004],
    [0.022, 0.972, 0.04, -0.379, 0, 0.004],
  ];
  frameBits.forEach(([sx, sy, sz, x, y, z]) => {
    const bit = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), frameMat);
    bit.position.set(x, y, z);
    bit.castShadow = true;
    frameGroup.add(bit);
  });
  // Inner bevel lip catching light on the face edge.
  const bevelBits = [
    [0.72, 0.008, 0.012, 0, 0.468, 0.016],
    [0.72, 0.008, 0.012, 0, -0.468, 0.016],
    [0.008, 0.928, 0.012, 0.356, 0, 0.016],
    [0.008, 0.928, 0.012, -0.356, 0, 0.016],
  ];
  bevelBits.forEach(([sx, sy, sz, x, y, z]) => {
    const bit = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), bevelMat);
    bit.position.set(x, y, z);
    frameGroup.add(bit);
  });
  scene.add(frameGroup);

  sheenMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.70, 0.93), sheenMaterial());
  sheenMesh.position.set(0.08, 1.15, -0.458);
  scene.add(sheenMesh);

  // Quiet steel ledge under the panel under test.
  const edge = new THREE.Mesh(
    new THREE.BoxGeometry(0.74, 0.012, 0.012),
    new THREE.MeshStandardMaterial({ color: 0x5b7088, emissive: 0x5b7088, emissiveIntensity: 0.45, roughness: 0.45 }),
  );
  edge.position.set(0.08, 0.67, -0.46);
  scene.add(edge);

  glassMesh = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.02), glassMat);
  glassMesh.position.set(0.58, 0.92, -0.47);
  glassMesh.castShadow = true;
  scene.add(glassMesh);
  const glassBase = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.03, 0.08), trimMat);
  glassBase.position.set(0.58, 0.795, -0.46);
  scene.add(glassBase);

  // Three meter bodies on the panel face.
  const meterBody = new THREE.BoxGeometry(0.11, 0.07, 0.05);
  const meterMat = new THREE.MeshStandardMaterial({ color: 0x2c2f33, roughness: 0.45, metalness: 0.55 });
  const meters = new THREE.InstancedMesh(meterBody, meterMat, 3);
  const dummy = new THREE.Object3D();
  [-0.18, 0.02, 0.22].forEach((x, i) => {
    dummy.position.set(0.08 + x, 1.48, -0.45);
    dummy.updateMatrix();
    meters.setMatrixAt(i, dummy.matrix);
  });
  meters.instanceMatrix.needsUpdate = true;
  meters.castShadow = true;
  scene.add(meters);

  // Rack of repeated test panels.
  const rack = new THREE.Group();
  rack.position.set(1.15, 0, 0.05);
  rack.rotation.y = -0.45;
  const postGeo = new THREE.BoxGeometry(0.04, 1.55, 0.04);
  const railGeo = new THREE.BoxGeometry(0.9, 0.03, 0.03);
  for (const x of [-0.4, 0.4]) {
    const post = new THREE.Mesh(postGeo, rackMat);
    post.position.set(x, 0.775, 0);
    post.castShadow = true;
    rack.add(post);
  }
  [0.35, 0.75, 1.15].forEach((y) => {
    const rail = new THREE.Mesh(railGeo, rackMat);
    rail.position.set(0, y, 0);
    rack.add(rail);
  });
  const sampleGeo = new THREE.BoxGeometry(0.18, 0.26, 0.02);
  const sampleMat = new THREE.MeshPhysicalMaterial({
    color: 0xcfc8bb,
    roughness: 0.35,
    metalness: 0,
    envMapIntensity: 0.5,
    clearcoat: 0.2,
  });
  const samples = new THREE.InstancedMesh(sampleGeo, sampleMat, 9);
  let n = 0;
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 3; col += 1) {
      dummy.position.set(-0.3 + col * 0.3, 0.52 + row * 0.4, 0.04);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      samples.setMatrixAt(n, dummy.matrix);
      n += 1;
    }
  }
  samples.instanceMatrix.needsUpdate = true;
  samples.castShadow = true;
  rack.add(samples);
  scene.add(rack);
}

function onPointer(event) {
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointer, camera);
  if (!glassMesh) return;
  const hits = raycaster.intersectObject(glassMesh, false);
  if (hits.length) setFinish('standard', GLOSS_FINISH.standard);
}

renderer.domElement.addEventListener('pointerdown', onPointer);

camera.position.set(1.2, 1.4, 2.2);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.copy(subject);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.49;
controls.minDistance = 0.7;
controls.maxDistance = 3.2;
controls.update();

Promise.all([
  new RGBELoader().setDataType(THREE.FloatType).loadAsync(`${root}studio_small_09_1k.hdr`),
]).then(([hdr]) => {
  const ROOM_CAP = 4;
  const px = hdr.image.data;
  for (let k = 0; k < px.length; k += 1) if (px[k] > ROOM_CAP) px[k] = ROOM_CAP;
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(hdr).texture;
  scene.environmentIntensity = 0.7;
  pmrem.dispose();
  scene.background = new THREE.Color(BOOTH);

  buildHallway();

  scene.add(new THREE.HemisphereLight(0xf2f1ee, 0x6a6762, 0.4));
  lamp = new THREE.SpotLight(0xfff4e8, shot ? 34 : 28, 12, 0.38, 0.28, 1.05);
  lamp.position.set(1.15, 2.4, 1.55);
  lampTarget = new THREE.Object3D();
  lampTarget.position.set(0.08, 1.25, -0.48);
  scene.add(lamp, lampTarget);
  lamp.target = lampTarget;
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(phone ? 1024 : 2048, phone ? 1024 : 2048);
  lamp.shadow.bias = -0.0003;
  const fill = new THREE.DirectionalLight(0xe8e6e1, 0.45);
  fill.position.set(-1.2, 1.6, 0.8);
  scene.add(fill);
  // Glancing accent so the sheen band reads on glossy finishes.
  const skim = new THREE.DirectionalLight(0xfff2e0, 0.85);
  skim.position.set(1.8, 2.0, 1.2);
  scene.add(skim);

  frameCamera();
  paint();
  placeTags();
  stage.markReady({
    lesson: 12,
    gloss: glossReading(state.rough),
    setFinish,
    glossReading,
    GLOSS_FINISH,
    mpiLevel,
  });
}).catch((error) => {
  console.error(error && error.stack ? error.stack : String(error));
  const status = $('status');
  if (status) {
    status.hidden = false;
    status.textContent = 'The hallway could not load. Reload the page.';
  }
});

window.addEventListener('resize', () => {
  document.body.classList.toggle('card-open', phone && $('card')?.classList.contains('open'));
  frameCamera();
  placeTags();
});
$('card')?.addEventListener('click', () => {
  requestAnimationFrame(() => {
    document.body.classList.toggle('card-open', phone && $('card').classList.contains('open'));
  });
});
stage.setLoop((frame) => {
  if (!reduced && !shot && lamp) {
    const t = frame * 0.016;
    const z = 1.4 + 0.18 * Math.sin(t * 0.35);
    lamp.position.z = z;
    lamp.position.x = 1.1 + 0.1 * Math.cos(t * 0.28);
  }
  controls.update();
  placeTags();
});

paint();
