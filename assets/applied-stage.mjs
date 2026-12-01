import * as THREE from 'three';

export const RESUME_EVENT = 'how-surfaces-webgl-resume';

export function isPhone() {
  return window.innerWidth < 760 || window.matchMedia('(pointer: coarse)').matches;
}

export function pixelRatio() {
  const dpr = window.devicePixelRatio || 1;
  return Math.min(dpr, 1.5);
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
      antialias: false,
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
  let draw = () => renderer.render(scene, camera);
  function animate() {
    requestAnimationFrame(animate);
    const gl = renderer.getContext();
    if (gl && gl.isContextLost()) return;
    frame += 1;
    window.__frames = frame;
    loop(frame);
    draw();
  }
  requestAnimationFrame(animate);

  return {
    renderer,
    scene,
    camera,
    shot,
    resize,
    setLoop(fn) { loop = fn; },
    setRender(fn) { draw = fn; },
    markReady(extra = {}) {
      const status = document.getElementById('status');
      if (status) status.hidden = true;
      window.__APPLIED = { ready: true, frame, phone: isPhone(), shot, ...extra };
    },
  };
}

/**
 * Point the camera at a subject from a direction, far enough that a sphere of
 * the given radius fills the view, then slide the frame so the subject sits at
 * a chosen spot on screen, clear of the text panels.
 */
export function frameSubject(camera, controls, {
  target,
  radius,
  dir,
  fill = 1,
  screen = [0.5, 0.5],
}) {
  const vHalf = (camera.fov * Math.PI / 180) / 2;
  const hHalf = Math.atan(Math.tan(vHalf) * camera.aspect);
  const half = Math.min(vHalf, hHalf);
  const dist = radius / Math.sin(half) / fill;
  const d = dir.clone().normalize();
  camera.position.copy(target).addScaledVector(d, dist);
  const fullW = 1000 * camera.aspect;
  const fullH = 1000;
  camera.setViewOffset(fullW, fullH, (0.5 - screen[0]) * fullW, (0.5 - screen[1]) * fullH, fullW, fullH);
  camera.updateProjectionMatrix();
  if (controls) {
    controls.target.copy(target);
    controls.update();
  } else {
    camera.lookAt(target);
  }
  return dist;
}

/** Where the subject should sit on screen so the title and readout do not cover it. */
export function subjectSpot(shot) {
  if (shot) return [0.5, 0.5];
  if (window.innerWidth < 761) return [0.5, 0.62];
  return [0.5, 0.6];
}
