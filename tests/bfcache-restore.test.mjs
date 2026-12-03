import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const source = fs.readFileSync(path.join(root, 'assets/webgl-restore.js'), 'utf8');

// Minimal fake window/document: just enough to run assets/webgl-restore.js and fire events at it.
function boot({ canvases = 0, videos = 0 }) {
  const win = new EventTarget();
  const made = [];
  const mk = () => { const el = new EventTarget(); el.dataset = {}; made.push(el); return el; };
  const cvs = Array.from({ length: canvases }, mk);
  const vids = Array.from({ length: videos }, () => ({}));
  let reloads = 0;
  const document = {
    readyState: 'complete',
    documentElement: {},
    querySelectorAll: (sel) => (sel === 'canvas' ? cvs : []),
    querySelector: (sel) => ((sel.includes('canvas') && cvs[0]) || (sel.includes('video') && vids[0]) || null),
    addEventListener() {},
  };
  const events = [];
  win.addEventListener('resize', () => events.push('resize'));
  win.addEventListener('how-surfaces-webgl-resume', () => events.push('resume'));
  Object.assign(win, { document, location: { reload: () => { reloads += 1; } } });
  vm.runInNewContext(source, {
    window: win, document, location: win.location,
    Event, MutationObserver: class { observe() {} },
  });
  const pageshow = (persisted) => { const e = new Event('pageshow'); e.persisted = persisted; win.dispatchEvent(e); };
  return { win, cvs, events, pageshow, reloads: () => reloads };
}

test('a page restored from the back-forward cache reloads when it has a canvas', () => {
  const t = boot({ canvases: 1 });
  t.pageshow(true);
  assert.equal(t.reloads(), 1);
});

test('the hub, which has only video clips, reloads on a restored page too', () => {
  const t = boot({ videos: 3 });
  t.pageshow(true);
  assert.equal(t.reloads(), 1);
});

test('a normal load (persisted false) never reloads, so there is no reload loop', () => {
  const t = boot({ canvases: 1, videos: 1 });
  t.pageshow(false);
  assert.equal(t.reloads(), 0);
});

test('a page with no canvas or video is left alone', () => {
  const t = boot({});
  t.pageshow(true);
  assert.equal(t.reloads(), 0);
});

test('webglcontextlost is cancelled so the browser may restore it, and restore wakes the page', () => {
  const t = boot({ canvases: 2 });
  for (const c of t.cvs) {
    const lost = new Event('webglcontextlost', { cancelable: true });
    c.dispatchEvent(lost);
    assert.equal(lost.defaultPrevented, true);
  }
  t.cvs[1].dispatchEvent(new Event('webglcontextrestored'));
  assert.deepEqual(t.events, ['resize', 'resume']);
});

// Every page that draws a canvas or plays a looping clip must load the handler.
function htmlFiles(dir) {
  return fs.readdirSync(path.join(root, dir)).filter((f) => f.endsWith('.html')).map((f) => path.join(dir, f));
}
test('every page with a canvas or video loads assets/webgl-restore.js', () => {
  const pages = ['index.html', ...htmlFiles('demos'), ...htmlFiles('applied')];
  const missing = pages.filter((p) => {
    const html = fs.readFileSync(path.join(root, p), 'utf8');
    return /<(canvas|video)\b/.test(html) && !/assets\/webgl-restore\.js/.test(html);
  });
  assert.deepEqual(missing, []);
});
