import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createStage, bindReadout, isPhone } from '../assets/applied-stage.mjs';
import {
  thicknessReading,
  thicknessLook,
  thicknessIntro,
  thicknessCurve,
  THICK_DEFAULT_MM,
  THICK_PLOT_MM,
  SLAB,
  PHONE_LAYOUT,
  PHONE_FRAME,
  frameWorldH,
} from '../assets/applied-thickness.mjs';

bindReadout();

const BOOTH = 0x1c1c1e;
const stage = createStage(document.getElementById('scene'), {
  clear: BOOTH,
  exposure: 1,
  shotExposure: 1.25,
});
const { renderer, scene, shot } = stage;

const phone = isPhone();
if (phone) document.body.classList.add('twoup');
const $ = (id) => document.getElementById(id);
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const state = { mm: shot || reduced ? THICK_DEFAULT_MM : thicknessIntro(0), touched: Boolean(shot) || reduced };
const tagEls = [...document.querySelectorAll('[data-tag]')];

const SVGNS = 'http://www.w3.org/2000/svg';
// One small dimension mark on the right-hand edge of each piece, along the depth you set: a bracket
// line with the size above it as plain text.
const dims = [0, 1].map((k) => {
  const g = document.createElementNS(SVGNS, 'g');
  g.setAttribute('class', k === 0 ? 'dim mine' : 'dim');
  const path = document.createElementNS(SVGNS, 'path');
  g.append(path);
  $('dims').append(g);
  const text = document.createElement('span');
  text.className = k === 0 ? 'dimtag mine' : 'dimtag';
  $('tags').append(text);
  return { g, path, text };
});

// On a phone the open-air duck stands behind and the two glass pieces stand side by side in front, the
// camera looking down a little, so each is big. On a desk the three stand in a row. Either way the camera is
// orthographic: no duck is nearer than another, so the three are the same size and, turned the same way, the
// same picture.
const TWO_UP = phone;
const LAY = PHONE_LAYOUT;
const SPACING = 0.46;
const PLACES = TWO_UP
  ? [{ x: -LAY.slabX, z: -LAY.refZ }, { x: -LAY.slabX, z: 0 }, { x: LAY.slabX, z: 0 }]
  : [{ x: -SPACING, z: 0 }, { x: 0, z: 0 }, { x: SPACING, z: 0 }];
const SIZE = phone ? SLAB.phone : SLAB.desk;
const TILE_W = SIZE.w;
const TILE_H = SIZE.h;
const TILE_Z = SLAB.z; // the back face of each piece, just in front of its duck. The piece grows toward the camera.
const FOOT = SLAB.foot;
const STAND_H = 0.02;
// Each piece is turned on its stand so it shows its right-hand edge.
const YAW = phone ? LAY.yaw : 0.56;
// The floor and the shadows reach back far enough for the open-air duck on a phone.
const ZMIN = phone ? -(LAY.refZ + 0.6) : -0.6;
const SHIFT = -ZMIN - 0.6;
const DUCK_TURN = -0.5; // every duck gets exactly this turn
const BACKDROP = [0.5, 0.51, 0.525];
const EDGE_LIGHT = 0.8;
const ROOM_CAP = 4;
const ROOM_FULL = 0.3;
const KEY_LIGHT = 2.4;

// What the picture does follows the numbers in thicknessReading and thicknessLook.
const ducks = [];
const tiles = []; // { mesh, mat, stand }
const keyLight = new THREE.DirectionalLight(0xfff4e6, KEY_LIGHT);
keyLight.position.set(1.4, 2.6, 2.6);
scene.add(keyLight);
scene.environmentIntensity = ROOM_FULL;

