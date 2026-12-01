import * as THREE from 'three';
import { createStage, bindReadout, isPhone } from '../assets/applied-stage.mjs';
import { loadSedan, sedanMaterials, lampCentroids } from '../assets/night-road-kit.mjs';
import {
  newWhiteMinimum,
  signPictureGain,
  mirrorPicture,
  inServiceTable,
  moonDirection,
  placeHeadlight,
  delineatorPosts,
  centerStuds,
  signPosts,
  RETRO_VIEW_POWER,
} from '../assets/applied-readout.mjs';

bindReadout();

const stage = createStage(document.getElementById('scene'), {
  clear: 0x070910,
  exposure: 1.08,
  shotExposure: 1.65,
});
const { renderer, scene, camera, shot } = stage;
scene.fog = new THREE.Fog(0x070910, shot ? 40 : 28, shot ? 220 : 150);
scene.add(new THREE.HemisphereLight(0x1c2740, 0x07080c, shot ? 0.55 : 0.28));

const phone = isPhone();
const posts = delineatorPosts({ phone });
const studs = centerStuds({ phone });
const signs = signPosts({ phone });
const watch = signs.find((item) => item.x > 0);
const watchZ = 18;
if (watch) {
  watch.x = 3.15;
  watch.z = watchZ;
}

const MOON = [0.16, -0.22, -0.96];
const moonWorld = moonDirection(MOON);

const state = {
  type: 'III',
  pose: 'meter',
  along: shot ? 6 : 8,
  turn: shot ? -6 : 0,
  look: 0,
};

const road = new THREE.Mesh(
  new THREE.BoxGeometry(7.2, 0.08, phone ? 90 : 260),
  new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.72, metalness: 0.04 }),
);
road.position.set(0, -0.04, (phone ? 90 : 260) * 0.5);
scene.add(road);
const shoulderMat = new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.9, metalness: 0 });
for (const x of [-4.15, 4.15]) {
  const shoulder = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.05, phone ? 90 : 260), shoulderMat);
  shoulder.position.set(x, -0.03, road.position.z);
  scene.add(shoulder);
}

const moon = new THREE.DirectionalLight(0xb9c7ea, shot ? 1.35 : 0.72);
const moonDir = new THREE.Vector3(moonWorld[0], moonWorld[1], moonWorld[2]).normalize();
moon.position.copy(moonDir).multiplyScalar(-48);
scene.add(moon);
scene.add(moon.target);
const moonBulb = new THREE.Mesh(
  new THREE.SphereGeometry(1.15, 20, 14),
  new THREE.MeshBasicMaterial({ color: 0xf4f7ff }),
);
moonBulb.position.copy(moonDir).multiplyScalar(-42);
scene.add(moonBulb);

const car = new THREE.Group();
scene.add(car);
const lampLocals = [
  [-0.55, 0.62, 1.85],
  [0.55, 0.62, 1.85],
];
const lamps = lampLocals.map(() => {
  const light = new THREE.PointLight(0xffe1b0, shot ? 40 : 24, 48, 2);
  car.add(light);
  return light;
});
const beams = lampLocals.map((local, index) => {
  const spot = new THREE.SpotLight(0xffe7c4, shot ? 36 : 22, 55, 0.42, 0.35, 1);
  spot.position.set(local[0], local[1], local[2]);
  const target = new THREE.Object3D();
  target.position.set(index === 0 ? -0.35 : 0.35, 0.15, 16);
  car.add(spot, target);
  spot.target = target;
  return spot;
});
const glows = lampLocals.map(() => {
  const glow = new THREE.Mesh(
    new THREE.SphereGeometry(0.06, 12, 8),
    new THREE.MeshBasicMaterial({ color: 0xfff4d2 }),
  );
  car.add(glow);
  return glow;
});

function placeLamps() {
  lampLocals.forEach((local, index) => {
    lamps[index].position.set(local[0], local[1], local[2]);
    glows[index].position.set(local[0], local[1], local[2]);
    beams[index].position.set(local[0], local[1], local[2]);
  });
}
placeLamps();

