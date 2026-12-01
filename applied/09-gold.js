import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createStage, bindReadout, isPhone, frameSubject, subjectSpot } from '../assets/applied-stage.mjs';
import { goldBand, metalF0Rgb } from '../assets/applied-readout.mjs';

bindReadout();

const stage = createStage(document.getElementById('scene'), {
  clear: 0xc7cacd,
  exposure: 0.68,
  shotExposure: 0.88,
});
const { renderer, scene, camera, shot } = stage;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const phone = isPhone();
const state = { um: 0.6168 };
const $ = (id) => document.getElementById(id);
const tex = new THREE.TextureLoader();
const root = '../assets/applied/';
let lamp = null;

// Ring roll tray, in metres.
const ROLL_R = 0.0068;
const ROLLS = 9;
const TRAY_W = 0.2;
const TRAY_D = ROLLS * ROLL_R * 2;
const RING_R = 0.0087; // inner radius, about a size 7
const BAND_W = 0.0052;
const BAND_T = 0.0019;
const SLOT = 4; // the crevice between roll 4 and roll 5
const slotZ = -TRAY_D / 2 + SLOT * ROLL_R * 2;
const rollTop = 0.012 + ROLL_R * 1.87;
const rollY = 0.012 + ROLL_R * 0.92;
const ringY = rollY + RING_R + BAND_T - 0.0012;
const subject = new THREE.Vector3(0.0, ringY - 0.002, slotZ);

// Light from the lamp: a narrow band, shown as its color.
function bandColor(um) {
  const nm = um * 1000;
  let r = 0;
  let g = 0;
  let b = 0;
  if (nm < 490) { r = Math.max(0, (490 - nm) / 90) * 0.35; g = (nm - 440) / 50; b = 1; }
  else if (nm < 510) { g = 1; b = (510 - nm) / 20; }
  else if (nm < 580) { r = (nm - 510) / 70; g = 1; }
  else if (nm < 645) { r = 1; g = (645 - nm) / 65; }
  else { r = 1; }
  const c = new THREE.Color(Math.max(0, r), Math.max(0, Math.min(1, g)), Math.max(0, b));
  // keep the lamp a soft tint, never a saturated flood
  return c.lerp(new THREE.Color(1, 1, 1), 0.5);
}

function paint() {
  const band = goldBand(state.um);
  const nm = Math.round(state.um * 1000);
  $('m-nm').textContent = `${nm} nm`;
  $('m-gold').textContent = band.gold.toFixed(4);
  $('nm-out').textContent = `${nm}`;
  $('gold-out').textContent = band.gold.toFixed(4);
  $('silver-out').textContent = band.silver.toFixed(4);
  $('paint-out').textContent = band.paint.toFixed(5);
  $('gold-note').textContent = band.gold < 0.6
    ? 'In the blue, gold’s mirror is weak. The painted ring keeps the lamp’s highlight.'
    : 'Toward the red, gold’s mirror climbs. Silver stays high. The paint highlight stays with the lamp.';
  if ($('wave')) $('wave').value = String(state.um);
  document.querySelectorAll('[data-band]').forEach((button) => {
    button.setAttribute('aria-pressed', String(Math.abs(Number(button.dataset.band) - state.um) < 0.002));
  });
  const tint = bandColor(state.um);
  if (lamp) lamp.color.copy(tint);
  const hex = `#${tint.getHexString()}`;
  ['lamp-swatch', 'm-lamp'].forEach((id) => {
    const el = $(id);
    if (el) el.style.background = hex;
  });
}

document.querySelectorAll('[data-band]').forEach((button) => {
  button.addEventListener('click', () => { state.um = Number(button.dataset.band); paint(); });
});
$('wave').addEventListener('input', () => { state.um = Number($('wave').value); paint(); });

function frameCamera() {
  frameSubject(camera, controls, {
    target: phone && !shot ? subject.clone().add(new THREE.Vector3(-0.004, 0, 0)) : subject,
    radius: phone && !shot ? 0.05 : 0.031,
    dir: phone && !shot ? new THREE.Vector3(0.2, 0.85, 1.0) : new THREE.Vector3(0.26, 0.44, 1.0),
    fill: shot ? 1.0 : (phone ? 1.0 : 0.62),
    screen: shot || phone ? subjectSpot(shot) : [0.5, 0.7],
  });
  if (bokeh) bokeh.uniforms.focus.value = camera.position.distanceTo(subject.clone().add(new THREE.Vector3(-0.03, 0.004, 0.003)));
}

function loadMap(name, color = false, repeat = [1, 1]) {
  const t = tex.load(root + name);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 8;
  return t;
}

