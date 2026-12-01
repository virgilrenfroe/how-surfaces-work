/**
 * Every page's lesson number must match assets/lessons.mjs.
 * The sequence is 01–14, with no gaps and no duplicates.
 * How Textures Work may be linked, but it is not a number in this sequence.
 */
import fs from 'fs';
import path from 'path';
import { LESSONS, lessonPad, neighbor } from '../assets/lessons.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const failures = [];

function fail(message) {
  failures.push(message);
  console.error(`FAIL  ${message}`);
}

const numbers = LESSONS.map((lesson) => lesson.n);
const expected = Array.from({ length: LESSONS.length }, (_, i) => i + 1);
if (numbers.join(',') !== expected.join(',')) {
  fail(`shared list must be 1..${LESSONS.length} with no gaps, got ${numbers.join(',')}`);
}
if (new Set(LESSONS.map((lesson) => lesson.dir)).size !== LESSONS.length) {
  fail('shared list has a duplicate directory');
}

function hrefFor(lesson) {
  return lesson.dir.split('/').pop();
}

function pageFile(lesson) {
  return path.join(ROOT, lesson.dir);
}

for (let index = 0; index < LESSONS.length; index += 1) {
  const lesson = LESSONS[index];
  const html = fs.readFileSync(pageFile(lesson), 'utf8');
  const pad = lessonPad(lesson.n);
  const title = (html.match(/<title>([^<]*)<\/title>/) || [])[1] || '';
  const ogTitle = (html.match(/property="og:title" content="([^"]*)"/) || [])[1] || '';
  const kicker = (html.match(/class="hero-kicker">([^<]*)</) || [])[1] || '';
  for (const [name, value] of [['title', title], ['og:title', ogTitle], ['kicker', kicker]]) {
    if (!value.includes(`Lesson ${pad}`)) fail(`${lesson.dir} ${name} does not say Lesson ${pad}: ${value}`);
  }
  const file = hrefFor(lesson);
  const canonical = (html.match(/rel="canonical" href="([^"]*)"/) || [])[1] || '';
  const ogUrl = (html.match(/property="og:url" content="([^"]*)"/) || [])[1] || '';
  const ogImage = (html.match(/property="og:image" content="([^"]*)"/) || [])[1] || '';
  const wantPage = `https://seethesystems.com/how-surfaces-work/demos/${file}`;
  const wantImage = `https://seethesystems.com/how-surfaces-work/og/lesson-${pad}.png`;
  if (canonical !== wantPage) fail(`${lesson.dir} canonical is ${canonical}`);
  if (ogUrl !== wantPage) fail(`${lesson.dir} og:url is ${ogUrl}`);
  if (ogImage !== wantImage) fail(`${lesson.dir} og:image is ${ogImage}`);
  if (!html.includes('property="og:image:width" content="1200"')) fail(`${lesson.dir} og:image width`);
  if (!html.includes('property="og:image:height" content="630"')) fail(`${lesson.dir} og:image height`);
  if (!html.includes('name="twitter:card" content="summary_large_image"')) fail(`${lesson.dir} twitter card`);
  for (const attr of ['name="description"', 'property="og:description"']) {
    const content = (html.match(new RegExp(`${attr} content="([^"]*)"`)) || [])[1] || '';
    const mentioned = content.match(/Lesson (\d+)/);
    if (mentioned && mentioned[1] !== pad) {
      fail(`${lesson.dir} ${attr} says Lesson ${mentioned[1]}, expected ${pad}`);
    }
  }

  const nav = (html.match(/<nav class="series-nav"[\s\S]*?<\/nav>/) || [''])[0];
  const pills = [...nav.matchAll(/<a href="([^"]*)"[^>]*>([^<]*)<\/a>/g)].map((m) => ({ href: m[1], text: m[2].trim() }));
  const numbered = pills.filter((pill) => /^Lesson \d+/.test(pill.text));
  if (numbered.length !== LESSONS.length) {
    fail(`${lesson.dir} nav has ${numbered.length} numbered lessons, expected ${LESSONS.length}`);
  }
  LESSONS.forEach((item, i) => {
    const pill = numbered[i];
    if (!pill) return;
    const wantHref = hrefFor(item);
    const wantText = `Lesson ${lessonPad(item.n)} · ${item.pill}`;
    if (pill.href !== wantHref || pill.text !== wantText) {
      fail(`${lesson.dir} nav ${i + 1} is "${pill.text}" ${pill.href}, expected "${wantText}" ${wantHref}`);
    }
  });
  const current = [...nav.matchAll(/<a href="([^"]*)"[^>]*aria-current="page"[^>]*>([^<]*)<\/a>/g)];
  if (current.length !== 1 || !current[0][2].includes(`Lesson ${pad}`)) {
    fail(`${lesson.dir} nav should mark only Lesson ${pad} as the current page`);
  }
  for (const pill of pills) {
    if (/textures/i.test(pill.href) && /Lesson \d+/.test(pill.text)) {
      fail(`${lesson.dir} gives How Textures Work a lesson number: ${pill.text}`);
    }
  }

  const prev = neighbor(index, -1);
  const next = neighbor(index, 1);
  const footer = (html.match(/<footer>[\s\S]*?<\/footer>/) || [''])[0];
  const prevHref = hrefFor(prev);
  const nextHref = hrefFor(next);
  if (!footer.includes(`href="${prevHref}">Lesson ${lessonPad(prev.n)}`)) {
    fail(`${lesson.dir} footer previous should be Lesson ${lessonPad(prev.n)} at ${prevHref}`);
  }
  if (!footer.includes(`href="${nextHref}">Lesson ${lessonPad(next.n)}`)) {
    fail(`${lesson.dir} footer next should be Lesson ${lessonPad(next.n)} at ${nextHref}`);
  }
  if (!footer.includes(`Lesson ${pad}`)) fail(`${lesson.dir} footer does not name Lesson ${pad}`);

  const jsonld = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)];
  for (const block of jsonld) {
    const mentioned = [...block[1].matchAll(/Lesson (\d+)/g)].map((m) => m[1]);
    for (const n of mentioned) {
      if (n !== pad) fail(`${lesson.dir} JSON-LD says Lesson ${n}, expected ${pad}`);
    }
  }

  const stray = [...html.matchAll(/Lesson (\d+)/g)].map((m) => Number(m[1]));
  for (const n of stray) {
    if (n < 1 || n > LESSONS.length) fail(`${lesson.dir} mentions Lesson ${lessonPad(n)}, outside 01–${lessonPad(LESSONS.length)}`);
  }
  console.log(`PASS  ${lesson.dir} is Lesson ${pad}`);
}

if (failures.length) {
  console.error(`\n${failures.length} lesson-number check(s) failed.`);
  process.exit(1);
}
console.log(`\nLesson numbers match the shared list (${LESSONS.length}).`);
