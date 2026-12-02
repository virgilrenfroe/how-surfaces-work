/**
 * “Use it” scenes for the lessons that did not have one yet.
 * Each scene is added to the page’s existing renderer. Numbers shown to
 * students come from assets/optics-core.mjs. Teaching sliders are labeled as such.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import {
  f0FromIndex,
  schlick,
  fresnelUnpolarized,
  daimonWaterN,
  peterDiamondN,
  NBK7,
  minimumRetroreflection,
  signReturn,
  mirrorReturn,
  whiteOnRedContrast,
  whiteOnRedPasses,
  MUTCD_WHITE_ON_RED,
  alphaFromRoughness,
  ggxDNormal,
  irradianceFactor,
  whiteFurnaceOutgoing,
  whiteFurnaceIllegal,
  interfaceSplit,
  conductorSplit,
  metalAt,
  metalRows,
  metalReflectanceRGB,
  lightsOffRadiance,
  shineOnlyCheat,
  beerLambertTransmittance,
  EXAMPLE_TINTED_GLASS,
  NBK7_EXTINCTION,
  arithmeticalMeanDeviation,
  rootMeanSquareDeviation,
  subtractMeanLine,
  bennettPorteusSmallTIS,
} from './optics-core.mjs';

function studio(scene, envMap, { floor = 0x1a1714, floorY = -0.78, key = 0xfff1e4, intensity = 3.4 } = {}) {
  if (envMap) {
    scene.environment = envMap;
    scene.userData.useRoom = true;
  }
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(3.1, 64),
    new THREE.MeshStandardMaterial({ color: floor, roughness: 0.92, metalness: 0.04, envMapIntensity: 0.4 }),
  );
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = floorY;
  scene.add(disc);
  const lamp = new THREE.DirectionalLight(key, intensity);
  lamp.position.set(2.3, 3.3, 1.7);
  scene.add(lamp);
  const hemi = new THREE.HemisphereLight(0xfff6ee, 0x221810, 0.42);
  scene.add(hemi);
  const rim = new THREE.DirectionalLight(0xb7d4ff, 0.7);
  rim.position.set(-2.4, 1.5, -1.2);
  scene.add(rim);
  return { lamp, rim, hemi, floor: disc };
}

function useButtons(selector) {
  return [...document.querySelectorAll(`#use-it ${selector}`)];
}

function lockView(scene, position, target) {
  const camera = scene.userData.camera;
  const controls = scene.userData.controls;
  camera.position.set(position[0], position[1], position[2]);
  controls.target.set(target[0], target[1], target[2]);
  controls.enabled = false;
  controls.update();
  camera.lookAt(target[0], target[1], target[2]);
}

function press(buttons, attr, value) {
  buttons.forEach((button) => {
    button.setAttribute('aria-pressed', String(button.dataset[attr] === value));
  });
}

function tube(points, radius) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
  return new THREE.TubeGeometry(curve, 48, radius, 12, false);
}

function kettleGroup() {
  const body = new THREE.LatheGeometry([
    [0.012, 0],
    [0.36, 0.03],
    [0.5, 0.2],
    [0.54, 0.5],
    [0.48, 0.82],
    [0.3, 1.0],
    [0.18, 1.08],
    [0.2, 1.14],
    [0.1, 1.2],
  ].map(([x, y]) => new THREE.Vector2(x, y)), 72);
  const handle = tube([
    [-0.4, 0.78, 0],
    [-0.72, 0.66, 0],
    [-0.8, 0.4, 0],
    [-0.58, 0.16, 0],
    [-0.38, 0.2, 0],
  ], 0.042);
  const spout = tube([
    [0.46, 0.72, 0],
    [0.72, 0.8, 0],
    [0.9, 0.68, 0],
  ], 0.048);
  const lid = new THREE.SphereGeometry(0.16, 32, 20);
  const knob = new THREE.SphereGeometry(0.04, 16, 12);
  const group = new THREE.Group();
  const meshes = [body, handle, spout, lid, knob].map((geo, index) => {
    const mesh = new THREE.Mesh(geo);
    if (index === 3) {
      mesh.scale.set(1, 0.42, 1);
      mesh.position.y = 1.18;
    }
    if (index === 4) mesh.position.y = 1.28;
    group.add(mesh);
    return mesh;
  });
  group.position.y = -0.72;
  return { group, meshes };
}

const FINISH = {
  chrome: { color: 0xd5dbe3, metalness: 1, roughness: 0.05, matcap: 'chrome' },
  satin: { color: 0xc8c2b4, metalness: 1, roughness: 0.42, matcap: 'satin' },
  clay: { color: 0xc47a52, metalness: 0, roughness: 0.92, matcap: 'clay' },
  paint: { color: 0x8e1c22, metalness: 0, roughness: 0.34, matcap: 'satin' },
};

export function mountMaterialsUse(scene, { envMap, matcaps, getReduced }) {
  const { lamp } = studio(scene, envMap, { intensity: 4.2 });
  const marker = new THREE.Mesh(
    new THREE.SphereGeometry(0.07, 16, 12),
    new THREE.MeshBasicMaterial({ color: 0xffe1b8 }),
  );
  scene.add(marker);
  const { group, meshes } = kettleGroup();
  scene.add(group);
  const physical = new THREE.MeshPhysicalMaterial({
    color: FINISH.chrome.color,
    metalness: 1,
    roughness: 0.05,
    clearcoat: 0,
    clearcoatRoughness: 0.06,
    envMapIntensity: 1.25,
  });
  const baked = new THREE.MeshMatcapMaterial({ matcap: matcaps.chrome, color: FINISH.chrome.color });
  scene.userData.controls.target.set(0, 0.12, 0);
  scene.userData.camera.position.set(1.55, 0.72, 2.7);

  const state = { finish: 'chrome', preview: 'track' };
  const finishButtons = useButtons('[data-finish]');
  const previewButtons = useButtons('[data-preview]');

  function paint() {
    const finish = FINISH[state.finish];
    const coat = state.preview === 'coat' ? 1 : 0;
    physical.color.set(finish.color);
    physical.metalness = finish.metalness;
    physical.roughness = finish.roughness;
    physical.clearcoat = coat;
    physical.envMapIntensity = finish.metalness > 0.5 ? 1.25 : 0.45;
    baked.matcap = matcaps[finish.matcap];
    baked.color.set(state.finish === 'paint' ? FINISH.paint.color : finish.color);
    const shown = state.preview === 'matcap' ? baked : physical;
    meshes.forEach((mesh) => { mesh.material = shown; });
    const finishName = { chrome: 'Chrome', satin: 'Satin', clay: 'Clay', paint: 'Car paint' }[state.finish];
    const previewName = { matcap: 'MatCap', track: 'Tracks the lamp', coat: 'Coat on' }[state.preview];
    document.getElementById('use-finish').textContent = finishName;
    document.getElementById('use-preview').textContent = previewName;
    document.getElementById('use-source').textContent = state.preview === 'matcap'
      ? 'MatCap keeps the stored highlight. Moving the lamp does not move it. This page does not pin a shop roughness for these finishes.'
      : state.preview === 'coat'
        ? 'The coat is a teaching layer on the finish that tracks the lamp. It is not a measured paint coupon. It shows most clearly on the car paint.'
        : 'This preview follows the moving lamp. Roughness, metalness, and a coat are the decisions. This page does not pin a shop roughness for these finishes.';
    press(finishButtons, 'finish', state.finish);
    press(previewButtons, 'preview', state.preview);
  }

  scene.userData.update = (t) => {
    const angle = getReduced() ? 0.7 : t * 0.65;
    lamp.position.set(Math.cos(angle) * 2.5, 2.35, Math.sin(angle) * 1.7);
    marker.position.copy(lamp.position).multiplyScalar(0.72);
  };
  finishButtons.forEach((button) => button.addEventListener('click', () => {
    state.finish = button.dataset.finish;
    paint();
  }));
  previewButtons.forEach((button) => button.addEventListener('click', () => {
    state.preview = button.dataset.preview;
    paint();
  }));
  paint();
}

function cushionGeometry() {
  const geo = new THREE.SphereGeometry(0.78, 64, 40);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 1) {
    v.fromBufferAttribute(pos, i);
    const n = v.clone().normalize();
    v.y *= 0.42;
    v.x *= 1.2;
    v.z *= 1.05;
    v.y -= Math.max(0, n.y) ** 2 * 0.12;
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

function clothGeometry() {
  const geo = new THREE.PlaneGeometry(1.7, 1.15, 48, 28);
  const pos = geo.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 1) {
    v.fromBufferAttribute(pos, i);
    const fold = Math.sin(v.x * 4.2) * 0.045 + Math.sin(v.y * 2.4 + v.x) * 0.03;
    v.z += fold * (0.35 + 0.65 * Math.abs(v.y));
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  pos.needsUpdate = true;
  geo.computeVertexNormals();
  return geo;
}

export function mountSheenUse(scene, { envMap, getReduced }) {
  studio(scene, envMap, { floor: 0x1c1618, intensity: 2.2 });
  const graze = new THREE.DirectionalLight(0xfff4ea, 3.6);
  graze.position.set(2.8, 0.35, 0.4);
  scene.add(graze);
  const cool = new THREE.DirectionalLight(0x88e7ff, 1.4);
  cool.position.set(-1.6, 1.2, 2);
  scene.add(cool);
  const warm = new THREE.DirectionalLight(0xff88cc, 1.1);
  warm.position.set(0.4, 0.6, -2.2);
  scene.add(warm);

  const velvetMat = new THREE.MeshPhysicalMaterial({
    color: 0x4a1238,
    roughness: 0.82,
    metalness: 0,
    sheen: 1,
    sheenRoughness: 0.42,
    sheenColor: new THREE.Color(0xffc4e4),
    envMapIntensity: 0.35,
  });
  const satinMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6d7c4,
    roughness: 0.16,
    metalness: 0,
    sheen: 0.08,
    sheenRoughness: 0.2,
    sheenColor: new THREE.Color(0xfff6ea),
    envMapIntensity: 0.85,
  });
  const filmMat = new THREE.MeshPhysicalMaterial({
    color: 0xd5dee8,
    roughness: 0.06,
    metalness: 0.05,
    iridescence: 1,
    iridescenceIOR: 1.4,
    iridescenceThicknessRange: [120, 560],
    transmission: 0.72,
    thickness: 0.25,
    ior: 1.33,
    envMapIntensity: 1.4,
  });
  const velvet = new THREE.Mesh(cushionGeometry(), velvetMat);
  velvet.position.y = -0.28;
  const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.055, 18, 12), velvetMat);
  tuft.position.set(0, 0.3, 0);
  const seam = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.02, 8, 36), velvetMat);
  seam.rotation.x = Math.PI / 2;
  seam.position.y = -0.02;
  velvet.add(tuft, seam);
  const satin = new THREE.Mesh(clothGeometry(), satinMat);
  satin.rotation.x = -Math.PI / 2.5;
  satin.position.y = -0.15;
  const film = new THREE.Mesh(new THREE.SphereGeometry(0.62, 64, 48), filmMat);
  film.position.y = 0.05;
  scene.add(velvet, satin, film);
  lockView(scene, [0.2, 0.35, 2.7], [0, -0.05, 0]);

  const state = { kind: 'velvet', tilt: 52 };
  const buttons = useButtons('[data-cloth]');
  const tiltEl = document.getElementById('use-tilt');

  function shown() {
    if (state.kind === 'satin') return 'A hard highlight, like satin, not a fiber glow.';
    if (state.kind === 'film') return state.tilt > 36 ? 'Color shifts as the film turns.' : 'Face-on, the film color holds.';
    return state.tilt > 36 ? 'Soft rim' : 'Little fiber glow';
  }

  function paint() {
    state.tilt = Number(tiltEl.value);
    velvet.visible = state.kind === 'velvet';
    satin.visible = state.kind === 'satin';
    film.visible = state.kind === 'film';
    const tilt = (state.tilt * Math.PI) / 180;
    velvet.rotation.z = tilt * 0.15;
    velvet.rotation.x = -tilt;
    satin.rotation.z = tilt;
    film.rotation.x = -tilt;
    const name = { velvet: 'Velvet', satin: 'Satin', film: 'Thin film' }[state.kind];
    document.getElementById('use-cloth').textContent = name;
    document.getElementById('use-read').textContent = shown();
    document.getElementById('use-tilt-out').textContent = `${state.tilt}°`;
    document.getElementById('use-source').textContent = 'Sheen amount and the film thickness are teaching controls on this page, not measured fabric or pigment. The camera stays put. Only the surface turns.';
    press(buttons, 'cloth', state.kind);
  }

  scene.userData.update = (t) => {
    if (getReduced()) return;
    graze.position.x = 2.6 + Math.sin(t * 0.35) * 0.25;
  };
  buttons.forEach((button) => button.addEventListener('click', () => {
    state.kind = button.dataset.cloth;
    paint();
  }));
  tiltEl.addEventListener('input', paint);
  tiltEl.addEventListener('change', paint);
  paint();
}

function formatFace(id, f0) {
  if (id === 'glass') return '0.040000';
  if (id === 'water' || id === 'crown') return f0.toFixed(5);
  return f0.toFixed(4);
}

export function mountIndexUse(scene, { envMap }) {
  studio(scene, envMap, { floor: 0x161412, intensity: 3.2 });
  const stand = new THREE.Mesh(
    new THREE.CylinderGeometry(0.28, 0.34, 0.08, 32),
    new THREE.MeshStandardMaterial({ color: 0x2a241e, roughness: 0.72, metalness: 0.08 }),
  );
  stand.position.y = -0.7;
  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(0.62, 80, 56),
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0,
      roughness: 0.015,
      transmission: 1,
      thickness: 1.2,
      ior: 1.5,
      envMapIntensity: 1.3,
    }),
  );
  sphere.position.y = -0.02;
  const backdrop = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 1.7),
    new THREE.MeshStandardMaterial({ color: 0x5b7088, roughness: 0.78, metalness: 0 }),
  );
  backdrop.position.set(0, 0.05, -0.95);
  scene.add(stand, sphere, backdrop);

  const nWater = daimonWaterN();
  const nDiamond = peterDiamondN();
  const presets = {
    water: { n: nWater, label: 'Water' },
    glass: { n: 1.5, label: 'Glass' },
    crown: { n: NBK7.nExact, label: 'Crown glass' },
    diamond: { n: nDiamond, label: 'Diamond' },
  };
  const state = { id: 'glass', angle: 8 };
  const buttons = useButtons('[data-index]');
  const angleEl = document.getElementById('use-angle');

  function paint() {
    state.angle = Number(angleEl.value);
    const preset = presets[state.id];
    const f0 = f0FromIndex(preset.n);
    const cos = Math.cos((state.angle * Math.PI) / 180);
    const fresnel = fresnelUnpolarized(1, preset.n, cos);
    const fit = schlick(f0, cos);
    sphere.material.ior = preset.n;
    const rad = (state.angle * Math.PI) / 180;
    lockView(scene, [Math.sin(rad) * 2.55, 0.15 + rad * 0.15, Math.cos(rad) * 2.55], [0, -0.02, 0]);
    document.getElementById('use-f0').textContent = formatFace(state.id, f0);
    document.getElementById('use-angle-read').textContent = `${fresnel.toFixed(4)} · ${fit.toFixed(4)}`;
    document.getElementById('use-angle-out').textContent = `${state.angle}°`;
    document.getElementById('use-source').textContent = state.id === 'glass'
      ? 'Classroom glass, n = 1.5, gives F0 = 0.040000. The second number is the exact curve and the simple fit on this page. Both are exact at 0° and at 90°.'
      : state.id === 'diamond'
        ? 'Diamond uses the evaluation already on this page, at 587.6 nm. It is not the separate teaching index.'
        : 'Face reflectance uses the index already on this page. The second number is the exact curve, then the simple fit, at this angle from the normal.';
    press(buttons, 'index', state.id);
  }

  buttons.forEach((button) => button.addEventListener('click', () => {
    state.id = button.dataset.index;
    paint();
  }));
  angleEl.addEventListener('input', paint);
  angleEl.addEventListener('change', paint);
  paint();
}

function signTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#f3f0e7';
  ctx.fillRect(0, 0, 512, 512);
  ctx.fillStyle = '#141414';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 78px sans-serif';
  ctx.fillText('SPEED', 256, 200);
  ctx.font = '700 132px sans-serif';
  ctx.fillText('LIMIT', 256, 320);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function mountSignUse(scene, { envMap }) {
  studio(scene, envMap, { floor: 0x12110f, floorY: -0.95, intensity: 0.35, key: 0x223044 });
  const faceMap = signTexture();
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(0.86, 0.86),
    new THREE.MeshStandardMaterial({
      map: faceMap,
      emissiveMap: faceMap,
      emissive: 0xffffff,
      roughness: 0.84,
      metalness: 0,
      envMapIntensity: 0.15,
    }),
  );
  face.position.set(0.48, 0.22, 0.02);
  const border = new THREE.Mesh(
    new THREE.PlaneGeometry(1.05, 1.05),
    new THREE.MeshStandardMaterial({ color: 0x7a0c18, roughness: 0.84, metalness: 0, emissive: 0x4a0810, emissiveIntensity: 0.15 }),
  );
  border.position.set(0.48, 0.22, 0);
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x8d9298, metalness: 0.85, roughness: 0.35 });
  const frame = new THREE.Group();
  const rails = [
    [0.48, 0.67, 0.02, Math.PI / 2, 0.92],
    [0.48, -0.23, 0.02, Math.PI / 2, 0.92],
    [0.03, 0.22, 0.02, 0, 0.92],
    [0.93, 0.22, 0.02, 0, 0.92],
  ];
  for (const [x, y, z, rot, length] of rails) {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, length, 12), frameMat);
    rail.position.set(x, y, z);
    rail.rotation.z = rot;
    frame.add(rail);
  }
  const post = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.05, 1.15, 16),
    new THREE.MeshStandardMaterial({ color: 0x6e737a, metalness: 0.7, roughness: 0.4 }),
  );
  post.position.set(0.48, -0.55, -0.02);
  const mirror = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 48),
    new THREE.MeshPhysicalMaterial({
      color: 0xe8eef6,
      metalness: 1,
      roughness: 0.03,
      envMapIntensity: 0.22,
    }),
  );
  mirror.position.set(-0.62, 0.22, 0);
  const mirrorPost = post.clone();
  mirrorPost.position.set(-0.62, -0.55, -0.02);
  mirrorPost.material = post.material;
  scene.add(border, face, frame, post, mirror, mirrorPost);

  const spot = new THREE.SpotLight(0xfff4e4, 30, 8, 0.45, 0.35, 1);
  const spotTarget = new THREE.Object3D();
  scene.add(spot, spotTarget);
  spot.target = spotTarget;
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.05, 12, 8),
    new THREE.MeshBasicMaterial({ color: 0xffe2b8 }),
  );
  scene.add(bulb);

  const state = { pose: 'meter', type: 'XI' };
  const poseButtons = useButtons('[data-pose]');
  const typeButtons = useButtons('[data-sheet]');

  function paint() {
    const meter = state.pose === 'meter';
    const ra = minimumRetroreflection(state.type, 'white', 0.2, -4);
    face.material.emissiveIntensity = 0.35 + signReturn(ra) * 0.85;
    border.material.emissiveIntensity = 0.2 + signReturn(ra) * 0.45;
    const eye = meter ? [0.95, 0.55, 2.85] : [0.05, 0.32, 3.35];
    const lamp = meter ? [1.15, 0.7, 2.65] : [0.12, 0.4, 3.15];
    const aim = meter ? [0.48, 0.22, 0] : [-0.62, 0.22, 0];
    lockView(scene, eye, [0, 0.15, 0]);
    spot.position.set(lamp[0], lamp[1], lamp[2]);
    spotTarget.position.set(aim[0], aim[1], aim[2]);
    bulb.position.set(lamp[0], lamp[1], lamp[2]);
    const picture = mirrorReturn(meter ? -4 : 0, meter ? 0.2 : 0);
    const contrast = whiteOnRedContrast(MUTCD_WHITE_ON_RED.whiteMin, MUTCD_WHITE_ON_RED.redMin);
    document.getElementById('use-ra').textContent = `${ra} cd/lx/m²`;
    document.getElementById('use-service').textContent = `${MUTCD_WHITE_ON_RED.whiteMin} and ${MUTCD_WHITE_ON_RED.redMin}`;
    document.getElementById('use-source').textContent = meter
      ? `Type ${state.type} white minimum at 0.2° / −4° is ${ra} cd/lx/m². The picture steps the eye and the lamp off the mirror ray so the miss is easy to see. That wider step is not a new table cell. In service, white-on-red floors are ${MUTCD_WHITE_ON_RED.whiteMin} and ${MUTCD_WHITE_ON_RED.redMin}, contrast ${contrast.toFixed(0)}:1, which ${whiteOnRedPasses(MUTCD_WHITE_ON_RED.whiteMin, MUTCD_WHITE_ON_RED.redMin) ? 'meets' : 'misses'} the ${MUTCD_WHITE_ON_RED.contrastMin}:1 rule. Black-on-white white floor is ${MUTCD_WHITE_ON_RED.blackOnWhiteMin}. The mirror picture is ${picture < 0.05 ? 'off the bounce' : 'on the bounce'}.`
      : `Head-on is not a specification angle. The number is still the 0.2° / −4° white minimum, ${ra} cd/lx/m², so the two poses can be compared. The mirror picture is on the bounce. In-service floors stay ${MUTCD_WHITE_ON_RED.whiteMin} and ${MUTCD_WHITE_ON_RED.redMin}.`;
    press(poseButtons, 'pose', state.pose);
    press(typeButtons, 'sheet', state.type);
  }

  poseButtons.forEach((button) => button.addEventListener('click', () => {
    state.pose = button.dataset.pose;
    paint();
  }));
  typeButtons.forEach((button) => button.addEventListener('click', () => {
    state.type = button.dataset.sheet;
    paint();
  }));
  paint();
}

function faucet() {
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0x8d98a4,
    metalness: 1,
    roughness: 0.5,
    envMapIntensity: 1.35,
    clearcoat: 0.2,
    clearcoatRoughness: 0.25,
  });
  const group = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.08, 36), mat);
  base.position.y = 0.04;
  const riser = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.58, 28), mat);
  riser.position.y = 0.36;
  const spout = new THREE.Mesh(tube([
    [0.02, 0.64, 0],
    [0.28, 0.7, 0],
    [0.46, 0.62, 0],
    [0.5, 0.42, 0],
  ], 0.05), mat);
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.028, 14, 28), mat);
  handle.rotation.x = Math.PI / 2;
  handle.position.y = 0.72;
  group.add(base, riser, spout, handle);
  group.userData.mat = mat;
  return group;
}

export function mountSpreadUse(scene, { envMap }) {
  const { lamp } = studio(scene, envMap, { floor: 0x181512, intensity: 1.1 });
  lamp.intensity = 0.4;
  const spot = new THREE.SpotLight(0xfff6ea, 10, 7, 0.55, 0.35, 1);
  spot.position.set(0.2, 2.4, 1.6);
  const aim = new THREE.Object3D();
  aim.position.set(0, 0.4, 0);
  scene.add(spot, aim);
  spot.target = aim;
  const left = faucet();
  const right = faucet();
  left.position.x = -0.62;
  right.position.x = 0.62;
  scene.add(left, right);
  lockView(scene, [0.15, 0.85, 2.45], [0, 0.38, 0]);

  const roughEl = document.getElementById('use-rough');

  function paint() {
    const rough = Number(roughEl.value);
    const withRemap = alphaFromRoughness(rough);
    const without = rough;
    left.userData.mat.roughness = rough;
    right.userData.mat.roughness = Math.sqrt(Math.max(without, 1e-4));
    document.getElementById('use-on').textContent = `${withRemap.toFixed(3)} · D ${ggxDNormal(withRemap).toFixed(4)}`;
    document.getElementById('use-off').textContent = `${without.toFixed(3)} · D ${ggxDNormal(without).toFixed(4)}`;
    document.getElementById('use-rough-out').textContent = rough.toFixed(2);
    document.getElementById('use-source').textContent = 'Left fitting uses the remap, so the distribution sees α = roughness². Right fitting uses the slider as α. D at the normal is 1 / (π α²). These are the model identities on this page, not a measured faucet and not a machinist’s Ra.';
  }

  roughEl.addEventListener('input', paint);
  roughEl.addEventListener('change', paint);
  paint();
}

function cardMesh(material) {
  const shape = new THREE.Shape();
  const w = 0.86;
  const h = 1.15;
  const r = 0.06;
  const x = -w / 2;
  const y = -h / 2;
  shape.moveTo(x + r, y);
  shape.lineTo(x + w - r, y);
  shape.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  shape.lineTo(x + w, y + h - r);
  shape.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  shape.lineTo(x + r, y + h);
  shape.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  shape.lineTo(x, y + r);
  shape.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.035,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -0.02);
  return new THREE.Mesh(geo, material);
}

export function mountMatteUse(scene, { envMap }) {
  studio(scene, envMap, { floor: 0x1c1814, intensity: 0.2 });
  const matteMat = new THREE.MeshStandardMaterial({ color: 0xe4ddd2, roughness: 1, metalness: 0, envMapIntensity: 0.08 });
  const shinyMat = new THREE.MeshPhysicalMaterial({ color: 0xd5dbe4, roughness: 0.06, metalness: 1, envMapIntensity: 1.2 });
  const matte = cardMesh(matteMat);
  const shiny = cardMesh(shinyMat);
  matte.position.set(-0.58, 0.15, 0);
  shiny.position.set(0.58, 0.15, 0);
  scene.add(matte, shiny);
  const key = new THREE.DirectionalLight(0xfff4e6, 4.5);
  scene.add(key);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffe6c4 }));
  scene.add(bulb);

  const state = { lamp: 60, view: 28 };
  const lampButtons = useButtons('[data-lamp]');
  const viewEl = document.getElementById('use-view');

  function paint() {
    state.view = Number(viewEl.value);
    const factor = irradianceFactor(state.lamp);
    const rad = (state.lamp * Math.PI) / 180;
    key.position.set(Math.sin(rad) * 2.4, Math.cos(rad) * 2.4, 1.3);
    key.intensity = 4.8 * Math.max(factor, 0.02);
    bulb.position.copy(key.position);
    const walk = (state.view * Math.PI) / 180;
    lockView(
      scene,
      [Math.sin(walk) * 2.7, 0.35, Math.cos(walk) * 2.7],
      [0, 0.15, 0],
    );
    document.getElementById('use-irr').textContent = factor.toFixed(2);
    document.getElementById('use-rad').textContent = factor.toFixed(2);
    document.getElementById('use-view-out').textContent = `${state.view}°`;
    document.getElementById('use-source').textContent = state.lamp >= 90
      ? 'At the horizon the irradiance factor is 0. The matte ratio uses that same cosine. Walking does not add another factor.'
      : `E/E₀ = cos ${state.lamp}°. The matte radiance ratio equals that cosine and does not use the view angle. The shiny card’s flash is only a contrast in the picture.`;
    press(lampButtons, 'lamp', String(state.lamp));
  }

  lampButtons.forEach((button) => button.addEventListener('click', () => {
    state.lamp = Number(button.dataset.lamp);
    paint();
  }));
  viewEl.addEventListener('input', paint);
  viewEl.addEventListener('change', paint);
  paint();
}

export function mountBudgetUse(scene, { envMap }) {
  scene.background = new THREE.Color(0xf4f1ea);
  if (envMap) {
    scene.environment = envMap;
    scene.userData.useRoom = true;
  }
  scene.add(new THREE.HemisphereLight(0xffffff, 0xe7e2d8, 0.28));
  const key = new THREE.DirectionalLight(0xffffff, 0.7);
  key.position.set(1.6, 2.4, 2.2);
  scene.add(key);
  const sphere = new THREE.Mesh(
    new THREE.SphereGeometry(0.62, 64, 48),
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0,
      roughness: 0.12,
      clearcoat: 0,
      envMapIntensity: 0.85,
    }),
  );
  scene.add(sphere);
  scene.userData.controls.target.set(0, 0, 0);
  scene.userData.camera.position.set(1.2, 0.45, 2.4);

  const glass = interfaceSplit(1, 1.5, 1);
  const gold = conductorSplit(metalAt('gold', 0.5486).f0);
  const state = { share: 0.7, legal: true };
  const shareEl = document.getElementById('use-share');
  const ruleButtons = useButtons('[data-rule]');

  function paint() {
    state.share = Number(shareEl.value);
    const outgoing = whiteFurnaceOutgoing({
      rho: 1,
      specular: state.share,
      furnace: 1,
      conserve: state.legal,
    });
    const diffuse = state.legal ? 1 - state.share : 1;
    sphere.material.color.setRGB(diffuse, diffuse, diffuse, THREE.LinearSRGBColorSpace);
    sphere.material.metalness = 0;
    sphere.material.roughness = 0.42;
    sphere.material.clearcoat = state.share;
    sphere.material.clearcoatRoughness = 0.04;
    sphere.material.envMapIntensity = 0.12;
    const excess = state.legal ? 0 : Math.max(0, outgoing - 1);
    sphere.material.emissive.setRGB(excess, excess * 0.96, excess * 0.9, THREE.LinearSRGBColorSpace);
    document.getElementById('use-furnace').textContent = outgoing.toFixed(2);
    document.getElementById('use-glass').textContent = `${glass.R.toFixed(2)} + ${glass.T.toFixed(2)}`;
    document.getElementById('use-share-out').textContent = state.share.toFixed(2);
    const flag = document.getElementById('use-flag');
    const illegal = whiteFurnaceIllegal(1, state.share) && !state.legal;
    flag.classList.toggle('bad', illegal);
    flag.textContent = illegal ? 'This path outshines the room' : 'Legal path stays within the room';
    document.getElementById('use-source').textContent = `Clear glass at n = 1.5, straight on, splits ${glass.R.toFixed(2)} reflected and ${glass.T.toFixed(2)} transmitted. Opaque gold at the middle row on the gold lesson absorbs ${gold.A.toFixed(3)}, which is 1 minus that reflectance. The broken path stacks a mirror on a full white body on purpose.`;
    press(ruleButtons, 'rule', state.legal ? 'on' : 'off');
  }

  shareEl.addEventListener('input', paint);
  shareEl.addEventListener('change', paint);
  ruleButtons.forEach((button) => button.addEventListener('click', () => {
    state.legal = button.dataset.rule === 'on';
    paint();
  }));
  paint();
}

function ring() {
  return new THREE.Mesh(
    new THREE.TorusGeometry(0.46, 0.11, 28, 72),
    new THREE.MeshPhysicalMaterial({ metalness: 1, roughness: 0.14, envMapIntensity: 1.2 }),
  );
}

export function mountGoldUse(scene, { envMap }) {
  studio(scene, envMap, { floor: 0x1a1614, intensity: 3.6 });
  const metal = ring();
  const painted = ring();
  metal.position.set(-0.72, -0.2, 0);
  painted.position.set(0.72, -0.2, 0);
  metal.rotation.x = Math.PI / 2;
  painted.rotation.x = Math.PI / 2;
  metal.scale.setScalar(0.82);
  painted.scale.setScalar(0.82);
  painted.material.metalness = 0;
  painted.material.roughness = 0.42;
  painted.material.clearcoat = 1;
  painted.material.clearcoatRoughness = 0.04;
  painted.material.color.setRGB(0.62, 0.38, 0.08, THREE.LinearSRGBColorSpace);
  painted.material.envMapIntensity = 1;
  scene.add(metal, painted);
  scene.userData.controls.target.set(0, -0.15, 0);
  scene.userData.camera.position.set(0.15, 1.45, 2.35);

  const state = { id: 'gold', row: 12 };
  const buttons = useButtons('[data-use-metal]');
  const waveEl = document.getElementById('use-wave');

  function paint() {
    const rows = metalRows(state.id);
    state.row = Math.min(rows.length - 1, Math.max(0, Number(waveEl.value)));
    const row = rows[state.row];
    const rgb = metalReflectanceRGB(state.id);
    const red = metalAt(state.id, 0.6168);
    const gain = Math.min(1.15, row.f0 / red.f0);
    metal.material.color.setRGB(rgb.r * gain, rgb.g * gain, rgb.b * gain, THREE.LinearSRGBColorSpace);
    metal.material.metalness = 1;
    metal.material.roughness = 0.12;
    waveEl.max = String(rows.length - 1);
    document.getElementById('use-band').textContent = `${row.wavelengthNm.toFixed(1)} nm`;
    document.getElementById('use-f0').textContent = row.f0.toFixed(4);
    document.getElementById('use-wave-out').textContent = `${row.wavelengthNm.toFixed(1)} nm`;
    const paintF0 = f0FromIndex(1.5);
    document.getElementById('use-source').textContent = `F0 ${row.f0.toFixed(4)} is this row of the metal table on this page. The painted band keeps a clear-material mirror, F0 = ${paintF0.toFixed(2)}, so its highlight stays lamp-colored. Aluminum is a different table and is not shown here.`;
    press(buttons, 'useMetal', state.id);
  }

  buttons.forEach((button) => button.addEventListener('click', () => {
    state.id = button.dataset.useMetal;
    paint();
  }));
  waveEl.addEventListener('input', paint);
  waveEl.addEventListener('change', paint);
  paint();
}

const EMITTED = 0.8;

function exitTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#063018';
  ctx.fillRect(0, 0, 512, 256);
  ctx.strokeStyle = '#d7ffe8';
  ctx.lineWidth = 10;
  ctx.strokeRect(16, 16, 480, 224);
  ctx.fillStyle = '#e9fff3';
  ctx.font = '700 120px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('EXIT', 256, 136);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function mountGlowUse(scene, { envMap, getReduced }) {
  const room = studio(scene, envMap, { floor: 0x141210, intensity: 2.4 });
  const plate = new THREE.Mesh(
    new RoundedBoxGeometry(1.15, 0.72, 0.05, 3, 0.03),
    new THREE.MeshPhysicalMaterial({
      color: 0xe4e8ee,
      metalness: 1,
      roughness: 0.16,
      envMapIntensity: 1.1,
    }),
  );
  plate.position.set(-0.72, 0.15, 0);
  const exitMap = exitTexture();
  const panel = new THREE.Mesh(
    new RoundedBoxGeometry(1.15, 0.62, 0.06, 3, 0.03),
    new THREE.MeshStandardMaterial({
      color: 0x02140c,
      map: exitMap,
      emissiveMap: exitMap,
      emissive: 0xffffff,
      emissiveIntensity: 1.15,
      roughness: 0.55,
      metalness: 0,
      envMapIntensity: 0.05,
    }),
  );
  panel.position.set(0.72, 0.12, 0);
  scene.add(plate, panel);
  const key = new THREE.SpotLight(0xfff6ee, 24, 7, 0.5, 0.3, 1);
  const aim = new THREE.Object3D();
  aim.position.set(-0.72, 0.15, 0);
  scene.add(key, aim);
  key.target = aim;
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffe6c8 }));
  scene.add(bulb);
  lockView(scene, [0.2, 0.45, 2.7], [0, 0.12, 0]);

  const state = { lights: 0.7, cheat: false };
  const lightsEl = document.getElementById('use-lights');
  const cheatBtn = document.getElementById('use-cheat');

  function paint() {
    state.lights = Number(lightsEl.value);
    key.intensity = 26 * state.lights;
    room.lamp.intensity = 2.4 * state.lights;
    room.rim.intensity = 0.7 * state.lights;
    room.hemi.intensity = 0.42 * state.lights;
    plate.material.envMapIntensity = state.lights;
    const plateEmitted = state.cheat ? EMITTED : 0;
    plate.material.emissive.setRGB(
      plateEmitted,
      plateEmitted * 0.95,
      plateEmitted * 0.8,
      THREE.LinearSRGBColorSpace,
    );
    panel.material.emissiveIntensity = state.lights < 0.02 ? 1.35 : 1.05;
    document.getElementById('use-plate').textContent = lightsOffRadiance(plateEmitted).toFixed(2);
    document.getElementById('use-panel').textContent = lightsOffRadiance(EMITTED).toFixed(2);
    document.getElementById('use-lights-out').textContent = state.lights.toFixed(2);
    const flag = document.getElementById('use-flag');
    const failed = shineOnlyCheat(plateEmitted, state.cheat);
    flag.classList.toggle('bad', failed);
    flag.textContent = failed ? 'The only-shine label fails' : 'The plate is only shine';
    document.getElementById('use-source').textContent = 'With the lamps off, a plate that does not emit reads 0. The panel’s emitted term on this page is 0.80, a teaching target, not a measured luminance. Real exit-sign candelas would need a source check.';
    cheatBtn.setAttribute('aria-pressed', String(state.cheat));
  }

  scene.userData.update = (t) => {
    const swing = getReduced() ? 0.9 : Math.sin(t * 0.55) * 1.1;
    key.position.set(-1.5 + swing, 1.35, 1.5);
    bulb.position.copy(key.position);
  };
  lightsEl.addEventListener('input', paint);
  lightsEl.addEventListener('change', paint);
  cheatBtn.addEventListener('click', () => {
    state.cheat = !state.cheat;
    paint();
  });
  paint();
}

function paneMaterial() {
  return new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0,
    roughness: 0.04,
    transmission: 1,
    thickness: 0.2,
    ior: 1.5,
    transparent: true,
    envMapIntensity: 0.55,
  });
}

function transmittanceMm(k, wavelengthNm, thicknessMm) {
  return beerLambertTransmittance(k, wavelengthNm, thicknessMm * 1e6);
}

function applyExample(mat, mm) {
  const bands = Object.fromEntries(EXAMPLE_TINTED_GLASS.bands.map((band) => [band.name, band]));
  const tr = transmittanceMm(bands.red.k, bands.red.wavelengthNm, mm);
  const tg = transmittanceMm(bands.green.k, bands.green.wavelengthNm, mm);
  const tb = transmittanceMm(bands.blue.k, bands.blue.wavelengthNm, mm);
  mat.transmission = 1;
  mat.roughness = 0.04;
  mat.transparent = true;
  mat.thickness = Math.max(0.06, mm / 12);
  mat.attenuationDistance = Math.max(0.06, mm / 12);
  mat.attenuationColor.setRGB(tr, tg, tb, THREE.LinearSRGBColorSpace);
  return transmittanceMm(bands.green.k, bands.green.wavelengthNm, mm);
}

function applyClear(mat, mm) {
  const t = transmittanceMm(NBK7_EXTINCTION.k, NBK7_EXTINCTION.wavelengthNm, mm);
  mat.transmission = 1;
  mat.roughness = 0.03;
  mat.transparent = true;
  mat.thickness = Math.max(0.06, mm / 12);
  mat.attenuationDistance = Math.max(0.06, mm / 12);
  mat.attenuationColor.setRGB(t, t, t, THREE.LinearSRGBColorSpace);
  return t;
}

function applyMilky(mat) {
  mat.transmission = 0.22;
  mat.roughness = 0.9;
  mat.transparent = true;
  mat.thickness = 0.35;
  mat.attenuationDistance = 0.12;
  mat.attenuationColor.setRGB(0.92, 0.92, 0.9, THREE.LinearSRGBColorSpace);
}

export function mountThicknessUse(scene, { envMap }) {
  studio(scene, envMap, { floor: 0x1a1816, intensity: 2.6 });
  const cardCanvas = document.createElement('canvas');
  cardCanvas.width = 512;
  cardCanvas.height = 512;
  const ctx = cardCanvas.getContext('2d');
  ctx.fillStyle = '#f6f3ec';
  ctx.fillRect(0, 0, 512, 512);
  ctx.fillStyle = '#1c1a17';
  ctx.fillRect(48, 56, 416, 26);
  ctx.fillRect(48, 110, 280, 16);
  ctx.fillRect(48, 146, 340, 16);
  ctx.fillStyle = '#5b7088';
  ctx.beginPath();
  ctx.arc(360, 360, 78, 0, Math.PI * 2);
  ctx.fill();
  const cardMap = new THREE.CanvasTexture(cardCanvas);
  cardMap.colorSpace = THREE.SRGBColorSpace;
  const card = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 1.35),
    new THREE.MeshStandardMaterial({ map: cardMap, roughness: 0.86, metalness: 0 }),
  );
  card.position.set(0, 0.05, -0.35);
  const chip = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.9, 0.08, 3, 0.03), paneMaterial());
  const block = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.9, 0.22, 3, 0.04), paneMaterial());
  chip.position.set(-0.48, 0.02, 0.15);
  block.position.set(0.48, 0.02, 0.15);
  scene.add(card, chip, block);
  lockView(scene, [0.15, 0.2, 2.55], [0, 0.02, 0]);

  const state = { mode: 'example', mm: 10 };
  const buttons = useButtons('[data-glass]');
  const thickEl = document.getElementById('use-thick');

  function paint() {
    state.mm = Number(thickEl.value);
    const doubled = state.mm * 2;
    chip.scale.z = Math.max(0.45, Math.min(1.4, state.mm / 10));
    block.scale.z = Math.max(0.7, Math.min(1.8, doubled / 18));
    let t = NaN;
    let t2 = NaN;
    if (state.mode === 'example') {
      t = applyExample(chip.material, state.mm);
      t2 = applyExample(block.material, doubled);
    } else if (state.mode === 'clear') {
      t = applyClear(chip.material, state.mm);
      t2 = applyClear(block.material, doubled);
    } else {
      applyMilky(chip.material);
      applyMilky(block.material);
    }
    const show = state.mode !== 'milky' && Number.isFinite(t);
    document.getElementById('use-t').textContent = show ? t.toFixed(3) : '—';
    document.getElementById('use-t2').textContent = show ? t2.toFixed(3) : '—';
    document.getElementById('use-thick-out').textContent = `${state.mm} mm`;
    const square = show ? (t * t).toFixed(3) : null;
    document.getElementById('use-source').textContent = state.mode === 'milky'
      ? 'The milky pair scatters. It does not follow the exponential on this page, so it has no transmittance from that law.'
      : state.mode === 'clear'
        ? `Clear optical glass uses the published extinction on this page. At ${state.mm} mm, T = ${t.toFixed(3)}. T squared is ${square}. The doubled path is ${t2.toFixed(3)}.`
        : `The tint is the worked example on this page, not a measured product. At ${state.mm} mm, green T = ${t.toFixed(3)}. T squared is ${square}. The doubled path is ${t2.toFixed(3)}.`;
    press(buttons, 'glass', state.mode);
  }

  buttons.forEach((button) => button.addEventListener('click', () => {
    state.mode = button.dataset.glass;
    paint();
  }));
  thickEl.addEventListener('input', paint);
  thickEl.addEventListener('change', paint);
  paint();
}

function wave(cycles, count = 64) {
  const z = [];
  for (let i = 0; i < count; i += 1) z.push(Math.sin((i / count) * cycles * Math.PI * 2));
  const ra = arithmeticalMeanDeviation(z);
  return z.map((value) => value / ra);
}

function rmsSlope(heights) {
  const z = subtractMeanLine(heights);
  let sum = 0;
  for (let i = 1; i < z.length; i += 1) {
    const d = z[i] - z[i - 1];
    sum += d * d;
  }
  return Math.sqrt(sum / Math.max(1, z.length - 1));
}

const TRACE_PROFILES = {
  square: { label: 'Square', z: [1, -1, 1, -1, 1, -1, 1, -1], slope: false },
  step: { label: 'Stepped', z: [2, 0, -2, 0, 2, 0, -2, 0], slope: false },
  gentle: { label: 'Gentle slopes', z: wave(2), slope: true },
  steep: { label: 'Steep slopes', z: wave(8), slope: true },
};

export function mountTraceUse(scene, { envMap }) {
  const { lamp } = studio(scene, envMap, { floor: 0x1a1816, intensity: 0.55 });
  lamp.position.set(-1.6, 1.8, 1.4);
  const spot = new THREE.SpotLight(0xfff4e6, 18, 5, 0.4, 0.25, 1);
  spot.position.set(1.4, 1.7, 1.2);
  const aim = new THREE.Object3D();
  aim.position.set(0, 0.05, 0);
  scene.add(spot, aim);
  spot.target = aim;
  const slab = new THREE.Mesh(
    new RoundedBoxGeometry(2.1, 0.16, 1.15, 3, 0.04),
    new THREE.MeshPhysicalMaterial({
      color: 0x8d8478,
      roughness: 0.28,
      metalness: 0.04,
      clearcoat: 0.35,
      clearcoatRoughness: 0.2,
      envMapIntensity: 0.7,
    }),
  );
  slab.position.y = -0.28;
  scene.add(slab);
  let stylus = null;
  lockView(scene, [0.35, 1.05, 2.15], [0, -0.05, 0]);

  const steepSlope = rmsSlope(TRACE_PROFILES.steep.z);
  const state = { id: 'square' };
  const buttons = useButtons('[data-use-trace]');
  const smallTis = bennettPorteusSmallTIS(0.01);

  function paint() {
    const profile = TRACE_PROFILES[state.id];
    const z = subtractMeanLine(profile.z);
    const ra = arithmeticalMeanDeviation(profile.z);
    const rq = rootMeanSquareDeviation(profile.z);
    if (profile.slope) {
      const slope = rmsSlope(profile.z);
      const rough = Math.min(0.85, 0.12 + slope / (steepSlope * 4));
      slab.material.roughness = rough;
      slab.material.clearcoatRoughness = rough;
    } else {
      slab.material.roughness = 0.34;
      slab.material.clearcoatRoughness = 0.28;
    }
    const peak = Math.max(...z.map((value) => Math.abs(value)), 0.001);
    const pts = z.map((value, index) => new THREE.Vector3(
      -0.7 + (index / (z.length - 1)) * 1.4,
      -0.02 + (value / peak) * 0.28,
      0.48,
    ));
    class StraightTrace extends THREE.Curve {
      getPoint(t) {
        const scaled = t * (pts.length - 1);
        const i = Math.min(pts.length - 2, Math.floor(scaled));
        return pts[i].clone().lerp(pts[i + 1], scaled - i);
      }
    }
    if (stylus) {
      scene.remove(stylus);
      stylus.geometry.dispose();
    }
    stylus = new THREE.Mesh(
      new THREE.TubeGeometry(new StraightTrace(), Math.max(8, pts.length * 4), 0.012, 5, false),
      new THREE.MeshStandardMaterial({ color: 0x241e1a, roughness: 0.4, metalness: 0.15 }),
    );
    scene.add(stylus);
    document.getElementById('use-ra').textContent = ra.toFixed(2);
    document.getElementById('use-rq').textContent = rq.toFixed(2);
    const slopeWords = state.id === 'steep'
      ? 'This trace is the steeper of the two equal-Ra waves. The highlight follows that slope in this picture only.'
      : state.id === 'gentle'
        ? 'This trace is the gentler of the two equal-Ra waves. The highlight follows that slope in this picture only.'
        : 'This pair compares height. Ra is the average absolute height. Rq is the root-mean-square height.';
    document.getElementById('use-source').textContent = `${slopeWords} At σ/λ = 0.01 the smooth-surface scatter check on this page is ${smallTis.toFixed(4)}. That ratio is not this counter, and Ra is not turned into a highlight width.`;
    press(buttons, 'useTrace', state.id);
  }

  buttons.forEach((button) => button.addEventListener('click', () => {
    state.id = button.dataset.useTrace;
    paint();
  }));
  paint();
}
