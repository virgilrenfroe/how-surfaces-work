import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  yawMatrix,
  apply4,
  asPoint,
  asDirection,
  unit3,
  dot3,
  reflectTravel,
  householderMatrix,
  det3,
  lambertTravel,
  waterFilmFresnelFromTravel,
  WATER_FILM_N,
  leknerWetAlbedoEnds,
  ASPHALT_MODEL_N_SOLID,
  daimonWaterN,
  ALBEDO_GUIDANCE,
  minimumRetroreflection,
  retroViewPicture,
  retroPictureReturn,
  RETRO_VIEW_POWER,
  FHWA_TABLE1,
} from '../lib/optics.mjs';

const errEl = document.getElementById('err');
function showErr(text) {
  if (!errEl) return;
  errEl.hidden = false;
  errEl.style.display = 'block';
  errEl.textContent = text;
}

const $ = (id) => document.getElementById(id);
const f2 = (value) => (Math.abs(value) < 0.005 ? '0.00' : value.toFixed(2));
const f3 = (value) => value.toFixed(3);

let reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
try {
  window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', (event) => {
    reducedMotion = event.matches;
    if (reducedMotion) {
      state.live = false;
      $('live').checked = false;
    }
  });
} catch (_) {}

const phoneWidth = () => window.innerWidth < 700;
const state = {
  tx: 0,
  tz: 0,
  deg: 12,
  wet: 1,
  live: !reducedMotion && !phoneWidth(),
};

const nWater = daimonWaterN();
const dryAsphalt = ALBEDO_GUIDANCE.dryAsphalt;
const wetEnds = leknerWetAlbedoEnds(dryAsphalt[0], dryAsphalt[1], ASPHALT_MODEL_N_SOLID, nWater);
const typeI = minimumRetroreflection('I', 'white', 0.2, -4);
const typeIII = minimumRetroreflection('III', 'white', 0.2, -4);
const typeXI = minimumRetroreflection('XI', 'white', 0.2, -4);

const MOON_LOCAL = unit3([-0.48, -0.74, 0.32]);
const LAMPS_LOCAL = [[-0.32, 0.4, -2.95], [0.32, 0.4, -2.95]];
const HIT_LOCAL = [0, 0.05, -1.2];
const SIGNS = [
  { x: 1.85, z: 2.8, type: 'I', ra: typeI },
  { x: 1.85, z: 1.5, type: 'III', ra: typeIII },
  { x: 1.85, z: 3.4, type: 'XI', ra: typeXI },
  { x: 1.85, z: 5.3, type: 'I', ra: typeI },
  { x: 1.85, z: 7.2, type: 'III', ra: typeIII },
  { x: -1.85, z: 2.4, type: 'XI', ra: typeXI },
];

const canvas = $('c');
let renderer;
try {
  renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false,
  });
} catch (_) {
  showErr('The 3D view could not start. Reload the page, or try another browser.');
}
if (!renderer) throw new Error('No WebGL renderer');

renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.02;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setClearColor(0x070b14, 1);

function pixelRatio() {
  const dpr = window.devicePixelRatio || 1;
  const mobile = phoneWidth() || window.matchMedia('(pointer: coarse)').matches;
  return mobile ? Math.min(dpr, 1.5) : Math.min(dpr, 2);
}

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0x070b14, 16, 36);
scene.add(new THREE.HemisphereLight(0x24324f, 0x0b0c10, 0.42));

const world = new THREE.Mesh(
  new THREE.PlaneGeometry(48, 48),
  new THREE.MeshStandardMaterial({ color: 0x10141c, roughness: 1, metalness: 0 }),
);
world.rotation.x = -Math.PI / 2;
world.position.y = -0.12;
world.receiveShadow = true;
scene.add(world);

const block = new THREE.Group();
block.matrixAutoUpdate = false;
scene.add(block);

const roadMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.94, metalness: 0 });
const road = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.08, 16), roadMat);
road.position.y = -0.04;
road.receiveShadow = true;
road.castShadow = false;
block.add(road);

