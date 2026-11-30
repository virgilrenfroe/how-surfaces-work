import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const Q = new URLSearchParams(location.search);
const CAR = Q.get('car') || 'generic';
const VIEW = Q.get('view') || 'hero';          // hero | drive
const TM = Q.get('tm') || 'aces';
const WET = Q.has('wet') ? +Q.get('wet') : 1;
const BARE = Q.get('bare') === '1';            // car-only test patch (no roadside dressing)
const PHONE = innerWidth / innerHeight < 0.85;
const DPR = Math.min(devicePixelRatio || 1, PHONE ? 1.5 : 2);
const REFL_RES = PHONE ? 0.35 : 0.5;
const hud = document.getElementById('hud');
if (Q.get('hud') === '0') hud.style.display = 'none';

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(DPR);
renderer.setSize(innerWidth, innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = TM === 'aces' ? THREE.ACESFilmicToneMapping : THREE.AgXToneMapping;
renderer.toneMappingExposure = +(Q.get('exp') || (TM === 'aces' ? 1.35 : 1.6));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const manager = new THREE.LoadingManager();
const texLoader = new THREE.TextureLoader(manager);
const scene = new THREE.Scene();
const FOG = new THREE.Color(0x0a0f18);
scene.fog = new THREE.FogExp2(FOG, 0.03);

// ---------- shared GLSL ----------
const NOISE = /* glsl */`
float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.0-2.0*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),u.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),u.x), u.y); }
float fbm(vec2 p){ float a=0.5, s=0.0; for(int i=0;i<4;i++){ s+=a*vnoise(p); p*=2.03; a*=0.5; } return s; }
// puddle mask on the road plane (x across, z along). More water in the gutters and wheel ruts.
float puddleMask(vec2 xz, float wet){
  float n = fbm(xz*vec2(0.33,0.16)+vec2(3.1,7.7));
  float gutter = smoothstep(2.7, 3.45, abs(xz.x));
  float rut = exp(-pow((abs(xz.x)-1.75+0.55)*3.0,2.0)) + exp(-pow((abs(xz.x)-1.75-0.55)*3.0,2.0));
  float t = 0.66 - 0.16*gutter - 0.07*rut;
  return smoothstep(t, t+0.05, n) * step(0.01, wet);
}
float fresnelWater(float c){ c=clamp(c,0.0,1.0); float n=1.33; float s2=(1.0-c*c)/(n*n); float ct=sqrt(max(0.0,1.0-s2));
  float rs=(c-n*ct)/(c+n*ct), rp=(n*c-ct)/(n*c+ct); return 0.5*(rs*rs+rp*rp); }
`;

// ---------- environment: dim moonlit HDR + lamp cards, prefiltered once ----------
const pmrem = new THREE.PMREMGenerator(renderer);
const LAMP_Z = [-22, -6, 10];
const SIDE = 1; // buildings, sidewalk and lamps on the right (+x) so they sit behind the car in the hero view
const LAMP_X = 4.25 * SIDE;
let hdrTex;
function buildEnvironment(carPos) {
  const env = new THREE.Scene();
  const sky = new THREE.Mesh(new THREE.SphereGeometry(60, 48, 24),
    new THREE.MeshBasicMaterial({ map: hdrTex, side: THREE.BackSide, color: new THREE.Color(0.10, 0.115, 0.16), fog: false }));
  env.add(sky);
  // dark ground hemisphere so the lower half isn't golf-course green
  const ground = new THREE.Mesh(new THREE.CircleGeometry(60, 32), new THREE.MeshBasicMaterial({ color: 0x07080b }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.6; env.add(ground);
  const card = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 5.6, 2.6) });
  for (const h of lampHeads) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.35), card); m.position.set(h.x - carPos.x, h.y + 0.1, h.z - carPos.z); m.rotation.x = Math.PI / 2; env.add(m); }
  const win = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.0, 0.45) });
  for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.2), win); m.position.set(SIDE * 11 - carPos.x, 2 + (i % 3) * 3, -30 + i * 4.5 - carPos.z); m.rotation.y = -SIDE * Math.PI / 2; env.add(m); }
  const rt = pmrem.fromScene(env, 0.0, 0.1, 200);
  scene.environment = rt.texture;
  scene.environmentIntensity = +(Q.get('env') || 1.6);
}

// ---------- the road block (positioned by a matrix, like the lesson) ----------
const block = new THREE.Group();
block.matrixAutoUpdate = false;
block.matrix.identity();
scene.add(block);

function tex(name, srgb, rx = 1, ry = 1) {
  const t = texLoader.load(`./assets/${name}.webp`);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry);
  t.anisotropy = PHONE ? 4 : 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const ROAD_W = 7, ROAD_L = 110, ROAD_Z0 = -70;

// eye + headlight uniforms shared by every retroreflective surface
const retro = { uEye: { value: new THREE.Vector3() }, uLampA: { value: new THREE.Vector3() }, uLampB: { value: new THREE.Vector3() }, uWet: { value: WET } };