// Comfort-fit band: domed outside, gently domed inside, eased edges.
function bandGeometry() {
  const pts = [];
  const n = 28;
  for (let i = 0; i <= n; i += 1) {
    const t = i / n;
    const y = (t - 0.5) * BAND_W;
    const dome = Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.5) * 2, 2)));
    pts.push(new THREE.Vector2(RING_R + BAND_T * 0.35 + BAND_T * 0.65 * Math.pow(dome, 0.6), y));
  }
  for (let i = n; i >= 0; i -= 1) {
    const t = i / n;
    const y = (t - 0.5) * BAND_W * 0.96;
    const dome = Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.5) * 2, 2)));
    pts.push(new THREE.Vector2(RING_R + BAND_T * 0.3 * (1 - Math.pow(dome, 0.5)), y));
  }
  pts.push(pts[0].clone());
  const geo = new THREE.LatheGeometry(pts, phone ? 96 : 160);
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function tagGeometry() {
  const w = 0.016;
  const h = 0.0085;
  const r = 0.0012;
  const s = new THREE.Shape();
  s.moveTo(-w / 2 + r, -h / 2);
  s.lineTo(w / 2 - r, -h / 2);
  s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
  s.lineTo(w / 2, h / 2 - r);
  s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
  s.lineTo(-w / 2 + r, h / 2);
  s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
  s.lineTo(-w / 2, -h / 2 + r);
  s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  const hole = new THREE.Path();
  hole.absarc(-w / 2 + 0.0022, 0, 0.0008, 0, Math.PI * 2, true);
  s.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(s, { depth: 0.00025, bevelEnabled: false, curveSegments: 12 });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

let composer = null;
let bokeh = null;

new RGBELoader().loadAsync(`${root}studio_small_09_1k.hdr`).then((hdr) => {
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(hdr).texture;
  scene.environmentIntensity = 0.55;
  pmrem.dispose();
  scene.background = new THREE.Color(0xc7cacd);

  const counter = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: 0.82,
      map: loadMap('painted_plaster_wall_diff.webp', true, [4, 4]),
      normalMap: loadMap('painted_plaster_wall_nor.webp', false, [4, 4]),
      normalScale: new THREE.Vector2(0.3, 0.3),
    }),
  );
  counter.rotation.x = -Math.PI / 2;
  counter.receiveShadow = true;
  scene.add(counter);

  const velvet = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: loadMap('velour_velvet_diff.webp', true, [0.5, 2.3]),
    normalMap: loadMap('velour_velvet_nor.webp', false, [0.5, 2.3]),
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughness: 0.92,
    metalness: 0,
    sheen: 1,
    sheenRoughness: 0.5,
    sheenColor: new THREE.Color(0x34363e),
    envMapIntensity: 0.5,
  });
  const velvetFlat = velvet.clone();
  velvetFlat.map = loadMap('velour_velvet_diff.webp', true, [5, 4]);
  velvetFlat.normalMap = loadMap('velour_velvet_nor.webp', false, [5, 4]);

  // Tray: a velvet-covered base and rim, with rolls side by side.
  const base = new THREE.Mesh(new THREE.BoxGeometry(TRAY_W + 0.02, 0.012, TRAY_D + 0.02), velvetFlat);
  base.position.y = 0.006;
  base.castShadow = true;
  base.receiveShadow = true;
  scene.add(base);
  const rimGeo = new THREE.BoxGeometry(1, 1, 1);
  [
    [TRAY_W + 0.02, 0.026, 0.01, 0, (TRAY_D + 0.01) / 2],
    [TRAY_W + 0.02, 0.026, 0.01, 0, -(TRAY_D + 0.01) / 2],
    [0.01, 0.026, TRAY_D, (TRAY_W + 0.01) / 2, 0],
    [0.01, 0.026, TRAY_D, -(TRAY_W + 0.01) / 2, 0],
  ].forEach(([w, h, d, x, z]) => {
    const rim = new THREE.Mesh(rimGeo, velvetFlat);
    rim.scale.set(w, h, d);
    rim.position.set(x, 0.013, z);
    rim.castShadow = true;
    rim.receiveShadow = true;
    scene.add(rim);
  });
  const rollGeo = new THREE.CylinderGeometry(ROLL_R, ROLL_R, TRAY_W, 48, 1);
  rollGeo.rotateZ(Math.PI / 2);
  const rolls = new THREE.InstancedMesh(rollGeo, velvet, ROLLS);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < ROLLS; i += 1) {
    dummy.position.set(0, rollY, -TRAY_D / 2 + ROLL_R + i * ROLL_R * 2);
    dummy.scale.set(1, 0.95, 1);
    dummy.updateMatrix();
    rolls.setMatrixAt(i, dummy.matrix);
  }
  rolls.instanceMatrix.needsUpdate = true;
  rolls.castShadow = true;
  rolls.receiveShadow = true;
  scene.add(rolls);

  const [gr, gg, gb] = metalF0Rgb('gold');
  const [sr, sg, sb] = metalF0Rgb('silver');
  const goldMat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(gr, gg, gb), metalness: 1, roughness: 0.22, envMapIntensity: 0.48 });
  const silverMat = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(sr, sg, sb), metalness: 1, roughness: 0.14, envMapIntensity: 0.55 });
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color().setStyle('#b08a40', THREE.SRGBColorSpace),
    metalness: 0,
    roughness: 0.6,
    clearcoat: 1,
    clearcoatRoughness: 0.06,
    map: loadMap('plywood_diff.webp', true, [0.3, 0.3]),
  });
  paintMat.map.colorSpace = THREE.SRGBColorSpace;
  paintMat.onBeforeCompile = (shader) => {
    // the grain shows faintly through the paint
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <map_fragment>',
      '#ifdef USE_MAP\n vec4 grain = texture2D( map, vMapUv );\n diffuseColor.rgb *= mix(vec3(1.0), grain.rgb / max(0.001, dot(grain.rgb, vec3(0.3333))), 0.12);\n#endif',
    );
  };
  const ringGeo = bandGeometry();
  const rings = [
    { mat: goldMat, x: -0.03, tilt: -0.06 },
    { mat: silverMat, x: 0.0, tilt: 0.04 },
    { mat: paintMat, x: 0.03, tilt: -0.03 },
  ];
  rings.forEach(({ mat, x, tilt }) => {
    const ring = new THREE.Mesh(ringGeo, mat);
    ring.position.set(x, ringY, slotZ);
    ring.rotation.set(0, tilt, 0);
    ring.castShadow = true;
    ring.receiveShadow = true;
    scene.add(ring);
  });

  // A coral price tag tied to the gold ring.
  const tag = new THREE.Mesh(tagGeometry(), new THREE.MeshPhysicalMaterial({ color: 0xe8501c, roughness: 0.75 }));
  const tagPos = new THREE.Vector3(-0.042, rollTop + 0.0002, slotZ + ROLL_R * 1.55);
  tag.position.copy(tagPos);
  tag.rotation.set(0.12, 0.5, 0);
  tag.castShadow = true;
  scene.add(tag);
  const hole = new THREE.Vector3(-0.008 + 0.0022, 0, 0).applyEuler(tag.rotation).add(tagPos);
  const thread = new THREE.CatmullRomCurve3([
    hole.clone().add(new THREE.Vector3(0, 0.0004, 0)),
    new THREE.Vector3(-0.036, rollTop + 0.0016, slotZ + ROLL_R * 0.9),
    new THREE.Vector3(-0.032, ringY - RING_R - BAND_T + 0.006, slotZ + BAND_W * 0.2),
    new THREE.Vector3(-0.0305, ringY - RING_R + 0.0005, slotZ),
  ]);
  const threadMesh = new THREE.Mesh(
    new THREE.TubeGeometry(thread, 48, 0.00018, 6, false),
    new THREE.MeshStandardMaterial({ color: 0xf4f2ee, roughness: 0.8 }),
  );
  scene.add(threadMesh);

  // The lamp is off to the upper right. Its light sweeps from blue to red.
  lamp = new THREE.SpotLight(0xffffff, shot ? 2.2 : 1.8, 1.2, 0.09, 0.85, 1.6);
  lamp.position.set(0.22, 0.32, 0.2);
  lamp.target.position.copy(subject);
  lamp.castShadow = true;
  lamp.shadow.mapSize.set(1024, 1024);
  lamp.shadow.bias = -0.0002;
  lamp.shadow.radius = 5;
  lamp.shadow.camera.near = 0.1;
  lamp.shadow.camera.far = 1;
  scene.add(lamp, lamp.target);
  scene.add(new THREE.HemisphereLight(0xeef0f3, 0xb5b8bc, 0.25));

  if (!phone || shot) {
    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bokeh = new BokehPass(scene, camera, { focus: 0.2, aperture: 0.012, maxblur: 0.006 });
    composer.addPass(bokeh);
    composer.addPass(new OutputPass());
    const size = () => {
      const w = shot === 'og' ? 1200 : window.innerWidth;
      const h = shot === 'og' ? 630 : window.innerHeight;
      composer.setPixelRatio(renderer.getPixelRatio());
      composer.setSize(w, h);
    };
    size();
    window.addEventListener('resize', size);
    stage.setRender(() => composer.render());
  }
  frameCamera();
  paint();
  stage.markReady({ lesson: 9 });
}).catch((error) => {
  console.error(String(error && error.stack ? error.stack : error));
  const status = $('status');
  if (status) {
    status.hidden = false;
    status.textContent = 'The tray could not load. Reload the page.';
  }
});

camera.near = 0.005;
camera.far = 20;
camera.updateProjectionMatrix();
camera.position.set(0.05, 0.12, 0.18);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.copy(subject);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.46;
controls.minDistance = 0.05;
controls.maxDistance = 0.6;
controls.update();
window.addEventListener('resize', frameCamera);
stage.setLoop(() => {
  controls.update();
  if (bokeh) bokeh.uniforms.focus.value = camera.position.distanceTo(subject) * 0.985;
});
paint();
