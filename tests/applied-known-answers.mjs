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
  spreadReading,
  spreadTrio,
  spreadLobe,
  spreadLobeArea,
  spreadLobeShare,
  SPREAD_LOBE_MAX_RAD,
  SPREAD_POLISHED_ROUGHNESS,
  SPREAD_DUSTY_ROUGHNESS,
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
} from '../assets/applied-readout.mjs';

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

const polishedSpread = spreadReading(SPREAD_POLISHED_ROUGHNESS, true);
check('applied spread polished alpha and peak', near(polishedSpread.alpha, 0.04, 1e-12) && near(polishedSpread.peak, 1 / (Math.PI * 0.04 * 0.04), 1e-9) && polishedSpread.peak.toFixed(2) === '198.94', `${polishedSpread.peak}`);
const midSpread = spreadReading(0.5, true);
check('applied spread remap: roughness 0.50 is alpha 0.25', near(midSpread.alpha, 0.25, 1e-12) && midSpread.peak.toFixed(4) === '5.0930', `${midSpread.alpha} ${midSpread.peak}`);
check('applied spread lesson worked checks', near(spreadReading(0.2, false).peak, 7.9577, 1e-3) && near(spreadReading(1, true).peak, 1 / Math.PI, 1e-12), `${spreadReading(0.2, false).peak}`);
const noRemap = spreadReading(0.5, false);
check('applied spread remap off keeps alpha = slider', near(noRemap.alpha, 0.5, 1e-12) && near(noRemap.renderRoughness ** 2, 0.5, 1e-12) && noRemap.peak < midSpread.peak, `${noRemap.alpha}`);
check('applied spread renderer gets roughness whose square is alpha', near(midSpread.renderRoughness ** 2, midSpread.alpha, 1e-12), `${midSpread.renderRoughness}`);
const trio = spreadTrio(0.4, true);
check('applied spread rougher means a shorter peak', trio[0].peak > trio[1].peak && trio[1].peak > trio[2].peak && near(trio[1].alpha, 0.16, 1e-12) && near(trio[2].alpha, 0.36, 1e-12) && trio[2].peak.toFixed(3) === '2.456', trio.map((row) => row.peak.toFixed(3)).join(' '));
const lobeAlphas = [0.0025, 0.04, 0.16, 0.36, 0.64, 1];
const lobeAreas = lobeAlphas.map((alpha) => spreadLobeArea(alpha));
check('applied spread lobes all enclose the same area, 1', lobeAreas.every((area) => near(area, 1, 1e-4)), lobeAreas.map((a) => a.toFixed(6)).join(' '));
check('applied spread trio lobes have equal area', trio.every((row) => near(spreadLobeArea(row.alpha), spreadLobeArea(trio[0].alpha), 1e-4)), trio.map((row) => spreadLobeArea(row.alpha).toFixed(6)).join(' '));
check('applied spread a rougher lobe is lower and wider', (() => {
  const peak = (alpha) => { let best = 0; for (let i = 0; i <= 3000; i += 1) best = Math.max(best, spreadLobe(alpha, (i / 3000) * SPREAD_LOBE_MAX_RAD)); return best; };
  const half = (alpha) => { const top = peak(alpha); let w = 0; for (let i = 0; i <= 3000; i += 1) if (spreadLobe(alpha, (i / 3000) * SPREAD_LOBE_MAX_RAD) > top / 2) w += 1; return w; };
  return peak(0.04) > peak(0.16) && peak(0.16) > peak(0.36) && half(0.04) < half(0.16) && half(0.16) < half(0.36);
})(), 'lobes');
const at60 = 60 * Math.PI / 180;
const shareClosed = (alpha, theta) => {
  const t2 = Math.tan(theta) ** 2;
  return t2 / (alpha * alpha + t2);
};
check('applied spread share is 0 at 0° and 1 at 90°',
  spreadLobeShare(0.16, 0) === 0
  && near(spreadLobeShare(0.16, SPREAD_LOBE_MAX_RAD), 1, 1e-12)
  && near(spreadLobeShare(0.36, SPREAD_LOBE_MAX_RAD), 1, 1e-12)
  && near(spreadLobeShare(0.64, SPREAD_LOBE_MAX_RAD), 1, 1e-12),
  'ends at 1');