for (let i = 0; i < 8; i += 1) {
  const dash = new THREE.Mesh(
    new THREE.BoxGeometry(0.08, 0.005, 0.55),
    new THREE.MeshBasicMaterial({ color: 0xcbbd8a }),
  );
  dash.position.set(0, 0.004, -6.2 + i * 1.7);
  block.add(dash);
}

const filmMat = new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  glslVersion: THREE.GLSL1,
  uniforms: {
    uN: { value: WATER_FILM_N },
    uWet: { value: 1 },
  },
  vertexShader: `
    varying vec3 vNormalW;
    varying vec3 vWorld;
    void main() {
      vec4 worldPos = modelMatrix * vec4(position, 1.0);
      vWorld = worldPos.xyz;
      vNormalW = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * viewMatrix * worldPos;
    }
  `,
  fragmentShader: `
    precision highp float;
    uniform float uN;
    uniform float uWet;
    varying vec3 vNormalW;
    varying vec3 vWorld;
    float fresnel(float cosI, float n2) {
      cosI = clamp(cosI, 0.0, 1.0);
      float ratio = 1.0 / n2;
      float sinT2 = ratio * ratio * (1.0 - cosI * cosI);
      if (sinT2 >= 1.0) return 1.0;
      float cosT = sqrt(1.0 - sinT2);
      float rs = (cosI - n2 * cosT) / (cosI + n2 * cosT);
      float rp = (n2 * cosI - cosT) / (n2 * cosI + cosT);
      return 0.5 * (rs * rs + rp * rp);
    }
    void main() {
      vec3 viewDir = normalize(cameraPosition - vWorld);
      float cosI = clamp(dot(normalize(vNormalW), viewDir), 0.0, 1.0);
      float F = fresnel(cosI, uN);
      float alpha = F * uWet;
      if (alpha < 0.02) discard;
      gl_FragColor = vec4(vec3(0.78, 0.86, 0.95), alpha * 0.9);
    }
  `,
});
const film = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 16), filmMat);
film.rotation.x = -Math.PI / 2;
film.position.y = 0.012;
block.add(film);

const CAR_SCALE = 0.78;
const paintMat = new THREE.MeshPhysicalMaterial({
  color: 0x1a2744,
  metalness: 0.12,
  roughness: 0.34,
  clearcoat: 1,
  clearcoatRoughness: 0.07,
});
const glassMat = new THREE.MeshPhysicalMaterial({
  color: 0x1c2836,
  metalness: 0,
  roughness: 0.2,
  ior: 1.5,
  transmission: 0.06,
  thickness: 0.2,
  transparent: true,
  opacity: 0.88,
  clearcoat: 0.55,
  clearcoatRoughness: 0.14,
  side: THREE.FrontSide,
});
const headMat = new THREE.MeshStandardMaterial({
  color: 0xfff4cc,
  emissive: 0xfff1c2,
  emissiveIntensity: 1.6,
  roughness: 0.18,
});
const tailMat = new THREE.MeshStandardMaterial({
  color: 0xc41818,
  emissive: 0xff2222,
  emissiveIntensity: 1.15,
  roughness: 0.32,
});
const tireMat = new THREE.MeshStandardMaterial({
  color: 0x161616,
  roughness: 0.94,
  metalness: 0.06,
});

function splitBody(geo) {
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const idx = geo.index;
  const buckets = { paint: [], glass: [], head: [], tail: [] };
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let i = 0; i < idx.count; i += 3) {
    a.fromBufferAttribute(pos, idx.getX(i));
    b.fromBufferAttribute(pos, idx.getX(i + 1));
    c.fromBufferAttribute(pos, idx.getX(i + 2));
    n.fromBufferAttribute(nor, idx.getX(i));
    const y = (a.y + b.y + c.y) / 3;
    const z = (a.z + b.z + c.z) / 3;
    const x = Math.abs((a.x + b.x + c.x) / 3);
    let key = 'paint';
    if (z > 1.12 && n.z > 0.65 && y > 0.4 && y < 0.56 && x > 0.3 && x < 0.55) key = 'head';
    else if (z < -1.18 && n.z < -0.65 && y > 0.4 && y < 0.56 && x > 0.3 && x < 0.55) key = 'tail';
    else if (y > 0.58 && Math.abs(n.y) < 0.5 && z > -0.9 && z < 0.95) key = 'glass';
    buckets[key].push(i);
  }
  const out = {};
  for (const [key, tris] of Object.entries(buckets)) {
    const positions = [];
    const normals = [];
    for (const i of tris) {
      for (let k = 0; k < 3; k += 1) {
        const vi = idx.getX(i + k);
        positions.push(pos.getX(vi), pos.getY(vi), pos.getZ(vi));
        normals.push(nor.getX(vi), nor.getY(vi), nor.getZ(vi));
      }
    }
    const next = new THREE.BufferGeometry();
    next.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    next.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    out[key] = next;
  }
  return out;
}

