/**
 * Every lesson and applied page linked from the home page must ship in the image.
 * The Dockerfile copies the whole build context to /srv. .dockerignore may
 * drop repo files (.github, tests, docs) but must not drop a linked page.
 */
import fs from 'fs';
import path from 'path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const failures = [];

function fail(message) {
  failures.push(message);
  console.error(`FAIL  ${message}`);
}

function linkedPages(html) {
  const pages = [];
  const hrefs = html.matchAll(/href\s*=\s*["']([^"']+)["']/g);
  for (const match of hrefs) {
    const href = match[1];
    if (/^(https?:|mailto:|data:|#|\/\/)/.test(href)) continue;
    const cleaned = href.replace(/^\.\//, '');
    if (!/^((demos|applied)\/[^"']+\.html)$/.test(cleaned)) continue;
    pages.push(cleaned);
  }
  return [...new Set(pages)];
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
const lessons = linkedPages(indexHtml);

if (lessons.length < 14) {
  fail(`expected the home page to link the lesson and applied pages, found ${lessons.join(', ') || 'none'}`);
}

const copiesSite = /^\s*COPY\s+\.\s+\/srv\/?\s*$/m.test(dockerfile);
if (!copiesSite) {
  fail('Dockerfile must copy the whole site with "COPY . /srv" so a new lesson cannot be left out');
}

for (const page of lessons) {
  const full = path.join(ROOT, page);
  if (!fs.existsSync(full) || !fs.statSync(full).isFile()) {
    fail(`${page} is linked from index.html but is not a file`);
    continue;
  }
  const top = page.split('/')[0];
  if (ignored.has(top) || ignored.has(page)) {
    fail(`${page} is linked from index.html but excluded by .dockerignore`);
    continue;
  }
  console.log(`PASS  ${page} ships with the site copy`);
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
