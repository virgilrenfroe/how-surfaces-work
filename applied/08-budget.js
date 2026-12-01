import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createStage, bindReadout, isPhone, frameSubject, subjectSpot } from '../assets/applied-stage.mjs';
import { budgetReading, budgetBar } from '../assets/applied-readout.mjs';

bindReadout();

const stage = createStage(document.getElementById('scene'), {
  clear: 0xc4c7cb,
  exposure: 0.9,
  shotExposure: 1.0,
});
const { renderer, scene, camera, shot } = stage;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const phone = isPhone();
const state = { specular: shot ? 0.72 : 0.4, conserve: shot !== 'og' && shot !== 'still' };
const $ = (id) => document.getElementById(id);
const tex = new THREE.TextureLoader();
const root = '../assets/applied/';

// Sample boards, in metres, hung on a slatwall.
const FINISHES = [
  { name: 'Flat', spec: 0.02, rough: 0.92, coat: 0 },
  { name: 'Eggshell', spec: 0.06, rough: 0.62, coat: 0 },
  { name: 'Satin', spec: 0.12, rough: 0.4, coat: 0.2 },
  { name: 'Semi-gloss', spec: 0.25, rough: 0.2, coat: 0.6 },
  { name: 'Gloss', spec: 0.4, rough: 0.08, coat: 1 },
];
const COLORS = ['#e4ded0', '#8e9c88', '#5b6c7e'];
const COLS = FINISHES.length;
const ROWS = COLORS.length;
const BW = 0.2;
const BH = 0.13;
const BT = 0.014;
const LABEL_H = 0.072;
const PX = 0.245;
const PY = 0.255;
const SLAT = 0.075;
const WALL_W = COLS * PX + 0.2;
const WALL_H = ROWS * PY + 0.25;
const LIVE = { col: 2, row: 1 };
const live = () => LIVE.row * COLS + LIVE.col;

function boardPos(col, row) {
  return new THREE.Vector3((col - (COLS - 1) / 2) * PX, WALL_H / 2 + ((ROWS - 1) / 2 - row) * PY + 0.03, BT / 2 + 0.012);
}

const labels = [];
let liveBoard = null;
let liveMat = null;
let liveColor = new THREE.Color();
let bloom = null;

function drawLabel(label, bar, finishName, colorHex, isLive) {
  const { canvas, texture } = label;
  const g = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, w, h);
  g.fillStyle = '#111214';
  g.font = '700 52px "JetBrains Mono", monospace';
  g.textBaseline = 'top';
  g.fillText(finishName.toUpperCase(), 18, 14);
  g.textAlign = 'right';
  g.font = '700 44px "JetBrains Mono", monospace';
  g.fillText(`${bar.soft.toFixed(2)} + ${bar.mirror.toFixed(2)} = ${bar.total.toFixed(2)}`, w - 18, 18);
  g.textAlign = 'left';
  // bar frame: full is at 76% of the label width, so an overflow has room to show
  const x0 = 18;
  const y0 = 86;
  const bh = 78;
  const full = (w - 36) * 0.76;
  g.fillStyle = colorHex;
  g.fillRect(x0, y0, full * bar.soft, bh);
  g.fillStyle = '#3d444c';
  g.fillRect(x0 + full * bar.soft, y0, full * Math.min(bar.mirror, 1 - bar.soft + bar.over), bh);
  g.fillStyle = 'rgba(255,255,255,0.45)';
  for (let x = x0 + full * bar.soft; x < x0 + full * (bar.soft + Math.min(bar.mirror, 1)); x += 14) g.fillRect(x, y0, 5, bh);
  if (bar.over > 0) {
    g.fillStyle = '#ff5a1f';
    g.fillRect(x0 + full, y0 - 8, Math.min(w - 8 - x0 - full, full * bar.over), bh + 16);
  }
  g.strokeStyle = '#111214';
  g.lineWidth = 5;
  g.strokeRect(x0, y0, full, bh);
  g.fillStyle = '#111214';
  g.fillRect(x0 + full - 3, y0 - 16, 6, bh + 32);
  g.font = '700 36px "JetBrains Mono", monospace';
  g.fillText('FULL', x0 + full + 10, y0 + bh - 28);
  if (isLive) {
    g.strokeStyle = '#ff5a1f';
    g.lineWidth = 10;
    g.strokeRect(5, 5, w - 10, h - 10);
  }
  texture.needsUpdate = true;
}