// Asphalt: Poly Haven asphalt_02 (CC0). Albedo scaled to ~0.12 dry, x0.55 wet; roughness 0.85 -> 0.35 wet -> 0.03 puddle.
const roadMat = new THREE.MeshStandardMaterial({
  map: tex('asphalt_02_diff', true, ROAD_W / 3.5, ROAD_L / 3.5),
  normalMap: tex('asphalt_02_nor', false, ROAD_W / 3.5, ROAD_L / 3.5),
  roughnessMap: tex('asphalt_02_arm', false, ROAD_W / 3.5, ROAD_L / 3.5),
  aoMap: null, color: new THREE.Color(0.42, 0.42, 0.42), roughness: 1, metalness: 0,
});
roadMat.normalScale.set(1.2, 1.2);
roadMat.onBeforeCompile = (s) => {
  Object.assign(s.uniforms, retro);
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;')
    .replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix*vec4(transformed,1.0)).xyz;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; uniform vec3 uEye,uLampA,uLampB; uniform float uWet;\n${NOISE}
  float paintMask(vec2 xz, out vec3 col){
    float ax=abs(xz.x); col=vec3(0.0);
    float yellow = step(0.06,ax)*step(ax,0.16);
    float edge = step(3.18,ax)*step(ax,3.30);
    float dash = 0.0; // two-lane road: double yellow + white edges
    float wear = smoothstep(0.30,0.55, fbm(xz*vec2(7.0,2.2)));
    float m = (yellow+edge)*wear;
    col = mix(vec3(0.78,0.78,0.74), vec3(0.80,0.56,0.12), yellow);
    return m; }
  `)
  .replace('#include <map_fragment>', `#include <map_fragment>
    float wetAmt = uWet;
    float pud = puddleMask(vW.xz, wetAmt) * wetAmt;
    vec3 pcol; float pm = paintMask(vW.xz, pcol);
    diffuseColor.rgb = mix(diffuseColor.rgb, pcol, pm);
    float darken = mix(1.0, 0.55, wetAmt*(1.0-pm*0.6));
    diffuseColor.rgb *= darken * mix(1.0, 0.7, pud);`)
  .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
    roughnessFactor = mix(roughnessFactor*0.95, 0.5, pm);
    roughnessFactor = mix(roughnessFactor, roughnessFactor*0.38, wetAmt);
    roughnessFactor = mix(roughnessFactor, 0.03, pud);`)
  .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
    normal = normalize(mix(normal, normalize(vNormal), clamp(pud + wetAmt*0.35,0.0,1.0)));`)
  .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
    // glass-bead lane paint: returns headlight toward an eye that sits near the lamp
    vec3 toE = normalize(uEye - vW);
    float al = max(dot(toE, normalize(uLampA - vW)), dot(toE, normalize(uLampB - vW)));
    float dl = min(distance(uLampA, vW), distance(uLampB, vW));
    float beam = smoothstep(-1.0, 2.0, vW.z - uLampA.z); // only ahead of the car
    totalEmissiveRadiance += pcol * pm * pow(max(al,0.0), 400.0) * 3.0 * beam / (1.0 + 0.02*dl*dl);`);
};
const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_W, ROAD_L, 1, 1), roadMat);
road.rotation.x = -Math.PI / 2; road.position.z = ROAD_Z0 + ROAD_L / 2; road.receiveShadow = true;
block.add(road);

// Puddle mirror: one extra low-res render, masked by the same puddle field, weighted by water Fresnel (n = 1.33).
let puddle = null;
if (WET > 0) {
  puddle = new Reflector(new THREE.PlaneGeometry(ROAD_W, ROAD_L), {
    textureWidth: Math.round(innerWidth * DPR * REFL_RES), textureHeight: Math.round(innerHeight * DPR * REFL_RES), clipBias: 0.003,
    shader: {
      name: 'PuddleShader',
      uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uWet: retro.uWet },
      vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW;
        #include <common>
        void main(){ vUv = textureMatrix*vec4(position,1.0); vW=(modelMatrix*vec4(position,1.0)).xyz; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `uniform sampler2D tDiffuse; uniform float uWet; varying vec4 vUv; varying vec3 vW;
        ${NOISE}
        #include <common>
        void main(){
          float pud = puddleMask(vW.xz, uWet);
          float film = uWet*0.35; // thin film everywhere when wet, full mirror in puddles
          float k = max(pud, film*0.5);
          if (k < 0.01) discard;
          vec3 V = normalize(cameraPosition - vW);
          float F = fresnelWater(V.y);
          vec2 wob = (vec2(vnoise(vW.xz*3.0), vnoise(vW.xz*3.0+9.1))-0.5)*0.012*(1.0-pud);
          vec4 uv = vUv; uv.xy += wob*uv.w;
          vec3 refl = texture2DProj(tDiffuse, uv).rgb;
          gl_FragColor = vec4(refl, clamp(F*k*1.15, 0.0, 1.0));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    },
  });
  puddle.material.transparent = true;
  puddle.material.depthWrite = false;
  puddle.rotation.x = -Math.PI / 2; puddle.position.set(0, 0.004, ROAD_Z0 + ROAD_L / 2);
  block.add(puddle);
}

// Curbs + sidewalk + verge
function worldUVMat(base, opts = {}) {
  const m = new THREE.MeshStandardMaterial({ map: tex(base + '_diff', true), normalMap: tex(base + '_nor', false), roughnessMap: tex(base + '_arm', false), color: opts.color || 0xffffff, roughness: 1 });
  const scale = opts.scale || 0.5;
  m.onBeforeCompile = (s) => {
    s.uniforms.uWet = retro.uWet;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vNw;')
      .replace('#include <project_vertex>', `#include <project_vertex>
      #ifdef USE_INSTANCING
        vW = (modelMatrix*instanceMatrix*vec4(transformed,1.0)).xyz; vNw = normalize(mat3(modelMatrix*instanceMatrix)*objectNormal);
      #else
        vW = (modelMatrix*vec4(transformed,1.0)).xyz; vNw = normalize(mat3(modelMatrix)*objectNormal);
      #endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW; varying vec3 vNw; uniform float uWet;\n${opts.extraDecl || ''}`)
      // world-space (box-projected) UVs so every instance tiles the same and no seams repeat
      .replace('void main() {', `vec2 wuv(){ vec3 a=abs(vNw); return (a.y>a.x&&a.y>a.z? vW.xz : (a.x>a.z? vW.zy : vW.xy))*${scale.toFixed(3)}; }\nvoid main() {`)
      .replaceAll('texture2D( map, vMapUv )', 'texture2D( map, wuv() )')
      .replaceAll('texture2D( roughnessMap, vRoughnessMapUv )', 'texture2D( roughnessMap, wuv() )')
      .replaceAll('texture2D( normalMap, vNormalMapUv )', 'texture2D( normalMap, wuv() )')
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, roughnessFactor*${opts.wetRough || 0.55}, uWet*${(opts.wetness ?? 1).toFixed(2)});\n${opts.extraRough || ''}`)
      .replace('#include <map_fragment>', `#include <map_fragment>\n diffuseColor.rgb *= mix(1.0, ${opts.wetDark || 0.65}, uWet*${(opts.wetness ?? 1).toFixed(2)});\n${opts.extraMap || ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${opts.extraEmissive || ''}`);
  };
  return m;
}
const concrete = worldUVMat('concrete_pavement', { color: 0x8a8a86, scale: 0.45 });
const curbGeo = new THREE.BoxGeometry(0.3, 0.15, ROAD_L);
for (const sx of [-1, 1]) { const c = new THREE.Mesh(curbGeo, concrete); c.position.set(sx * (ROAD_W / 2 + 0.15), 0.075, ROAD_Z0 + ROAD_L / 2); c.castShadow = c.receiveShadow = true; block.add(c); }
const walk = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.15, ROAD_L), concrete);
walk.position.set(SIDE * (ROAD_W / 2 + 0.3 + 1.7), 0.075, ROAD_Z0 + ROAD_L / 2); walk.receiveShadow = true; block.add(walk);
const grassMat = worldUVMat('sparse_grass', { color: 0x4f5a48, scale: 0.35, wetDark: 0.8, wetRough: 0.8 });
const verge = new THREE.Mesh(new THREE.BoxGeometry(16, 0.1, ROAD_L), grassMat);
verge.position.set(-SIDE * (ROAD_W / 2 + 0.3 + 8), 0.05, ROAD_Z0 + ROAD_L / 2); verge.receiveShadow = true; block.add(verge);
const far = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshStandardMaterial({ color: 0x0c0e10, roughness: 1 }));
far.rotation.x = -Math.PI / 2; far.position.y = -0.01; far.receiveShadow = true; scene.add(far);

