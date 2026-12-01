/**
 * Known answers for the applied pages.
 * Imports the same helpers the pages render, and checks the pages
 * publish those values rather than a second copy.
 */
import fs from 'fs';
import path from 'path';
import {
  f0FromIndex,
  criticalAngleDeg,
  leknerTrappedFraction,
  leknerWetAlbedo,
  angstromPair,
  daimonWaterN,
  minimumRetroreflection,
  signReturn,
  mirrorReturn,
  MUTCD_WHITE_ON_RED,
  whiteOnRedContrast,
  ALBEDO_GUIDANCE,
} from '../lib/optics.mjs';
import {
  WATER_N,
  TEACHING_DIAMOND_N,
  indexPreset,
  fresnelPair,
  matteReading,
  formatFilm,
  wetPicture,
  newWhiteMinimum,
  signPictureGain,
  mirrorPicture,
  inServiceTable,
  GROUND_CHOICES,
  ICE_ALBEDO,
  SNOW_ENVELOPE,
  pictureAlbedo,
  formatRange,
  headlightPoint,
  moonDirection,
  placeHeadlight,
  placeMoon,
  delineatorPosts,
  centerStuds,
  cobbleCount,
  snowFieldCount,
  goldBand,
  traceReading,
  metalF0Rgb,
  budgetReading,
  budgetBar,
  sheenReading,
  satinLobe,
  WHITE_CARD,
  CUSHION_DEFAULT,
  CUSHION_LEAN,
  CUSHION_LAMP,
} from '../assets/applied-readout.mjs';
import { charlieD, neubeltV, sheenLobe, sheenRoughnessClamp, SHEEN_SIN2_FLOOR } from '../assets/optics-17.mjs';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const failures = [];

function check(id, ok, detail) {
  if (ok) console.log(`PASS  ${id}`);
  else {
    failures.push({ id, detail });
    console.error(`FAIL  ${id} — ${detail}`);
  }
}

function near(actual, expected, tol) {
  return Number.isFinite(actual) && Math.abs(actual - expected) <= tol;
}

const film = formatFilm(WATER_N);
check('applied water n', near(WATER_N, daimonWaterN(), 1e-12), `${WATER_N}`);
check('applied F0 text', film.f0 === '0.02041' && near(f0FromIndex(WATER_N), 0.02041, 0.000005), film.f0);
check(
  'applied critical angle is 48.61 for n=1.33335',
  film.critical === '48.61' && Math.abs(Number(film.critical) - 48.61) <= 0.005,
  film.critical,
);
check(
  'applied critical angle is not the two-decimal arcsine 48.59',
  film.critical !== '48.59' && Math.abs(Number(film.critical) - 48.59) > 0.01,
  film.critical,
);
check(
  'raw arcsine of 1.33335 rounds to 48.59 and must not be the displayed figure',
  criticalAngleDeg(1.33335, 1).toFixed(2) === '48.59',
  criticalAngleDeg(1.33335, 1).toFixed(2),
);
check(
  'applied trapped fraction 0.475',
  film.trapped === '0.475' && near(leknerTrappedFraction(WATER_N), 0.475, 0.002),
  film.trapped,
);

const sand = angstromPair('sand');
const sandPic = wetPicture({ surface: 'sand', nSolid: 2, wetness: 1 });
check('applied sand dry measurement', sandPic.pair.dry === 0.182 && sand.dry === 0.182, `${sandPic.pair.dry}`);
check('applied sand wet measurement', sandPic.pair.wet === 0.091 && sandPic.soaked === 0.091, `${sandPic.soaked}`);
check(
  'applied sand model is not the measurement',
  near(sandPic.model, leknerWetAlbedo(0.182, 2, WATER_N), 1e-12) && Math.abs(sandPic.model - 0.091) > 0.005,
  `model ${sandPic.model}`,
);
check('applied polished body stays dry', sandPic.polished === 0.182, `${sandPic.polished}`);
const example = wetPicture({ surface: 'example', dryExample: 0.45, nSolid: 1.5, wetness: 1 });
check('applied example has no measured pair', example.pair === null && example.soaked === example.model, `${example.soaked}`);
check(
  'applied example model darkens',
  example.model < 0.45 && near(example.model, leknerWetAlbedo(0.45, 1.5, WATER_N), 1e-12),
  `${example.model}`,
);