const gain = { value: signPictureGain(state.type) };
const eyeU = { value: new THREE.Vector3() };
const lampA = { value: new THREE.Vector3() };
const lampB = { value: new THREE.Vector3() };

function retroMaterial(map) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uGain: gain,
      uEye: eyeU,
      uLampA: lampA,
      uLampB: lampB,
      uPower: { value: RETRO_VIEW_POWER },
      uMap: { value: map },
      uMapped: { value: map ? 1 : 0 },
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vWorld;
      void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vWorld = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      precision highp float;
      uniform float uGain;
      uniform vec3 uEye;
      uniform vec3 uLampA;
      uniform vec3 uLampB;
      uniform float uPower;
      uniform sampler2D uMap;
      uniform float uMapped;
      varying vec2 vUv;
      varying vec3 vWorld;
      void main() {
        vec3 toEye = normalize(uEye - vWorld);
        float alignA = max(dot(toEye, normalize(uLampA - vWorld)), 0.0);
        float alignB = max(dot(toEye, normalize(uLampB - vWorld)), 0.0);
        float picture = pow(max(alignA, alignB), uPower);
        float light = uGain * picture;
        vec3 base = mix(vec3(0.82), texture2D(uMap, vUv).rgb, uMapped);
        float paper = dot(base, vec3(0.299, 0.587, 0.114));
        vec3 col = base * 0.14 + vec3(1.0, 0.97, 0.9) * paper * light * 1.05;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

function speedTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f4f1ea';
  ctx.fillRect(0, 0, 512, 512);
  ctx.strokeStyle = '#1a1a1a';
  ctx.lineWidth = 28;
  ctx.strokeRect(18, 18, 476, 476);
  ctx.fillStyle = '#141414';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 72px sans-serif';
  ctx.fillText('SPEED', 256, 150);
  ctx.fillText('LIMIT', 256, 230);
  ctx.font = '700 150px sans-serif';
  ctx.fillText('50', 256, 360);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const signMat = retroMaterial(speedTexture());
const bandMat = retroMaterial(null);
const dummy = new THREE.Object3D();

function fillInstances(mesh, items, place) {
  items.forEach((item, index) => {
    place(dummy, item);
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
  });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
}

const postGeo = new THREE.CylinderGeometry(0.026, 0.032, 1.2, 6);
const postMat = new THREE.MeshStandardMaterial({ color: 0x8a8e92, roughness: 0.55, metalness: 0.35 });
const postMesh = new THREE.InstancedMesh(postGeo, postMat, posts.length);
fillInstances(postMesh, posts, (obj, item) => {
  obj.position.set(item.x, 0.62, item.z);
  obj.rotation.set(0, 0, 0);
  obj.scale.set(1, 1, 1);
});
scene.add(postMesh);

const bandGeo = new THREE.PlaneGeometry(0.09, 0.2);
const bandMesh = new THREE.InstancedMesh(bandGeo, bandMat, posts.length);
fillInstances(bandMesh, posts, (obj, item) => {
  obj.position.set(item.x + (item.x > 0 ? -0.07 : 0.07), 1.05, item.z);
  obj.rotation.set(0, item.x > 0 ? -Math.PI / 2 : Math.PI / 2, 0);
  obj.scale.set(1, 1, 1);
});
scene.add(bandMesh);

const studGeo = new THREE.BoxGeometry(0.08, 0.02, 0.16);
const studMat = new THREE.MeshStandardMaterial({ color: 0xd9d3c4, roughness: 0.45, metalness: 0 });
const studMesh = new THREE.InstancedMesh(studGeo, studMat, studs.length);
fillInstances(studMesh, studs, (obj, item) => {
  obj.position.set(0, 0.02, item.z);
  obj.rotation.set(0, 0, 0);
  obj.scale.set(1, 1, 1);
});
scene.add(studMesh);

const faceGeo = new THREE.PlaneGeometry(0.78, 1.02);
const faceMesh = new THREE.InstancedMesh(faceGeo, signMat, Math.max(1, signs.length));
fillInstances(faceMesh, signs, (obj, item) => {
  obj.position.set(item.x, 1.55, item.z);
  obj.rotation.set(0, Math.PI, 0);
  obj.scale.set(1, 1, 1);
});
scene.add(faceMesh);

const signPostGeo = new THREE.CylinderGeometry(0.06, 0.07, 2.1, 8);
const signPostMesh = new THREE.InstancedMesh(signPostGeo, postMat, Math.max(1, signs.length));
fillInstances(signPostMesh, signs, (obj, item) => {
  obj.position.set(item.x, 1.05, item.z);
  obj.rotation.set(0, 0, 0);
  obj.scale.set(1, 1, 1);
});
scene.add(signPostMesh);

const frameMat = new THREE.MeshStandardMaterial({
  color: 0xff5a1f,
  emissive: 0xff5a1f,
  emissiveIntensity: 0.9,
  roughness: 0.4,
});
const frame = new THREE.Group();
function frameBar(w, h, d, x, y, z) {
  const bar = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), frameMat);
  bar.position.set(x, y, z);
  frame.add(bar);
}
frameBar(0.92, 0.035, 0.03, 0, 0.55, 0);
frameBar(0.92, 0.035, 0.03, 0, -0.55, 0);
frameBar(0.035, 1.14, 0.03, 0.44, 0, 0);
frameBar(0.035, 1.14, 0.03, -0.44, 0, 0);
frame.position.set(3.15, 1.55, watchZ);
frame.rotation.y = Math.PI;
scene.add(frame);