// Buildings: ONE InstancedMesh, brick (Poly Haven brick_wall_02, CC0) in world-space UVs, lit windows from a per-cell hash,
// per-instance tint via instanceColor. One draw call for the whole row.
const BUILD = [];
let bz = ROAD_Z0;
while (bz < 30) { const w = 7 + Math.random() * 6, h = 5 + Math.floor(Math.random() * 3) * 3, d = 8 + Math.random() * 3; BUILD.push({ w, h, d, z: bz + w / 2 }); bz += w + 1.5 + Math.random() * 2; }
const brick = worldUVMat('brick_wall_02', {
  color: 0xffffff, scale: 0.42, wetDark: 0.8, wetness: 0.6,
  extraDecl: NOISE + `float isWin = 0.0;
float winMask(vec3 p, vec3 n, out float lit){ vec2 q = (abs(n.x)>0.5? p.zy : p.xy); vec2 cell = floor(vec2(q.x/2.2, (q.y-0.9)/3.0)); vec2 f = fract(vec2(q.x/2.2,(q.y-0.9)/3.0));
    float m = step(0.22,f.x)*step(f.x,0.78)*step(0.25,f.y)*step(f.y,0.78)*step(0.9,q.y)*step(abs(n.y),0.5);
    lit = step(0.7, h21(cell+floor(p.x*0.0)+vec2(floor(p.z/9.0),0.0)*7.0)); return m; }`,
  extraRough: `roughnessFactor = mix(roughnessFactor, 0.04, isWin);`,
  extraMap: `float lit; float wm = winMask(vW, vNw, lit); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.015,0.018,0.022), wm); isWin = wm;`,
  extraEmissive: `float lit2; float wm2 = winMask(vW, vNw, lit2); { vec2 q2=(abs(vNw.x)>0.5? vW.zy : vW.xy); vec2 f2=fract(vec2(q2.x/2.2,(q2.y-0.9)/3.0)); float grad = mix(0.55,1.0,smoothstep(0.25,0.78,f2.y)); float curtain = step(0.5,h21(floor(vec2(q2.x/2.2,(q2.y-0.9)/3.0))+1.7)) * smoothstep(0.5,0.47,abs(f2.x-0.5)-0.12);
 totalEmissiveRadiance += wm2*lit2*vec3(1.0,0.42,0.12)*0.32*grad*(1.0-0.6*curtain)*(0.5+0.5*h21(floor(vW.zy*0.45)+3.0)); }`,
});
const bldg = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), brick, BUILD.length);
const dummy = new THREE.Object3D();
BUILD.forEach((b, i) => { dummy.position.set(SIDE * (ROAD_W / 2 + 3.7 + b.d / 2), b.h / 2, b.z); dummy.scale.set(b.d, b.h, b.w); dummy.rotation.set(0, 0, 0); dummy.updateMatrix(); bldg.setMatrixAt(i, dummy.matrix);
  bldg.setColorAt(i, new THREE.Color().setHSL(0.03 + Math.random() * 0.04, 0.25, 0.32 + Math.random() * 0.12)); });
bldg.castShadow = bldg.receiveShadow = true; block.add(bldg);