check('applied Type I', newWhiteMinimum('I') === 70 && minimumRetroreflection('I', 'white', 0.2, -4) === 70, `${newWhiteMinimum('I')}`);
check('applied Type III', newWhiteMinimum('III') === 250, `${newWhiteMinimum('III')}`);
check('applied Type XI', newWhiteMinimum('XI') === 580, `${newWhiteMinimum('XI')}`);
check('applied Type I gain', near(signPictureGain('I'), 70 / 580, 1e-12) && near(signPictureGain('I'), signReturn(70), 1e-12), `${signPictureGain('I')}`);
check('applied Type III gain', near(signPictureGain('III'), 250 / 580, 1e-12), `${signPictureGain('III')}`);
check('applied Type XI gain', signPictureGain('XI') === 1, `${signPictureGain('XI')}`);
check('applied mirror head-on', mirrorPicture('head') > 0.95 && near(mirrorPicture('head'), mirrorReturn(0, 0), 1e-12), `${mirrorPicture('head')}`);
check('applied mirror meter pose', mirrorPicture('meter') < 0.05 && near(mirrorPicture('meter'), mirrorReturn(-4, 0.2), 1e-12), `${mirrorPicture('meter')}`);
const service = inServiceTable();
check(
  'applied in-service table',
  service.white === 35
    && service.red === 7
    && service.contrastMin === 3
    && service.blackOnWhite === 50
    && service.passes === true
    && near(service.contrast, whiteOnRedContrast(MUTCD_WHITE_ON_RED.whiteMin, MUTCD_WHITE_ON_RED.redMin), 1e-12)
    && service.unit === 'cd/lx/m²',
  JSON.stringify(service),
);

check('applied fresh snow', pictureAlbedo(groundChoice('freshSnow'), 0.5) === 0.82 && ALBEDO_GUIDANCE.freshSnow === 0.82, 'snow');
function groundChoice(id) {
  return GROUND_CHOICES.find((row) => row.id === id);
}
check('applied wet snow range', formatRange(groundChoice('wetSnow')) === '0.55–0.75', formatRange(groundChoice('wetSnow')));
check('applied dry asphalt range', formatRange(groundChoice('dryAsphalt')) === '0.09–0.15', formatRange(groundChoice('dryAsphalt')));
check('applied concrete range', formatRange(groundChoice('concrete')) === '0.25–0.35', formatRange(groundChoice('concrete')));
check('applied grass range', formatRange(groundChoice('grass')) === '0.15–0.25', formatRange(groundChoice('grass')));
check(
  'applied range picture stays inside and defaults low',
  pictureAlbedo(groundChoice('dryAsphalt'), NaN) === 0.09
    && pictureAlbedo(groundChoice('dryAsphalt'), 0.12) === 0.12
    && pictureAlbedo(groundChoice('dryAsphalt'), 0.5) === 0.15
    && pictureAlbedo(groundChoice('dryAsphalt'), 0.01) === 0.09,
  'range',
);
check('applied ice has no number', ICE_ALBEDO === null, `${ICE_ALBEDO}`);
check('applied choices omit wet asphalt', !GROUND_CHOICES.some((row) => row.id === 'wetAsphalt' || row.value === 0.18), GROUND_CHOICES.map((row) => row.id).join(','));
check('applied snow envelope holds 0.82', SNOW_ENVELOPE.min <= 0.82 && 0.82 <= SNOW_ENVELOPE.max, `${SNOW_ENVELOPE.min}-${SNOW_ENVELOPE.max}`);

