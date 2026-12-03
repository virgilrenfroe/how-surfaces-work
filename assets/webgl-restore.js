/* Shared back-forward-cache restore for the hub, lesson and applied pages.
   Safari (and sometimes other browsers) may show solid black pictures after
   Back, because the page was restored from the back-forward cache with a
   discarded or blank GPU surface: a WebGL canvas on a lesson or applied page,
   or the looping <video> clips on the hub. pageshow with persisted is that
   restore: reload so the renderer, video, resize, and animation loop start
   clean (the browser keeps the scroll position on reload). Also listen for
   webglcontextlost / webglcontextrestored on every canvas: prevent the
   default loss (so a restore can happen), then fire resize and a resume
   event so an in-page loop can redraw. three.js re-uploads its own buffers,
   textures and state on restore, so this file never touches GL state. */
(function () {
  const RESUME = 'how-surfaces-webgl-resume';

  function canvases() {
    return document.querySelectorAll('canvas');
  }

  window.addEventListener('pageshow', (event) => {
    if (!event.persisted) return;
    if (!document.querySelector('canvas, video')) return;
    // A restored page can report a live context (or a playing video) and still
    // draw black in Safari, so reloading is the reliable fix. persisted is
    // false after the reload, so this cannot loop.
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