// Chain-link fence on the verge: one alpha-tested plane + instanced posts
function chainTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.strokeStyle = '#cfd3d6'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, 64); g.lineTo(64, 0); g.lineTo(128, 64); g.lineTo(64, 128); g.closePath(); g.stroke();
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}
const fenceTex = chainTexture(); fenceTex.repeat.set(ROAD_L / 0.06 / 10, 1.8 / 0.06 / 10);
const fence = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_L, 1.8), new THREE.MeshStandardMaterial({ map: fenceTex, alphaTest: 0.4, metalness: 0.7, roughness: 0.45, color: 0x9aa0a4, side: THREE.DoubleSide }));
fence.rotation.y = Math.PI / 2; fence.position.set(-SIDE * (ROAD_W / 2 + 9), 0.95, ROAD_Z0 + ROAD_L / 2); fence.castShadow = true; block.add(fence);
const postCount = Math.floor(ROAD_L / 3);
const fposts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.03, 0.03, 1.9, 6), new THREE.MeshStandardMaterial({ color: 0x8a9094, metalness: 0.8, roughness: 0.4 }), postCount);
for (let i = 0; i < postCount; i++) { dummy.position.set(-SIDE * (ROAD_W / 2 + 9), 0.95, ROAD_Z0 + i * 3); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); fposts.setMatrixAt(i, dummy.matrix); }
block.add(fposts);