const lamp = headlightPoint([0.2, 0.4, 1.5]);
const moon = moonDirection([-0.4, -0.8, 0.2]);
check('applied headlight w=1', lamp[3] === 1 && lamp.length === 4, JSON.stringify(lamp));
check('applied moon w=0', moon[3] === 0 && moon.length === 4, JSON.stringify(moon));
const parked = placeHeadlight(0, 0, 0, 0, [0.2, 0.4, 1.5]);
const slid = placeHeadlight(0, 0, 6, 0, [0.2, 0.4, 1.5]);
const moonParked = placeMoon(0, 0, 0, 0, [-0.4, -0.8, 0.2]);
const moonSlid = placeMoon(0, 0, 6, 0, [-0.4, -0.8, 0.2]);
check('applied slide moves the headlight', slid[2] !== parked[2] && slid[3] === 1, JSON.stringify(slid));
check(
  'applied slide leaves moonlight',
  near(moonSlid[0], moonParked[0], 1e-12) && near(moonSlid[1], moonParked[1], 1e-12) && near(moonSlid[2], moonParked[2], 1e-12) && moonSlid[3] === 0,
  JSON.stringify(moonSlid),
);
const turnedMoon = placeMoon(3, 0, 4, 90, [1, 0, 0]);
check('applied yaw turns a direction and drops translation', near(turnedMoon[0], 0, 1e-12) && near(turnedMoon[2], -1, 1e-12) && turnedMoon[3] === 0, JSON.stringify(turnedMoon));

const deskPosts = delineatorPosts({ phone: false }).length;
const phonePosts = delineatorPosts({ phone: true }).length;
check('applied delineators are dense', deskPosts >= 2000 && phonePosts < deskPosts && phonePosts > 0, `desk ${deskPosts} phone ${phonePosts}`);
check('applied center studs', centerStuds({ phone: false }).length > 400, `${centerStuds({ phone: false }).length}`);
const cobbles = cobbleCount(false);
const cobblesPhone = cobbleCount(true);
check('applied cobbles about 4k', cobbles.count === 4096 && cobblesPhone.count < cobbles.count, `${cobbles.count} / ${cobblesPhone.count}`);
const field = snowFieldCount(false);
const fieldPhone = snowFieldCount(true);
check('applied panels and clumps', field.panels >= 1000 && field.clumps >= 4000 && fieldPhone.panels < field.panels && fieldPhone.clumps < field.clumps, JSON.stringify(field));

const glass = indexPreset('glass');
const water = indexPreset('water');
const crown = indexPreset('crown');
const diamond = indexPreset('diamond');
check('applied glass F0 is exactly 0.04', glass.n === 1.5 && near(glass.f0, 0.04, 1e-15), `${glass.f0}`);
check('applied water F0 text', water.f0.toFixed(5) === '0.02041' && f0FromIndex(daimonWaterN()).toFixed(5) === '0.02041', water.f0.toFixed(5));
check('applied crown F0', near(crown.f0, f0FromIndex(1.51680), 1e-12) && crown.n === 1.51680, `${crown.f0}`);
check('applied teaching diamond F0', near(f0FromIndex(TEACHING_DIAMOND_N), 0.1724, 5e-5) && TEACHING_DIAMOND_N === 2.42, `${f0FromIndex(TEACHING_DIAMOND_N)}`);
const face = fresnelPair(1.5, 1);
const edge = fresnelPair(1.5, 0);
check('applied fitted curve matches the ends', near(face.exact, 0.04, 1e-12) && near(face.fit, 0.04, 1e-12) && near(edge.exact, 1, 1e-12) && near(edge.fit, 1, 1e-12), `${edge.fit}`);
const headOn = matteReading(0, 0.6);
const sixty = matteReading(60, 0.6);
const horizon = matteReading(90, 0.6);
check('applied matte cosine', headOn.factor === 1 && near(sixty.factor, 0.5, 1e-12) && horizon.factor === 0, `${sixty.factor}`);
check('applied matte radiance halves at 60', near(sixty.radiance, headOn.radiance * 0.5, 1e-12), `${sixty.radiance}`);

