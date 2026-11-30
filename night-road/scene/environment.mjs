import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { assetUrl } from './shared.mjs';

/**
 * One prefiltered night: the moonlit sky, dimmed and blue, plus warm cards
 * at the street lamps so clearcoat and glass have something to reflect.
 */
export function loadNightSky(manager) {
  return new Promise((resolve, reject) => {
    new RGBELoader(manager).load(assetUrl('moonlit_golf_512.hdr'), (texture) => {
      texture.mapping = THREE.EquirectangularReflectionMapping;
      resolve(texture);
    }, undefined, reject);
  });
}

export function buildNightEnvironment(renderer, { hdr, lampHeads, carPos }) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = new THREE.Scene();
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(60, 48, 24),
    new THREE.MeshBasicMaterial({
      map: hdr,
      side: THREE.BackSide,
      color: new THREE.Color(0.10, 0.115, 0.16),
      fog: false,
    }),
  );
  env.add(sky);
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(60, 32),
    new THREE.MeshBasicMaterial({ color: 0x07080b }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.6;
  env.add(ground);
  const card = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 5.6, 2.6) });
  for (const head of lampHeads) {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.35), card);
    panel.position.set(head.x - carPos.x, head.y + 0.1, head.z - carPos.z);
    panel.rotation.x = Math.PI / 2;
    env.add(panel);
  }
  const win = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.6, 1.0, 0.45) });
  for (let i = 0; i < 14; i += 1) {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.2), win);
    panel.position.set(11 - carPos.x, 2 + (i % 3) * 3, -30 + i * 4.5 - carPos.z);
    panel.rotation.y = -Math.PI / 2;
    env.add(panel);
  }
  const target = pmrem.fromScene(env, 0, 0.1, 200);
  pmrem.dispose();
  env.traverse((obj) => {
    if (obj.isMesh) {
      obj.geometry.dispose();
      if (obj.material !== card && obj.material !== win) obj.material.dispose();
    }
  });
  card.dispose();
  win.dispose();
  return target.texture;
}