const mirror = new THREE.Mesh(
  new THREE.PlaneGeometry(0.78, 1.05),
  new THREE.MeshPhysicalMaterial({
    color: 0xb7c3d4,
    metalness: 1,
    roughness: 0.06,
    emissive: 0x1a2433,
    emissiveIntensity: 0.4,
  }),
);
mirror.position.set(1.55, 1.45, 12);
const mirrorFrame = new THREE.Mesh(
  new THREE.BoxGeometry(0.92, 1.18, 0.04),
  new THREE.MeshStandardMaterial({ color: 0x8d939a, roughness: 0.4, metalness: 0.6 }),
);
mirrorFrame.position.set(1.55, 1.45, 12.03);
scene.add(mirror);
const mirrorPost = new THREE.Mesh(
  new THREE.CylinderGeometry(0.06, 0.07, 2.1, 8),
  postMat,
);
mirrorPost.position.set(1.55, 0.95, 12);
scene.add(mirrorPost, mirrorFrame);

const $ = (id) => document.getElementById(id);
const service = inServiceTable();
$('svc-white').textContent = String(service.white);
$('svc-red').textContent = String(service.red);
$('svc-contrast').textContent = `${service.contrast.toFixed(0)}:1 ${service.passes ? 'pass' : 'fail'}`;
$('svc-bow').textContent = String(service.blackOnWhite);

function syncCar() {
  const matrix = placeHeadlight(0, 0, state.along, state.turn, [0, 0, 0]);
  car.position.set(matrix[0], 0, matrix[2]);
  car.rotation.y = (state.turn * Math.PI) / 180;
  const lamp = placeHeadlight(0, 0, state.along, state.turn, lampLocals[1]);
  const moonNow = moonDirection(MOON);
  $('lamp-xyz').textContent = `${lamp[0].toFixed(1)}  ${lamp[1].toFixed(1)}  ${lamp[2].toFixed(1)}`;
  $('moon-xyz').textContent = `${moonNow[0].toFixed(2)}  ${moonNow[1].toFixed(2)}  ${moonNow[2].toFixed(2)}`;
  if (lamp[3] !== 1 || moonNow[3] !== 0) {
    $('vector-note').textContent = 'The headlight must stay a point and the moonlight a direction.';
  }
}

