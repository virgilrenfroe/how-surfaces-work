import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import {
  LAMP_X,
  LAMP_Z,
  NOISE,
  ROAD_L,
  ROAD_W,
  ROAD_Z0,
  SIDE,
  assetUrl,
  mulberry32,
} from './shared.mjs';

function tiled(loader, name, srgb, phone) {
  const texture = loader.load(assetUrl(`${name}.webp`));
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = phone ? 4 : 8;
  if (srgb) texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function worldUVMat(loader, base, phone, opts = {}) {
  const material = new THREE.MeshStandardMaterial({
    map: tiled(loader, `${base}_diff`, true, phone),
    normalMap: tiled(loader, `${base}_nor`, false, phone),
    roughnessMap: tiled(loader, `${base}_arm`, false, phone),
    color: opts.color || 0xffffff,
    roughness: 1,
  });
  const scale = opts.scale || 0.5;
  material.normalScale.set(opts.normalScale || 0.7, opts.normalScale || 0.7);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uWet = opts.retro.uWet;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vNw;')
      .replace('#include <project_vertex>', `#include <project_vertex>
      #ifdef USE_INSTANCING
        vW = (modelMatrix*instanceMatrix*vec4(transformed,1.0)).xyz; vNw = normalize(mat3(modelMatrix*instanceMatrix)*objectNormal);
      #else
        vW = (modelMatrix*vec4(transformed,1.0)).xyz; vNw = normalize(mat3(modelMatrix)*objectNormal);
      #endif`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vW; varying vec3 vNw; uniform float uWet;\n${opts.extraDecl || ''}`)
      .replace('void main() {', `vec2 wuv(){ vec3 a=abs(vNw); return (a.y>a.x&&a.y>a.z? vW.xz : (a.x>a.z? vW.zy : vW.xy))*${scale.toFixed(3)}; }\nvoid main() {`)
      .replaceAll('texture2D( map, vMapUv )', 'texture2D( map, wuv() )')
      .replaceAll('texture2D( roughnessMap, vRoughnessMapUv )', 'texture2D( roughnessMap, wuv() )')
      .replaceAll('texture2D( normalMap, vNormalMapUv )', 'texture2D( normalMap, wuv() )')
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, roughnessFactor*${opts.wetRough || 0.55}, uWet*${(opts.wetness ?? 1).toFixed(2)});\n${opts.extraRough || ''}`)
      .replace('#include <map_fragment>', `#include <map_fragment>\n diffuseColor.rgb *= mix(1.0, ${opts.wetDark || 0.65}, uWet*${(opts.wetness ?? 1).toFixed(2)});\n${opts.extraMap || ''}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${opts.extraEmissive || ''}`);
  };
  return material;
}

function chainTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d');
  g.strokeStyle = '#cfd3d6';
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(0, 64);
  g.lineTo(64, 0);
  g.lineTo(128, 64);
  g.lineTo(64, 128);
  g.closePath();
  g.stroke();
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.repeat.set(ROAD_L / 0.6, 3);
  return texture;
}