const car = new THREE.Group();
car.position.set(0, 0.02, -4);
car.scale.setScalar(CAR_SCALE);
block.add(car);

function placeLampsFromMesh(mesh) {
  const pos = mesh.geometry.attributes.position;
  block.updateMatrixWorld(true);
  const toBlock = new THREE.Matrix4().copy(block.matrixWorld).invert().multiply(mesh.matrixWorld);
  const left = new THREE.Vector3();
  const right = new THREE.Vector3();
  let ln = 0;
  let rn = 0;
  const local = new THREE.Vector3();
  const parked = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 1) {
    local.fromBufferAttribute(pos, i);
    parked.copy(local).applyMatrix4(toBlock);
    if (local.x >= 0) {
      right.add(parked);
      rn += 1;
    } else {
      left.add(parked);
      ln += 1;
    }
  }
  if (!ln || !rn) return;
  left.multiplyScalar(1 / ln);
  right.multiplyScalar(1 / rn);
  LAMPS_LOCAL[0][0] = left.x;
  LAMPS_LOCAL[0][1] = left.y;
  LAMPS_LOCAL[0][2] = left.z;
  LAMPS_LOCAL[1][0] = right.x;
  LAMPS_LOCAL[1][1] = right.y;
  LAMPS_LOCAL[1][2] = right.z;
}

const loader = new GLTFLoader();
loader.load(new URL('./sedan.glb', import.meta.url).href, (gltf) => {
  let headMesh = null;
  gltf.scene.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.castShadow = true;
    obj.receiveShadow = true;
    if (obj.name.startsWith('wheel')) {
      obj.material = tireMat;
      return;
    }
    if (obj.name !== 'body') return;
    const parts = splitBody(obj.geometry);
    const specs = [
      ['paint', paintMat],
      ['glass', glassMat],
      ['head', headMat],
      ['tail', tailMat],
    ];
    for (const [key, mat] of specs) {
      if (!parts[key].getAttribute('position')?.count) continue;
      const mesh = new THREE.Mesh(parts[key], mat);
      mesh.castShadow = key !== 'glass';
      mesh.receiveShadow = true;
      obj.add(mesh);
      if (key === 'head') headMesh = mesh;
    }
    obj.geometry.dispose();
    obj.material?.dispose?.();
    obj.geometry = new THREE.BufferGeometry();
  });
  car.add(gltf.scene);
  block.updateMatrixWorld(true);
  if (headMesh) placeLampsFromMesh(headMesh);
});