// Signs: one InstancedMesh, per-instance atlas tile + per-instance retroreflective class (Type I / III / XI)
const TYPE = { I: 70, III: 250, XI: 580 };
const SIGNS = [ { z: 7, tile: 0, ra: TYPE.I }, { z: 15, tile: 1, ra: TYPE.III }, { z: 23, tile: 2, ra: TYPE.XI } ];
function signAtlas() {
  const c = document.createElement('canvas'); c.width = 1536; c.height = 512; const g = c.getContext('2d');
  g.clearRect(0, 0, 1536, 512);
  // tile 0: speed limit
  g.fillStyle = '#f4f4ef'; g.strokeStyle = '#111'; g.lineWidth = 14; roundRect(g, 76, 16, 360, 480, 28); g.fill(); g.stroke();
  g.fillStyle = '#111'; g.textAlign = 'center'; g.font = 'bold 74px Arial, sans-serif'; g.fillText('SPEED', 256, 120); g.fillText('LIMIT', 256, 200); g.font = 'bold 230px Arial, sans-serif'; g.fillText('25', 256, 430);
  // tile 1: curve warning diamond
  g.save(); g.translate(768, 256); g.rotate(Math.PI / 4); g.fillStyle = '#f2b705'; g.strokeStyle = '#111'; g.lineWidth = 14; roundRect(g, -170, -170, 340, 340, 26); g.fill(); g.stroke(); g.restore();
  g.strokeStyle = '#111'; g.lineWidth = 34; g.lineCap = 'butt'; g.beginPath(); g.moveTo(730, 380); g.lineTo(730, 270); g.quadraticCurveTo(730, 200, 800, 190); g.stroke();
  g.fillStyle = '#111'; g.beginPath(); g.moveTo(800, 140); g.lineTo(860, 190); g.lineTo(800, 240); g.fill();
  // tile 2: guide sign
  g.fillStyle = '#0f6b3a'; g.strokeStyle = '#f4f4ef'; g.lineWidth = 12; roundRect(g, 1040, 110, 480, 290, 26); g.fill(); g.stroke();
  g.fillStyle = '#f4f4ef'; g.font = 'bold 88px Arial, sans-serif'; g.textAlign = 'center'; g.fillText('Shore Rd', 1280, 230); g.font = 'bold 110px Arial, sans-serif'; g.fillText('→', 1280, 350);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function roundRect(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
const signGeo = new THREE.PlaneGeometry(0.9, 0.9);
signGeo.setAttribute('aTile', new THREE.InstancedBufferAttribute(new Float32Array(SIGNS.map((s) => s.tile)), 1));
signGeo.setAttribute('aRa', new THREE.InstancedBufferAttribute(new Float32Array(SIGNS.map((s) => s.ra)), 1));
const signMat = new THREE.MeshStandardMaterial({ map: signAtlas(), alphaTest: 0.5, roughness: 0.45, metalness: 0, side: THREE.DoubleSide });
signMat.onBeforeCompile = (s) => {
  Object.assign(s.uniforms, retro, { uXi: { value: TYPE.XI } });
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aTile; attribute float aRa; varying float vRa; varying vec3 vW; varying float vFront;')
    .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = vec2((vMapUv.x + aTile)/3.0, vMapUv.y);')
    .replace('#include <project_vertex>', `#include <project_vertex>\nvRa = aRa; vW = (modelMatrix*instanceMatrix*vec4(transformed,1.0)).xyz;`);
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vRa; varying vec3 vW; uniform vec3 uEye,uLampA,uLampB; uniform float uXi;')
    .replace('#include <map_fragment>', `#include <map_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb = vec3(0.32,0.33,0.34);`)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      if (gl_FrontFacing) {
        vec3 toE = normalize(uEye - vW);
        float al = max(dot(toE, normalize(uLampA - vW)), dot(toE, normalize(uLampB - vW)));
        float d = distance(uLampA, vW);
        float pic = pow(max(al,0.0), 260.0);                     // observation-angle falloff
        totalEmissiveRadiance += diffuseColor.rgb * (vRa/uXi) * pic * 60.0 / (1.0 + d*d*0.35);
      }`);
};
const signs = new THREE.InstancedMesh(signGeo, signMat, SIGNS.length);
const posts = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.035, 0.035, 2.4, 8), new THREE.MeshStandardMaterial({ color: 0x9aa3a8, metalness: 0.9, roughness: 0.35 }), SIGNS.length);
SIGNS.forEach((s, i) => {
  dummy.position.set(ROAD_W / 2 + 1.0, 1.2, s.z); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 1); dummy.updateMatrix(); posts.setMatrixAt(i, dummy.matrix);
  dummy.position.set(ROAD_W / 2 + 1.0, 2.05, s.z - 0.05); dummy.rotation.set(0, Math.PI + 0.12, 0); dummy.updateMatrix(); signs.setMatrixAt(i, dummy.matrix);
});
signs.castShadow = posts.castShadow = true; block.add(signs, posts);

// Shrubs: Poly Haven shrub_03 (CC0) as InstancedMesh per primitive, per-instance tint
const gltfLoader = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder).setDRACOLoader(new DRACOLoader().setDecoderPath('https://cdn.jsdelivr.net/npm/three@0.170.0/examples/jsm/libs/draco/gltf/'));
function instanceModel(url, placements, onEach) {
  gltfLoader.load(url, (g) => {
    g.scene.updateMatrixWorld(true);
    g.scene.traverse((o) => {
      if (!o.isMesh) return;
      const im = new THREE.InstancedMesh(o.geometry, o.material, placements.length);
      placements.forEach((p, i) => { const m = new THREE.Matrix4().compose(p.pos, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, p.rot, 0)), new THREE.Vector3().setScalar(p.scale)); m.multiply(o.matrixWorld); im.setMatrixAt(i, m); if (p.tint) im.setColorAt(i, p.tint); });
      im.castShadow = true; im.receiveShadow = true; if (onEach) onEach(im, o); block.add(im);
    });
  });
}
const shrubs = [];
for (let i = 0; i < 18; i++) shrubs.push({ pos: new THREE.Vector3(-SIDE * (ROAD_W / 2 + 2.6 + Math.random() * 5.5), 0.1, -40 + i * 3.6 + Math.random() * 2), rot: Math.random() * 6.28, scale: 1.4 + Math.random() * 1.6, tint: new THREE.Color().setHSL(0.22 + Math.random() * 0.06, 0.25, 0.35 + Math.random() * 0.25) });
if (!BARE) instanceModel('./assets/shrub_03.glb', shrubs);

// Street lamps: Poly Haven street_lamp_02 (CC0), instanced, with a real SpotLight under each head.
const lampHeads = [];
const lampLights = [];
for (const z of LAMP_Z) {
  const sp = new THREE.SpotLight(0xffb36a, 45, 20, 1.25, 0.8, 2);
  sp.position.set(LAMP_X - SIDE * 1.7, 6.5, z); sp.target.position.set(LAMP_X - SIDE * 2.4, 0, z); sp.castShadow = false;
  block.add(sp, sp.target); lampLights.push(sp); lampHeads.push(sp.position.clone());
}
if (!BARE) gltfLoader.load('./assets/street_lamp_01.glb', (g) => {
  // Poly Haven street_lamp_01: 3.87 m cast-iron post lantern, used at true scale on the sidewalk
  const box = new THREE.Box3().setFromObject(g.scene);
  window.__lampBox = { min: box.min.toArray(), max: box.max.toArray() };
  g.scene.updateMatrixWorld(true);
  g.scene.traverse((o) => {
    if (!o.isMesh) return;
    const mat = o.material;
    if (/_glass$|_bulb$/i.test(mat.name || '')) { mat.emissive = new THREE.Color(0xffb36a); mat.emissiveIntensity = /bulb/i.test(mat.name) ? 40 : 2.2; if (/_glass$/i.test(mat.name)) { mat.transparent = true; mat.opacity = 0.55; mat.depthWrite = false; } }
    const im = new THREE.InstancedMesh(o.geometry, mat, LAMP_Z.length);
    LAMP_Z.forEach((z, i) => { const m = new THREE.Matrix4().compose(new THREE.Vector3(LAMP_X, 0.15, z), new THREE.Quaternion(), new THREE.Vector3(1, 1, 1)); m.multiply(o.matrixWorld); im.setMatrixAt(i, m); });
    im.castShadow = true; block.add(im);
  });
  lampLights.forEach((sp, i) => { sp.position.set(LAMP_X, 0.15 + box.max.y - 0.62, LAMP_Z[i]); sp.target.position.set(LAMP_X - SIDE * 0.6, 0, LAMP_Z[i]); lampHeads[i].copy(sp.position); });
  placeGlows();
});

// Moon: a direction (w = 0). Shadow-casting key, cool and dim.
const MOON_DIR = new THREE.Vector4(-0.45, -0.62, -0.64, 0); // w = 0: direction, unaffected by translation
const moon = new THREE.DirectionalLight(0xa9bcff, 0.6);
moon.castShadow = true; moon.shadow.mapSize.setScalar(PHONE ? 1024 : 2048);
Object.assign(moon.shadow.camera, { left: -14, right: 14, top: 14, bottom: -14, near: 1, far: 70 });
moon.shadow.bias = -0.0004; moon.shadow.normalBias = 0.02;
scene.add(moon, moon.target);
const hemi = new THREE.HemisphereLight(0x223047, 0x050506, 0.35); scene.add(hemi);

// glow sprites (fake bloom, no post pass)
function glowTexture() { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d'); const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.12, 'rgba(255,255,255,0.55)'); r.addColorStop(0.35, 'rgba(255,255,255,0.12)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
const GLOW = glowTexture();
function glow(color, size, strength = 1) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color: new THREE.Color(color).multiplyScalar(strength), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false })); s.scale.setScalar(size); return s; }
const lampGlows = LAMP_Z.map(() => { const s = glow(0xffc27a, 1.3, 1.1); block.add(s); return s; });
function placeGlows() { lampGlows.forEach((s, i) => s.position.copy(lampHeads[i]).add(new THREE.Vector3(0, 0.05, 0))); }
placeGlows();

// ---------- the car ----------
// Only the shipped sedan lives in this folder. The other candidates from the study (Khronos Car Concept,
// three.js Ferrari, Kenney) are not committed here; see BRIEF.md for their sources and licenses.
const CARS = {
  generic: { url: './assets/generic-sedan.meshopt.glb', yaw: Math.PI, front: 1, len: null },
};
const cfg = CARS[CAR] || CARS.generic;
const car = new THREE.Group(); 
const CAR_POS = new THREE.Vector3(1.75, 0, 0); // right lane, facing +z
car.position.copy(CAR_POS);
block.add(car);

const PAINT = new THREE.Color(Q.get('paint') || '#7d8794');
function flakeNormal() { // tiny random normals = metallic flake sparkle under the clear coat
  const n = 256, d = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) { const x = (Math.random() - 0.5) * 0.5, y = (Math.random() - 0.5) * 0.5, z = Math.sqrt(1 - x * x - y * y); d[i * 4] = (x * 0.5 + 0.5) * 255; d[i * 4 + 1] = (y * 0.5 + 0.5) * 255; d[i * 4 + 2] = (z * 0.5 + 0.5) * 255; d[i * 4 + 3] = 255; }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(30, 30); t.needsUpdate = true; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; return t;
}
const FLAKE = flakeNormal();
const R = {
  paint: () => new THREE.MeshPhysicalMaterial({ color: PAINT, metalness: 0.55, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.03, normalMap: FLAKE, normalScale: new THREE.Vector2(0.18, 0.18), envMapIntensity: 1.0 }),
  glass: () => new THREE.MeshPhysicalMaterial({ color: 0x05070a, metalness: 0, roughness: 0.02, ior: 1.5, specularIntensity: 1, transparent: true, opacity: 0.82, envMapIntensity: 1.4, depthWrite: false }),
  chrome: () => new THREE.MeshStandardMaterial({ color: 0xd8dade, metalness: 1, roughness: 0.12 }),
  rim: () => new THREE.MeshStandardMaterial({ color: 0x9aa0a6, metalness: 1, roughness: 0.28 }),
  tire: () => new THREE.MeshStandardMaterial({ color: 0x101011, metalness: 0, roughness: 0.82 }),
  trim: () => new THREE.MeshStandardMaterial({ color: 0x0b0b0c, metalness: 0, roughness: 0.55 }),
  head: () => new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff3dc, emissiveIntensity: 9, roughness: 0.05 }),
  tail: () => new THREE.MeshStandardMaterial({ color: 0x5a0000, emissive: 0xff1a0a, emissiveIntensity: 5, roughness: 0.1 }),
};
function classify(meshName, matName) {
  const s = (meshName + ' ' + matName).toLowerCase();
  if (/headlight|projector|^lights /.test(s)) return 'head';
  if (/brake|taillight|lights_red|signallight/.test(s)) return 'tail';
  if (/glass|window|windshield/.test(s)) return 'glass';
  if (/tire|tyre|tread|tireside/.test(s)) return 'tire';
  if (/rim|metal_gray|disc|chrome|mirror\b|hardware/.test(s)) return 'rim';
  if (/paint|body_color|\bbody\b/.test(s)) return 'paint';
  return null;
}
const headMeshes = [];
gltfLoader.load(cfg.url, (g) => {
  const root = g.scene; root.rotation.y = cfg.yaw; root.updateMatrixWorld(true);
  let box = new THREE.Box3().setFromObject(root); const size = box.getSize(new THREE.Vector3());
  const k = cfg.len ? cfg.len / Math.max(size.x, size.z) : 1; root.scale.setScalar(k); root.updateMatrixWorld(true);
  box = new THREE.Box3().setFromObject(root); const c = box.getCenter(new THREE.Vector3());
  root.position.set(-c.x, -box.min.y, -c.z); root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true; o.receiveShadow = true;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    const out = mats.map((m) => {
      const kind = classify(o.name, m.name || '');
      if (CAR === 'generic') return genericRecipe(o, m, kind);
      if (CAR === 'kenney') { const p = new THREE.MeshPhysicalMaterial({ map: m.map, color: 0xffffff, roughness: 0.4, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.05 }); return p; }
      if (CAR === 'concept') return conceptRecipe(o, m, kind);
      return ferrariRecipe(o, m, kind);
    });
    o.material = Array.isArray(o.material) ? out : out[0];
    if (/head/.test(classifyName(o))) headMeshes.push(o);
  });
  car.add(root);
  addContactShadow(box);
  placeHeadlights(root);
  ready();
});
function classifyName(o) { const m = Array.isArray(o.material) ? o.material[0] : o.material; return m.userData.kind || ''; }
function tag(m, kind) { m.userData.kind = kind; return m; }
function genericRecipe(o, m, kind) {
  if (/optics/i.test(m.name)) { // photographic lamp atlas: lenses glow through their own texture
    const e = new THREE.MeshStandardMaterial({ map: m.map, emissiveMap: m.map, emissive: 0xffffff, emissiveIntensity: 3.5, roughness: 0.06, metalness: 0 });
    return tag(e, 'head');
  }
  if (/glass/i.test(m.name)) return tag(R.glass(), 'glass');
  if (/wheel/i.test(m.name)) { const w = new THREE.MeshStandardMaterial({ map: m.map, metalnessMap: m.metalnessMap, roughnessMap: m.roughnessMap, metalness: 1, roughness: 1 }); return tag(w, 'tire'); }
  // body atlas: saturated texels are paint -> recolor + clear coat; the rest (rubber trim, grille, AO) stays
  const p = new THREE.MeshPhysicalMaterial({ map: m.map, metalnessMap: m.metalnessMap, roughnessMap: m.roughnessMap, metalness: 1, roughness: 1, clearcoat: 1, clearcoatRoughness: 0.03, normalMap: FLAKE, normalScale: new THREE.Vector2(0.15, 0.15) });
  p.onBeforeCompile = (s) => {
    s.uniforms.uPaint = { value: PAINT };
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uPaint; float isPaint;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        { vec3 c = diffuseColor.rgb; float mx=max(c.r,max(c.g,c.b)), mn=min(c.r,min(c.g,c.b)); isPaint = smoothstep(0.08,0.2, mx-mn);
          float l = dot(c, vec3(0.2126,0.7152,0.0722)); diffuseColor.rgb = mix(c, uPaint * clamp(l/0.32, 0.0, 1.6), isPaint); }`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(min(metalnessFactor,0.2), 0.55, isPaint);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(max(roughnessFactor,0.5), 0.38, isPaint);')
      .replace('#include <clearcoat_normal_fragment_begin>', '#include <clearcoat_normal_fragment_begin>')
      .replace('material.clearcoat = clearcoat;', 'material.clearcoat = clearcoat * isPaint;');
  };
  return tag(p, 'paint');
}
function conceptRecipe(o, m, kind) {
  if (kind === 'head') { m.emissive = new THREE.Color(0xfff3dc); m.emissiveIntensity = 9; return tag(m, 'head'); }
  if (/signal/i.test(m.name)) { m.emissive = new THREE.Color(0xff8a1a); m.emissiveIntensity = 0.6; return tag(m, ''); }
  if (kind === 'tail') { m.emissive = new THREE.Color(0xff1a0a); m.emissiveIntensity = 5; return tag(m, 'tail'); }
  if (kind === 'glass') { const gm = R.glass(); return tag(gm, 'glass'); }
  if (/signal/i.test(m.name)) { m.emissive = new THREE.Color(0xff8a1a); m.emissiveIntensity = 0.6; return tag(m, ''); }
  if (/tire/i.test(m.name)) return tag(R.tire(), 'tire');
  if (/^rim/i.test(m.name)) return tag(R.rim(), 'rim');
  if (kind === 'paint') { const p = R.paint(); return tag(p, 'paint'); }
  if (m.isMeshPhysicalMaterial && m.transmission > 0) { m.transmission = 0; m.transparent = true; m.opacity = 0.85; }
  return tag(m, kind || '');
}
function ferrariRecipe(o, m, kind) {
  const n = (o.name + ' ' + m.name).toLowerCase();
  if (/^lights|projector/.test(n)) return tag(R.head(), 'head');
  if (/lights_red|brakes|taillight/.test(n)) return tag(R.tail(), 'tail');
  if (/glass/.test(n)) return tag(R.glass(), 'glass');
  if (/^body/.test(n)) return tag(R.paint(), 'paint');
  if (/^rim|^trim/.test(n)) return tag(R.chrome(), 'rim');
  if (/^tire/.test(n)) return tag(R.tire(), 'tire');
  return tag(m, '');
}

function addContactShadow(box) {
  const c = document.createElement('canvas'); c.width = 128; c.height = 256; const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 128, 10, 64, 128, 120); g.fillStyle = '#000'; g.fillRect(0, 0, 128, 256); r.addColorStop(0, 'rgb(235,235,235)'); r.addColorStop(0.55, 'rgb(150,150,150)'); r.addColorStop(1, 'rgb(0,0,0)');
  g.save(); g.translate(64,128); g.scale(1, 1.9); g.translate(-64,-128); g.fillStyle = r; g.fillRect(0, -128, 128, 512); g.restore();
  const t = new THREE.CanvasTexture(c);
  const s = box.getSize(new THREE.Vector3());
  const m = new THREE.Mesh(new THREE.PlaneGeometry(s.x * 1.25, s.z * 1.12), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, color: 0x000000, opacity: 1 }));
  m.material.alphaMap = t; m.material.map = null;
  m.rotation.x = -Math.PI / 2; m.position.y = 0.012; m.renderOrder = 1; car.add(m);
}

