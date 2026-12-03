import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { createStage, bindReadout, isPhone, frameSubject, subjectSpot } from '../assets/applied-stage.mjs';
import { traceReading, TRACE_SHAPES } from '../assets/applied-readout.mjs';

bindReadout();

const stage = createStage(document.getElementById('scene'), {
  clear: 0xc9ccd0,
  exposure: 0.95,
  shotExposure: 1.18,
});
const { renderer, scene, camera, shot } = stage;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const phone = isPhone();
const state = { id: 'square', pass: shot ? 0.62 : 0.55 };
const $ = (id) => document.getElementById(id);
const tex = new THREE.TextureLoader();
const root = '../assets/applied/';

// The part, in metres. It is clamped between the vise jaws.
const PART_W = 0.13;
const PART_D = 0.056;
const PART_H = 0.05;
const PITCH = 0.011;
const DEPTH = 0.0026;
const JAW_TOP = 0.2;
const JAW_FACE = 0.108;
const STANDOUT = 0.014;
const partTop = JAW_TOP + STANDOUT;
const partZ = JAW_FACE + PART_D / 2;

let faceGeo = null;
let faceBase = null;
let tool = null;
let flutes = null;
let cutLine = null;

const traceCanvas = $('trace-plot');

function drawTrace(reading, pass) {
  if (!traceCanvas) return;
  const g = traceCanvas.getContext('2d');
  const w = traceCanvas.width;
  const h = traceCanvas.height;
  g.clearRect(0, 0, w, h);
  const mean = h * 0.5;
  g.strokeStyle = 'rgba(242,241,238,0.35)';
  g.lineWidth = 1;
  g.setLineDash([4, 5]);
  g.beginPath();
  g.moveTo(8, mean);
  g.lineTo(w - 8, mean);
  g.stroke();
  g.setLineDash([]);
  g.fillStyle = 'rgba(242,241,238,0.55)';
  g.font = '500 18px "JetBrains Mono", monospace';
  g.textAlign = 'right';
  g.fillText('mean line', w - 10, h - 10);
  g.textAlign = 'left';
  const shape = TRACE_SHAPES[reading.id];
  const cycles = 4;
  const steps = 240;
  const shown = Math.max(0.02, pass);
  g.strokeStyle = '#f2f1ee';
  g.lineWidth = 3;
  g.lineJoin = 'round';
  g.beginPath();
  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const x = 8 + t * (w - 16);
    const k = Math.min(shape.length - 1, Math.floor((t * cycles * shape.length) % shape.length));
    const y = t <= shown ? mean - reading.heights[k] * 22 : mean;
    if (i === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.stroke();
  const cx = 8 + shown * (w - 16);
  g.strokeStyle = '#5b7088';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(cx, 6);
  g.lineTo(cx, h - 6);
  g.stroke();
}

// Ridge height across the face, from the trace shape. Square trace gives flat lands and grooves.
function ridge(x, id) {
  const shape = TRACE_SHAPES[id];
  const u = ((x / PITCH) % 1 + 1) % 1;
  if (id === 'square') {
    const s = Math.sin(u * Math.PI * 2);
    return Math.tanh(s * 5) * 0.5 * Math.abs(shape[0]);
  }
  return Math.sin(u * Math.PI * 2) * 0.5 * Math.abs(shape[0]) * 0.5 + 0.0;
}

function sculpt(pass, id) {
  if (!faceGeo) return;
  const pos = faceGeo.attributes.position;
  const amp = id === 'other' ? 1.4 : 1;
  for (let i = 0; i < pos.count; i += 1) {
    const x = faceBase[i * 3];
    const y = faceBase[i * 3 + 1];
    const z = faceBase[i * 3 + 2];
    if (faceGeo.userData.skirt[i]) { pos.setXYZ(i, x, -0.006, z); continue; }
    const along = (x + PART_W / 2) / PART_W;
    const cut = THREE.MathUtils.clamp((pass - along) * 40 + 1, 0, 1);
    const h = cut * (DEPTH * amp * (0.5 + ridge(x, id)) + 0.0004);
    pos.setXYZ(i, x, y - h, z);
  }
  pos.needsUpdate = true;
  faceGeo.computeVertexNormals();
}

function paint() {
  const reading = traceReading(state.id, state.pass);
  $('m-ra').textContent = reading.ra.toFixed(3);
  $('m-rq').textContent = reading.rq.toFixed(3);
  $('pass-out').textContent = state.pass.toFixed(2);
  if ($('pass')) $('pass').value = String(state.pass);
  $('ra-out').textContent = reading.ra.toFixed(3);
  $('rq-out').textContent = reading.rq.toFixed(3);
  $('trace-note').textContent = state.id === 'square'
    ? 'This trace is a square wave. Ra and Rq match.'
    : 'This trace has the same average height, and a larger root-mean-square.';
  document.querySelectorAll('[data-trace]').forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset.trace === state.id));
  });
  sculpt(state.pass, state.id);
  drawTrace(reading, state.pass);
  const x = -PART_W / 2 + state.pass * PART_W;
  if (tool) tool.position.x = x + 0.008;
  if (cutLine) cutLine.position.x = x;
}