const postGeo = new THREE.CylinderGeometry(0.04, 0.05, 1.15, 8);
const postMat = new THREE.MeshStandardMaterial({ color: 0x3a3e44, roughness: 0.7, metalness: 0.25 });
const posts = new THREE.InstancedMesh(postGeo, postMat, SIGNS.length);
posts.castShadow = true;
posts.receiveShadow = true;
const faceGeo = new THREE.PlaneGeometry(0.62, 0.5);
const raValues = new Float32Array(SIGNS.map((sign) => sign.ra));
faceGeo.setAttribute('aMinRa', new THREE.InstancedBufferAttribute(raValues, 1));
const retroUniforms = {
  uEye: { value: new THREE.Vector3() },
  uLampA: { value: new THREE.Vector3() },
  uLampB: { value: new THREE.Vector3() },
  uPower: { value: RETRO_VIEW_POWER },
  uXi: { value: typeXI },
};
const faceMat = new THREE.ShaderMaterial({
  glslVersion: THREE.GLSL1,
  uniforms: retroUniforms,
  vertexShader: `
    attribute float aMinRa;
    varying float vRa;
    varying vec3 vWorld;
    void main() {
      vRa = aMinRa;
      vec4 worldPos = modelMatrix * instanceMatrix * vec4(position, 1.0);
      vWorld = worldPos.xyz;
      gl_Position = projectionMatrix * viewMatrix * worldPos;
    }
  `,
  fragmentShader: `
    precision highp float;
    uniform vec3 uEye;
    uniform vec3 uLampA;
    uniform vec3 uLampB;
    uniform float uPower;
    uniform float uXi;
    varying float vRa;
    varying vec3 vWorld;
    void main() {
      vec3 toEye = normalize(uEye - vWorld);
      float alignA = max(dot(toEye, normalize(uLampA - vWorld)), 0.0);
      float alignB = max(dot(toEye, normalize(uLampB - vWorld)), 0.0);
      float picture = pow(max(alignA, alignB), uPower);
      float gain = (vRa / uXi) * picture;
      vec3 col = vec3(0.18, 0.19, 0.17) + vec3(1.0, 0.97, 0.88) * gain * 1.55;
      gl_FragColor = vec4(col, 1.0);
    }
  `,
});
const faces = new THREE.InstancedMesh(faceGeo, faceMat, SIGNS.length);
faces.castShadow = false;
faces.receiveShadow = false;

const dummy = new THREE.Object3D();
SIGNS.forEach((sign, index) => {
  dummy.position.set(sign.x, 0.575, sign.z);
  dummy.rotation.set(0, 0, 0);
  dummy.scale.set(1, 1, 1);
  dummy.updateMatrix();
  posts.setMatrixAt(index, dummy.matrix);
  dummy.position.set(sign.x, 1.22, sign.z);
  dummy.rotation.set(0, sign.x > 0 ? -Math.PI / 2 : Math.PI / 2, 0);
  dummy.scale.set(1, 1, 1);
  dummy.updateMatrix();
  faces.setMatrixAt(index, dummy.matrix);
});
posts.instanceMatrix.needsUpdate = true;
faces.instanceMatrix.needsUpdate = true;
posts.computeBoundingSphere();
faces.computeBoundingSphere();
block.add(posts, faces);

const moon = new THREE.DirectionalLight(0xb9c8ff, 1.7);
moon.castShadow = true;
const shadowSize = phoneWidth() ? 1024 : 2048;
moon.shadow.mapSize.set(shadowSize, shadowSize);
moon.shadow.camera.left = -10;
moon.shadow.camera.right = 10;
moon.shadow.camera.top = 10;
moon.shadow.camera.bottom = -10;
moon.shadow.camera.near = 0.5;
moon.shadow.camera.far = 30;
moon.shadow.bias = -0.0006;
moon.shadow.normalBias = 0.01;
moon.shadow.camera.updateProjectionMatrix();
scene.add(moon, moon.target);
const moonBulb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), new THREE.MeshBasicMaterial({ color: 0xd5def2 }));
scene.add(moonBulb);
const moonArrow = new THREE.ArrowHelper(new THREE.Vector3(0, -1, 0), new THREE.Vector3(), 1.35, 0x7ec8ff, 0.22, 0.09);
scene.add(moonArrow);

const lamps = LAMPS_LOCAL.map(() => {
  const light = new THREE.PointLight(0xffc56a, 2.6, 14, 2);
  light.castShadow = false;
  scene.add(light);
  return light;
});
const ringGeo = new THREE.RingGeometry(0.035, 0.05, 24);
const rings = LAMPS_LOCAL.map(() => {
  const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xff5a1f, depthTest: true, transparent: true }));
  ring.renderOrder = 2;
  scene.add(ring);
  return ring;
});
const poolGeo = new THREE.CircleGeometry(1, 32);
const pools = LAMPS_LOCAL.map(() => {
  const pool = new THREE.Mesh(poolGeo, new THREE.MeshBasicMaterial({
    color: 0xffc56a,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }));
  pool.rotation.x = -Math.PI / 2;
  scene.add(pool);
  return pool;
});

const incoming = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(), 1.15, 0x7ec8ff, 0.18, 0.08);
const bounce = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(), 1.15, 0xff5a1f, 0.2, 0.09);
incoming.renderOrder = bounce.renderOrder = 5;
scene.add(incoming, bounce);

