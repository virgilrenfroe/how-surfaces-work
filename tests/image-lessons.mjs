/**
 * Every lesson directory linked from the home page must ship in the image.
 * The Dockerfile copies the whole build context to /srv. .dockerignore may
 * drop repo files (.github, tests, docs) but must not drop a linked lesson.
 */
import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const failures = [];

function fail(message) {
  failures.push(message);
  console.error(`FAIL  ${message}`);
}

function lessonDirs(html) {
  const dirs = [];
  const hrefs = html.matchAll(/href\s*=\s*["']([^"']+)["']/g);
  for (const match of hrefs) {
    const href = match[1];
    if (/^(https?:|mailto:|data:|#|\/\/)/.test(href)) continue;
    let cleaned = href.replace(/^\.\//, '');
    while (cleaned.startsWith('../')) cleaned = cleaned.slice(3);
    if (!cleaned || cleaned === '.' || cleaned === '..') continue;
    if (!cleaned.endsWith('/')) continue;
    const dir = cleaned.replace(/\/$/, '');
    if (dir) dirs.push(dir);
  }
  return [...new Set(dirs)];
}

function ignoredNames(text) {
  const names = new Set();
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    names.add(line.replace(/\/$/, '').replace(/^\.\//, ''));
  }
  return names;
}

const indexHtml = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const dockerfile = fs.readFileSync(path.join(ROOT, 'Dockerfile'), 'utf8');
const ignorePath = path.join(ROOT, '.dockerignore');
const ignoreText = fs.existsSync(ignorePath) ? fs.readFileSync(ignorePath, 'utf8') : '';
const ignored = ignoredNames(ignoreText);
const lessons = lessonDirs(indexHtml);

if (lessons.length < 9) {
  fail(`expected the home page to link the lesson directories, found ${lessons.join(', ') || 'none'}`);
}

const copiesSite = /^\s*COPY\s+\.\s+\/srv\/?\s*$/m.test(dockerfile);
if (!copiesSite) {
  fail('Dockerfile must copy the whole site with "COPY . /srv" so a new lesson cannot be left out');
}

for (const dir of lessons) {
  const full = path.join(ROOT, dir);
  if (!fs.existsSync(full) || !fs.statSync(full).isDirectory()) {
    fail(`${dir} is linked from index.html but is not a directory`);
    continue;
  }
  if (ignored.has(dir)) {
    fail(`${dir} is linked from index.html but excluded by .dockerignore`);
    continue;
  }
  const index = path.join(full, 'index.html');
  if (!fs.existsSync(index)) {
    fail(`${dir}/index.html is missing, so the image cannot serve that lesson`);
    continue;
  }
  console.log(`PASS  ${dir} ships with the site copy`);
}

const requiredIgnores = ['.github', 'tests', 'docs'];
for (const name of requiredIgnores) {
  if (!ignored.has(name)) fail(`.dockerignore should exclude ${name}`);
  else console.log(`PASS  .dockerignore excludes ${name}`);
}

if (failures.length) {
  console.error(`\n${failures.length} image lesson check(s) failed.`);
  process.exit(1);
}
console.log(`\nImage includes every lesson linked from the home page (${lessons.length}).`);