const budget = budgetReading({ rho: 1, specular: 0.04, conserve: true });
check('applied glass R+T is 1', near(budget.glassR, 0.04, 1e-12) && near(budget.glassR + budget.glassT, 1, 1e-12), `${budget.glassR}`);
check('applied gold absorbed is 0.213', budget.goldA.toFixed(3) === '0.213' && budget.goldT === 0 && near(budget.goldF0, 0.7869, 0.001), `${budget.goldA}`);
check('applied legal furnace stays at 1', near(budget.outgoing, 1, 1e-12) && budget.illegal === true, `${budget.outgoing}`);
const broken = budgetReading({ rho: 1, specular: 0.04, conserve: false });
check('applied broken furnace passes full', broken.outgoing > 1, `${broken.outgoing}`);
const blue = goldBand(0.4509);
const middle = goldBand(0.5486);
const red = goldBand(0.6168);
check('applied gold rises blue to red', blue.gold < middle.gold && middle.gold < red.gold, `${blue.gold} ${middle.gold} ${red.gold}`);
check('applied silver stays high', blue.silver > 0.97 && red.silver > 0.97, `${blue.silver}`);
check('applied paint is not the metal formula', near(middle.paint, 0.04, 1e-12) && middle.paint < middle.gold - 0.2, `${middle.paint}`);
const goldRgb = metalF0Rgb('gold');
const silverRgb = metalF0Rgb('silver');
check('applied gold ring color is yellow (R > G > B)', goldRgb[0] > goldRgb[1] && goldRgb[1] > goldRgb[2] && goldRgb[2] < 0.5, goldRgb.join(' '));
check('applied gold green channel is the middle F0', near(goldRgb[1], 0.7869, 0.001), `${goldRgb[1]}`);
check('applied silver ring color is neutral', Math.max(...silverRgb) - Math.min(...silverRgb) < 0.01 && silverRgb[2] > 0.97, silverRgb.join(' '));
for (const spec of [0, 0.04, 0.4, 0.72, 1]) {
  const keep = budgetBar(spec, true);
  check(`applied budget bar is full at ${spec}`, near(keep.soft + keep.mirror, 1, 1e-12) && keep.over === 0, `${keep.soft + keep.mirror}`);
}
const over = budgetBar(0.72, false);
check('applied broken budget bar passes full', near(over.total, 1.72, 1e-12) && over.soft === 1 && near(over.over, 0.72, 1e-12), `${over.total}`);
const square = traceReading('square', 1);
const other = traceReading('other', 1);
check('applied square trace Ra equals Rq', near(square.ra, 1, 1e-12) && near(square.rq, 1, 1e-12), `${square.ra}`);
check('applied other trace Rq is larger', near(other.ra, 1, 1e-12) && near(other.rq, Math.sqrt(2), 1e-12), `${other.rq}`);
check(
  'applied trace has no Ra conversion',
  !/alphaFromRa|roughnessFromRa|raTo/.test(fs.readFileSync(new URL('../assets/applied-readout.mjs', import.meta.url), 'utf8')),
  'conversion',
);
// —— Lesson 02: the cushion turntable ——
check('sheen D head-on is zero without the floor', charlieD(0.5, 1, { floor: false }) === 0, `${charlieD(0.5, 1, { floor: false })}`);
check('sheen D at a grazing half vector, roughness 1', near(charlieD(1, 0), 3 / (2 * Math.PI), 1e-12), `${charlieD(1, 0)}`);
check('sheen D at roughness 0.5, cos 0.6', near(charlieD(0.5, 0.6), 6 * 0.64 * 0.64 / (2 * Math.PI), 1e-12), `${charlieD(0.5, 0.6)}`);
check('sheen roughness is clamped like the renderer', sheenRoughnessClamp(0) === 0.07 && sheenRoughnessClamp(2) === 1 && SHEEN_SIN2_FLOOR === 2 ** -7, `${sheenRoughnessClamp(0)}`);
for (const r of [0.3, 0.5, 0.8, 1]) {
  let sum = 0;
  const steps = 4000;
  for (let i = 0; i < steps; i += 1) {
    const th = ((i + 0.5) / steps) * (Math.PI / 2);
    sum += charlieD(r, Math.cos(th), { floor: false }) * Math.cos(th) * Math.sin(th) * 2 * Math.PI * (Math.PI / 2 / steps);
  }
  check(`sheen D is normalized at roughness ${r}`, near(sum, 1, 1e-4), `${sum}`);
}
check('Neubelt V head-on is 1/4', near(neubeltV(1, 1), 0.25, 1e-12), `${neubeltV(1, 1)}`);
check('Neubelt V at 0.5, 0.5 is 1/3', near(neubeltV(0.5, 0.5), 1 / 3, 1e-12), `${neubeltV(0.5, 0.5)}`);
check('Neubelt V is clamped to 1 edge-on', neubeltV(0, 0) === 1 && neubeltV(0.05, 0.05) === 1, `${neubeltV(0.05, 0.05)}`);
check('no sheen from an unlit side', sheenLobe(1, 0.5, 0.2, 0.5, -0.1) === 0, 'unlit');
const faceOn = sheenReading({ turn: 30 });
const edgeOn = sheenReading({ turn: 85 });
const mirrorLine = sheenReading({ turn: 60 });
const unlit = sheenReading({ turn: 15 });
const hero = sheenReading(CUSHION_DEFAULT);
check('cushion view angle follows the turn', near(faceOn.viewDeg, 29.33, 0.05) && near(edgeOn.viewDeg, 82.73, 0.05), `${faceOn.viewDeg} ${edgeOn.viewDeg}`);
check('page opens near edge-on, between 78 and 80 degrees', CUSHION_DEFAULT.turn >= 78 && CUSHION_DEFAULT.turn <= 80 && hero.viewDeg > 75, `${CUSHION_DEFAULT.turn} ${hero.viewDeg}`);
check('at the opening view velvet is well above satin', hero.velvet > 4 * hero.satin, `${hero.velvetShare} ${hero.satinShare}`);
check('opening velvet share is 0.0809 of a white card', near(hero.velvetShare, 0.0809, 0.0005) && near(hero.satinShare, 0.0155, 0.0005), `${hero.velvetShare} ${hero.satinShare}`);
check('velvet glow climbs toward edge-on', edgeOn.velvet > 5 * faceOn.velvet && edgeOn.velvet > mirrorLine.velvet * 8, `${faceOn.velvet} ${edgeOn.velvet}`);
check('velvet edge-on share is 0.0213 of a white card', near(edgeOn.velvetShare, 0.0213, 0.0005), `${edgeOn.velvetShare}`);
let peakTurn = 0;
let peakSatin = 0;
for (let t = 0; t <= 85; t += 0.5) {
  const v = sheenReading({ turn: t }).satin;
  if (v > peakSatin) { peakSatin = v; peakTurn = t; }
}
check('satin has one tight streak that peaks at a turn of 60', peakTurn === 60 && mirrorLine.satin > 50 * sheenReading({ turn: 50 }).satin && mirrorLine.satin > 50 * sheenReading({ turn: 70 }).satin && mirrorLine.satin > 500 * hero.satin, `${peakTurn} ${mirrorLine.satin}`);
check('satin streak is gone 10 degrees away', sheenReading({ turn: 70 }).satinShare < 0.2 && sheenReading({ turn: 50 }).satinShare < 0.2, `${sheenReading({ turn: 70 }).satinShare}`);
check('satin peak share is 12.42 white cards', near(mirrorLine.satinShare, 12.42, 0.05), `${mirrorLine.satinShare}`);
check('sheen slider scales only the velvet row', near(sheenReading({ turn: 85, sheen: 0.5 }).velvet, edgeOn.velvet / 2, 1e-12) && sheenReading({ turn: 85, sheen: 0.5 }).satin === edgeOn.satin, 'scale');
check('face is dark while the lamp is behind it', unlit.velvet === 0 && unlit.satin === 0 && unlit.lampDeg > 90, `${unlit.lampDeg}`);
check('white card is 1/π', near(WHITE_CARD, 1 / Math.PI, 1e-15), `${WHITE_CARD}`);
check('satin is dark from behind', satinLobe(0.9, 0.5, -0.2, 0.9) === 0, 'behind');

