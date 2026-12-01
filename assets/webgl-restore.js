/* Shared WebGL restore for applied pages.
   A page restored from the back-forward cache can come back with a blank
   canvas. pageshow with persisted is that restore: reload so the view starts
   clean. Also listen for webglcontextlost / webglcontextrestored on every
   canvas: prevent the default loss, then fire resize and a resume event so
   the in-page loop can redraw. */
(function () {
  const RESUME = 'how-surfaces-webgl-resume';

  function canvases() {
    return document.querySelectorAll('canvas');
  }

  window.addEventListener('pageshow', (event) => {
    if (!event.persisted) return;
    if (!document.querySelector('canvas')) return;
    location.reload();
  });

  function bind(canvas) {
    if (canvas.dataset.webglRestoreBound === '1') return;
    canvas.dataset.webglRestoreBound = '1';
    canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
    });
    canvas.addEventListener('webglcontextrestored', () => {
      window.dispatchEvent(new Event('resize'));
      window.dispatchEvent(new Event(RESUME));
      const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
      if (gl && !gl.isContextLost()) {
        const w = canvas.width;
        const h = canvas.height;
        if (w && h) gl.viewport(0, 0, w, h);
      }
    });
  }

  function bindAll() {
    canvases().forEach(bind);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bindAll);
  } else {
    bindAll();
  }
  new MutationObserver(bindAll).observe(document.documentElement, { childList: true, subtree: true });
})();
