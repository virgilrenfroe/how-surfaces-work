import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ROAD_W } from './shared.mjs';

const WIN_W = 0.92;
const WIN_H = 1.38;
const FACE_X = ROAD_W / 2 + 3.7;

function box(w, h, d, x, y, z) {
  const geo = new THREE.BoxGeometry(w, h, d);
  geo.translate(x, y, z);
  return geo;
}

function frameGeometry() {
  const t = 0.055;
  const depth = 0.07;
  const parts = [
    box(depth, WIN_H + t, t, -depth * 0.35, 0, -WIN_W / 2),
    box(depth, WIN_H + t, t, -depth * 0.35, 0, WIN_W / 2),
    box(depth, t, WIN_W + t, -depth * 0.35, WIN_H / 2, 0),
    box(depth + 0.04, t * 1.15, WIN_W + 0.16, -depth * 0.55, -WIN_H / 2, 0),
  ];
  const geo = mergeGeometries(parts);
  parts.forEach((part) => part.dispose());
  return geo;
}

function paneGeometry(x) {
  const geo = new THREE.PlaneGeometry(WIN_W - 0.1, WIN_H - 0.1);
  geo.rotateY(-Math.PI / 2);
  geo.translate(x, 0, 0);
  return geo;
}

function curtainTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const g = canvas.getContext('2d');
  // A shallow warm room: darker ceiling, a soft back wall, no full-pane wash.
  const wash = g.createLinearGradient(0, 0, 0, 256);
  wash.addColorStop(0, '#1a100c');
  wash.addColorStop(0.22, '#3a2418');
  wash.addColorStop(0.7, '#5a3a22');
  wash.addColorStop(1, '#2a1a12');
  g.fillStyle = wash;
  g.fillRect(0, 0, 128, 256);
  const lamp = g.createRadialGradient(64, 36, 4, 64, 48, 90);
  lamp.addColorStop(0, 'rgba(255, 214, 150, 0.7)');
  lamp.addColorStop(0.45, 'rgba(200, 120, 60, 0.18)');
  lamp.addColorStop(1, 'rgba(0, 0, 0, 0)');
  g.fillStyle = lamp;
  g.fillRect(0, 0, 128, 256);
  g.fillStyle = 'rgba(8, 4, 2, 0.72)';
  g.fillRect(0, 0, 18, 256);
  g.fillRect(110, 0, 18, 256);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function hash(i) {
  const n = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return n - Math.floor(n);
}

/**
 * One window size, set into the street face: a frame and sill in front of the
 * brick, glass that mirrors the night, and a warm room behind some of them.
 */
export function addFacadeWindows(block, buildings) {
  const places = [];
  const lit = [];
  buildings.forEach((b) => {
    const z0 = b.z - b.w / 2 + 0.7;
    const z1 = b.z + b.w / 2 - 0.7;
    for (let z = z0 + WIN_W / 2; z < z1 - 0.2; z += 2.15) {
      for (let y = 1.65; y + WIN_H / 2 < b.h - 0.45; y += 2.7) {
        const index = places.length;
        places.push(new THREE.Vector3(FACE_X - 0.02, y, z));
        if (hash(index) > 0.58) lit.push(places.length - 1);
      }
    }
  });
  if (!places.length) return;

  const dummy = new THREE.Object3D();
  const placeAll = (mesh, indices) => {
    indices.forEach((index, slot) => {
      const p = places[index];
      dummy.position.copy(p);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      mesh.setMatrixAt(slot, dummy.matrix);
    });
    mesh.computeBoundingSphere();
    block.add(mesh);
  };

  const frames = new THREE.InstancedMesh(
    frameGeometry(),
    new THREE.MeshStandardMaterial({ color: 0x2c3036, roughness: 0.48, metalness: 0.22 }),
    places.length,
  );
  placeAll(frames, places.map((_, i) => i));

  const glass = new THREE.InstancedMesh(
    paneGeometry(-0.028),
    new THREE.MeshPhysicalMaterial({
      color: 0x9eb6cc,
      roughness: 0.04,
      metalness: 0,
      ior: 1.5,
      transparent: true,
      opacity: 0.5,
      envMapIntensity: 2.4,
      depthWrite: false,
    }),
    places.length,
  );
  glass.renderOrder = 2;
  placeAll(glass, places.map((_, i) => i));

  if (lit.length) {
    const room = new THREE.InstancedMesh(
      paneGeometry(-0.01),
      new THREE.MeshStandardMaterial({
        color: 0x1a0c06,
        emissive: 0xffc48a,
        emissiveMap: curtainTexture(),
        emissiveIntensity: 0.72,
        roughness: 1,
      }),
      lit.length,
    );
    placeAll(room, lit);
  }
}