function paint() {
  const reading = budgetReading({ rho: 1, specular: state.specular, conserve: state.conserve });
  const liveBar = budgetBar(state.specular, state.conserve);
  $('m-mode').textContent = state.conserve ? 'Keeps the rule' : 'Breaks the rule';
  $('m-out').textContent = liveBar.total.toFixed(2);
  $('m-out').classList.toggle('watch', liveBar.total > 1);
  $('spec-out').textContent = state.specular.toFixed(2);
  if ($('spec')) $('spec').value = String(state.specular);
  $('color-share').textContent = liveBar.soft.toFixed(2);
  $('spec-share').textContent = liveBar.mirror.toFixed(2);
  $('sum-out').textContent = liveBar.total.toFixed(2);
  $('sum-out').classList.toggle('watch', liveBar.total > 1);
  $('gold-a').textContent = reading.goldA.toFixed(3);
  $('gold-f0').textContent = reading.goldF0.toFixed(4);
  $('glass-r').textContent = reading.glassR.toFixed(5);
  $('glass-t').textContent = reading.glassT.toFixed(5);
  $('budget-note').textContent = state.conserve
    ? 'The soft color keeps only what the mirror did not take. Every bar stops at full.'
    : 'The mirror is stacked on a full coat of color. The bar passes full, and the board outshines the white wall.';
  document.querySelectorAll('[data-rule]').forEach((button) => {
    button.setAttribute('aria-pressed', String((button.dataset.rule === 'keep') === state.conserve));
  });
  labels.forEach((label) => {
    const isLive = label.index === live();
    const spec = isLive ? state.specular : FINISHES[label.col].spec;
    const bar = budgetBar(spec, isLive ? state.conserve : true);
    const name = isLive ? 'This board' : FINISHES[label.col].name;
    drawLabel(label, bar, name, COLORS[label.row], isLive);
  });
  if (liveMat) {
    const s = state.specular;
    const bar = budgetBar(s, state.conserve);
    liveMat.roughness = THREE.MathUtils.lerp(0.9, 0.06, Math.min(1, s / 0.5));
    liveMat.clearcoat = Math.min(1, s * 2);
    liveMat.color.copy(liveColor).multiplyScalar(bar.soft);
    // breaking the rule: more light leaves than arrived, so the board glows past the wall
    liveMat.emissive.copy(liveColor).lerp(new THREE.Color(1, 1, 1), 0.2);
    liveMat.emissiveIntensity = bar.over > 0 ? 2.6 + bar.over * 4 : 0;
  }
  if (bloom) bloom.strength = state.conserve ? 0.0 : 0.75;
}

document.querySelectorAll('[data-rule]').forEach((button) => {
  button.addEventListener('click', () => { state.conserve = button.dataset.rule === 'keep'; paint(); });
});
$('spec').addEventListener('input', () => { state.specular = Number($('spec').value); paint(); });

const subject = new THREE.Vector3(0, WALL_H / 2 + 0.01, 0.02);
function frameCamera() {
  frameSubject(camera, controls, {
    target: phone && !shot ? boardPos(LIVE.col, LIVE.row).add(new THREE.Vector3(0, -0.05, 0)) : subject,
    radius: phone && !shot ? 0.36 : 0.52,
    dir: new THREE.Vector3(0.48, 0.08, 1.0),
    fill: shot ? 1.0 : (phone ? 0.95 : 0.725),
    screen: shot ? subjectSpot(shot) : (phone ? [0.5, 0.64] : [0.50, 0.75]),
  });
}

function loadMap(name, color = false, repeat = [1, 1]) {
  const t = tex.load(root + name);
  if (color) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 8;
  return t;
}