function paint() {
  const minimum = newWhiteMinimum(state.type);
  gain.value = signPictureGain(state.type);
  const picture = mirrorPicture(state.pose);
  mirror.rotation.y = state.pose === 'head' ? Math.PI : Math.PI + 0.62;
  mirrorFrame.rotation.y = mirror.rotation.y;
  $('m-type').textContent = `Type ${state.type} · ${minimum}`;
  $('m-pose').textContent = state.pose === 'head' ? 'Head-on' : 'Meter pose';
  $('along-out').textContent = String(state.along);
  $('turn-out').textContent = `${state.turn}°`;
  $('gain-note').textContent = state.pose === 'head'
    ? `Head-on, the mirror picture is on the bounce (${picture.toFixed(2)}). The sign number is still the 0.2° / −4° minimum, ${minimum} cd/lx/m².`
    : `Meter pose. The mirror picture is off the bounce (${picture.toFixed(2)}). Type ${state.type} white minimum is ${minimum} cd/lx/m². The signs on the road use that minimum.`;
  document.querySelectorAll('[data-type]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.type === state.type));
  });
  document.querySelectorAll('[data-pose]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.pose === state.pose));
  });
  document.querySelectorAll('[data-row]').forEach((row) => {
    row.querySelector('td:last-child').classList.toggle('watch', row.dataset.row === state.type);
  });
  syncCar();
}

document.querySelectorAll('[data-type]').forEach((button) => {
  button.addEventListener('click', () => {
    state.type = button.dataset.type;
    paint();
  });
});
document.querySelectorAll('[data-pose]').forEach((button) => {
  button.addEventListener('click', () => {
    state.pose = button.dataset.pose;
    paint();
  });
});
$('along').addEventListener('input', () => {
  state.along = Number($('along').value);
  paint();
});
$('turn').addEventListener('input', () => {
  state.turn = Number($('turn').value);
  paint();
});
paint();

const canvas = renderer.domElement;
let dragX = null;
canvas.addEventListener('pointerdown', (event) => {
  canvas.setPointerCapture(event.pointerId);
  dragX = event.clientX;
});
canvas.addEventListener('pointermove', (event) => {
  if (dragX === null) return;
  state.look = Math.max(-0.5, Math.min(0.5, (event.clientX - dragX) / 380));
});
canvas.addEventListener('pointerup', () => {
  dragX = null;
  state.look = 0;
});

const lookAt = new THREE.Vector3();
const eye = new THREE.Vector3();
const started = performance.now();
let sedanDone = false;
let ready = false;
let frames = 0;
let fpsStamp = started;

loadSedan(car, sedanMaterials()).then(({ headMesh }) => {
  if (headMesh) {
    const found = lampCentroids(headMesh, car);
    if (found) {
      lampLocals[0][0] = found[0].x;
      lampLocals[0][1] = found[0].y;
      lampLocals[0][2] = found[0].z;
      lampLocals[1][0] = found[1].x;
      lampLocals[1][1] = found[1].y;
      lampLocals[1][2] = found[1].z;
      placeLamps();
      syncCar();
    }
  }
  sedanDone = true;
}).catch(() => {
  sedanDone = true;
  const status = document.getElementById('status');
  if (status) {
    status.hidden = false;
    status.textContent = 'The car did not load. The road and the signs are still here.';
  }
});

stage.setLoop(() => {
  const yaw = (state.turn * Math.PI) / 180 + state.look;
  const eyeHeight = shot ? 3.6 : 1.42;
  const eyeBack = shot ? -9.5 : -1.35;
  camera.position.set(
    Math.sin(yaw) * eyeBack + (shot ? -2.2 : -0.28),
    eyeHeight,
    state.along + Math.cos(yaw) * eyeBack,
  );
  lookAt.set(
    Math.sin(yaw) * 18 + (shot ? 1.2 : 0.15),
    shot ? 1.15 : 0.72,
    state.along + Math.cos(yaw) * 18,
  );
  lookAt.y = shot ? 2.1 : 1.05;
  camera.lookAt(lookAt);
  camera.getWorldPosition(eye);
  eyeU.value.copy(eye);
  lamps[0].getWorldPosition(lampA.value);
  lamps[1].getWorldPosition(lampB.value);
  frames += 1;
  const now = performance.now();
  if (now - fpsStamp > 500) {
    $('fps').textContent = `${Math.round((frames * 1000) / (now - fpsStamp))} fps`;
    frames = 0;
    fpsStamp = now;
  }
  if (!ready && (sedanDone || now - started > 3500)) {
    ready = true;
    stage.markReady({
      lesson: 5,
      posts: posts.length,
      signs: signs.length,
      studs: studs.length,
    });
  }
});
