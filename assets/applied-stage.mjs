import * as THREE from 'three';

export const RESUME_EVENT = 'how-surfaces-webgl-resume';

export function isPhone() {
  return window.innerWidth < 760 || window.matchMedia('(pointer: coarse)').matches;
}

export function pixelRatio() {
  const dpr = window.devicePixelRatio || 1;
  return isPhone() ? Math.min(dpr, 1.5) : Math.min(dpr, 2);
}

export function shotMode() {
  return new URLSearchParams(window.location.search).get('shot');
}

export function bindReadout() {
  const card = document.getElementById('card');
  const toggle = document.getElementById('card-toggle');
  if (!card || !toggle) return;
  const wide = () => window.matchMedia('(min-width: 761px)').matches && window.innerHeight > 600;
  toggle.addEventListener('click', () => {
    if (wide()) return;
    const open = card.classList.toggle('open');
    toggle.setAttribute('aria-expanded', String(open));
  });
}

export function createStage(canvas, {
  clear = 0x1c1c1e,
  exposure = 1.12,
  shotExposure = 1.7,
} = {}) {
  const shot = shotMode();
  if (shot) document.body.classList.add('capture', `capture-${shot}`);

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
  } catch (_) {
    renderer = null;
  }
  if (!renderer) {
    document.body.classList.add('no-webgl');
    const status = document.getElementById('status');
    if (status) {
      status.hidden = false;
      status.textContent = 'The view could not start. Reload the page, or try another browser.';
    }
    throw new Error('No view');
  }

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = shot ? shotExposure : exposure;
  renderer.setClearColor(clear, 1);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.08, 400);

  function resize() {
    const width = shot === 'og' ? 1200 : window.innerWidth;
    const height = shot === 'og' ? 630 : window.innerHeight;
    renderer.setPixelRatio(shot ? 1 : pixelRatio());
    renderer.setSize(width, height, false);
    camera.aspect = width / Math.max(1, height);
    camera.updateProjectionMatrix();
  }

  window.addEventListener('resize', resize);
  window.addEventListener(RESUME_EVENT, resize);
  resize();

  let frame = 0;
  let loop = () => {};
  function animate() {
    requestAnimationFrame(animate);
    const gl = renderer.getContext();
    if (gl && gl.isContextLost()) return;
    frame += 1;
    loop(frame);
    renderer.render(scene, camera);
  }
  requestAnimationFrame(animate);

  return {
    renderer,
    scene,
    camera,
    shot,
    resize,
    setLoop(fn) { loop = fn; },
    markReady(extra = {}) {
      const status = document.getElementById('status');
      if (status) status.hidden = true;
      window.__APPLIED = { ready: true, frame, phone: isPhone(), shot, ...extra };
    },
  };
}