function setTile(tile, tint, metres, depth, edge) {
  tile.mesh.geometry.dispose();
  tile.mesh.geometry = new THREE.BoxGeometry(TILE_W, TILE_H, depth);
  tile.lines.geometry.dispose();
  tile.lines.geometry = new THREE.EdgesGeometry(tile.mesh.geometry);
  tile.mesh.position.z = depth / 2;
  tile.sheen.position.z = depth / 2 + 0.001;
  // A thin catch-light on the side edge, right where it turns away from the viewer at the front corner.
  const rimW = Math.min(0.02, depth * 0.6);
  tile.rim.geometry.dispose();
  tile.rim.geometry = new THREE.PlaneGeometry(rimW, TILE_H);
  tile.rim.position.set(TILE_W / 2 + 0.0008, 0, depth / 2 - rimW / 2);
  tile.stand.scale.z = (depth + 0.04) / 0.07;
  tile.stand.position.z = depth / 2;
  tile.mat.thickness = metres;
  tile.mat.attenuationDistance = metres;
  tile.mat.attenuationColor.setRGB(tint[0], tint[1], tint[2], THREE.LinearSRGBColorSpace);
  tile.edgeMat.color.setRGB(BACKDROP[0] * EDGE_LIGHT * edge[0], BACKDROP[1] * EDGE_LIGHT * edge[1], BACKDROP[2] * EDGE_LIGHT * edge[2], THREE.LinearSRGBColorSpace);
  tile.edgeTopMat.color.copy(tile.edgeMat.color).multiplyScalar(1.5);
  tile.depth = depth;
}

function applyLook() {
  const reading = thicknessReading(state.mm);
  const look = thicknessLook(state.mm);
  if (tiles.length === 2) {
    setTile(tiles[0], look.thinTint, look.thinMetres, look.thinDepth, look.thinEdge);
    setTile(tiles[1], look.thickTint, look.thickMetres, look.thickDepth, look.thickEdge);
  }
  return { reading, look };
}

const fmtMm = (mm) => {
  const r = Math.round(mm * 10) / 10;
  return Number.isInteger(r) ? String(r) : r.toFixed(1);
};

const PLOT_W = 280;
const PLOT_H = 112;
const PX0 = 30;
const PX1 = 272;
const PY0 = 8;
const PY1 = 88;
const PLOT_MAX_MM = THICK_PLOT_MM;
const plotX = (mm) => PX0 + (mm / PLOT_MAX_MM) * (PX1 - PX0);
const plotY = (t) => PY1 - t * (PY1 - PY0);

function buildPlot() {
  const parts = [];
  [0, 0.5, 1].forEach((v) => {
    parts.push(`<line class="grid" x1="${PX0}" y1="${plotY(v)}" x2="${PX1}" y2="${plotY(v)}"/>`);
    parts.push(`<text x="${PX0 - 4}" y="${plotY(v) + 3}" text-anchor="end">${v.toFixed(1)}</text>`);
  });
  [0, 20, 40, 60, 80].forEach((mm) => {
    parts.push(`<line class="grid" x1="${plotX(mm)}" y1="${PY1}" x2="${plotX(mm)}" y2="${PY1 + 3}"/>`);
    parts.push(`<text x="${plotX(mm)}" y="${PY1 + 13}" text-anchor="middle">${mm}</text>`);
  });
  parts.push(`<text x="${PX1}" y="${PLOT_H - 2}" text-anchor="end">mm of glass</text>`);
  [450, 550, 650].forEach((nm) => {
    const pts = thicknessCurve(nm, 80).map(([mm, t]) => `${plotX(mm).toFixed(1)},${plotY(t).toFixed(1)}`);
    parts.push(`<polyline class="curve c${nm}" points="${pts.join(' ')}"/>`);
  });
  parts.push('<line class="drop" id="drop-d" x1="0" y1="0" x2="0" y2="0"/><line class="drop" id="drop-2d" x1="0" y1="0" x2="0" y2="0"/>');
  parts.push('<circle class="dot2d" id="dot-2d" r="3.6" cx="0" cy="0"/><circle class="dotd" id="dot-d" r="3.6" cx="0" cy="0"/>');
  $('plot').setAttribute('viewBox', `0 0 ${PLOT_W} ${PLOT_H}`);
  $('plot').innerHTML = parts.join('');
}

function showPlot(r) {
  const td = r.green.t1;
  const t2d = r.green.t2;
  const place = (id, mm, t) => {
    $(`dot-${id}`).setAttribute('cx', plotX(mm).toFixed(1));
    $(`dot-${id}`).setAttribute('cy', plotY(t).toFixed(1));
    $(`drop-${id}`).setAttribute('x1', plotX(mm).toFixed(1));
    $(`drop-${id}`).setAttribute('x2', plotX(mm).toFixed(1));
    $(`drop-${id}`).setAttribute('y1', plotY(t).toFixed(1));
    $(`drop-${id}`).setAttribute('y2', PY1);
  };
  place('d', r.mm, td);
  place('2d', 2 * r.mm, t2d);
}

