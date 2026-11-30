import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const PAINT = new THREE.Color('#d7e2ee');

function flakeNormal() {
  const n = 128;
  const data = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i += 1) {
    const x = (Math.random() - 0.5) * 0.45;
    const y = (Math.random() - 0.5) * 0.45;
    const z = Math.sqrt(Math.max(0.05, 1 - x * x - y * y));
    data[i * 4] = (x * 0.5 + 0.5) * 255;
    data[i * 4 + 1] = (y * 0.5 + 0.5) * 255;
    data[i * 4 + 2] = (z * 0.5 + 0.5) * 255;
    data[i * 4 + 3] = 255;
  }
  const texture = new THREE.DataTexture(data, n, n);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(22, 22);
  texture.needsUpdate = true;
  texture.colorSpace = THREE.NoColorSpace;
  return texture;
}

function glassMaterial() {
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0xd7ecff,
    metalness: 0,
    roughness: 0.01,
    ior: 1.5,
    specularIntensity: 1,
    transparent: true,
    opacity: 0.78,
    envMapIntensity: 3.4,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  glass.userData.kind = 'glass';
  return glass;
}

function bodyMaterial(flake) {
  const paint = new THREE.MeshPhysicalMaterial({
    metalness: 1,
    roughness: 1,
    clearcoat: 1,
    clearcoatRoughness: 0.02,
    normalMap: flake,
    normalScale: new THREE.Vector2(0.12, 0.12),
    envMapIntensity: 1.8,
  });
  paint.onBeforeCompile = (shader) => {
    shader.uniforms.uPaint = { value: PAINT };
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uPaint; float isPaint;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        { vec3 c = diffuseColor.rgb; float mx=max(c.r,max(c.g,c.b)), mn=min(c.r,min(c.g,c.b));
          float l = dot(c, vec3(0.2126,0.7152,0.0722));
          float sat = mx - mn;
          isPaint = max(smoothstep(0.08, 0.18, sat), smoothstep(0.045, 0.12, l) * (1.0 - smoothstep(0.62, 0.9, l)));
          vec3 lifted = uPaint * clamp(0.9 + l * 0.8, 0.9, 1.75);
          diffuseColor.rgb = mix(c, lifted, isPaint); }`)
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(min(metalnessFactor,0.15), 0.48, isPaint);')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(max(roughnessFactor,0.45), 0.26, isPaint);')
      .replace('material.clearcoat = clearcoat;', 'material.clearcoat = clearcoat * isPaint;');
  };
  paint.userData.kind = 'paint';
  return paint;
}

/**
 * Load the sedan. Lens centres come back in the parent group's space, as points.
 * Glass stays a clear-material mirror at index 1.5, tinted but not a black panel.
 * Paint is lifted so the clear coat is not sitting on a crushed base.
 */
export function loadSedan({ manager, carGroup, block, url }) {
  const loader = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder);
  const flake = flakeNormal();
  const paintFor = new Map();
  return new Promise((resolve, reject) => {
    loader.load(url, (gltf) => {
      const root = gltf.scene;
      root.rotation.y = Math.PI;
      root.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(root);
      const center = box.getCenter(new THREE.Vector3());
      root.position.set(-center.x, -box.min.y, -center.z);
      root.updateMatrixWorld(true);
      root.traverse((obj) => {
        if (!obj.isMesh) return;
        const source = obj.material;
        const name = source?.name || '';
        obj.castShadow = true;
        obj.receiveShadow = true;
        if (/optics/i.test(name)) {
          obj.material = new THREE.MeshStandardMaterial({
            map: source.map,
            emissiveMap: source.map,
            emissive: 0xffffff,
            emissiveIntensity: 4.2,
            roughness: 0.05,
            metalness: 0,
          });
          obj.material.userData.kind = 'head';
          return;
        }
        if (/glass/i.test(name)) {
          obj.material = glassMaterial();
          obj.renderOrder = 2;
          return;
        }
        if (/wheel/i.test(name)) {
          obj.material = new THREE.MeshStandardMaterial({
            map: source.map,
            metalnessMap: source.metalnessMap,
            roughnessMap: source.roughnessMap,
            metalness: 1,
            roughness: 1,
          });
          return;
        }
        if (!paintFor.has(source.uuid)) {
          const paint = bodyMaterial(flake);
          paint.map = source.map;
          paint.metalnessMap = source.metalnessMap;
          paint.roughnessMap = source.roughnessMap;
          paintFor.set(source.uuid, paint);
        }
        obj.material = paintFor.get(source.uuid);
      });
      carGroup.add(root);
      block.updateMatrixWorld(true);
      resolve({ root, lamps: measureLenses(root, block) });
    }, undefined, reject);
  });
}

function measureLenses(root, block) {
  block.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(block.matrixWorld).invert();
  const samples = [];
  const v = new THREE.Vector3();
  root.traverse((obj) => {
    if (!obj.isMesh || obj.material.userData.kind !== 'head') return;
    const pos = obj.geometry.attributes.position;
    const matrix = new THREE.Matrix4().multiplyMatrices(inv, obj.matrixWorld);
    for (let i = 0; i < pos.count; i += 2) {
      samples.push(v.fromBufferAttribute(pos, i).applyMatrix4(matrix).clone());
    }
  });
  if (samples.length < 8) return [[1.13, 0.63, 1.95], [2.37, 0.63, 1.95]];
  let maxZ = -Infinity;
  for (const p of samples) maxZ = Math.max(maxZ, p.z);
  const front = samples.filter((p) => p.z > maxZ - 0.45 && p.y < 1.05 && p.y > 0.35);
  const pool = front.length > 8 ? front : samples;
  const mid = pool.reduce((sum, p) => sum + p.x, 0) / pool.length;
  const left = new THREE.Vector3();
  const right = new THREE.Vector3();
  let ln = 0;
  let rn = 0;
  for (const p of pool) {
    if (p.x < mid) {
      left.add(p);
      ln += 1;
    } else {
      right.add(p);
      rn += 1;
    }
  }
  if (!ln || !rn) return [[1.13, 0.63, 1.95], [2.37, 0.63, 1.95]];
  left.multiplyScalar(1 / ln);
  right.multiplyScalar(1 / rn);
  return [
    [left.x, left.y, left.z + 0.03],
    [right.x, right.y, right.z + 0.03],
  ];
}
