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
  exposure: 0.82,
  shotExposure: 1.22,
});
const { renderer, scene, camera, shot } = stage;
scene.background = new THREE.Color(shot ? 0xb7c0c8 : 0x8e98a2);
scene.fog = new THREE.Fog(shot ? 0xb7c0c8 : 0x8e98a2, 28, 90);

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

const groundUniforms = {
  uKind: { value: 0 },
  uRho: { value: 0.82 },
  uGain: { value: shot ? 1.15 : 1 },
};
const groundMat = new THREE.ShaderMaterial({
  side: THREE.DoubleSide,
  uniforms: groundUniforms,
  vertexShader: `
    uniform float uKind;
    varying vec3 vW;
    float drift(vec2 xz) {
      float a = sin(xz.x * 0.16) * cos(xz.y * 0.09);
      float b = sin(xz.x * 0.41 + xz.y * 0.27);
      float rut = smoothstep(0.55, 0.0, abs(abs(xz.x) - 2.6));
      rut += smoothstep(0.4, 0.0, abs(abs(xz.x) - 6.4));
      return a * 0.38 + b * 0.14 - rut * 0.07;
    }
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      if (uKind < 1.5) wp.y += drift(wp.xz);
      vW = wp.xyz;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `,
  fragmentShader: `
    precision highp float;
    uniform float uKind;
    uniform float uRho;
    uniform float uGain;
    varying vec3 vW;
    float drift(vec2 xz) {
      float a = sin(xz.x * 0.16) * cos(xz.y * 0.09);
      float b = sin(xz.x * 0.41 + xz.y * 0.27);
      float rut = smoothstep(0.55, 0.0, abs(abs(xz.x) - 2.6));
      rut += smoothstep(0.4, 0.0, abs(abs(xz.x) - 6.4));
      return a * 0.38 + b * 0.14 - rut * 0.07;
    }
    void main() {
      vec3 col;
      float grain = fract(sin(dot(vW.xz, vec2(41.3, 19.7))) * 12543.2);
      if (uKind < 0.5) {
        col = vec3(0.46, 0.5, 0.56);
        vec2 e = vec2(0.45, 0.0);
        vec3 n = normalize(vec3(drift(vW.xz - e.xy) - drift(vW.xz + e.xy), 0.55, drift(vW.xz - e.yx) - drift(vW.xz + e.yx)));
        col *= 0.42 + 0.85 * max(dot(n, normalize(vec3(-0.4, 0.72, -0.3))), 0.0);
        col *= 0.92 + 0.1 * grain;
      } else if (uKind < 1.5) {
        col = mix(vec3(0.22, 0.25, 0.28), vec3(0.42, 0.46, 0.5), clamp((uRho - 0.55) / 0.2, 0.0, 1.0));
        col += vec3(0.55, 0.62, 0.7) * pow(1.0 - max(normalize(vW - cameraPosition).y, 0.0), 3.0) * 0.16;
        col *= 0.94 + 0.08 * grain;
      } else if (uKind < 2.5) {
        col = vec3(0.045, 0.045, 0.048) * (0.85 + 0.3 * grain);
      } else if (uKind < 3.5) {
        col = vec3(0.55, 0.54, 0.5);
        float seam = step(0.94, fract(vW.x * 0.22)) + step(0.94, fract(vW.z * 0.22));
        col *= mix(1.0, 0.72, clamp(seam, 0.0, 1.0));
        col *= 0.94 + 0.08 * grain;
      } else {
        col = mix(vec3(0.12, 0.22, 0.08), vec3(0.28, 0.4, 0.16), grain);
      }
      gl_FragColor = vec4(col * uGain, 1.0);
    }
  `,
});
const ground = new THREE.Mesh(
  new THREE.PlaneGeometry(phone ? 90 : 160, phone ? 120 : 380, phone ? 28 : 64, phone ? 40 : 140),
  groundMat,
);
ground.rotation.x = -Math.PI / 2;
ground.position.y = 0;
scene.add(ground);