document.querySelectorAll('[data-trace]').forEach((button) => {
  button.addEventListener('click', () => { state.id = button.dataset.trace; paint(); });
});
$('pass').addEventListener('input', () => { state.pass = Number($('pass').value); paint(); });

const subject = new THREE.Vector3(0.004, partTop + 0.012, partZ);
function frameCamera() {
  frameSubject(camera, controls, {
    target: subject,
    radius: 0.11,
    dir: new THREE.Vector3(0.62, 0.78, 1.0),
    fill: shot ? 0.95 : (phone ? 0.92 : 0.74),
    screen: subjectSpot(shot),
  });
}

function loadMap(name, color = false, repeat = [1, 1], rot = 0) {
  const t = tex.load(root + name);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.rotation = rot;
  t.anisotropy = 8;
  return t;
}

// A four-flute end mill: a fluted cross-section extruded and twisted into a helix.
function fluteGeometry(radius, length) {
  const shape = new THREE.Shape();
  const n = 4;
  const seg = 18;
  for (let i = 0; i <= n * seg; i += 1) {
    const a = (i / (n * seg)) * Math.PI * 2;
    const local = ((a / (Math.PI * 2)) * n) % 1;
    // land, then a curved gullet
    const gullet = local > 0.18 ? Math.sin(((local - 0.18) / 0.82) * Math.PI) : 0;
    const r = radius * (1 - 0.34 * Math.pow(gullet, 0.8));
    const p = [Math.cos(a) * r, Math.sin(a) * r];
    if (i === 0) shape.moveTo(p[0], p[1]);
    else shape.lineTo(p[0], p[1]);
  }
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: length, steps: phone ? 24 : 48, bevelEnabled: true,
    bevelThickness: radius * 0.12, bevelSize: radius * 0.08, bevelSegments: 2, curveSegments: 4,
  });
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  const turns = length / (Math.PI * 2 * radius / Math.tan(30 * Math.PI / 180));
  for (let i = 0; i < pos.count; i += 1) {
    v.fromBufferAttribute(pos, i);
    const a = (v.y / length) * turns * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    pos.setXYZ(i, v.x * c - v.z * s, v.y, v.x * s + v.z * c);
  }
  geo.deleteAttribute('normal');
  const merged = mergeVertices(geo, 1e-6);
  merged.computeVertexNormals();
  return merged;
}