let lastShown = '';
function showReading() {
  const { reading: r, look } = applyLook();
  const key = r.mm.toFixed(2);
  if (key === lastShown) return;
  lastShown = key;
  const mm = fmtMm(r.mm);
  const mm2 = fmtMm(2 * r.mm);
  $('thick-out').textContent = `${mm} mm`;
  $('m-mm').textContent = `${mm} mm`;
  $('m-t').textContent = `${look.thinGreen.toFixed(2)} → ${look.thickGreen.toFixed(2)}`;
  r.rows.forEach((row, i) => {
    $(`t1-${i}`).textContent = row.t1.toFixed(2);
    $(`t2-${i}`).textContent = row.t2.toFixed(2);
    $(`sq-${i}`).textContent = row.squared.toFixed(2);
  });
  const outs = [1, look.thinGreen, look.thickGreen];
  tagEls.forEach((tag, i) => {
    tag.querySelector('[data-out]').textContent = outs[i].toFixed(2);
    tag.querySelector('.mini s').style.width = `${Math.round(outs[i] * 100)}%`;
  });
  tagEls[1].querySelector('[data-mm]').textContent = mm;
  tagEls[2].querySelector('[data-mm]').textContent = mm2;
  dims[0].text.textContent = `${mm} mm`;
  dims[1].text.textContent = `${mm2} mm`;
  $('plot-d').textContent = `${mm} mm`;
  $('plot-2d').textContent = `${mm2} mm`;
  $('thick-note').textContent = `At 550 nm, ${mm} mm lets through ${r.green.t1.toFixed(2)}. Twice the glass lets through ${r.green.t2.toFixed(2)}, which is ${r.green.t1.toFixed(2)} × ${r.green.t1.toFixed(2)}, not ${(r.green.t1 / 2).toFixed(2)}.`;
  showPlot(r);
  if (document.activeElement !== $('thick')) $('thick').value = String(Math.round(r.mm));
}

function touch() { state.touched = true; }
$('thick').addEventListener('input', () => { touch(); state.mm = Number($('thick').value); lastShown = ''; showReading(); });
buildPlot();
showReading();

function sweepGeometry(shadowSize) {
  const geo = new THREE.PlaneGeometry(40, 1, 80, 48);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const shade = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i += 1) {
    const v = pos.getY(i) + 0.5;
    let y;
    let z;
    if (v < 0.4) {
      const u = v / 0.4;
      y = 0;
      z = 8 * (1 - u) - 0.5 * u;
    } else if (v < 0.52) {
      const u = (v - 0.4) / 0.12;
      const a = u * Math.PI * 0.5;
      y = 1.2 * (1 - Math.cos(a));
      z = -0.5 - 1.2 * Math.sin(a);
    } else {
      const u = (v - 0.52) / 0.48;
      y = 1.2 + u * 8;
      z = -1.7;
    }
    const x = pos.getX(i);
    const side = Math.max(0.3, 1 - (Math.abs(x) / 8) ** 1.6);
    const up = y > 1.2 ? Math.max(0.55, 1 - (y - 1.2) / 9) : 1;
    const floor = y < 0.01 ? Math.max(0.5, 1 - Math.max(0, z - 1) / 9) : 1;
    const t = side * up * floor;
    pos.setXYZ(i, x, y, z - SHIFT);
    // The floor map holds the contact shadows: x from -2 to 2, z from -0.6 to 2.4.
    uv.setXY(i, x / shadowSize.w + 0.5, (z - SHIFT - ZMIN) / shadowSize.d);
    shade[i * 3] = shade[i * 3 + 1] = shade[i * 3 + 2] = t;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(shade, 3));
  return geo;
}