// Headlights: lens centres measured from the lens meshes in car space, then carried into the world by the road matrix as POINTS (w = 1).
const LAMPS_LOCAL = [new THREE.Vector4(-0.6, 0.65, 2.1, 1), new THREE.Vector4(0.6, 0.65, 2.1, 1)];
const heads = [0, 1].map(() => { const s = new THREE.SpotLight(0xfff1dc, 260, 45, 0.36, 0.55, 2); s.castShadow = false; scene.add(s, s.target); return s; });
const headGlows = [0, 1].map(() => { const s = glow(0xfff4e6, 0.9, 1.6); scene.add(s); return s; });
const tailGlows = [0, 1].map(() => { const s = glow(0xff2a10, 0.5, 0.9); scene.add(s); return s; });
let TAILS_LOCAL = [new THREE.Vector4(-0.6, 0.85, -2.1, 1), new THREE.Vector4(0.6, 0.85, -2.1, 1)];
function placeHeadlights(root) {
  car.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(car.matrixWorld).invert();
  const v = new THREE.Vector3(); const L = [new THREE.Vector3(), new THREE.Vector3()], T = [new THREE.Vector3(), new THREE.Vector3()]; const ln = [0, 0], tn = [0, 0];
  const box = new THREE.Box3().setFromObject(root);
  root.traverse((o) => {
    if (!o.isMesh) return; const kind = classifyName(o); if (kind !== 'head' && kind !== 'tail') return;
    const pos = o.geometry.attributes.position; const m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
    for (let i = 0; i < pos.count; i += 1) { v.fromBufferAttribute(pos, i).applyMatrix4(m); const side = v.x < 0 ? 0 : 1;
      if (kind === 'head' && v.z > box.max.z - car.position.z - 0.7 && v.y < 1.0) { L[side].add(v); ln[side]++; }
      if (v.z < box.min.z - car.position.z + 0.6 && v.y > 0.4) { T[side].add(v); tn[side]++; } }
  });
  [0, 1].forEach((i) => { if (ln[i]) { L[i].divideScalar(ln[i]); LAMPS_LOCAL[i].set(L[i].x, L[i].y, L[i].z + 0.05, 1); } if (tn[i]) { T[i].divideScalar(tn[i]); TAILS_LOCAL[i] = new THREE.Vector4(T[i].x, T[i].y, T[i].z - 0.05, 1); } });
  window.__lamps = { head: LAMPS_LOCAL.map((p) => p.toArray().map((x) => +x.toFixed(3))), tail: TAILS_LOCAL.map((p) => p.toArray().map((x) => +x.toFixed(3))) };
}
const FWD = new THREE.Vector4(0, -0.06, 1, 0); // beam aim: a DIRECTION (w = 0), slight down-tilt
const tmp4 = new THREE.Vector4();
function updateLights() {
  car.updateMatrixWorld(true);
  const M = car.matrixWorld; // = road matrix (block) x car placement
  heads.forEach((s, i) => {
    tmp4.copy(LAMPS_LOCAL[i]).applyMatrix4(M); s.position.set(tmp4.x, tmp4.y, tmp4.z);       // w = 1 -> translated
    const d = FWD.clone().applyMatrix4(M); // w = 0 -> rotated only
    s.target.position.set(tmp4.x + d.x * 20, tmp4.y + d.y * 20, tmp4.z + d.z * 20);
    headGlows[i].position.set(tmp4.x, tmp4.y, tmp4.z + 0.03);
  });
  tailGlows.forEach((s, i) => { tmp4.copy(TAILS_LOCAL[i]).applyMatrix4(M); s.position.set(tmp4.x, tmp4.y, tmp4.z); });
  retro.uLampA.value.copy(heads[0].position); retro.uLampB.value.copy(heads[1].position);
  // moon: direction transforms with w = 0
  const md = MOON_DIR.clone().applyMatrix4(block.matrixWorld);
  moon.target.position.copy(CAR_POS); moon.position.set(CAR_POS.x - md.x * 30, -md.y * 30, CAR_POS.z - md.z * 30);
}