const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 80);
function frameCamera(width, height) {
  const aspect = width / Math.max(1, height);
  if (aspect < 0.85) {
    camera.fov = 38;
    camera.position.set(-0.7, 3.15, 4.35);
    camera.lookAt(-0.42, 0.02, -3.85);
  } else {
    camera.fov = 36;
    camera.position.set(-2.55, 1.42, -1.15);
    camera.lookAt(0.05, 0.42, -3.65);
  }
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
}

function resize() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  const ratio = pixelRatio();
  renderer.setPixelRatio(ratio);
  renderer.setSize(width, height, false);
  frameCamera(width, height);
}
window.addEventListener('resize', resize);
resize();

const vecRows = $('vec-rows');
vecRows.innerHTML = [
  ['lamp', 'Headlight', '1'],
  ['moon', 'Moonlight', '0'],
  ['bounce', 'Bounce r', '0'],
].map(([key, label, w]) => `<tr data-k="${key}"><td>${label}</td><td>${w}</td><td></td></tr>`).join('');
const cell = (key) => vecRows.querySelector(`tr[data-k="${key}"] td:last-child`);

function fill4(table, matrix) {
  const rows = table.tBodies[0].rows;
  for (let r = 0; r < 4; r += 1) {
    for (let c = 0; c < 4; c += 1) rows[r].cells[c].textContent = f2(matrix[c * 4 + r]);
  }
}
function fill3(table, matrix) {
  const rows = table.tBodies[0].rows;
  for (let r = 0; r < 3; r += 1) {
    for (let c = 0; c < 3; c += 1) rows[r].cells[c].textContent = f2(matrix[c * 3 + r]);
  }
}

function syncSliders() {
  $('tx').value = state.tx;
  $('tz').value = state.tz;
  $('deg').value = state.deg;
  $('wet').value = state.wet;
  $('tx-out').textContent = f2(state.tx);
  $('tz-out').textContent = f2(state.tz);
  $('deg-out').textContent = `${Math.round(state.deg)}°`;
  $('wet-out').textContent = state.wet.toFixed(2);
}
['tx', 'tz', 'deg', 'wet'].forEach((key) => {
  $(key).addEventListener('input', () => {
    state[key] = Number($(key).value);
    state.live = false;
    $('live').checked = false;
    syncSliders();
  });
  $(key).addEventListener('change', () => {
    state[key] = Number($(key).value);
    syncSliders();
  });
});
$('live').checked = state.live;
$('live').addEventListener('change', () => { state.live = $('live').checked && !reducedMotion; });

const reading = {
  det: -1,
  fresnel: 0,
  albedo: [dryAsphalt[0], dryAsphalt[1]],
  moon: MOON_LOCAL,
  lamp: LAMPS_LOCAL[0],
  calls: 0,
  dpr: pixelRatio(),
};