// Soft contact shadows painted on the floor, so the glass sees them too.
function shadowTexture(size) {
  const W = 1024;
  const H = Math.round((W * size.d) / size.w);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, W, H);
  const toPx = (x, z) => [((x / size.w) + 0.5) * W, (1 - (z - ZMIN) / size.d) * H];
  const blob = (x, z, rx, rz, alpha) => {
    const [cx, cy] = toPx(x, z);
    const sx = (rx / size.w) * W;
    const sy = (rz / size.d) * H;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(sx, sy);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, `rgba(0,0,0,${alpha})`);
    g.addColorStop(0.55, `rgba(0,0,0,${alpha * 0.5})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  PLACES.forEach((p) => blob(p.x, p.z + 0.02, 0.17, 0.15, 0.62));
  PLACES.slice(1).forEach((p) => blob(p.x, p.z + TILE_Z + 0.04, 0.2, 0.05, 0.5));
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// A faint reflection of the room in the glass face: Schlick's Fresnel, about 4% looking straight at it
// and more at a low angle, times a soft band of light across the face. It only adds to the face. The
// tint that passes through the glass is not touched.
const sheenMaterial = () => new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  toneMapped: false,
  vertexShader: `varying vec2 vUv; varying vec3 vView; varying vec3 vNormal;
    void main() {
      vUv = uv;
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      vView = -mv.xyz;
      vNormal = normalMatrix * normal;
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: `varying vec2 vUv; varying vec3 vView; varying vec3 vNormal;
    void main() {
      float c = clamp(abs(dot(normalize(vNormal), normalize(vView))), 0.0, 1.0);
      float f = 0.04 + 0.96 * pow(1.0 - c, 5.0);
      float band = smoothstep(0.15, 0.85, 0.55 * vUv.x + 0.75 * vUv.y - 0.15);
      float room = 0.45 + 2.0 * band;
      gl_FragColor = vec4(vec3(f * room), 1.0);
    }`,
});