function buildTool() {
  const group = new THREE.Group();
  const carbide = new THREE.MeshPhysicalMaterial({ color: 0x9da1a6, metalness: 1, roughness: 0.22 });
  const polished = new THREE.MeshPhysicalMaterial({ color: 0xc9ccd1, metalness: 1, roughness: 0.12 });
  const housing = new THREE.MeshPhysicalMaterial({ color: 0x7d8288, metalness: 0.7, roughness: 0.38 });
  const r = 0.0063;
  const fluteLen = 0.026;
  flutes = new THREE.Mesh(fluteGeometry(r, fluteLen), carbide);
  flutes.castShadow = true;
  const shank = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.03, 40), polished);
  shank.position.y = fluteLen + 0.015;
  shank.castShadow = true;
  // collet nut: knurled ring
  const nutGeo = new THREE.CylinderGeometry(0.019, 0.016, 0.02, 48, 1);
  const nut = new THREE.Mesh(nutGeo, polished);
  nut.position.y = fluteLen + 0.03 + 0.01;
  nut.castShadow = true;
  const nose = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.021, 0.016, 48), housing);
  nose.position.y = fluteLen + 0.05 + 0.008;
  const quill = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.6, 48), housing);
  quill.position.y = fluteLen + 0.066 + 0.3;
  quill.castShadow = true;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.0285, 0.0018, 8, 48), polished);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = fluteLen + 0.082;
  group.add(flutes, shank, nut, nose, quill, ring);
  return group;
}

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
Promise.all([
  new RGBELoader().loadAsync(`${root}kloofendal_overcast_puresky_1k.hdr`),
  loader.loadAsync(`${root}bench-vice.glb`),
]).then(([hdr, gltf]) => {
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(hdr).texture;
  scene.environmentIntensity = 0.8;
  pmrem.dispose();
  scene.background = new THREE.Color(0xc9ccd0);

  const bench = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 0.04, 0.9),
    new THREE.MeshPhysicalMaterial({
      color: 0xd2d4d7,
      roughness: 0.8,
      map: loadMap('painted_plaster_wall_diff.webp', true, [3, 2]),
      normalMap: loadMap('painted_plaster_wall_nor.webp', false, [3, 2]),
      normalScale: new THREE.Vector2(0.4, 0.4),
    }),
  );
  bench.position.set(0, -0.02, 0.05);
  bench.receiveShadow = true;
  scene.add(bench);

  const vice = gltf.scene;
  vice.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
      o.frustumCulled = false;
    }
  });
  scene.add(vice);
  vice.updateMatrixWorld(true);
  // Open the jaw to the part's thickness: slide the moving jaw and its screw toward the viewer.
  const open = PART_D - 0.008;
  ['def_clamp', 'def_dial'].forEach((name) => {
    const bone = vice.getObjectByName(name);
    if (!bone || !bone.parent) return;
    const world = bone.getWorldPosition(new THREE.Vector3());
    world.z += open;
    bone.position.copy(bone.parent.worldToLocal(world));
  });
  vice.updateMatrixWorld(true);

  // Machined aluminium: brushed scan, streaks along the cut.
  const brushed = (rough) => new THREE.MeshPhysicalMaterial({
    color: 0xe4e6ea,
    metalness: 1,
    roughness: rough,
    map: loadMap('metal009_color.webp', true, [0.6, 0.3], Math.PI / 2),
    roughnessMap: loadMap('metal009_rough.webp', false, [0.6, 0.3], Math.PI / 2),
    normalMap: loadMap('metal009_nor.webp', false, [0.6, 0.3], Math.PI / 2),
    normalScale: new THREE.Vector2(0.6, 0.6),
    anisotropy: 0.7,
    anisotropyRotation: Math.PI / 2,
    envMapIntensity: 1,
  });
  const sideMat = brushed(0.55);
  const faceMat = brushed(0.32);
  const block = new THREE.Mesh(new THREE.BoxGeometry(PART_W, PART_H, PART_D), sideMat);
  block.position.set(0, partTop - 0.006 - PART_H / 2, partZ);
  block.castShadow = true;
  block.receiveShadow = true;
  scene.add(block);

  const NX = phone ? 200 : 360;
  const plate = new THREE.PlaneGeometry(PART_W, PART_D, NX, 3);
  plate.rotateX(-Math.PI / 2);
  {
    // Outer rows and columns fold down into skirts so the cut face meets the block's sides.
    const pos = plate.attributes.position;
    const skirt = new Uint8Array(pos.count);
    for (let i = 0; i < pos.count; i += 1) {
      const col = i % (NX + 1);
      const row = Math.floor(i / (NX + 1));
      let x = -PART_W / 2 + (col / NX) * PART_W;
      if (col === 1) x = -PART_W / 2 + 0.0001;
      if (col === NX - 1) x = PART_W / 2 - 0.0001;
      const z = [-PART_D / 2, -PART_D / 2 + 0.0001, PART_D / 2 - 0.0001, PART_D / 2][row];
      if (col === 0) x = -PART_W / 2;
      if (col === NX) x = PART_W / 2;
      skirt[i] = col === 0 || col === NX || row === 0 || row === 3 ? 1 : 0;
      pos.setXYZ(i, x, 0, z);
    }
    plate.userData.skirt = skirt;
  }
  faceGeo = plate;
  faceBase = Float32Array.from(plate.attributes.position.array);
  const face = new THREE.Mesh(plate, faceMat);
  face.position.set(0, partTop + 0.0001, partZ);
  face.receiveShadow = true;
  scene.add(face);

  const steel = new THREE.MeshStandardMaterial({ color: 0x5b7088, emissive: 0x5b7088, emissiveIntensity: 0.6, roughness: 0.5 });
  cutLine = new THREE.Mesh(new THREE.BoxGeometry(0.0012, 0.0012, PART_D + 0.006), steel);
  cutLine.position.set(0, partTop + 0.0012, partZ);
  scene.add(cutLine);

  tool = buildTool();
  tool.position.set(0, partTop - DEPTH * 0.6, partZ);
  scene.add(tool);

  scene.add(new THREE.HemisphereLight(0xeef0f3, 0x9fa3a8, 0.35));
  const key = new THREE.DirectionalLight(0xfff8f2, shot ? 2.4 : 2.0);
  key.position.set(-0.55, 0.62, 0.32);
  key.target.position.copy(subject);
  key.castShadow = true;
  key.shadow.mapSize.set(phone ? 1024 : 2048, phone ? 1024 : 2048);
  key.shadow.camera.left = -0.35;
  key.shadow.camera.right = 0.35;
  key.shadow.camera.top = 0.35;
  key.shadow.camera.bottom = -0.35;
  key.shadow.camera.near = 0.1;
  key.shadow.camera.far = 2;
  key.shadow.bias = -0.0004;
  key.shadow.radius = 4;
  scene.add(key, key.target);
  const rim = new THREE.DirectionalLight(0xf2f4f7, 0.9);
  rim.position.set(0.6, 0.35, -0.5);
  scene.add(rim);

  frameCamera();
  paint();
  stage.markReady({ lesson: 13 });
}).catch((error) => {
  console.error(error && error.stack ? error.stack : String(error));
  const status = $('status');
  if (status) {
    status.hidden = false;
    status.textContent = 'The vise could not load. Reload the page.';
  }
});

camera.position.set(0.2, 0.45, 0.5);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.copy(subject);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.47;
controls.minDistance = 0.12;
controls.maxDistance = 1.2;
controls.update();
window.addEventListener('resize', frameCamera);
stage.setLoop(() => {
  if (flutes && !shot) tool.rotation.y -= 0.35;
  controls.update();
});
paint();