export function dressStreet({ block, loader, retro, phone, manager }) {
  const rand = mulberry32(0x51eed);
  const concrete = worldUVMat(loader, 'concrete_pavement', phone, { retro, color: 0x8a8a86, scale: 0.45 });
  const curbGeo = new THREE.BoxGeometry(0.3, 0.15, ROAD_L);
  for (const sx of [-1, 1]) {
    const curb = new THREE.Mesh(curbGeo, concrete);
    curb.position.set(sx * (ROAD_W / 2 + 0.15), 0.075, ROAD_Z0 + ROAD_L / 2);
    curb.castShadow = true;
    curb.receiveShadow = true;
    block.add(curb);
  }
  const walk = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.15, ROAD_L), concrete);
  walk.position.set(SIDE * (ROAD_W / 2 + 2.0), 0.075, ROAD_Z0 + ROAD_L / 2);
  walk.receiveShadow = true;
  block.add(walk);
  const grass = worldUVMat(loader, 'sparse_grass', phone, {
    retro, color: 0x4f5a48, scale: 0.35, wetDark: 0.8, wetRough: 0.8,
  });
  const verge = new THREE.Mesh(new THREE.BoxGeometry(16, 0.1, ROAD_L), grass);
  verge.position.set(-SIDE * (ROAD_W / 2 + 8.3), 0.05, ROAD_Z0 + ROAD_L / 2);
  verge.receiveShadow = true;
  block.add(verge);

  const buildings = [];
  let bz = ROAD_Z0 + 8;
  while (bz < 28) {
    const w = 7 + rand() * 6;
    const h = 5 + Math.floor(rand() * 3) * 3;
    const d = 8 + rand() * 3;
    buildings.push({ w, h, d, z: bz + w / 2 });
    bz += w + 1.5 + rand() * 2;
  }
  const brick = worldUVMat(loader, 'brick_wall_02', phone, {
    retro,
    color: 0xffffff,
    scale: 0.42,
    wetDark: 0.8,
    wetness: 0.6,
    normalScale: 0.35,
    extraDecl: `${NOISE}float isWin = 0.0;
float winMask(vec3 p, vec3 n, out float lit){ vec2 q = (abs(n.x)>0.5? p.zy : p.xy); vec2 cell = floor(vec2(q.x/1.6, (q.y-1.1)/2.6)); vec2 f = fract(vec2(q.x/1.6,(q.y-1.1)/2.6));
    float m = step(0.32,f.x)*step(f.x,0.68)*step(0.34,f.y)*step(f.y,0.72)*step(1.2,q.y)*step(abs(n.y),0.5);
    lit = step(0.62, h21(cell+vec2(floor(p.z/9.0),0.0)*7.0)); return m; }`,
    extraRough: 'roughnessFactor = mix(roughnessFactor, 0.04, isWin);',
    extraMap: 'float lit; float wm = winMask(vW, vNw, lit); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.02,0.025,0.035), wm); isWin = wm;',
    extraEmissive: `float lit2; float wm2 = winMask(vW, vNw, lit2); { vec2 q2=(abs(vNw.x)>0.5? vW.zy : vW.xy); vec2 f2=fract(vec2(q2.x/2.2,(q2.y-0.9)/3.0)); float grad = mix(0.55,1.0,smoothstep(0.25,0.78,f2.y)); float curtain = step(0.5,h21(floor(vec2(q2.x/2.2,(q2.y-0.9)/3.0))+1.7)) * smoothstep(0.5,0.47,abs(f2.x-0.5)-0.12);
 totalEmissiveRadiance += wm2*lit2*vec3(1.0,0.55,0.22)*0.42*grad*(1.0-0.45*curtain); }`,
  });
  const row = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), brick, buildings.length);
  const dummy = new THREE.Object3D();
  buildings.forEach((b, i) => {
    dummy.position.set(SIDE * (ROAD_W / 2 + 3.7 + b.d / 2), b.h / 2, b.z);
    dummy.scale.set(b.d, b.h, b.w);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    row.setMatrixAt(i, dummy.matrix);
    row.setColorAt(i, new THREE.Color().setHSL(0.04, 0.22, 0.38 + rand() * 0.1));
  });
  row.castShadow = true;
  row.receiveShadow = true;
  row.computeBoundingSphere();
  block.add(row);

  const fenceTex = chainTexture();
  const fence = new THREE.Mesh(
    new THREE.PlaneGeometry(ROAD_L, 1.8),
    new THREE.MeshStandardMaterial({
      map: fenceTex,
      alphaTest: 0.4,
      metalness: 0.7,
      roughness: 0.45,
      color: 0x9aa0a4,
      side: THREE.DoubleSide,
    }),
  );
  fence.rotation.y = Math.PI / 2;
  fence.position.set(-SIDE * (ROAD_W / 2 + 9), 0.95, ROAD_Z0 + ROAD_L / 2);
  block.add(fence);

  const lampHeads = LAMP_Z.map((z) => new THREE.Vector3(LAMP_X, 3.4, z));
  const lampLights = [];
  for (const z of LAMP_Z) {
    const spot = new THREE.SpotLight(0xffb36a, 45, 20, 1.25, 0.8, 2);
    spot.position.set(LAMP_X, 3.4, z);
    spot.target.position.set(LAMP_X - 1.4, 0, z);
    spot.castShadow = false;
    block.add(spot, spot.target);
    lampLights.push(spot);
  }

  const gltf = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder);
  const shrubs = [];
  for (let i = 0; i < (phone ? 10 : 14); i += 1) {
    shrubs.push({
      pos: new THREE.Vector3(-SIDE * (ROAD_W / 2 + 2.8 + rand() * 4.2), 0.1, -36 + i * 4.2),
      rot: rand() * Math.PI * 2,
      scale: 1.3 + rand() * 1.2,
    });
  }
  gltf.load(assetUrl('shrub_03.glb'), (gltfScene) => {
    gltfScene.scene.updateMatrixWorld(true);
    gltfScene.scene.traverse((obj) => {
      if (!obj.isMesh) return;
      const mesh = new THREE.InstancedMesh(obj.geometry, obj.material, shrubs.length);
      shrubs.forEach((p, i) => {
        const matrix = new THREE.Matrix4().compose(
          p.pos,
          new THREE.Quaternion().setFromEuler(new THREE.Euler(0, p.rot, 0)),
          new THREE.Vector3(p.scale, p.scale, p.scale),
        );
        matrix.multiply(obj.matrixWorld);
        mesh.setMatrixAt(i, matrix);
      });
      mesh.castShadow = true;
      mesh.computeBoundingSphere();
      block.add(mesh);
    });
  });
  gltf.load(assetUrl('street_lamp_01.glb'), (gltfScene) => {
    const box = new THREE.Box3().setFromObject(gltfScene.scene);
    gltfScene.scene.updateMatrixWorld(true);
    gltfScene.scene.traverse((obj) => {
      if (!obj.isMesh) return;
      const mat = obj.material;
      const name = mat.name || '';
      if (/_glass$|_bulb$/i.test(name)) {
        mat.emissive = new THREE.Color(0xffb36a);
        mat.emissiveIntensity = /bulb/i.test(name) ? 8 : 1.4;
        if (/_glass$/i.test(name)) {
          mat.transparent = true;
          mat.opacity = 0.55;
          mat.depthWrite = false;
        }
      }
      const mesh = new THREE.InstancedMesh(obj.geometry, mat, LAMP_Z.length);
      LAMP_Z.forEach((z, i) => {
        const matrix = new THREE.Matrix4().compose(
          new THREE.Vector3(LAMP_X, 0.15, z),
          new THREE.Quaternion(),
          new THREE.Vector3(1, 1, 1),
        );
        matrix.multiply(obj.matrixWorld);
        mesh.setMatrixAt(i, matrix);
      });
      mesh.castShadow = true;
      mesh.computeBoundingSphere();
      block.add(mesh);
    });
    lampLights.forEach((spot, i) => {
      const y = 0.15 + box.max.y - 0.62;
      spot.position.set(LAMP_X, y, LAMP_Z[i]);
      spot.target.position.set(LAMP_X - 0.8, 0, LAMP_Z[i]);
      lampHeads[i].set(LAMP_X, y, LAMP_Z[i]);
    });
  });

  return { lampHeads, lampLights };
}
