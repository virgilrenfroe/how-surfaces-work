import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { NOISE, ROAD_L, ROAD_W, ROAD_Z0, assetUrl } from './shared.mjs';

function mapTexture(loader, name, srgb, rx, ry, phone) {
  const texture = loader.load(assetUrl(`${name}.webp`));
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(rx, ry);
  texture.anisotropy = phone ? 4 : 8;
  if (srgb) texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createRoad({ block, loader, retro, phone, renderer }) {
  const repeatX = ROAD_W / 3.5;
  const repeatZ = ROAD_L / 3.5;
  const roadMat = new THREE.MeshStandardMaterial({
    map: mapTexture(loader, 'asphalt_02_diff', true, repeatX, repeatZ, phone),
    normalMap: mapTexture(loader, 'asphalt_02_nor', false, repeatX, repeatZ, phone),
    roughnessMap: mapTexture(loader, 'asphalt_02_arm', false, repeatX, repeatZ, phone),
    color: new THREE.Color(0.55, 0.55, 0.55),
    roughness: 1,
    metalness: 0,
  });
  roadMat.normalScale.set(1.05, 1.05);
  roadMat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, retro);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vW;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix*vec4(transformed,1.0)).xyz;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vW; uniform vec3 uEye,uLampA,uLampB,uAim; uniform float uWet;\n${NOISE}
  float paintMask(vec2 xz, out vec3 col){
    float ax=abs(xz.x); col=vec3(0.0);
    float yellow = step(0.06,ax)*step(ax,0.16);
    float edge = step(3.18,ax)*step(ax,3.30);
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
    vec3 toE = normalize(uEye - vW);
    float al = max(dot(toE, normalize(uLampA - vW)), dot(toE, normalize(uLampB - vW)));
    float dl = min(distance(uLampA, vW), distance(uLampB, vW));
    float beam = smoothstep(-1.0, 2.0, dot(vW - uLampA, uAim));
    totalEmissiveRadiance += pcol * pm * pow(max(al,0.0), 400.0) * 3.0 * beam / (1.0 + 0.02*dl*dl);
    vec3 relA = vW - uLampA;
    vec3 relB = vW - uLampB;
    float alongA = dot(relA, uAim);
    float alongB = dot(relB, uAim);
    float sideA = length(relA - uAim * alongA);
    float sideB = length(relB - uAim * alongB);
    float poolA = exp(-sideA * sideA * 0.55) * smoothstep(0.15, 0.8, alongA) * exp(-alongA * 0.085);
    float poolB = exp(-sideB * sideB * 0.55) * smoothstep(0.15, 0.8, alongB) * exp(-alongB * 0.085);
    totalEmissiveRadiance += vec3(1.0, 0.82, 0.48) * (poolA + poolB) * wetAmt * 3.4;`);
  };

  const road = new THREE.Mesh(new THREE.PlaneGeometry(ROAD_W, ROAD_L), roadMat);
  road.rotation.x = -Math.PI / 2;
  road.position.z = ROAD_Z0 + ROAD_L / 2;
  road.receiveShadow = true;
  block.add(road);

  const scale = phone ? 0.35 : 0.5;
  const size = () => {
    const dpr = renderer.getPixelRatio();
    return {
      textureWidth: Math.max(128, Math.round(renderer.domElement.clientWidth * dpr * scale)),
      textureHeight: Math.max(128, Math.round(renderer.domElement.clientHeight * dpr * scale)),
    };
  };
  const dims = size();
  const puddle = new Reflector(new THREE.PlaneGeometry(ROAD_W, ROAD_L), {
    textureWidth: dims.textureWidth,
    textureHeight: dims.textureHeight,
    clipBias: 0.003,
    shader: {
      name: 'PuddleShader',
      uniforms: {
        color: { value: null },
        tDiffuse: { value: null },
        textureMatrix: { value: null },
        uWet: retro.uWet,
      },
      vertexShader: `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW;
        #include <common>
        void main(){ vUv = textureMatrix*vec4(position,1.0); vW=(modelMatrix*vec4(position,1.0)).xyz; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `uniform sampler2D tDiffuse; uniform float uWet; varying vec4 vUv; varying vec3 vW;
        ${NOISE}
        #include <common>
        void main(){
          float pud = puddleMask(vW.xz, uWet);
          float film = uWet*0.35;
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
  puddle.rotation.x = -Math.PI / 2;
  puddle.position.set(0, 0.004, ROAD_Z0 + ROAD_L / 2);
  block.add(puddle);

  return {
    road,
    roadMat,
    puddle,
    resizePuddle() {
      const next = size();
      const target = puddle.getRenderTarget?.();
      if (target && (target.width !== next.textureWidth || target.height !== next.textureHeight)) {
        target.setSize(next.textureWidth, next.textureHeight);
      }
    },
  };
}