new RGBELoader().loadAsync(`${root}studio_small_09_1k.hdr`).then((hdr) => {
    // The studio sky plus a bank of tube lights, so gloss boards show a clear reflection.
  const envScene = new THREE.Scene();
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(50, 64, 32),
    new THREE.MeshBasicMaterial({ map: hdr, side: THREE.BackSide }),
  );
  hdr.mapping = THREE.UVMapping;
  envScene.add(sky);
  // A bank of tube lights in front of the wall. Each finish shows their reflection differently.
  const tubeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 9, 8.8), side: THREE.DoubleSide });
  for (let i = 0; i < 8; i += 1) {
    const ry = -0.28 + i * 0.06;
    const tube = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 0.075), tubeMat);
    tube.position.set(-2.1, 0.45 + ry * 6, 5.6);
    tube.lookAt(0, 0.45, 0);
    envScene.add(tube);
  }
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(envScene, 0, 0.1, 100).texture;
  scene.environmentIntensity = 0.62;
  pmrem.dispose();
  scene.background = new THREE.Color(0xc4c7cb);

  // Slatwall: white melamine slats with grooves between them.
  const slatMat = new THREE.MeshPhysicalMaterial({
    color: 0xe2e4e6,
    roughness: 0.5,
    clearcoat: 0.15,
    normalMap: loadMap('painted_plaster_wall_nor.webp', false, [2, 0.15]),
    normalScale: new THREE.Vector2(0.15, 0.15),
  });
  const backer = new THREE.Mesh(
    new THREE.BoxGeometry(WALL_W, WALL_H, 0.004),
    new THREE.MeshStandardMaterial({ color: 0x6f7377, roughness: 0.9 }),
  );
  backer.position.set(0, WALL_H / 2, -0.012);
  backer.receiveShadow = true;
  scene.add(backer);
  const slatCount = Math.floor(WALL_H / SLAT);
  const slatGeo = new RoundedBoxGeometry(WALL_W, SLAT - 0.012, 0.018, 2, 0.002);
  const slats = new THREE.InstancedMesh(slatGeo, slatMat, slatCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < slatCount; i += 1) {
    dummy.position.set(0, (i + 0.5) * SLAT + (WALL_H - slatCount * SLAT) / 2, 0);
    dummy.updateMatrix();
    slats.setMatrixAt(i, dummy.matrix);
  }
  slats.instanceMatrix.needsUpdate = true;
  slats.receiveShadow = true;
  slats.castShadow = true;
  scene.add(slats);
  // aluminium inserts in the grooves
  const inserts = new THREE.InstancedMesh(
    new THREE.BoxGeometry(WALL_W, 0.006, 0.006),
    new THREE.MeshStandardMaterial({ color: 0xc4c8cc, metalness: 1, roughness: 0.35 }),
    slatCount + 1,
  );
  for (let i = 0; i <= slatCount; i += 1) {
    dummy.position.set(0, i * SLAT + (WALL_H - slatCount * SLAT) / 2, -0.004);
    dummy.updateMatrix();
    inserts.setMatrixAt(i, dummy.matrix);
  }
  inserts.instanceMatrix.needsUpdate = true;
  scene.add(inserts);

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(6, 4),
    new THREE.MeshStandardMaterial({ color: 0xbfc2c6, roughness: 0.85 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.z = 1.5;
  floor.receiveShadow = true;
  scene.add(floor);

  // Boards: one instanced mesh per finish, one instance per color.
  const boardGeo = new RoundedBoxGeometry(BW, BH, BT, 3, 0.0035);
  const hookGeo = new THREE.BoxGeometry(0.03, 0.006, 0.03);
  const hookMat = new THREE.MeshStandardMaterial({ color: 0xb8bcc1, metalness: 1, roughness: 0.3 });
  const hooks = new THREE.InstancedMesh(hookGeo, hookMat, COLS * ROWS * 2);
  let hookIndex = 0;
  const tint = new THREE.Color();
  FINISHES.forEach((finish, col) => {
    const mat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      roughness: finish.rough,
      clearcoat: finish.coat,
      clearcoatRoughness: 0.04,
      metalness: 0,
      normalMap: loadMap('painted_plaster_wall_nor.webp', false, [0.25, 0.25]),
      normalScale: new THREE.Vector2(0.08 * (1 - finish.coat), 0.08 * (1 - finish.coat)),
    });
    const mesh = new THREE.InstancedMesh(boardGeo, mat, ROWS);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    let n = 0;
    COLORS.forEach((hex, row) => {
      const p = boardPos(col, row);
      dummy.position.copy(p);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      if (col === LIVE.col && row === LIVE.row) {
        dummy.scale.set(0, 0, 0);
        dummy.updateMatrix();
        dummy.scale.set(1, 1, 1);
      }
      mesh.setMatrixAt(n, dummy.matrix);
      tint.setStyle(hex, THREE.SRGBColorSpace);
      mesh.setColorAt(n, tint);
      n += 1;
      [-0.06, 0.06].forEach((dx) => {
        dummy.position.set(p.x + dx, p.y + BH / 2 + 0.006, 0.012);
        dummy.updateMatrix();
        hooks.setMatrixAt(hookIndex, dummy.matrix);
        hookIndex += 1;
      });
      // label card under each board
      const canvas = document.createElement('canvas');
      canvas.width = 768;
      canvas.height = 240;
      const texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = 8;
      const card = new THREE.Mesh(
        new THREE.PlaneGeometry(BW, LABEL_H),
        new THREE.MeshStandardMaterial({ map: texture, roughness: 0.8 }),
      );
      card.position.set(p.x, p.y - BH / 2 - LABEL_H / 2 - 0.014, 0.0095);
      card.receiveShadow = true;
      scene.add(card);
      labels.push({ canvas, texture, col, row, index: row * COLS + col });
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor.needsUpdate = true;
    scene.add(mesh);
  });
  hooks.instanceMatrix.needsUpdate = true;
  scene.add(hooks);

  // The live board, framed in coral.
  liveColor = new THREE.Color().setStyle(COLORS[LIVE.row], THREE.SRGBColorSpace);
  liveMat = new THREE.MeshPhysicalMaterial({
    color: liveColor.clone(),
    roughness: 0.4,
    clearcoat: 0.5,
    clearcoatRoughness: 0.04,
    emissive: 0x000000,
  });
  const lp = boardPos(LIVE.col, LIVE.row);
  liveBoard = new THREE.Mesh(boardGeo, liveMat);
  liveBoard.position.copy(lp);
  liveBoard.castShadow = true;
  scene.add(liveBoard);
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xff5a1f, roughness: 0.6 });
  const t = 0.006;
  [
    [BW + 2 * t + 0.006, t, 0, BH / 2 + t / 2 + 0.003],
    [BW + 2 * t + 0.006, t, 0, -BH / 2 - t / 2 - 0.003],
    [t, BH + 0.006, BW / 2 + t / 2 + 0.003, 0],
    [t, BH + 0.006, -BW / 2 - t / 2 - 0.003, 0],
  ].forEach(([w, h, x, y]) => {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.004), frameMat);
    bar.position.set(lp.x + x, lp.y + y, 0.011);
    scene.add(bar);
  });

  // Track lamp above, out of frame.
  const key = new THREE.SpotLight(0xfff8f0, shot ? 9 : 8, 4, 0.7, 0.9, 1.2);
  key.position.set(-0.6, WALL_H + 0.9, 1.3);
  key.target.position.set(0, WALL_H / 2, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(phone ? 1024 : 2048, phone ? 1024 : 2048);
  key.shadow.bias = -0.0003;
  key.shadow.radius = 5;
  scene.add(key, key.target);
  scene.add(new THREE.HemisphereLight(0xf2f3f5, 0xa8abaf, 0.35));

  if (!phone || shot) {
    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.0, 0.22, 2.4);
    composer.addPass(bloom);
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
  stage.markReady({ lesson: 8, boards: COLS * ROWS });
}).catch((error) => {
  console.error(String(error && error.stack ? error.stack : error));
  const status = $('status');
  if (status) {
    status.hidden = false;
    status.textContent = 'The wall could not load. Reload the page.';
  }
});

camera.position.set(0.4, 0.5, 2);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.copy(subject);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.55;
controls.minDistance = 0.3;
controls.maxDistance = 4;
controls.update();
window.addEventListener('resize', frameCamera);
stage.setLoop(() => controls.update());
paint();
