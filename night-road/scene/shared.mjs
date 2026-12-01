/** Shared night-road picture pieces. The lesson page owns the matrix and the readout. */

export const NOISE = /* glsl */`
float h21(vec2 p){ p = fract(p*vec2(123.34,456.21)); p += dot(p,p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.0-2.0*f);
  return mix(mix(h21(i),h21(i+vec2(1,0)),u.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),u.x), u.y); }
float fbm(vec2 p){ float a=0.5, s=0.0; for(int i=0;i<4;i++){ s+=a*vnoise(p); p*=2.03; a*=0.5; } return s; }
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

export const ROAD_W = 7;
export const ROAD_L = 110;
export const ROAD_Z0 = -70;
export const SIDE = 1;
export const LAMP_Z = [-22, -6, 10];
export const LAMP_X = 4.25;
export const CAR_LOCAL = [1.75, 0, 0];

export function assetUrl(file) {
  return new URL(`../assets/${file}`, import.meta.url).href;
}

export function makeRetro() {
  return {
    uEye: { value: null },
    uLampA: { value: null },
    uLampB: { value: null },
    uAim: { value: null },
    uWet: { value: 1 },
  };
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