const PAGES = [
  {
    file: 'applied/01-materials.html',
    image: 'og/applied-01.png',
    url: 'https://seethesystems.com/how-surfaces-work/applied/01-materials.html',
    lesson: '../demos/01-materials.html',
  },
  {
    file: 'applied/02-sheen.html',
    image: 'og/applied-02.png',
    url: 'https://seethesystems.com/how-surfaces-work/applied/02-sheen.html',
    lesson: '../demos/02-sheen.html',
  },
  {
    file: 'applied/03-index-mirror.html',
    image: 'og/applied-03.png',
    url: 'https://seethesystems.com/how-surfaces-work/applied/03-index-mirror.html',
    lesson: '../demos/03-index-mirror.html',
  },
  {
    file: 'applied/04-wet.html',
    image: 'og/applied-04.png',
    url: 'https://seethesystems.com/how-surfaces-work/applied/04-wet.html',
    lesson: '../demos/04-wet.html',
  },
  {
    file: 'applied/07-matte.html',
    image: 'og/applied-07.png',
    url: 'https://seethesystems.com/how-surfaces-work/applied/07-matte.html',
    lesson: '../demos/07-matte.html',
  },
  {
    file: 'applied/08-budget.html',
    image: 'og/applied-08.png',
    url: 'https://seethesystems.com/how-surfaces-work/applied/08-budget.html',
    lesson: '../demos/08-budget.html',
  },
  {
    file: 'applied/09-gold.html',
    image: 'og/applied-09.png',
    url: 'https://seethesystems.com/how-surfaces-work/applied/09-gold.html',
    lesson: '../demos/09-gold.html',
  },
  {
    file: 'applied/13-trace.html',
    image: 'og/applied-13.png',
    url: 'https://seethesystems.com/how-surfaces-work/applied/13-trace.html',
    lesson: '../demos/13-trace.html',
  },
  {
    file: 'applied/14-albedo.html',
    image: 'og/applied-14.png',
    url: 'https://seethesystems.com/how-surfaces-work/applied/14-albedo.html',
    lesson: '../demos/14-albedo.html',
  },
];