// The catch-light on the side edge: brightest at the front corner, gone toward the back.
const rimMaterial = () => new THREE.ShaderMaterial({
  transparent: true,
  depthWrite: false,
  blending: THREE.AdditiveBlending,
  toneMapped: false,
  vertexShader: `varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: `varying vec2 vUv;
    void main() {
      float k = pow(1.0 - vUv.x, 1.8);
      gl_FragColor = vec4(vec3(0.7, 0.85, 0.74) * k, 1.0);
    }`,
});

const root = '../assets/applied/';
const SHADOW = { w: 4, d: 2.4 - ZMIN };

Promise.all([
  new RGBELoader().setDataType(THREE.FloatType).loadAsync(`${root}studio_small_09_1k.hdr`),
  new GLTFLoader().loadAsync(`${root}duck-toy.glb`),
]).then(([hdr, gltf]) => {
  // The studio's softboxes are far brighter than anything else in the picture. Cap them so a
  // reflection of one in the glass never reads as a white window.
  const px = hdr.image.data;
  for (let k = 0; k < px.length; k += 1) if (px[k] > ROOM_CAP) px[k] = ROOM_CAP;
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(hdr).texture;
  pmrem.dispose();
  scene.background = new THREE.Color(BOOTH);

  const backdrop = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, map: shadowTexture(SHADOW), side: THREE.DoubleSide });
  backdrop.color.setRGB(0.5, 0.51, 0.525);
  scene.add(new THREE.Mesh(sweepGeometry(SHADOW), backdrop));

  let duckMesh = null;
  gltf.scene.traverse((obj) => { if (obj.isMesh && !duckMesh) duckMesh = obj; });
  const duckMat = duckMesh.material;
  duckMat.envMapIntensity = 1;
  if ('specularIntensity' in duckMat) duckMat.specularIntensity = 0.3;
  duckMesh.geometry.computeBoundingBox();
  const bb = duckMesh.geometry.boundingBox;
  const offset = new THREE.Vector3(-(bb.min.x + bb.max.x) / 2, -bb.min.y, -(bb.min.z + bb.max.z) / 2);

  PLACES.forEach((pl) => {
    const holder = new THREE.Group();
    const duck = new THREE.Mesh(duckMesh.geometry, duckMat);
    duck.position.copy(offset);
    holder.add(duck);
    holder.position.set(pl.x, 0, pl.z);
    holder.rotation.y = DUCK_TURN;
    ducks.push(holder);
    scene.add(holder);
  });

  const standMat = new THREE.MeshStandardMaterial({ color: 0x2b2c2f, roughness: 0.45, metalness: 0.6, envMapIntensity: 0.8 });
  PLACES.slice(1).forEach((pl) => {
    const mat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0,
      roughness: 0,
      transmission: 1,
      ior: 1.5,
      thickness: 0.005,
      attenuationDistance: 0.005,
      specularIntensity: 0,
    });
    // The stock glass reads the scene behind it through a smoothing filter. Read it straight so what is behind the glass stays as sharp as what is not.
    mat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <transmission_pars_fragment>',
        THREE.ShaderChunk.transmission_pars_fragment
          .replace('float lod = log2( transmissionSamplerSize.x ) * applyIorToRoughness( roughness, ior );', 'float lod = 0.0;')
          .replace('return textureBicubic( transmissionSamplerMap, fragCoord.xy, lod );', 'return textureLod( transmissionSamplerMap, fragCoord.xy, lod );'),
      );
    };
    mat.customProgramCacheKey = () => 'sharp-transmission';
    const edgeMat = new THREE.MeshBasicMaterial({ color: 0x103018 });
    const edgeTopMat = new THREE.MeshBasicMaterial({ color: 0x103018 });
    // Box faces run +x, -x, +y, -y, +z, -z. Only the front face is the see-through glass.
    const mesh = new THREE.Mesh(new THREE.BufferGeometry(), [edgeMat, edgeMat, edgeTopMat, edgeMat, mat, edgeMat]);
    mesh.position.set(0, TILE_H / 2 + FOOT, 0);
    const lines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xe6f0e8 }));
    mesh.add(lines);
    const rim = new THREE.Mesh(new THREE.BufferGeometry(), rimMaterial());
    rim.rotation.y = Math.PI / 2;
    mesh.add(rim);
    const sheen = new THREE.Mesh(new THREE.PlaneGeometry(TILE_W, TILE_H), sheenMaterial());
    mesh.add(sheen);
    const stand = new THREE.Mesh(new THREE.BoxGeometry(TILE_W, STAND_H, 0.07), standMat);
    stand.position.set(0, STAND_H / 2, 0);
    // The tile and its stand turn together about the middle of the tile's back face, which sits just in front of the duck.
    const group = new THREE.Group();
    group.position.set(pl.x, 0, pl.z + TILE_Z);
    group.rotation.y = -YAW;
    group.add(mesh, stand);
    scene.add(group);
    tiles.push({ group, mesh, mat, edgeMat, edgeTopMat, lines, sheen, rim, stand, depth: 0 });
  });
  lastShown = '';
  showReading();

  let t0 = null;
  stage.setLoop(() => {
    controls.update();
    placeTags();
    if (!state.touched) {
      const now = performance.now() / 1000;
      if (t0 === null) t0 = now;
      state.mm = thicknessIntro(now - t0);
      showReading();
    }
  });
  stage.markReady({ lesson: 11, ducks: 3 });
}).catch((err) => {
  console.error(err);
  const status = $('status');
  if (status) {
    status.hidden = false;
    status.textContent = 'The ducks could not load. Reload the page.';
  }
});

const tagPoint = new THREE.Vector3();
const TAG_Y = TILE_H + FOOT + 0.025;
const DIM_UP = 0.03;
const dimA = new THREE.Vector3();
const dimB = new THREE.Vector3();
const dimC = new THREE.Vector3();
const dimD = new THREE.Vector3();
function placeTags() {
  const w = shot === 'og' ? 1200 : window.innerWidth;
  const h = shot === 'og' ? 630 : window.innerHeight;
  const sx = (v) => (v.x * 0.5 + 0.5) * w;
  const sy = (v) => (-v.y * 0.5 + 0.5) * h;
  // On a phone the tags under the two pieces line up, just below the lower of the two stands.
  let lowY = 0;
  if (TWO_UP && tiles.length === 2) {
    tiles.forEach((t) => {
      t.group.localToWorld(tagPoint.set(TILE_W / 2, 0, t.depth + 0.03)).project(view);
      lowY = Math.max(lowY, sy(tagPoint));
    });
  }
  tagEls.forEach((el, i) => {
    const pl = PLACES[i];
    const tile = i > 0 && tiles.length === 2 ? tiles[i - 1] : null;
    let x;
    let y;
    let anchor = 'translate(-50%, -100%)';
    if (TWO_UP) {
      if (tile) {
        // Under its piece, level with the other tag, with its left edge at the piece's left edge.
        tile.group.localToWorld(tagPoint.set(-TILE_W / 2, 0, 0)).project(view);
        x = sx(tagPoint);
        y = lowY + 12;
        anchor = 'translate(0, 0)';
      } else {
        // The open-air duck's tag sits to its right at about chest height, with a short line in.
        tagPoint.set(pl.x + 0.17, 0.17, pl.z).project(view);
        x = sx(tagPoint) + 12;
        y = sy(tagPoint);
        anchor = 'translate(0, -50%)';
      }
    } else {
      if (tile) tile.group.localToWorld(tagPoint.set(0, TAG_Y, tile.depth / 2));
      else tagPoint.set(pl.x, TAG_Y, pl.z);
      tagPoint.project(view);
      x = sx(tagPoint);
      y = sy(tagPoint);
    }
    el.style.transform = `translate(${x}px, ${y}px) ${anchor}`;
    el.classList.add('on');
  });
  if (tiles.length !== 2) return;
  const top = TILE_H + FOOT;
  dims.forEach((d, k) => {
    const tile = tiles[k];
    const at = (v, y, z) => tile.group.localToWorld(v.set(TILE_W / 2, y, z)).project(view);
    at(dimA, top, 0);
    at(dimB, top, tile.depth);
    at(dimC, top + DIM_UP, 0);
    at(dimD, top + DIM_UP, tile.depth);
    d.path.setAttribute('d', `M${sx(dimA)} ${sy(dimA)}L${sx(dimC)} ${sy(dimC)}M${sx(dimB)} ${sy(dimB)}L${sx(dimD)} ${sy(dimD)}M${sx(dimC)} ${sy(dimC)}L${sx(dimD)} ${sy(dimD)}`);
    // The size is plain text above the bracket line, never inside it.
    d.text.style.transform = `translate(${(sx(dimC) + sx(dimD)) / 2}px, ${Math.min(sy(dimC), sy(dimD)) - 4}px) translate(-50%, -100%)`;
  });
}

// An orthographic camera: parallel sight lines, so a duck does not get bigger for being nearer.
const ELEV = (TWO_UP ? LAY.elevDeg : 5) * Math.PI / 180;
const view = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 80);
const controls = new OrbitControls(view, renderer.domElement);
controls.enableDamping = true;
controls.enablePan = false;
controls.enableZoom = false;
controls.minPolarAngle = Math.PI / 2 - ELEV - 0.2;
controls.maxPolarAngle = Math.PI / 2 - ELEV + 0.2;
controls.minAzimuthAngle = -0.3;
controls.maxAzimuthAngle = 0.3;
stage.setRender(() => renderer.render(scene, view));

const TARGET_Y = 0.24;
function frameCamera() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const aspect = Math.max(0.3, w / h);
  const cardOpen = phone && document.body.classList.contains('card-open');
  const left = PLACES[0].x - 0.17;
  const right = PLACES[2].x + (TILE_W / 2) * Math.cos(YAW) + 0.07;
  let rowW = right - left + 0.03;
  const centreX = (left + right) / 2;
  let subjectH = 0.62;
  let heightShare;
  let widthShare;
  let spot;
  if (TWO_UP) {
    subjectH = PHONE_FRAME.subjectH;
    rowW = PHONE_FRAME.rowW;
  }
  if (shot === 'still') { heightShare = 0.8; widthShare = 0.8; spot = [0.5, 0.5]; }
  else if (shot) { heightShare = 0.84; widthShare = 0.86; spot = [0.5, 0.48]; }
  else if (cardOpen) { heightShare = 0.28; widthShare = 0.9; spot = [0.5, 0.285]; }
  else if (phone) { heightShare = PHONE_FRAME.heightShare; widthShare = PHONE_FRAME.widthShare; spot = [0.5, 0.612]; }
  else { heightShare = 0.53; widthShare = 0.66; spot = [0.385, 0.655]; }
  // Visible height in metres. Everything on screen is the same scale, so the ducks match.
  const worldH = frameWorldH(aspect, subjectH, rowW, heightShare, widthShare);
  view.left = (-worldH * aspect) / 2;
  view.right = (worldH * aspect) / 2;
  view.top = worldH / 2;
  view.bottom = -worldH / 2;
  const cx = TWO_UP ? 0 : centreX;
  const cy = TWO_UP ? 0.32 : TARGET_Y;
  view.position.set(cx, cy + 20 * Math.sin(ELEV), 20 * Math.cos(ELEV));
  const fullW = 1000 * aspect;
  view.setViewOffset(fullW, 1000, (0.5 - spot[0]) * fullW, (0.5 - spot[1]) * 1000, fullW, 1000);
  view.updateProjectionMatrix();
  controls.target.set(cx, cy, 0);
  controls.update();
}
frameCamera();
window.addEventListener('resize', frameCamera);
new MutationObserver(() => {
  document.body.classList.toggle('card-open', $('card').classList.contains('open'));
  frameCamera();
}).observe($('card'), { attributes: true, attributeFilter: ['class'] });
stage.setLoop(() => controls.update());