const cols = layout.cols;
const rows = layout.rows;
const pitchX = 1.92;
const pitchZ = 5.4;
const tilt = -Math.PI / 2 - 0.46;
const dummy = new THREE.Object3D();
const frontGeo = new THREE.PlaneGeometry(1.72, 1.02);
const backGeo = new THREE.PlaneGeometry(1.6, 0.9);
const frameGeo = new THREE.PlaneGeometry(1.84, 1.12);
const postGeo = new THREE.CylinderGeometry(0.05, 0.055, 1.08, 6);
function cellTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 160;
  const g = canvas.getContext('2d');
  g.fillStyle = '#10283a';
  g.fillRect(0, 0, 256, 160);
  for (let y = 6; y < 150; y += 38) {
    for (let x = 6; x < 246; x += 32) {
      g.fillStyle = '#1b4568';
      g.fillRect(x, y, 26, 32);
      g.strokeStyle = '#0b1c2a';
      g.strokeRect(x, y, 26, 32);
    }
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
const frontMat = new THREE.MeshLambertMaterial({ color: 0xffffff, map: cellTexture() });
const backMat = new THREE.MeshLambertMaterial({
  color: 0xf7f4ef,
  emissive: 0xfff8f2,
  emissiveIntensity: 1.15,
  side: THREE.DoubleSide,
});
const postMat = new THREE.MeshLambertMaterial({ color: 0x3e4348 });
const fronts = new THREE.InstancedMesh(frontGeo, frontMat, layout.panels);
const backs = new THREE.InstancedMesh(backGeo, backMat, layout.panels);
const frameMat = new THREE.MeshLambertMaterial({ color: 0x2e3338, side: THREE.DoubleSide });
const frames = new THREE.InstancedMesh(frameGeo, frameMat, layout.panels);
const postCount = rows * 4;
const posts = new THREE.InstancedMesh(postGeo, postMat, postCount);
const railGeo = new THREE.BoxGeometry((cols - 1) * pitchX + 1.85, 0.05, 0.07);
const railMat = new THREE.MeshLambertMaterial({ color: 0x5c636a });
const rails = new THREE.InstancedMesh(railGeo, railMat, rows * 2);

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
    dummy.translateZ(-0.035);
    dummy.updateMatrix();
    backs.setMatrixAt(i, dummy.matrix);
    dummy.position.set(x, 1.22, z);
    dummy.rotation.set(tilt, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    dummy.translateZ(-0.012);
    dummy.updateMatrix();
    frames.setMatrixAt(i, dummy.matrix);
    dummy.position.set(x, 1.22, z);
    dummy.rotation.set(tilt, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    dummy.translateZ(0.02);
    dummy.updateMatrix();
    fronts.setMatrixAt(i, dummy.matrix);
  }
}
let postIndex = 0;
const halfRow = ((cols - 1) * pitchX) / 2;
for (let r = 0; r < rows; r += 1) {
  const z = -r * pitchZ;
  for (const [dz, y] of [[0.38, 0.78], [-0.22, 1.02]]) {
    const rail = new THREE.Object3D();
    rail.position.set(0, y, z + dz);
    rail.updateMatrix();
    rails.setMatrixAt(r * 2 + (dz > 0 ? 0 : 1), rail.matrix);
  }
  const postsX = [-halfRow, -halfRow / 3, halfRow / 3, halfRow];
  for (const x of postsX) {
    dummy.position.set(x, 0.54, z + 0.08);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    posts.setMatrixAt(postIndex, dummy.matrix);
    postIndex += 1;
  }
}
scene.add(fronts, backs, frames, posts, rails);

const watch = new THREE.Group();
watch.position.set(watchX, 1.22, watchZ);
watch.rotation.set(tilt, 0, 0);
const coral = new THREE.MeshLambertMaterial({
  color: 0xff5a1f,
  emissive: 0xff5a1f,
  emissiveIntensity: 0.7,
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

const plinth = new THREE.Mesh(
  new THREE.CylinderGeometry(0.16, 0.17, 0.06, 16),
  new THREE.MeshLambertMaterial({ color: 0x8d9094 }),
);
plinth.position.set(3.4, 0.16, 4.2);
plinth.scale.set(1, 2.4, 1);
scene.add(plinth);
const ice = new THREE.Mesh(
  new THREE.BoxGeometry(0.28, 0.16, 0.2),
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `
      varying vec3 vN;
      varying vec3 vW;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vW = wp.xyz;
        vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      varying vec3 vN;
      varying vec3 vW;
      void main() {
        vec3 V = normalize(cameraPosition - vW);
        float fres = pow(1.0 - max(dot(normalize(vN), V), 0.0), 2.0);
        vec3 col = mix(vec3(0.72, 0.84, 0.92), vec3(0.96, 0.98, 1.0), fres);
        gl_FragColor = vec4(col, 0.62 + fres * 0.3);
      }
    `,
  }),
);
ice.position.set(3.4, 0.32, 4.2);
scene.add(ice);
if (ICE_ALBEDO !== null) ice.visible = false;

const $ = (id) => document.getElementById(id);
const guide = $('guide-rows');
guide.innerHTML = GROUND_CHOICES.map((choice) => (
  `<tr data-ground="${choice.id}"><td>${choice.label}</td><td>${formatRange(choice)}</td></tr>`
)).join('');
$('envelope-note').textContent = `Fresh snow guidance is the single value 0.82. It lies inside a separate late-winter description of snow, ${SNOW_ENVELOPE.min.toFixed(2)}–${SNOW_ENVELOPE.max.toFixed(2)}. The ice block has no albedo number.`;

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
  const kinds = { freshSnow: 0, wetSnow: 1, dryAsphalt: 2, concrete: 3, grass: 4 };
  groundUniforms.uKind.value = kinds[choice.id];
  groundUniforms.uRho.value = rho;
  backMat.color.setScalar(0.12 + rho * 0.88);
  backMat.emissive.setScalar(0.2 + rho * 0.8);
  backMat.emissiveIntensity = 0.05 + rho * (shot ? 0.85 : 0.42);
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

camera.position.set(shot ? 7 : 5.5, shot ? 3.4 : 2.7, shot ? 8 : 7.2);
const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(shot ? -2 : -1, shot ? 1.1 : 1.15, shot ? -16 : -12);
controls.enableDamping = true;
controls.maxPolarAngle = Math.PI * 0.48;
controls.minDistance = 2;
controls.maxDistance = 80;
controls.update();

let ready = false;
stage.setLoop(() => {
  controls.update();
  if (!ready) {
    ready = true;
    stage.markReady({ lesson: 14, panels: layout.panels, clumps: layout.clumps, ice: ICE_ALBEDO });
  }
});
