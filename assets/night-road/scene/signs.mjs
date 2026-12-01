import * as THREE from 'three';

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

function signAtlas() {
  const canvas = document.createElement('canvas');
  canvas.width = 1536;
  canvas.height = 512;
  const g = canvas.getContext('2d');
  g.fillStyle = '#f4f4ef';
  g.strokeStyle = '#111';
  g.lineWidth = 14;
  roundRect(g, 76, 16, 360, 480, 28);
  g.fill();
  g.stroke();
  g.fillStyle = '#111';
  g.textAlign = 'center';
  g.font = 'bold 74px sans-serif';
  g.fillText('SPEED', 256, 120);
  g.fillText('LIMIT', 256, 200);
  g.font = 'bold 210px sans-serif';
  g.fillText('25', 256, 420);

  g.save();
  g.translate(768, 256);
  g.rotate(Math.PI / 4);
  g.fillStyle = '#f2b705';
  g.strokeStyle = '#111';
  g.lineWidth = 14;
  roundRect(g, -170, -170, 340, 340, 26);
  g.fill();
  g.stroke();
  g.restore();
  g.strokeStyle = '#111';
  g.lineWidth = 28;
  g.beginPath();
  g.moveTo(730, 360);
  g.lineTo(730, 250);
  g.quadraticCurveTo(730, 190, 820, 180);
  g.stroke();
  g.fillStyle = '#111';
  g.beginPath();
  g.moveTo(800, 140);
  g.lineTo(860, 185);
  g.lineTo(800, 230);
  g.fill();

  g.fillStyle = '#0f6b3a';
  g.strokeStyle = '#f4f4ef';
  g.lineWidth = 12;
  roundRect(g, 1040, 110, 480, 290, 26);
  g.fill();
  g.stroke();
  g.fillStyle = '#f4f4ef';
  g.font = 'bold 72px sans-serif';
  g.fillText('Shore Rd', 1280, 230);
  g.font = 'bold 96px sans-serif';
  g.fillText('→', 1280, 340);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function createSigns({ block, signs, retro, power, xi }) {
  const geo = new THREE.PlaneGeometry(0.9, 0.9);
  geo.setAttribute('aTile', new THREE.InstancedBufferAttribute(new Float32Array(signs.map((s) => s.tile)), 1));
  geo.setAttribute('aRa', new THREE.InstancedBufferAttribute(new Float32Array(signs.map((s) => s.ra)), 1));
  const material = new THREE.MeshStandardMaterial({
    map: signAtlas(),
    roughness: 0.45,
    metalness: 0,
    side: THREE.DoubleSide,
  });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, retro, { uXi: { value: xi }, uPower: { value: power } });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aTile; attribute float aRa; varying float vRa; varying vec3 vW;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = vec2((vMapUv.x + aTile)/3.0, vMapUv.y);')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvRa = aRa; vW = (modelMatrix*instanceMatrix*vec4(transformed,1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vRa; varying vec3 vW; uniform vec3 uEye,uLampA,uLampB; uniform float uXi; uniform float uPower;')
      .replace('#include <map_fragment>', '#include <map_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb = vec3(0.32,0.33,0.34);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      if (gl_FrontFacing) {
        vec3 toE = normalize(uEye - vW);
        float al = max(dot(toE, normalize(uLampA - vW)), dot(toE, normalize(uLampB - vW)));
        float d = min(distance(uLampA, vW), distance(uLampB, vW));
        float pic = pow(max(al,0.0), uPower);
        totalEmissiveRadiance += diffuseColor.rgb * (vRa/uXi) * pic * 6.0 / (1.0 + d*d*0.04);
      }`);
  };
  const faces = new THREE.InstancedMesh(geo, material, signs.length);
  const posts = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.04, 0.045, 2.2, 8),
    new THREE.MeshStandardMaterial({ color: 0x9aa3a8, metalness: 0.85, roughness: 0.35 }),
    signs.length,
  );
  const dummy = new THREE.Object3D();
  signs.forEach((sign, i) => {
    dummy.position.set(sign.x, 1.1, sign.z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    posts.setMatrixAt(i, dummy.matrix);
    dummy.position.set(sign.x, 2.05, sign.z);
    dummy.rotation.set(0, sign.x > 0 ? -Math.PI / 2 : Math.PI / 2, 0);
    dummy.updateMatrix();
    faces.setMatrixAt(i, dummy.matrix);
  });
  faces.computeBoundingSphere();
  posts.computeBoundingSphere();
  block.add(faces, posts);
  return { faces, posts };
}
