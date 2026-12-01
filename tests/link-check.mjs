/**
 * List every old lesson URL and its demos/ or assets/ replacement.
 * Each line is OK when the request ends at HTTP 200.
 * A redirect is OK when the last hop is 200.
 *
 * node tests/link-check.mjs <base-url> [--strict]
 */
const base = (process.argv[2] || '').replace(/\/$/, '');
const strict = process.argv.includes('--strict');
if (!base) {
  console.error('Usage: node tests/link-check.mjs <base-url> [--strict]');
  process.exit(2);
}

const slugs = [
  'sheen', 'index-mirror', 'wet', 'sign', 'spread', 'matte', 'budget',
  'gold', 'glow', 'thickness', 'gloss', 'trace', 'albedo', 'night-road',
];
const libFiles = ['lesson.css', 'optics.mjs', 'optics-17.mjs', 'stage.mjs', 'lessons.mjs', 'use-it.mjs'];

const urls = ['/', '/index.html'];
for (const slug of slugs) {
  urls.push(`/${slug}`, `/${slug}/`, `/${slug}/index.html`, `/${slug}/main.js`);
  urls.push(`/demos/${slug}/`, `/demos/${slug}/index.html`, `/demos/${slug}/main.js`);
}
for (const file of libFiles) {
  urls.push(`/lib/${file}`, `/assets/${file}`);
}

function looksLikeCode(path) {
  return /\.(js|mjs|css)$/.test(path);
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
  const code = looksLikeCode(path);
  const title = (body.match(/<title>([^<]*)<\/title>/) || [])[1] || '';
  const askedHub = path === '/' || path === '/index.html';
  const hubFallback = !code && /Lesson 01/.test(title) && !askedHub;
  const typeOk = code
    ? !/text\/html/i.test(type) && body.length > 20 && !body.includes('<html')
    : /text\/html/i.test(type) && !hubFallback;
  const ok = response.status === 200 && typeOk;
  return { path, status: response.status, chain, final: current, ok, type };
}

let bad = 0;
for (const path of urls) {
  let row;
  try {
    row = await probe(path);
  } catch (error) {
    row = { path, status: 0, chain: [String(error)], final: '', ok: false, type: '' };
  }
  if (!row.ok) bad += 1;
  console.log(`${row.ok ? 'OK ' : 'BAD'} ${row.path} -> ${row.status}${row.type ? ` ${row.type.split(';')[0]}` : ''}`);
  if (row.chain.length > 1 || !row.ok) console.log(`    ${row.chain.join(' -> ')}`);
}
console.log(`\n${urls.length - bad}/${urls.length} end at a real 200. ${bad} do not.`);
if (strict && bad) process.exit(1);
