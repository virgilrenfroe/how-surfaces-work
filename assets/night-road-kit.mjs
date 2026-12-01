/**
 * Shared pieces of the night-road scene: the sedan and the split between
 * paint, glass, and lamps. Applied pages import this instead of copying the
 * loader. A later night-road pass can import it too.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

export const SEDAN_URL = new URL('../night-road/sedan.glb', import.meta.url);

export function splitBody(geo) {
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const idx = geo.index;
  const buckets = { paint: [], glass: [], head: [], tail: [] };
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let i = 0; i < idx.count; i += 3) {
    a.fromBufferAttribute(pos, idx.getX(i));
    b.fromBufferAttribute(pos, idx.getX(i + 1));
    c.fromBufferAttribute(pos, idx.getX(i + 2));
    n.fromBufferAttribute(nor, idx.getX(i));
    const y = (a.y + b.y + c.y) / 3;
    const z = (a.z + b.z + c.z) / 3;
    const x = Math.abs((a.x + b.x + c.x) / 3);
    let key = 'paint';
    if (z > 1.12 && n.z > 0.65 && y > 0.4 && y < 0.56 && x > 0.3 && x < 0.55) key = 'head';
    else if (z < -1.18 && n.z < -0.65 && y > 0.4 && y < 0.56 && x > 0.3 && x < 0.55) key = 'tail';
    else if (y > 0.58 && Math.abs(n.y) < 0.5 && z > -0.9 && z < 0.95) key = 'glass';
    buckets[key].push(i);
  }
  const out = {};
  for (const [key, tris] of Object.entries(buckets)) {
    const positions = [];
    const normals = [];
    for (const i of tris) {
      for (let k = 0; k < 3; k += 1) {
        const vi = idx.getX(i + k);
        positions.push(pos.getX(vi), pos.getY(vi), pos.getZ(vi));
        normals.push(nor.getX(vi), nor.getY(vi), nor.getZ(vi));
      }
    }
    const next = new THREE.BufferGeometry();
    next.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    next.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    out[key] = next;
  }
  return out;
}

export function sedanMaterials({ simple = false } = {}) {
  if (simple) {
    return {
      paint: new THREE.MeshLambertMaterial({ color: 0x1a2744 }),
      glass: new THREE.MeshLambertMaterial({ color: 0x243040 }),
      head: new THREE.MeshLambertMaterial({ color: 0xfff4cc, emissive: 0xfff1c2, emissiveIntensity: 0.8 }),
      tail: new THREE.MeshLambertMaterial({ color: 0xc41818, emissive: 0xff2222, emissiveIntensity: 0.6 }),
      tire: new THREE.MeshLambertMaterial({ color: 0x161616 }),
    };
  }
  return {
    paint: new THREE.MeshPhysicalMaterial({
      color: 0x1a2744,
      metalness: 0.12,
      roughness: 0.34,
      clearcoat: 1,
      clearcoatRoughness: 0.07,
    }),
    glass: new THREE.MeshPhysicalMaterial({
      color: 0x1c2836,
      metalness: 0,
      roughness: 0.2,
      ior: 1.5,
      transmission: 0.06,
      thickness: 0.2,
      transparent: true,
      opacity: 0.88,
      clearcoat: 0.55,
      clearcoatRoughness: 0.14,
    }),
    head: new THREE.MeshStandardMaterial({
      color: 0xfff4cc,
      emissive: 0xfff1c2,
      emissiveIntensity: 1.6,
      roughness: 0.18,
    }),
    tail: new THREE.MeshStandardMaterial({
      color: 0xc41818,
      emissive: 0xff2222,
      emissiveIntensity: 1.15,
      roughness: 0.32,
    }),
    tire: new THREE.MeshStandardMaterial({
      color: 0x161616,
      roughness: 0.94,
      metalness: 0.06,
    }),
  };
}

/** Average lamp positions in the parent group's local space. Returns [left, right]. */
export function lampCentroids(mesh, parent) {
  const pos = mesh.geometry.attributes.position;
  parent.updateMatrixWorld(true);
  const toParent = new THREE.Matrix4().copy(parent.matrixWorld).invert().multiply(mesh.matrixWorld);
  const left = new THREE.Vector3();
  const right = new THREE.Vector3();
  let ln = 0;
  let rn = 0;
  const local = new THREE.Vector3();
  const parked = new THREE.Vector3();
  for (let i = 0; i < pos.count; i += 1) {
    local.fromBufferAttribute(pos, i);
    parked.copy(local).applyMatrix4(toParent);
    if (local.x >= 0) {
      right.add(parked);
      rn += 1;
    } else {
      left.add(parked);
      ln += 1;
    }
  }
  if (!ln || !rn) return null;
  left.multiplyScalar(1 / ln);
  right.multiplyScalar(1 / rn);
  return [left, right];
}

export function mountSedan(carGroup, gltf, materials) {
  let headMesh = null;
  gltf.scene.traverse((obj) => {
    if (!obj.isMesh) return;
    if (obj.name.startsWith('wheel')) {
      obj.material = materials.tire;
      return;
    }
    if (obj.name !== 'body') return;
    const parts = splitBody(obj.geometry);
    for (const key of ['paint', 'glass', 'head', 'tail']) {
      if (!parts[key].getAttribute('position')?.count) continue;
      const mesh = new THREE.Mesh(parts[key], materials[key]);
      obj.add(mesh);
      if (key === 'head') headMesh = mesh;
    }
    obj.geometry.dispose();
    obj.material?.dispose?.();
    obj.geometry = new THREE.BufferGeometry();
  });
  carGroup.add(gltf.scene);
  return { headMesh };
}

export function loadSedan(carGroup, materials) {
  const loader = new GLTFLoader();
  return new Promise((resolve, reject) => {
    loader.load(SEDAN_URL.href, (gltf) => {
      resolve(mountSedan(carGroup, gltf, materials));
    }, undefined, reject);
  });
}