function apply(now) {
  const matrix = yawMatrix(state.tx, 0, state.tz, state.deg);
  block.matrix.fromArray(matrix);
  block.matrixWorldNeedsUpdate = true;

  const origin = apply4(matrix, asPoint([0, 0, 0]));
  const moonWorld = unit3(apply4(matrix, asDirection(MOON_LOCAL)));
  const center = new THREE.Vector3(origin[0], origin[1], origin[2]);
  moon.target.position.copy(center);
  moon.position.copy(center).addScaledVector(new THREE.Vector3(moonWorld[0], moonWorld[1], moonWorld[2]), -16);
  moon.target.updateMatrixWorld();
  moonBulb.position.copy(moon.position);

  const lampWorld = LAMPS_LOCAL.map((local) => apply4(matrix, asPoint(local)));
  const ahead = apply4(matrix, asDirection([0, 0, 1]));
  const span = Math.hypot(ahead[0], ahead[2]) || 1;
  const fwdX = ahead[0] / span;
  const fwdZ = ahead[2] / span;
  const beam = new THREE.Matrix4().makeBasis(
    new THREE.Vector3(-fwdZ, 0, fwdX),
    new THREE.Vector3(fwdX, 0, fwdZ),
    new THREE.Vector3(0, 1, 0),
  );
  lampWorld.forEach((world, index) => {
    lamps[index].position.set(world[0], world[1], world[2]);
    rings[index].position.set(world[0], world[1], world[2]);
    rings[index].quaternion.copy(camera.quaternion);
    const reach = 1.15;
    pools[index].position.set(world[0] + fwdX * reach, origin[1] + 0.025, world[2] + fwdZ * reach);
    pools[index].quaternion.setFromRotationMatrix(beam);
    pools[index].scale.set(0.42, 1.15, 1);
    pools[index].material.opacity = 0.28 + 0.22 * state.wet;
  });
  moonArrow.position.set(origin[0], origin[1] + 1.7, origin[2]);
  moonArrow.setDirection(new THREE.Vector3(moonWorld[0], moonWorld[1], moonWorld[2]));

  const hit = apply4(matrix, asPoint(HIT_LOCAL));
  const normal = unit3(apply4(matrix, asDirection([0, 1, 0])));
  const travel = unit3([hit[0] - lampWorld[0][0], hit[1] - lampWorld[0][1], hit[2] - lampWorld[0][2]]);
  const reflected = reflectTravel(travel, normal);
  const house = householderMatrix(normal);
  const hitVec = new THREE.Vector3(hit[0], hit[1], hit[2]);
  incoming.position.copy(hitVec).addScaledVector(new THREE.Vector3(travel[0], travel[1], travel[2]), -1.05);
  incoming.setDirection(new THREE.Vector3(travel[0], travel[1], travel[2]));
  bounce.position.copy(hitVec);
  bounce.setDirection(new THREE.Vector3(reflected[0], reflected[1], reflected[2]));

  const eyeTravel = [
    hit[0] - camera.position.x,
    hit[1] - camera.position.y,
    hit[2] - camera.position.z,
  ];
  const fresnel = waterFilmFresnelFromTravel(normal, eyeTravel);
  filmMat.uniforms.uWet.value = state.wet;
  const low = dryAsphalt[0] + (wetEnds.lowDry - dryAsphalt[0]) * state.wet;
  const high = dryAsphalt[1] + (wetEnds.highDry - dryAsphalt[1]) * state.wet;
  roadMat.color.setRGB(low, low * 0.94, low * 0.86);

  retroUniforms.uEye.value.copy(camera.position);
  retroUniforms.uLampA.value.set(lampWorld[0][0], lampWorld[0][1], lampWorld[0][2]);
  retroUniforms.uLampB.value.set(lampWorld[1][0], lampWorld[1][1], lampWorld[1][2]);

  fill4($('matrix'), matrix);
  cell('lamp').textContent = `${f2(lampWorld[0][0])}, ${f2(lampWorld[0][1])}, ${f2(lampWorld[0][2])}`;
  cell('moon').textContent = `${f2(moonWorld[0])}, ${f2(moonWorld[1])}, ${f2(moonWorld[2])}`;
  cell('bounce').textContent = `${f2(reflected[0])}, ${f2(reflected[1])}, ${f2(reflected[2])}`;
  fill3($('house'), house);
  const determinant = det3(house);
  $('det').textContent = f2(determinant);
  $('film').textContent = `n = ${WATER_FILM_N.toFixed(2)} · ${f3(fresnel)}`;
  $('albedo').textContent = `${f3(low)}–${f3(high)}`;
  $('albedo-note').textContent = state.wet > 0
    ? `Model on ${dryAsphalt[0].toFixed(2)}–${dryAsphalt[1].toFixed(2)}, solid index ${ASPHALT_MODEL_N_SOLID}. Picture uses the low end. Not a measured wet asphalt.`
    : `Dry guidance ${dryAsphalt[0].toFixed(2)}–${dryAsphalt[1].toFixed(2)}. Picture uses the low end.`;

  const best = { I: 0, III: 0, XI: 0 };
  SIGNS.forEach((sign) => {
    const world = apply4(matrix, asPoint([sign.x, 1.22, sign.z]));
    const toEye = unit3([
      camera.position.x - world[0],
      camera.position.y - world[1],
      camera.position.z - world[2],
    ]);
    let align = 0;
    lampWorld.forEach((lamp) => {
      const toLamp = unit3([lamp[0] - world[0], lamp[1] - world[1], lamp[2] - world[2]]);
      align = Math.max(align, dot3(toEye, toLamp));
    });
    best[sign.type] = Math.max(best[sign.type], retroPictureReturn(sign.ra, align));
  });
  $('signs').textContent = `Type I ${typeI} · III ${typeIII} · XI ${typeXI} ${FHWA_TABLE1.unit}. Picture I ${f2(best.I)} · III ${f2(best.III)} · XI ${f2(best.XI)}.`;
  $('sheet-summary').textContent = `Headlights move. Moonlight holds. Film ${f2(fresnel)}.`;
  $('sources').textContent = `Headlights are points (w = 1) and moonlight is a direction (w = 0), placed from this matrix rather than parented to the car. Bounce: r = d − 2(d·n)n, with d the way the light travels, so Lambert brightness is max(0, −n·d) = ${f2(lambertTravel(normal, travel))}. Film: unpolarized Fresnel at n = ${WATER_FILM_N}, the three-digit water index. The wet lesson’s pinned water is ${nWater.toFixed(5)}. Asphalt: the dry guidance range ${dryAsphalt[0].toFixed(2)}–${dryAsphalt[1].toFixed(2)} from the albedo lesson. No measured wet-asphalt albedo is used. Signs: FHWA Table 1 and ASTM D4956, white minima ${typeI} / ${typeIII} / ${typeXI} ${FHWA_TABLE1.unit} at 0.2° and −4°. The picture shrinks as the headlight leaves your eye. It is not a new table cell. The near row is Type I, then III, then XI. The sedan shape is the Car Kit model, CC0 1.0 (kenney.nl/assets/car-kit). Cabin glass uses index 1.5, so straight-on reflectance is 0.04. The paint carries a clear coat.`;

  reading.det = determinant;
  reading.fresnel = fresnel;
  reading.albedo = [low, high];
  reading.moon = moonWorld;
  reading.lamp = lampWorld[0];
  reading.lampsLocal = LAMPS_LOCAL.map((point) => point.slice());
  reading.normal = normal;
  reading.travel = travel;
  reading.reflected = reflected;
  reading.best = best;
  void now;
}

