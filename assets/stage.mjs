import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const errEl = document.getElementById('err');
function showErr() {
  if (!errEl) return;
  errEl.style.display = 'block';
  errEl.textContent = 'The 3D views could not start. Reload the page, or try another browser.';
}
window.addEventListener('error', (event) => {
  console.error(event.message || event.error || event);
  showErr();
});
window.addEventListener('unhandledrejection', (event) => {
  console.error(event.reason);
  showErr();
});

export function mountLesson({ accent = '#5b7088', clear = 0x050505 } = {}) {
  let reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  try {
    window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', (event) => {
      reducedMotion = event.matches;
    });
  } catch (_) {}

  const isMobile = () => window.innerWidth < 700 || window.matchMedia('(pointer: coarse)').matches;
  const pixelCap = () => {
    const dpr = window.devicePixelRatio || 1;
    return isMobile() ? Math.min(dpr, 1.5) : Math.min(dpr, 2);
  };

  const canvas = document.getElementById('c');
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(pixelCap());
  renderer.setSize(window.innerWidth, window.innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.setClearColor(clear, 1);
  renderer.domElement.style.pointerEvents = 'none';

  let envMap = null;
  function rebuildEnvironment() {
    if (envMap) envMap.dispose();
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    envMap = pmrem.fromScene(room, 0.04).texture;
    room.dispose?.();
    pmrem.dispose();
    for (const scene of scenes) {
      if (scene.userData.useRoom) scene.environment = envMap;
    }
  }

  const scenes = [];
  rebuildEnvironment();

  function makeScene(selector, opts = {}) {
    const element = typeof selector === 'string' ? document.querySelector(selector) : selector;
    if (!element) throw new Error('Missing view');
    const scene = new THREE.Scene();
    scene.background = opts.background === null ? null : new THREE.Color(opts.bg ?? 0x100e0c);
    if (opts.room !== false) {
      scene.environment = envMap;
      scene.userData.useRoom = true;
    }
    const camera = new THREE.PerspectiveCamera(opts.fov ?? 40, 1, 0.1, 50);
    camera.position.set(0, opts.camY ?? 0.45, opts.camZ ?? 3.4);
    const controls = new OrbitControls(camera, element);
    controls.enableDamping = true;
    controls.enablePan = false;
    controls.minDistance = opts.minDistance ?? 1.6;
    controls.maxDistance = opts.maxDistance ?? 7;
    controls.target.set(0, opts.targetY ?? 0, 0);
    controls.update();
    scene.userData = { element, camera, controls, update: null, meshes: {}, useRoom: opts.room !== false };
    scenes.push(scene);
    return scene;
  }

  function addFloor(scene, y = -0.95, color = 0x1a1612) {
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(3.2, 48),
      new THREE.MeshStandardMaterial({ color, roughness: 0.9, metalness: 0.02, envMapIntensity: 0.35 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = y;
    scene.add(floor);
    return floor;
  }

  function addKeyLight(scene, color = 0xffe6d0, intensity = 2.5) {
    const key = new THREE.DirectionalLight(color, intensity);
    key.position.set(2.2, 3.4, 2.4);
    scene.add(key);
    scene.add(new THREE.HemisphereLight(0xfff0e4, 0x221810, 0.55));
    const rim = new THREE.DirectionalLight(0x9ec8ff, 0.7);
    rim.position.set(-2.4, 1.4, -1.6);
    scene.add(rim);
    return key;
  }

  function makeHeroPost(accentHex = accent) {
    const tint = new THREE.Color(accentHex);
    const rt = new THREE.WebGLRenderTarget(320, 320, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      type: THREE.UnsignedByteType,
    });
    rt.texture.colorSpace = THREE.SRGBColorSpace;
    const postScene = new THREE.Scene();
    const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const uniforms = {
      tDiffuse: { value: rt.texture },
      uAccent: { value: new THREE.Vector3(tint.r, tint.g, tint.b) },
      uLens: { value: new THREE.Vector2(0.62, 0.48) },
      uLensR: { value: 0.2 },
      uCell: { value: 9.0 },
      uScreen: { value: new THREE.Vector2(1, 1) },
      uTime: { value: 0 },
      uRes: { value: new THREE.Vector2(320, 320) },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: `
        precision highp float;
        uniform sampler2D tDiffuse;
        uniform vec3 uAccent;
        uniform vec2 uLens;
        uniform float uLensR;
        uniform float uCell;
        uniform vec2 uScreen;
        uniform float uTime;
        varying vec2 vUv;
        void main() {
          vec2 pix = vUv * uScreen;
          vec2 cellId = floor(pix / uCell);
          vec2 cUv = (cellId + 0.5) * uCell / uScreen;
          vec4 cs = texture2D(tDiffuse, cUv);
          float cover = smoothstep(0.15, 0.6, cs.a);
          float lum = dot(cs.rgb / max(cs.a, 0.001), vec3(0.299, 0.587, 0.114));
          lum = clamp(pow(lum, 0.65) * 1.3 + 0.04, 0.0, 1.0);
          vec2 local = fract(pix / uCell) - 0.5;
          float rad = mix(0.08, 0.56, lum) * cover;
          float aa = 1.2 / uCell;
          float dotm = 1.0 - smoothstep(rad - aa, rad + aa, length(local));
          dotm *= step(0.001, rad);
          vec3 dotCol = uAccent * (0.5 + 0.8 * lum);
          vec4 src = texture2D(tDiffuse, vUv);
          float minDim = min(uScreen.x, uScreen.y);
          float dl = length((vUv - uLens) * uScreen) / (uLensR * minDim);
          float lens = 1.0 - smoothstep(0.55, 1.0, dl);
          float ring = smoothstep(0.86, 0.97, dl) * (1.0 - smoothstep(0.97, 1.08, dl));
          ring *= smoothstep(0.05, 0.5, src.a) * 0.55;
          vec3 pre = mix(dotCol * dotm, src.rgb, lens) + uAccent * ring;
          float a = clamp(mix(dotm, src.a, lens) + ring, 0.0, 1.0);
          if (a < 0.01) discard;
          gl_FragColor = vec4(pre / a, a);
        }
      `,
    });
    postScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat));
    return {
      rt, postScene, postCam, uniforms,
      lens: { x: 0.62, y: 0.48 },
      target: { x: 0.62, y: 0.48 },
      lastPointer: -1e9,
      dragging: false,
    };
  }

  function bindHeroPointer(element, post) {
    element.style.touchAction = 'pan-y';
    const setTarget = (event) => {
      const rect = element.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      post.target.x = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
      post.target.y = Math.min(1, Math.max(0, 1 - (event.clientY - rect.top) / rect.height));
      post.lastPointer = performance.now();
    };
    element.addEventListener('pointerdown', (event) => { post.dragging = true; setTarget(event); });
    element.addEventListener('pointermove', setTarget);
    element.addEventListener('pointerup', () => { post.dragging = false; });
    element.addEventListener('pointercancel', () => { post.dragging = false; });
    element.addEventListener('pointerleave', () => { post.dragging = false; post.lastPointer = performance.now() - 1200; });
  }

  function fitHero(scene, radius) {
    const camera = scene.userData.camera;
    const vf = (camera.fov * Math.PI) / 360;
    const hf = Math.atan(Math.tan(vf) * camera.aspect);
    const distance = (radius * 1.08) / Math.sin(Math.min(vf, hf));
    camera.position.set(0, 0.08, distance);
    scene.userData.controls.target.set(0, 0, 0);
  }

  let visible = !document.hidden;
  document.addEventListener('visibilitychange', () => {
    visible = !document.hidden;
    if (visible) {
      last = performance.now();
      renderer.setAnimationLoop(animate);
    } else {
      renderer.setAnimationLoop(null);
    }
  });

  function updateSize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const pr = pixelCap();
    if (canvas.width !== Math.floor(w * pr) || canvas.height !== Math.floor(h * pr)) {
      renderer.setPixelRatio(pr);
      renderer.setSize(w, h, false);
    }
  }
  window.addEventListener('resize', updateSize);

  let last = performance.now();
  let frameCount = 0;
  let contextLost = false;

  function animate(now) {
    if (!visible || contextLost) return;
    frameCount += 1;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    updateSize();

    renderer.setScissorTest(false);
    renderer.setClearColor(clear, 1);
    renderer.clear();
    renderer.setScissorTest(true);

    for (const scene of scenes) {
      const element = scene.userData.element;
      const rect = element.getBoundingClientRect();
      const canvasH = renderer.domElement.clientHeight;
      const canvasW = renderer.domElement.clientWidth;
      if (
        rect.bottom < 0 || rect.top > canvasH ||
        rect.right < 0 || rect.left > canvasW ||
        rect.width === 0 || rect.height === 0
      ) continue;

      const width = rect.right - rect.left;
      const height = rect.bottom - rect.top;
      const left = rect.left;
      const bottom = canvasH - rect.bottom;
      const camera = scene.userData.camera;
      camera.userData.aspect = width / height;
      if (camera.isPerspectiveCamera) {
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
      }
      if (scene.userData.update) scene.userData.update(now * 0.001, dt);
      if (scene.userData.controls.enabled) scene.userData.controls.update();

      renderer.setViewport(left, bottom, width, height);
      renderer.setScissor(left, bottom, width, height);

      const post = scene.userData.heroPost;
      if (post) {
        const tnow = now * 0.001;
        const idle = !post.hold && !post.dragging && performance.now() - post.lastPointer > 1800;
        if (idle && reducedMotion) {
          post.target.x = 0.62;
          post.target.y = 0.48;
        } else if (idle) {
          post.target.x = 0.5 + 0.24 * Math.sin(tnow * 0.33);
          post.target.y = 0.5 + 0.16 * Math.sin(tnow * 0.51 + 1.0);
        }
        const k = reducedMotion ? 1 : 0.12;
        post.lens.x += (post.target.x - post.lens.x) * k;
        post.lens.y += (post.target.y - post.lens.y) * k;
        const aspect = Math.max(0.5, width / height);
        const pr = renderer.getPixelRatio();
        const rtW = Math.round(Math.min(720, Math.max(240, width * pr * 0.5)));
        const rtH = Math.max(96, Math.round(rtW / aspect));
        if (post.rt.width !== rtW || post.rt.height !== rtH) {
          post.rt.setSize(rtW, rtH);
          post.uniforms.uRes.value.set(rtW, rtH);
        }
        renderer.setScissorTest(false);
        renderer.setViewport(0, 0, rtW, rtH);
        const prevTone = renderer.toneMappingExposure;
        renderer.setRenderTarget(post.rt);
        renderer.setClearColor(0x000000, 0);
        renderer.clear();
        camera.aspect = aspect;
        camera.updateProjectionMatrix();
        renderer.render(scene, camera);
        renderer.setRenderTarget(null);
        renderer.setClearColor(clear, 1);
        renderer.setScissorTest(true);
        renderer.setViewport(left, bottom, width, height);
        renderer.setScissor(left, bottom, width, height);
        post.uniforms.uLens.value.set(post.lens.x, post.lens.y);
        post.uniforms.uScreen.value.set(width * pr, height * pr);
        post.uniforms.uTime.value = tnow;
        post.uniforms.uCell.value = Math.max(6, Math.min(11, width / 105)) * pr;
        const prevTM = renderer.toneMapping;
        renderer.toneMapping = THREE.NoToneMapping;
        renderer.autoClear = false;
        renderer.render(post.postScene, post.postCam);
        renderer.autoClear = true;
        renderer.toneMapping = prevTM;
        renderer.toneMappingExposure = prevTone;
      } else {
        renderer.render(scene, camera);
      }
    }
  }

  canvas.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    contextLost = true;
    renderer.setAnimationLoop(null);
  });
  canvas.addEventListener('webglcontextrestored', () => {
    contextLost = false;
    rebuildEnvironment();
    renderer.setPixelRatio(pixelCap());
    renderer.setSize(window.innerWidth, window.innerHeight, false);
    last = performance.now();
    renderer.setAnimationLoop(animate);
  });

  function placeSeriesNav() {
    const nav = document.querySelector('.series-nav');
    if (!nav) return;
    const current = nav.querySelector('[aria-current="page"]');
    const overflowing = nav.scrollWidth > nav.clientWidth + 2;
    nav.classList.toggle('is-overflowing', overflowing);
    if (!current || !overflowing) {
      nav.scrollLeft = 0;
      return;
    }
    const prev = current.previousElementSibling;
    const anchor = prev && prev.tagName === 'A' ? prev : current;
    const fade = 22;
    let scroll = anchor.offsetLeft - fade;
    const currentEnd = current.offsetLeft + current.offsetWidth + 16;
    if (currentEnd - scroll > nav.clientWidth) scroll = currentEnd - nav.clientWidth;
    const max = nav.scrollWidth - nav.clientWidth;
    nav.scrollLeft = Math.max(0, Math.min(max, scroll));
  }

  function start() {
    updateSize();
    placeSeriesNav();
    requestAnimationFrame(placeSeriesNav);
    renderer.setAnimationLoop(animate);
  }
  window.addEventListener('resize', placeSeriesNav);

  return {
    THREE,
    renderer,
    canvas,
    scenes,
    makeScene,
    addFloor,
    addKeyLight,
    makeHeroPost,
    bindHeroPointer,
    fitHero,
    start,
    get envMap() { return envMap; },
    get frameCount() { return frameCount; },
    get reducedMotion() { return reducedMotion; },
    get contextLost() { return contextLost; },
  };
}