const NAMES = [
  'Lekner', 'Dorf', 'Ångström', 'Angstrom', 'Angström', 'Daimon', 'Masumura',
  'Warren', 'Virgil', 'Schlick', 'Porteus', 'Bennett',
];

function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function pngSize(file) {
  const buf = fs.readFileSync(file);
  if (buf.length < 24 || buf.toString('ascii', 1, 4) !== 'PNG') return null;
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

for (const page of PAGES) {
  const html = read(page.file);
  const visible = html.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '');
  check(`${page.file} links its lesson`, html.includes(`href="${page.lesson}"`), page.lesson);
  check(`${page.file} names the lesson idea`, /This is lesson \d+'s idea/.test(html), 'idea');
  check(`${page.file} og url`, html.includes(`property="og:url" content="${page.url}"`), 'og:url');
  check(
    `${page.file} og image`,
    html.includes(`property="og:image" content="https://seethesystems.com/how-surfaces-work/${page.image}"`)
      && html.includes('property="og:image:width" content="1200"')
      && html.includes('property="og:image:height" content="630"')
      && html.includes('name="twitter:card" content="summary_large_image"'),
    'og',
  );
  check(`${page.file} has a phone readout`, html.includes('card-toggle') && html.includes('card-body'), 'card');
  for (const name of NAMES) {
    check(`${page.file} has no ${name}`, !visible.includes(name), name);
  }
  check(`${page.file} has no engine notes`, !/WebGL|three\.js|devicePixelRatio|\bDPR\b/i.test(visible), 'notes');
  const imagePath = path.join(ROOT, page.image);
  const size = fs.existsSync(imagePath) ? pngSize(imagePath) : null;
  check(`${page.image} is 1200x630`, size && size.width === 1200 && size.height === 630, JSON.stringify(size));
}

const budgetSrc = read('applied/08-budget.js') + read('applied/08-budget.html');
check('budget live rows use budgetBar', /const liveBar = budgetBar\(state\.specular, state\.conserve\)/.test(budgetSrc)
  && budgetSrc.includes("$('color-share').textContent = liveBar.soft")
  && budgetSrc.includes("$('spec-share').textContent = liveBar.mirror")
  && budgetSrc.includes("$('sum-out').textContent = liveBar.total"), 'liveBar');
check('budget page keeps constants under the same rule', budgetSrc.includes('Same rule elsewhere') && budgetSrc.includes('id="glass-r"') && budgetSrc.includes('id="gold-f0"'), 'elsewhere');

const sheenSrc = read('applied/02-sheen.js');
check('cushion rows use sheenReading', /const r = sheenReading\(\{ turn: state\.turn, sheen: state\.sheen, roughness: state\.roughness \}\)/.test(sheenSrc)
  && sheenSrc.includes("$('velvet-out').textContent = `${(liveReading.velvetShare * 100).toFixed(2)}%`")
  && sheenSrc.includes("$('satin-out').textContent = `${(liveReading.satinShare * 100).toFixed(2)}%`"), 'sheenReading');
check('cushion material uses the readout satin and sheen values', sheenSrc.includes('roughness: SATIN_ROUGHNESS') && sheenSrc.includes('ior: SATIN_N')
  && sheenSrc.includes('velvetMat.sheenRoughness = state.roughness') && sheenSrc.includes('velvetMat.sheen = state.sheen'), 'material');
check('cushion camera and lamp come from the readout directions', sheenSrc.includes('dirDeg(CUSHION_VIEW.az, CUSHION_VIEW.el)') && sheenSrc.includes('dirDeg(CUSHION_LAMP.az, CUSHION_LAMP.el)') && sheenSrc.includes('turntable.rotation.y = rad(state.turn)'), 'directions');
check('cushion leans back by the readout lean and opens at the readout default', sheenSrc.includes('lean.rotation.x = -rad(CUSHION_LEAN)') && sheenSrc.includes('CUSHION_DEFAULT.turn') && sheenSrc.includes('CUSHION_DEFAULT.roughness') && CUSHION_LEAN === 12, 'lean');
check('lamp stays behind and level with the cushion', CUSHION_LAMP.az > 90 && CUSHION_LAMP.az < 150 && CUSHION_LAMP.el === 0, `${CUSHION_LAMP.az} ${CUSHION_LAMP.el}`);
const sheenHtml = read('applied/02-sheen.html');
check('page sliders open at the readout default', sheenHtml.includes(`id="turn" type="range" min="0" max="85" step="1" value="${CUSHION_DEFAULT.turn}"`) && sheenHtml.includes(`id="rough" type="range" min="0.07" max="1" step="0.01" value="${CUSHION_DEFAULT.roughness}"`), 'defaults');
check('page has a top-down inset with the camera, lamp and face normal', ['plan-normal', 'plan-arc', 'plan-view', 'plan-lamp'].every((id) => sheenHtml.includes(id)) && sheenSrc.includes('function paintPlan') && /const \[nx, ny\] = at\(state\.turn/.test(sheenSrc), 'plan');
const sheenCopy = (sheenHtml + sheenSrc).replace(/<style[\s\S]*?<\/style>/g, '').replace(/\/\/[^\n]*/g, '');
check('page copy does not name the accent colour', !/coral|orange|chrome|steel/i.test(sheenCopy), 'color name');
check('turntable rim uses the site accent', /color: 0x5b7088/.test(sheenSrc) && !sheenSrc.includes('0xff5a1f'), 'rim');
check('page puts a near-black card behind the cushion', /color: 0x08090a/.test(sheenSrc) && sheenSrc.includes('card.position.set(0,'), 'card');
const sheenLesson = read('demos/02-sheen.html');
check('lesson 02 has the See it applied card', sheenLesson.includes('href="../applied/02-sheen.html"') && sheenLesson.includes('See it applied') && sheenLesson.includes('../applied/02-sheen-still.jpg'), 'callout');

const albedoSources = read('applied/14-albedo.html') + read('applied/14-albedo.js') + read('assets/applied-readout.mjs');
check('albedo page does not use wet asphalt 0.18', !/\b0\.18\b/.test(albedoSources) && !albedoSources.includes('wetAsphalt'), '0.18');

const restore = read('assets/webgl-restore.js');
check('restore listens for context loss', restore.includes('webglcontextlost') && restore.includes('webglcontextrestored'), 'context');
check('restore reloads a persisted page', restore.includes('pageshow') && restore.includes('persisted'), 'pageshow');

if (failures.length) {
  console.error(`\n${failures.length} applied known-answer check(s) failed.`);
  process.exit(1);
}
console.log('\nAll applied known-answer checks passed.');