function livePose(t) {
  state.tx = 1.1 * Math.sin(t * 0.33);
  state.tz = 0.45 * Math.sin(t * 0.21 + 0.6);
  state.deg = 16 * Math.sin(t * 0.17);
  syncSliders();
}

let contextLost = false;
let visible = !document.hidden;
let frames = 0;
let last = performance.now();

function loop(now) {
  if (!visible || contextLost) return;
  const t = now * 0.001;
  if (state.live && !reducedMotion) livePose(t);
  apply(now);
  renderer.render(scene, camera);
  reading.calls = renderer.info.render.calls;
  reading.dpr = renderer.getPixelRatio();
  frames += 1;
  last = now;
}

canvas.addEventListener('webglcontextlost', (event) => {
  event.preventDefault();
  contextLost = true;
  renderer.setAnimationLoop(null);
  showErr('The picture stopped. Reload the page.');
});
canvas.addEventListener('webglcontextrestored', () => {
  contextLost = false;
  resize();
  last = performance.now();
  renderer.setAnimationLoop(loop);
});
document.addEventListener('visibilitychange', () => {
  visible = !document.hidden;
  if (visible && !contextLost) {
    last = performance.now();
    renderer.setAnimationLoop(loop);
  } else {
    renderer.setAnimationLoop(null);
  }
});

const sheetToggle = $('sheet-toggle');
sheetToggle.addEventListener('click', () => {
  const open = !document.getElementById('card').classList.contains('is-open');
  document.getElementById('card').classList.toggle('is-open', open);
  sheetToggle.setAttribute('aria-expanded', String(open));
});

syncSliders();
apply(0);
renderer.setAnimationLoop(loop);

window.__HSW = {
  renderer,
  canvas,
  get frameCount() { return frames; },
  get reducedMotion() { return reducedMotion; },
  get contextLost() { return contextLost; },
  webglContexts: () => document.querySelectorAll('canvas').length,
  state,
  reading,
  lightsAreParented: () => lamps.some((light) => light.parent === block) || moon.parent === block,
};