check('applied spread closed-form share tan²θ/(α²+tan²θ) at 60° for alpha 0.16, 0.36, 0.64', (() => {
  const got = [0.16, 0.36, 0.64].map((alpha) => spreadLobeShare(alpha, at60));
  return got.every((value, i) => near(value, shareClosed([0.16, 0.36, 0.64][i], at60), 1e-12))
    && got[0].toFixed(4) === '0.9915'
    && got[1].toFixed(3) === '0.959'
    && got[2].toFixed(3) === '0.880';
})(), [0.16, 0.36, 0.64].map((alpha) => spreadLobeShare(alpha, at60).toFixed(4)).join(' '));
check('applied spread Simpson covers the 0–90° range the label claims',
  near(SPREAD_LOBE_MAX_RAD, Math.PI / 2, 1e-12)
  && lobeAreas.every((area) => near(area, 1, 1e-4))
  && [0.16, 0.36, 0.64].every((alpha) => near(spreadLobeArea(alpha, 40000, SPREAD_LOBE_MAX_RAD), 1, 1e-4)),
  'area to 90');
check('applied spread Simpson to 60° matches the closed-form share',
  [0.16, 0.36, 0.64].every((alpha) => near(spreadLobeArea(alpha, 40000, at60), spreadLobeShare(alpha, at60), 1e-4)),
  [0.16, 0.36, 0.64].map((alpha) => spreadLobeArea(alpha, 40000, at60).toFixed(4)).join(' '));
check('applied spread references stay fixed', trio[0].roughness === SPREAD_POLISHED_ROUGHNESS && trio[2].roughness === SPREAD_DUSTY_ROUGHNESS && spreadTrio(0.9, false)[0].peak === trio[0].peak, 'fixed');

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
const PAGES = [
  {
    file: 'applied/01-materials.html',
    image: 'og/applied-01.png',
    url: 'https://seethesystems.com/how-surfaces-work/applied/01-materials.html',
    lesson: '../demos/01-materials.html',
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
    file: 'applied/06-spread.html',
    image: 'og/applied-06.png',
    url: 'https://seethesystems.com/how-surfaces-work/applied/06-spread.html',
    lesson: '../demos/06-spread.html',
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

const spreadSrc = read('applied/06-spread.js') + read('applied/06-spread.html');
check('spread page rows use spreadTrio', /const trio = spreadTrio\(state\.rough, state\.remap\)/.test(spreadSrc)
  && spreadSrc.includes("$(`d-${i}`).textContent = row.peak.toFixed(2)")
  && spreadSrc.includes("$(`a-${i}`).textContent = row.alpha.toFixed(3)")
  && spreadSrc.includes('mats[i].roughness = row.renderRoughness'), 'trio');
check('spread page plots the shared lobe and names them pitchers', /spreadLobe\(row\.alpha|spreadLobe\(alpha/.test(read('applied/06-spread.js')) && /A · Same light, three lobes/.test(read('applied/06-spread.html')) && !/fittings/i.test(read('applied/06-spread.html')) && read('applied/06-spread.html').includes('Same area under each'), 'lobes page');
const spreadJs = read('applied/06-spread.js');
const lobeBlock = spreadJs.slice(spreadJs.indexOf('function lobePath'), spreadJs.indexOf('function showReading'));
check('spread page plots 0–90° and a linear cumulative strip',
  /LOBE_MAX_DEG = SPREAD_LOBE_MAX_RAD/.test(spreadJs)
  && spreadJs.includes('spreadLobeShare')
  && spreadJs.includes('cum-line-')
  && spreadJs.includes('spreadLobeArea(row.alpha, 4000, SPREAD_LOBE_MAX_RAD)')
  && /0 to 90 degrees/.test(read('applied/06-spread.html'))
  && !/0 to 60 degrees/.test(read('applied/06-spread.html'))
  && !/Math\.log/.test(lobeBlock),
  'inset 0-90 linear');
check('spread page has no second GGX formula', !/Math\.PI \* [a-z]+ \* [a-z]+/.test(read('applied/06-spread.js')) && !/function\s+ggx/.test(read('applied/06-spread.js')), 'formula');
const spreadVisible = read('applied/06-spread.html').replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]*>/g, ' ');
check('spread page does not name an accent colour', !/coral|orange|steel|chrome/i.test(spreadVisible) && !/coral|orange|steel|chrome/i.test(read('demos/06-spread.html').match(/applied-callout-desc">[^<]*/)?.[0] || ''), 'colour');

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