// volumetric beam hint: additive cones, very faint (reads as light in haze)
const beamMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  uniforms: { uCol: { value: new THREE.Color(1.0, 0.93, 0.8) }, uK: { value: PHONE ? 0.05 : 0.06 } },
  vertexShader: `varying float vT; varying vec3 vN; varying vec3 vV; void main(){ vT = 1.0 - (position.y/14.0 + 0.5); vec4 mv = modelViewMatrix*vec4(position,1.0); vN = normalize(normalMatrix*normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix*mv; }`,
  fragmentShader: `uniform vec3 uCol; uniform float uK; varying float vT; varying vec3 vN; varying vec3 vV; void main(){ float rim = pow(abs(dot(vN,vV)),1.5); float a = uK*rim*(1.0-vT)*(1.0-vT)*smoothstep(0.0,0.08,vT); gl_FragColor = vec4(uCol*a,1.0); }` });
const beamGeo = new THREE.ConeGeometry(2.6, 14, 24, 1, true); beamGeo.translate(0, -7, 0); beamGeo.rotateX(-Math.PI / 2 + 0.06);
const beams = [0, 1].map(() => { const b = new THREE.Mesh(beamGeo, beamMat); b.renderOrder = 3; scene.add(b); return b; });

// ---------- sky ----------
new RGBELoader(manager).load('./assets/moonlit_golf_512.hdr', (t) => {
  t.mapping = THREE.EquirectangularReflectionMapping; hdrTex = t;
  scene.background = t; scene.backgroundIntensity = 0.05; scene.backgroundRotation.y = 2.6;
});

