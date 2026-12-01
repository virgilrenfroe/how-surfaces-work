/**
 * Fails when HTML, JS, or CSS uses an internal root-absolute href or src.
 * A path that starts with "/" (but not "//") breaks the GitHub Pages subpath
 * /how-surfaces-work/ while still working on the Railway site root.
 * Protocol-relative URLs (//host/...), hashes, and https links are allowed.
 */
import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const EXT = new Set(['.html', '.js', '.mjs', '.css']);
const SKIP = new Set(['node_modules', '.git', 'shots']);

const attr = /(?:href|src)\s*=\s*(['"])\/(?!\/)/g;
const cssUrl = /url\(\s*(['"]?)\/(?!\/)/g;

function hitsIn(text) {
  const found = [];
  for (const re of [attr, cssUrl]) {
    re.lastIndex = 0;
    let match;
    while ((match = re.exec(text))) {
      const start = match.index;
      const line = text.slice(0, start).split('\n').length;
      const snippet = text.slice(start, start + 48).replace(/\s+/g, ' ');
      found.push({ line, snippet });
    }
  }
  return found;
}

function selfCheck() {
  const slash = '/';
  const bad = hitsIn(`<a href="${slash}wet/">`);
  const fine = [
    '<a href="wet/">',
    '<a href="../sheen/">',
    '<a href="#s01">',
    '<a href="https://example.com/wet/">',
    `<a href="${slash}${slash}cdn.example/a">`,
    '<script src="./main.js">',
    'url("data:image/svg+xml,...")',
  ];
  const leaked = fine.flatMap((sample) => hitsIn(sample));
  if (bad.length !== 1 || leaked.length !== 0) {
    console.error('relative-path matcher self-check failed');
    process.exit(1);
  }
}

function walk(dir, out) {
  for (const name of fs.readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const full = path.join(dir, name);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) walk(full, out);
    else if (EXT.has(path.extname(name))) out.push(full);
  }
}

selfCheck();
const files = [];
walk(ROOT, files);
const failures = [];
for (const file of files) {
  const text = fs.readFileSync(file, 'utf8');
  const hits = hitsIn(text);
  for (const hit of hits) {
    failures.push(`${path.relative(ROOT, file)}:${hit.line} ${hit.snippet}`);
  }
}

if (failures.length) {
  console.error('Root-absolute internal href/src found:\n' + failures.join('\n'));
  process.exit(1);
}
console.log(`Relative paths ok (${files.length} files).`);
