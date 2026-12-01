/**
 * List every old lesson URL and its flat replacement.
 * Each line is OK when the request ends at HTTP 200.
 * A redirect is OK when the last hop is 200.
 * HTML stubs count: they are real files, not a missing-page fallback.
 *
 * node tests/link-check.mjs <base-url> [--strict]
 */
const base = (process.argv[2] || '').replace(/\/$/, '');
const strict = process.argv.includes('--strict');
if (!base) {
  console.error('Usage: node tests/link-check.mjs <base-url> [--strict]');
  process.exit(2);
}

const lessons = [
  ['01', 'materials', null],
  ['02', 'sheen', 'sheen'],
  ['03', 'index-mirror', 'index-mirror'],
  ['04', 'wet', 'wet'],
  ['05', 'sign', 'sign'],
  ['06', 'spread', 'spread'],
  ['07', 'matte', 'matte'],
  ['08', 'budget', 'budget'],
  ['09', 'gold', 'gold'],
  ['10', 'glow', 'glow'],
  ['11', 'thickness', 'thickness'],
  ['12', 'gloss', 'gloss'],
  ['13', 'trace', 'trace'],
  ['14', 'albedo', 'albedo'],
];
const libFiles = ['lesson.css', 'optics.mjs', 'optics-17.mjs', 'stage.mjs', 'lessons.mjs', 'use-it.mjs'];

const urls = ['/', '/index.html', '/sitemap.xml', '/og.png', '/main.js'];
for (const [n, slug, old] of lessons) {
  urls.push(`/demos/${n}-${slug}.html`, `/demos/${n}-${slug}.js`, `/og/lesson-${n}.png`);
  if (old) urls.push(`/${old}`, `/${old}/`, `/${old}/index.html`, `/${old}/main.js`);
}
urls.push('/applied/night-road.html', '/applied/night-road.js', '/og/night-road.png');
urls.push('/night-road', '/night-road/', '/night-road/index.html', '/night-road/main.js');
for (const file of libFiles) {
  urls.push(`/lib/${file}`, `/assets/${file}`);
}
urls.push('/assets/optics-core.mjs');

function kind(path) {
  if (/\.(png|webp|jpe?g|gif)$/.test(path)) return 'image';
  if (/\.(js|mjs|css)$/.test(path)) return 'code';
  if (path.endsWith('.xml')) return 'xml';
  return 'html';
}

async function probe(path) {
  const chain = [];
  let current = base + path;
  let response;
  for (let hop = 0; hop < 6; hop += 1) {
    response = await fetch(current, { redirect: 'manual' });
    const location = response.headers.get('location');
    chain.push(`${response.status} ${current}`);
    if (response.status >= 300 && response.status < 400 && location) {
      current = new URL(location, current).href;
      continue;
    }
    break;
  }
  const type = response.headers.get('content-type') || '';
  const body = response.status === 200 ? await response.text() : '';
  const sort = kind(path);
  const html = /text\/html/i.test(type) || body.includes('<html');
  let typeOk = false;
  if (sort === 'code') typeOk = !html && body.length > 20;
  else if (sort === 'image') typeOk = /image\//i.test(type) && body.length > 500;
  else if (sort === 'xml') typeOk = body.includes('<urlset') && body.includes('<loc>');
  else typeOk = html && body.length > 40;
  const ok = response.status === 200 && typeOk;
  return { path, status: response.status, chain, ok, type };
}

let bad = 0;
for (const path of urls) {
  let row;
  try {
    row = await probe(path);
  } catch (error) {
    row = { path, status: 0, chain: [String(error)], ok: false, type: '' };
  }
  if (!row.ok) bad += 1;
  console.log(`${row.ok ? 'OK ' : 'BAD'} ${row.path} -> ${row.status}${row.type ? ` ${row.type.split(';')[0]}` : ''}`);
  if (row.chain.length > 1 || !row.ok) console.log(`    ${row.chain.join(' -> ')}`);
}
console.log(`\n${urls.length - bad}/${urls.length} end at a real 200. ${bad} do not.`);
if (strict && bad) process.exit(1);