// ---------- camera ----------
const camera = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.1, 300);
function mmToFov(mm) { return THREE.MathUtils.radToDeg(2 * Math.atan(12 / mm)); } // vertical fov for a 36x24 frame
function frame() {
  const c = CAR_POS;
  if (VIEW === 'drive') {
    camera.fov = PHONE ? 62 : mmToFov(30);
    camera.position.set(c.x - 1.3, PHONE ? 1.9 : 1.6, c.z - 7.5); camera.lookAt(c.x + 0.2, 0.8, c.z + 14);
  } else if (PHONE) {
    camera.fov = 50; camera.position.set(c.x - 3.3, 1.55, c.z + 7.6); camera.lookAt(c.x - 0.1, 0.55, c.z - 0.6);
  } else {
    camera.fov = mmToFov(40); camera.position.set(c.x - 4.6, 1.2, c.z + 6.4); camera.lookAt(c.x + 0.4, 0.55, c.z - 1.2);
  }
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
}
frame();
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight, false); frame(); });

let modelReady = false, assetsReady = false;
manager.onLoad = () => { assetsReady = true; };
function ready() { modelReady = true; }
let envBuilt = false;
let frames = 0;
function tick() {
  if (hdrTex && (assetsReady || BARE) && !envBuilt) { buildEnvironment(CAR_POS); envBuilt = true; }
  updateLights();
  beams.forEach((b, i) => { b.position.copy(heads[i].position); b.lookAt(heads[i].target.position); b.rotateX(Math.PI / 2); b.rotateX(-Math.PI / 2); });
  retro.uEye.value.copy(camera.position);
  renderer.render(scene, camera);
  if (modelReady && assetsReady && envBuilt) { frames++; if (frames === 4) { window.__ready = true; report(); } }
  requestAnimationFrame(tick);
}
function report() {
  const i = renderer.info; hud.textContent = `${CAR} ${VIEW} ${TM} dpr ${DPR}  calls ${i.render.calls}  tris ${(i.render.triangles / 1000).toFixed(0)}k  tex ${i.memory.textures}  geo ${i.memory.geometries}`;
  window.__info = { calls: i.render.calls, tris: i.render.triangles, textures: i.memory.textures, geometries: i.memory.geometries, programs: i.programs.length, dpr: DPR, lamps: window.__lamps };
}
// frame timing: render N frames synchronously with a GPU flush between (relative numbers only on a software GL box)
window.__bench = (n = 30) => { const gl = renderer.getContext(); const t0 = performance.now(); for (let k = 0; k < n; k++) { renderer.render(scene, camera); gl.finish(); } return (performance.now() - t0) / n; };
tick();
