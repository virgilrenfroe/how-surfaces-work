/**
 * Known answers for the applied pages.
 * Imports the same helpers the pages render, and checks the pages
 * publish those values rather than a second copy.
 */
import fs from 'fs';
import path from 'path';
import { spawnSync } from 'node:child_process';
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
  GLOSS_STANDARD,
  glossUnits,
  glossAngleAdvice,
  pictureGlossReflectance,
  MPI_GLOSS_LEVELS,
  GLOSS_FINISH,
  glossReading,
} from '../assets/applied-readout.mjs';
import {
  glowReading,
  glowLook,
  glowFloor,
  glowShadeCool,
  GLOW_GLOBE_COLOR,
  GLOW_FILAMENT_CORE,
  GLOW_FILAMENT_EDGE,
  glowIntroLights,
  glowLampSwing,
  GLOW_SWING_PER_DEGREE,
  GLOW_EMITTED,
  SHINE_GAIN,
  GLOW_SURFACE_GAIN,
  GLOW_REST_LIGHTS,
  GLOW_INTRO_HOLD,
  GLOW_INTRO_FADE,
} from '../assets/applied-glow.mjs';
import {
  thicknessReading,
  thicknessLook,
  thicknessIntro,
  thicknessCurve,
  transmittanceMm,
  THICK_BANDS,
  THICK_MIN_MM,
  THICK_MAX_MM,
  THICK_DEFAULT_MM,
  THICK_PLOT_MM,
  THICK_INTRO_HOLD,
  THICK_INTRO_GROW,
  DEPTH_MAX,
  drawnDepth,
  SLAB,
  PHONE_LAYOUT,
  phoneFit,
  EDGE_PATHS,
  edgeTint,
} from '../assets/applied-thickness.mjs';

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
    file: 'applied/10-glow.html',
    image: 'og/applied-10.png',
    url: 'https://seethesystems.com/how-surfaces-work/applied/10-glow.html',
    lesson: '../demos/10-glow.html',
  },
  {
    file: 'applied/11-thickness.html',
    image: 'og/applied-11.png',
    url: 'https://seethesystems.com/how-surfaces-work/applied/11-thickness.html',
    lesson: '../demos/11-thickness.html',
  },
  {
    file: 'applied/12-gloss.html',
    image: 'og/applied-12.png',
    url: 'https://seethesystems.com/how-surfaces-work/applied/12-gloss.html',
    lesson: '../demos/12-gloss.html',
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

// —— Page 10: glow and shine. Out = emitted + reflected. ——
const glowOff = glowReading(0);
const glowFull = glowReading(1);
check('applied glow lights off: mirrored bulb reads 0, lit bulb keeps 0.80',
  glowOff.chromeOut === 0 && near(glowOff.litOut, 0.8, 1e-12) && glowOff.chromeDark === 0 && near(glowOff.litDark, 0.8, 1e-12),
  `${glowOff.chromeOut} ${glowOff.litOut}`);
check('applied glow full lights: mirrored 0.80, lit 0.85 (0.80 + 0.05)',
  near(glowFull.chromeOut, 0.8, 1e-12) && near(glowFull.litOut, 0.85, 1e-12),
  `${glowFull.chromeOut} ${glowFull.litOut}`);
check('applied glow the emitted term never moves with the room lights',
  Array.from({ length: 21 }, (_, i) => i / 20).every((l) => glowReading(l).litEmitted === GLOW_EMITTED && glowReading(l).chromeEmitted === 0),
  'emitted');
check('applied glow out is emitted plus reflected at every setting',
  Array.from({ length: 21 }, (_, i) => i / 20).every((l) => {
    const r = glowReading(l, { cheat: l > 0.5 });
    return near(r.chromeOut, r.chromeEmitted + r.chromeReflected, 1e-12) && near(r.litOut, r.litEmitted + r.litReflected, 1e-12);
  }),
  'sum');
check('applied glow reflected part follows the lamps, linearly',
  near(glowReading(0.25).chromeReflected, 0.25 * SHINE_GAIN, 1e-12) && near(glowReading(0.5).litReflected, 0.5 * GLOW_SURFACE_GAIN, 1e-12) && glowReading(0.5).chromeReflected > glowReading(0.25).chromeReflected,
  'reflected');
const glowCheat = glowReading(0, { cheat: true });
check('applied glow cheat: labeled only shine but emitting fails the lights-off check',
  glowCheat.fails === true && near(glowCheat.chromeOut, 0.8, 1e-12) && glowReading(0).fails === false && glowReading(0.9).fails === false,
  `${glowCheat.fails} ${glowCheat.chromeOut}`);
const lookOff = glowLook(glowOff);
const lookFull = glowLook(glowFull);
const lookRest = glowLook(glowReading(GLOW_REST_LIGHTS));
check('applied glow picture: the lamp, the room and every reflection in the mirrored bulb scale with the room lights',
  lookOff.lamp === 0 && lookOff.room === 0 && lookOff.contact === 0 && lookOff.wall === 0
  && lookOff.mirrorLamp === 0 && lookOff.mirrorRoom === 0 && lookOff.pendant === 0
  && lookFull.lamp === 1 && lookFull.room === 1 && lookFull.mirrorLamp === 1 && lookFull.mirrorRoom === 1 && lookFull.pendant === 1
  && near(lookRest.mirrorLamp, GLOW_REST_LIGHTS, 1e-12) && near(lookRest.mirrorRoom, GLOW_REST_LIGHTS, 1e-12) && near(lookRest.pendant, GLOW_REST_LIGHTS, 1e-12)
  && Array.from({ length: 21 }, (_, i) => i / 20).every((l, i, all) => i === 0 || glowLook(glowReading(l)).mirrorLamp > glowLook(glowReading(all[i - 1])).mirrorLamp),
  JSON.stringify(lookOff));
const mirrorAt = (l) => ({ lamp: glowLook(glowReading(l)).mirrorLamp, room: glowLook(glowReading(l)).mirrorRoom, table: glowReading(l).chromeReflected });
check('applied glow mirror: reflected light and env track the table linearly, half the room lights is half the light',
  near(mirrorAt(0.5).lamp / mirrorAt(1).lamp, 0.5, 1e-9) && near(mirrorAt(0.5).room / mirrorAt(1).room, 0.5, 1e-9)
  && near(mirrorAt(0.5).table / mirrorAt(1).table, 0.5, 1e-9)
  && near(mirrorAt(0.25).lamp / mirrorAt(1).lamp, 0.25, 1e-9) && near(mirrorAt(0.25).room / mirrorAt(1).room, 0.25, 1e-9)
  && mirrorAt(0).lamp === 0 && mirrorAt(0).room === 0,
  `${mirrorAt(0.5).lamp / mirrorAt(1).lamp} ${mirrorAt(0.5).room / mirrorAt(1).room}`);
check('applied glow lamp shade goes greyer and cooler as it dims, and is untouched at full lights',
  glowShadeCool(1) === 0 && glowShadeCool(0) > glowShadeCool(GLOW_REST_LIGHTS) && glowShadeCool(GLOW_REST_LIGHTS) > glowShadeCool(0.5) && glowShadeCool(0) <= 0.7 + 1e-12
  && glowLook(glowReading(GLOW_REST_LIGHTS)).shadeCool === glowShadeCool(GLOW_REST_LIGHTS),
  `${glowShadeCool(GLOW_REST_LIGHTS)}`);
const chan = (hex) => [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255];
const lum = (hex) => { const [r, g, b] = chan(hex); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
check('applied glow filament is the hottest thing: near-white warm core, brighter than its edge, brighter than the globe in every channel',
  lum(GLOW_FILAMENT_CORE) > lum(GLOW_FILAMENT_EDGE) && lum(GLOW_FILAMENT_EDGE) > lum(GLOW_GLOBE_COLOR)
  && chan(GLOW_FILAMENT_CORE).every((c, i) => c >= chan(GLOW_GLOBE_COLOR)[i]) && Math.min(...chan(GLOW_FILAMENT_CORE)) >= 235
  && chan(GLOW_FILAMENT_CORE)[0] >= chan(GLOW_FILAMENT_CORE)[2],
  `${lum(GLOW_FILAMENT_CORE).toFixed(0)} ${lum(GLOW_GLOBE_COLOR).toFixed(0)}`);
check('applied glow picture: the lit globe and filament look the same at every room level',
  Array.from({ length: 21 }, (_, i) => i / 20).every((l) => glowLook(glowReading(l)).litGlobe === 1 && glowLook(glowReading(l)).litFilament === 1),
  'lit look');
check('applied glow floor: the lit bulb adds nothing to the floor, so it is as dark as under the mirrored bulb',
  glowFloor(glowOff).underLit === 0 && glowFloor(glowOff).underMirrored === 0
  && Array.from({ length: 21 }, (_, i) => i / 20).every((l) => glowFloor(glowReading(l)).underLit === glowFloor(glowReading(l)).underMirrored && glowFloor(glowReading(l)).underLit === l),
  'floor');
const introSamples = Array.from({ length: 80 }, (_, i) => glowIntroLights(i * 0.1));
check('applied glow intro holds full lights about half a second, reaches rest by 2 s and stays there',
  GLOW_INTRO_HOLD <= 0.5 && GLOW_INTRO_HOLD + GLOW_INTRO_FADE <= 2 && glowIntroLights(0.4) === 1 && near(glowIntroLights(2), GLOW_REST_LIGHTS, 1e-12) &&
  glowIntroLights(0) === 1 && glowIntroLights(GLOW_INTRO_HOLD) === 1
  && near(glowIntroLights(GLOW_INTRO_HOLD + GLOW_INTRO_FADE), GLOW_REST_LIGHTS, 1e-12)
  && near(glowIntroLights(60), GLOW_REST_LIGHTS, 1e-12)
  && introSamples.every((v, i) => i === 0 || v <= introSamples[i - 1] + 1e-12),
  introSamples.slice(0, 5).map((v) => v.toFixed(2)).join(' '));
check('applied glow lamp swing follows the slider, 70 degrees of slider swing the lamp 20, and is clamped',
  near(glowLampSwing(70), 20 * Math.PI / 180, 1e-12) && near(glowLampSwing(-200), -20 * Math.PI / 180, 1e-12) && glowLampSwing(0) === 0 && near(glowLampSwing(35), glowLampSwing(70) / 2, 1e-12) && GLOW_SWING_PER_DEGREE > 0,
  'swing');
const glowLesson = read('demos/10-glow.js');
check('applied glow uses the same numbers as the lesson page',
  new RegExp(`const EMITTED = ${GLOW_EMITTED}\\b`).test(glowLesson)
  && new RegExp(`lights \\* ${SHINE_GAIN}\\b`).test(glowLesson)
  && new RegExp(`lights \\* ${GLOW_SURFACE_GAIN}\\b`).test(glowLesson),
  'lesson constants');

const glowSrc = read('applied/10-glow.js');
const glowHtml = read('applied/10-glow.html');
check('glow page rows come from glowReading and the picture from glowLook',
  glowSrc.includes('glowReading(state.lights)')
  && glowSrc.includes('glowLook(reading)')
  && glowSrc.includes("$('o-1').textContent = r.litOut.toFixed(2)")
  && glowSrc.includes("$('o-0').textContent = r.chromeOut.toFixed(2)")
  && glowSrc.includes("$('dark-1').textContent = r.litDark.toFixed(2)")
  && glowSrc.includes('glowIntroLights(')
  && glowSrc.includes('glowLampSwing(state.angle)')
  && glowSrc.includes('glowFloor(r)'),
  'wiring');
check('glow page has no second copy of the sum or the emitted number',
  !/emitted\s*\+\s*reflected/i.test(glowSrc) && !/Emitted\s*=\s*0\.8/.test(glowSrc) && !/const\s+EMITTED/.test(glowSrc) && !/(?:litEmitted|chromeEmitted|litReflected|chromeReflected)\s*[-+*]/.test(glowSrc),
  'formula');
check('glow page drives the lamp, its globe, the room and every reflection only from the room lights',
  glowSrc.includes('lamp.intensity = LAMP_FULL * look.mirrorLamp')
  && glowSrc.includes('scene.environmentIntensity = ROOM_FULL * look.mirrorRoom')
  && glowSrc.includes('uStrength.value = look.pendant')
  && glowSrc.includes('look.contact') && glowSrc.includes('look.wall'),
  'lamp wiring');
check('glow page: the lit globe is drawn at a fixed strength, never from the room, and not tone mapped',
  glowSrc.includes('globeMat = glowGlobeMaterial(1)') && /toneMapped: false/.test(glowSrc)
  && !/glowGlobeMaterial\([^)]*(look|state|lights)/.test(glowSrc),
  'lit globe');
const roomFull = Number(glowSrc.match(/const ROOM_FULL = ([0-9.]+);/)?.[1]);
const roomCap = Number(glowSrc.match(/const ROOM_CAP = ([0-9.]+);/)?.[1]);
const lampFull = Number(glowSrc.match(/const LAMP_FULL = ([0-9.]+);/)?.[1]);
check('glow page paints the filament from the fixed hot colours, never from the room, and the cord ends past the base',
  glowSrc.includes('hotFilament(baseMat)') && glowSrc.includes('GLOW_FILAMENT_CORE') && glowSrc.includes('GLOW_FILAMENT_EDGE')
  && !/hotFilament\([^)]*(look|state|lights)/.test(glowSrc) && !/emissiveIntensity = 16/.test(glowSrc)
  && /x \+ 0\.8 \* dir/.test(glowSrc) && !/x \+ 5 \* dir/.test(glowSrc) && glowSrc.includes('new THREE.SphereGeometry(CORD_R')
  && glowSrc.includes('uCool.value = look.shadeCool')
  && glowSrc.includes('gl_FragColor = vec4(mix(uEdge, uCore, pow(f, 0.5)), 1.0)') && /const FILAMENT_SPLIT = 0\.0[0-9]+;/.test(glowSrc),
  'filament and cord');
check('glow page: the studio light is capped before use, and the mirror is fed straight from the look with no extra curve',
  roomFull > 0 && roomCap > 0 && lampFull > 0 && roomFull * roomCap >= 4
  && /if \(px\[k\] > ROOM_CAP\) px\[k\] = ROOM_CAP/.test(glowSrc)
  && /lamp\.intensity = LAMP_FULL \* look\.mirrorLamp;/.test(glowSrc) && /environmentIntensity = ROOM_FULL \* look\.mirrorRoom;/.test(glowSrc) && !/(?:Math\.pow|\*\*)/.test(glowSrc.slice(glowSrc.indexOf('function applyLook'), glowSrc.indexOf('function barWidth'))),
  `${roomFull} ${roomCap} ${lampFull}`);
const glowVisible = glowHtml.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]*>/g, ' ');
check('glow page does not name an accent colour', !/coral|orange|steel|chrome/i.test(glowVisible) && !/coral|orange|steel|chrome/i.test(read('demos/10-glow.html').match(/applied-callout-desc">[^<]*/)?.[0] || ''), 'colour');
check('glow page names the bulbs and the sum', /Mirrored bulb/.test(glowHtml) && /Lit bulb/.test(glowHtml) && glowHtml.includes('Out = emitted + reflected') && glowHtml.includes('id="dark-0"') && glowHtml.includes('Lights off'), 'names');
check('glow page credits the bulb, the room lamp and the room light', glowHtml.includes('Lightbulb 01 by Josh Dean') && glowHtml.includes('Modern Ceiling Lamp 01 by James Ray Cock') && fs.existsSync(path.join(ROOT, 'assets/applied/ceiling-lamp-01.glb')) && glowHtml.includes('Studio Small 09 by Sergej Majboroda') && glowHtml.includes('CC0') && fs.existsSync(path.join(ROOT, 'assets/applied/bulb-01.glb')), 'credit');
check('glow page says the glow lights nothing else here', /does not light the floor or the wall/.test(glowHtml), 'baked');
check('glow licenses are listed', /Lightbulb 01/.test(read('assets/applied/LICENSES.md')) && /josh dean/i.test(read('assets/applied/LICENSES.md')) && /Modern Ceiling Lamp 01/.test(read('assets/applied/LICENSES.md')) && /james ray cock/i.test(read('assets/applied/LICENSES.md')), 'licenses');
check('glow page hangs the room tag on the lamp and gives a learner try-this, no chip',
  /class="tag mine under" data-tag="1"/.test(glowHtml) && glowSrc.includes('globePos).add(new THREE.Vector3(0, -0.4, 0))')
  && /Try this/.test(glowHtml) && /Drop the room lights to 0\. Which bulb can you still see\?/.test(glowHtml)
  && !/id="cheat"|only shine,/.test(glowHtml),
  'tag and try');
check('glow page shows the floor under each bulb', (glowHtml.match(/class="tag floor"/g) || []).length === 2, 'floor tags');

// —— Page 11: thickness. T = exp(-alpha d), so twice the glass lets through the square. ——
const thick5 = thicknessReading(5);
const byNm = (r, nm) => r.rows.find((row) => row.nm === nm);
check('applied thickness known answers at 5 mm: 450 nm 0.4327, 550 nm 0.8719, 650 nm 0.5083',
  near(byNm(thick5, 450).t1, 0.4327, 5e-4) && near(byNm(thick5, 550).t1, 0.8719, 5e-4) && near(byNm(thick5, 650).t1, 0.5083, 5e-4),
  thick5.rows.map((r) => r.t1.toFixed(4)).join(' '));
check('applied thickness known answers at 10 mm (twice 5): 450 nm 0.1872, 550 nm 0.7602, 650 nm 0.2584',
  near(byNm(thick5, 450).t2, 0.1872, 5e-4) && near(byNm(thick5, 550).t2, 0.7602, 5e-4) && near(byNm(thick5, 650).t2, 0.2584, 5e-4),
  thick5.rows.map((r) => r.t2.toFixed(4)).join(' '));
check('applied thickness 550 nm at 20 mm is 0.5779 and at 40 mm is 0.3340 (not half of the 10 mm and 20 mm values)',
  near(transmittanceMm(THICK_BANDS.find((b) => b.wavelengthNm === 550), 20), 0.5779, 5e-4)
  && near(transmittanceMm(THICK_BANDS.find((b) => b.wavelengthNm === 550), 40), 0.3340, 5e-4)
  && !near(transmittanceMm(THICK_BANDS.find((b) => b.wavelengthNm === 550), 20), byNm(thicknessReading(10), 550).t1 / 2, 0.05),
  'doubling');
const everyMm = Array.from({ length: THICK_MAX_MM - THICK_MIN_MM + 1 }, (_, i) => THICK_MIN_MM + i);
check('applied thickness: T(2d) equals T(d) squared for every band at every whole millimetre on the slider',
  everyMm.every((mm) => thicknessReading(mm).rows.every((r) => near(r.t2, r.squared, 1e-12))),
  'squared');
check('applied thickness: the log of T is linear in d, so ln T(2d) = 2 ln T(d)',
  everyMm.every((mm) => thicknessReading(mm).rows.every((r) => near(Math.log(r.t2), 2 * Math.log(r.t1), 1e-9))),
  'log');
// What three.js does with attenuationColor, attenuationDistance and thickness: T_picture = c^(thickness / distance).
const pictureShare = (c, thickness, distance) => Math.exp((Math.log(c) / distance) * thickness);
const lookAt = (mm) => thicknessLook(mm);
const rgbRows = (r) => [byNm(r, 650), byNm(r, 550), byNm(r, 450)];
check('applied thickness picture: each glass piece passes exactly the readout share per band, linearly in the readout',
  everyMm.every((mm) => {
    const look = lookAt(mm);
    const r = thicknessReading(mm);
    return rgbRows(r).every((row, i) =>
      near(pictureShare(look.thinTint[i], look.thinMetres, look.thinMetres), row.t1, 1e-9)
      && near(pictureShare(look.thickTint[i], look.thickMetres, look.thickMetres), row.t2, 1e-9));
  }),
  'picture = readout');
check('applied thickness picture: the second piece is twice the first, and its picture share is the first piece squared',
  everyMm.every((mm) => {
    const look = lookAt(mm);
    return near(look.thickMetres, 2 * look.thinMetres, 1e-12)
      && look.thickTint.every((t, i) => near(t, look.thinTint[i] * look.thinTint[i], 1e-12))
      && near(look.thickGreen, look.thinGreen * look.thinGreen, 1e-12);
  }),
  'picture squared');
check('applied thickness picture ratio: the glass in the picture follows the readout 1 : 1 (the ratio of picture to readout is 1 at every thickness and band)',
  everyMm.every((mm) => rgbRows(thicknessReading(mm)).every((row, i) => near(lookAt(mm).thinTint[i] / row.t1, 1, 1e-12) && near(lookAt(mm).thickTint[i] / row.t2, 1, 1e-12))),
  'ratio');
check('applied thickness picture: the open duck gets no glass, the pieces dim every band as the slider rises',
  lookAt(5).openTint.every((v) => v === 1)
  && everyMm.every((mm, i, all) => i === 0 || lookAt(mm).thinTint.every((t, k) => t < lookAt(all[i - 1]).thinTint[k])),
  'monotone');
const thickIntro = Array.from({ length: 40 }, (_, i) => thicknessIntro(i * 0.1));
check('applied thickness intro: starts near nothing, holds under half a second, reaches the resting thickness by 2 s and stays',
  THICK_INTRO_HOLD <= 0.5 && THICK_INTRO_HOLD + THICK_INTRO_GROW <= 2 && thicknessIntro(0) < 1
  && near(thicknessIntro(THICK_INTRO_HOLD + THICK_INTRO_GROW), THICK_DEFAULT_MM, 1e-12) && near(thicknessIntro(60), THICK_DEFAULT_MM, 1e-12)
  && thickIntro.every((v, i) => i === 0 || v >= thickIntro[i - 1] - 1e-12),
  thickIntro.slice(0, 5).map((v) => v.toFixed(2)).join(' '));
const curve550 = thicknessCurve(550, 80);
check('applied thickness plot: the curve runs to twice the slider top and passes through the table values for d and 2d',
  THICK_PLOT_MM === 2 * THICK_MAX_MM && curve550[0][0] === 0 && near(curve550[80][0], THICK_PLOT_MM, 1e-9)
  && near(curve550[10][1], byNm(thicknessReading(10), 550).t1, 1e-12) && near(curve550[20][1], byNm(thicknessReading(10), 550).t2, 1e-12)
  && near(curve550[40][1], byNm(thicknessReading(20), 550).t2, 1e-12),
  `${curve550[10][1]} ${curve550[20][1]}`);
const thickLesson = read('demos/11-thickness.js');
check('applied thickness uses the same glass numbers as the lesson page',
  thickLesson.includes('EXAMPLE_TINTED_GLASS') && THICK_BANDS.length === 3
  && THICK_BANDS.map((b) => `${b.wavelengthNm}:${b.k}`).join(' ') === '450:0.000006 550:0.0000012 650:0.000007',
  THICK_BANDS.map((b) => `${b.wavelengthNm}:${b.k}`).join(' '));

const thickSrc = read('applied/11-thickness.js');
const thickHtml = read('applied/11-thickness.html');
check('thickness page rows and plot come from thicknessReading and the picture from thicknessLook',
  thickSrc.includes('thicknessReading(state.mm)') && thickSrc.includes('thicknessLook(state.mm)')
  && thickSrc.includes('setTile(tiles[0], look.thinTint, look.thinMetres, look.thinDepth, look.thinEdge)')
  && thickSrc.includes('setTile(tiles[1], look.thickTint, look.thickMetres, look.thickDepth, look.thickEdge)')
  && thickSrc.includes('$(`t1-${i}`).textContent = row.t1.toFixed(2)') && thickSrc.includes('$(`t2-${i}`).textContent = row.t2.toFixed(2)')
  && thickSrc.includes('$(`sq-${i}`).textContent = row.squared.toFixed(2)')
  && thickSrc.includes('thicknessIntro(') && thickSrc.includes('thicknessCurve(nm, 80)'),
  'wiring');
check('thickness page hands the glass the readout path and share with no extra curve, and no reflection on the transmitted light',
  thickSrc.includes('tile.mat.thickness = metres;') && thickSrc.includes('tile.mat.attenuationDistance = metres;')
  && thickSrc.includes('tile.mat.attenuationColor.setRGB(tint[0], tint[1], tint[2], THREE.LinearSRGBColorSpace)')
  && /specularIntensity: 0,/.test(thickSrc) && /transmission: 1,/.test(thickSrc)
  && !/(?:Math\.pow|\*\*)/.test(thickSrc.slice(thickSrc.indexOf('function setTile'), thickSrc.indexOf('const fmtMm'))),
  'glass wiring');
check('thickness page has no second copy of the exponential or the squaring',
  !/Math\.exp|Math\.log/.test(thickSrc) && !/t1\s*\*\s*t1|d\s*\*\s*d/.test(thickSrc), 'formula');
check('thickness page: the duck mesh is shown unchanged three times, and the studio light is capped before use',
  /new THREE\.Mesh\(duckMesh\.geometry, duckMat\)/.test(thickSrc) && (thickSrc.match(/PLACES\.forEach\(\(pl\) => \{\n    const holder/g) || []).length === 1
  && !/duckMesh\.geometry\.(?:scale|translate|rotate|applyMatrix4)|computeVertexNormals/.test(thickSrc)
  && /if \(px\[k\] > ROOM_CAP\) px\[k\] = ROOM_CAP/.test(thickSrc) && Number(thickSrc.match(/const ROOM_CAP = ([0-9.]+);/)?.[1]) > 0,
  'duck');
// Depth: the 2d piece is drawn exactly twice as deep as the d piece, whatever the slider says.
check('applied thickness depth: the 2d piece is exactly twice as deep as the d piece at every millimetre',
  everyMm.every((mm) => {
    const look = lookAt(mm);
    return look.thickDepth === 2 * look.thinDepth && look.thinDepth === drawnDepth(mm) && look.thinDepth > 0;
  }),
  'depth x2');
check('applied thickness depth: a thicker slider draws a deeper piece, so the edge grows with the slider',
  everyMm.slice(1).every((mm, i) => lookAt(mm).thinDepth > lookAt(everyMm[i]).thinDepth),
  'depth grows');
check('applied thickness depth: the deepest piece (2d at the top of the slider) is no deeper than a third of its face, on a desk and on a phone',
  Math.max(...everyMm.map((mm) => lookAt(mm).thickDepth)) <= Math.min(SLAB.desk.w, SLAB.phone.w) / 3 + 1e-12
  && Math.max(...everyMm.map((mm) => lookAt(mm).thickDepth)) >= 0.28 * SLAB.desk.w && DEPTH_MAX > 0,
  'depth cap');
check('applied thickness depth: the thin piece is still drawn deep enough to show an edge at 5 mm (at least 3x the real glass) and never less than the real glass',
  drawnDepth(5) >= 3 * 0.005 && everyMm.every((mm) => drawnDepth(mm) >= mm / 1000),
  'depth shows');
// Edges: the light takes a long path along the edge, so it is darker and greener than the face.
const edgeLum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const greenShare = (c) => c[1] / (c[0] + c[1] + c[2]);
const EDGE_LIGHT_SRC = Number(thickSrc.match(/const EDGE_LIGHT = ([0-9.]+);/)?.[1]);
check('applied thickness edges: at every millimetre the edge is darker and a greener share than the face, and it is the face tint over more path',
  EDGE_PATHS > 1 && EDGE_LIGHT_SRC > 0 && EDGE_LIGHT_SRC <= 1
  && everyMm.every((mm) => {
    const look = lookAt(mm);
    return [['thinTint', 'thinEdge'], ['thickTint', 'thickEdge']].every(([f, e]) => {
      const shown = look[e].map((v) => v * EDGE_LIGHT_SRC);
      return edgeLum(shown) < edgeLum(look[f]) && greenShare(look[e]) > greenShare(look[f])
        && look[e].every((v, i) => near(v, look[f][i] ** EDGE_PATHS, 1e-12)) && near(edgeTint(look[f])[1], look[e][1], 1e-12);
    });
  }),
  'edge darker greener');
check('applied thickness edges: the 2d edge is darker than the d edge at every millimetre',
  everyMm.every((mm) => edgeLum(lookAt(mm).thickEdge) < edgeLum(lookAt(mm).thinEdge)), 'edge order');
check('thickness page draws each piece as a box of that depth, and puts the depth on the edge, the mark and the slider together',
  thickSrc.includes('new THREE.BoxGeometry(TILE_W, TILE_H, depth)') && thickSrc.includes('tile.mesh.position.z = depth / 2;')
  && thickSrc.includes('tile.edgeMat.color.setRGB(') && !/mesh\.scale|ducks?\[[^\]]*\]\.scale/.test(thickSrc)
  && thickSrc.includes('at(dimB, top, tile.depth)') && thickSrc.includes('at(dimA, top, 0)')
  && thickSrc.includes('dims[0].text.textContent = `${mm} mm`') && thickSrc.includes('dims[1].text.textContent = `${mm2} mm`')
  && thickSrc.includes('const mm2 = fmtMm(2 * r.mm)')
  && thickSrc.includes("tagEls[1].querySelector('[data-mm]').textContent = mm;") && thickSrc.includes("tagEls[2].querySelector('[data-mm]').textContent = mm2;") && /id="dims"/.test(thickHtml),
  'depth wiring');
check('thickness page: the three ducks have the same size and the same turn, and the camera is orthographic',
  thickSrc.includes('holder.rotation.y = DUCK_TURN;') && !/holder\.rotation\.y\s*=\s*(?!DUCK_TURN)\S/.test(thickSrc)
  && (thickSrc.match(/DUCK_TURN/g) || []).length === 2 && /const DUCK_TURN = -?[0-9.]+;/.test(thickSrc)
  && thickSrc.includes('new THREE.OrthographicCamera(') && !/PerspectiveCamera/.test(thickSrc) && !/holder\.scale/.test(thickSrc),
  'same turn');
check('thickness page glass reads as glass: a faint Fresnel room reflection of 4% head-on rising at a low angle, an edge line, and sharp transmission',
  /float f = 0\.04 \+ 0\.96 \* pow\(1\.0 - c, 5\.0\);/.test(thickSrc) && thickSrc.includes('THREE.AdditiveBlending')
  && thickSrc.includes('new THREE.LineSegments(') && thickSrc.includes('new THREE.EdgesGeometry(')
  && thickSrc.includes("'float lod = 0.0;'") && thickSrc.includes('textureLod( transmissionSamplerMap, fragCoord.xy, lod )')
  && /roughness: 0,/.test(thickSrc),
  'glass look');
// The duck model, read from the file: its height and where its vertices land once turned.
const glb = fs.readFileSync(path.join(ROOT, 'assets/applied/duck-toy.glb'));
const glbJsonLen = glb.readUInt32LE(12);
const glbJson = JSON.parse(glb.subarray(20, 20 + glbJsonLen).toString('utf8'));
const glbBin = glb.subarray(20 + glbJsonLen + 8);
const posAcc = glbJson.accessors[glbJson.meshes[0].primitives[0].attributes.POSITION];
const posView = glbJson.bufferViews[posAcc.bufferView];
const duckVerts = [];
for (let i = 0; i < posAcc.count; i += 1) {
  const o = (posView.byteOffset || 0) + (posAcc.byteOffset || 0) + i * (posView.byteStride || 12);
  duckVerts.push([glbBin.readFloatLE(o), glbBin.readFloatLE(o + 4), glbBin.readFloatLE(o + 8)]);
}
const vmin = [0, 1, 2].map((k) => Math.min(...duckVerts.map((v) => v[k])));
const vmax = [0, 1, 2].map((k) => Math.max(...duckVerts.map((v) => v[k])));
const duckHeight = vmax[1] - vmin[1];
const turn = Number(thickSrc.match(/const DUCK_TURN = (-?[0-9.]+);/)?.[1]);
const turned = duckVerts.map((v) => {
  const x = v[0] - (vmin[0] + vmax[0]) / 2;
  const z = v[2] - (vmin[2] + vmax[2]) / 2;
  return [x * Math.cos(turn) + z * Math.sin(turn), -x * Math.sin(turn) + z * Math.cos(turn)];
});
const duckFront = Math.max(...turned.map((t) => t[1]));
const duckHalfW = Math.max(...turned.map((t) => Math.abs(t[0])));
const deskYaw = Number(thickSrc.match(/const YAW = phone \? LAY\.yaw : ([0-9.]+);/)?.[1]);
check('thickness page: the duck stands wholly behind the glass and inside the width of its piece, on a desk and on a phone',
  Number.isFinite(turn) && duckVerts.length > 1000
  && [[SLAB.desk.w, deskYaw], [SLAB.phone.w, PHONE_LAYOUT.yaw]].every(([w, yaw]) =>
    duckHalfW <= (w / 2) * Math.cos(yaw)
    && turned.every(([x, z]) => z < SLAB.z + x * Math.tan(yaw) - 0.002)),
  `duck ${duckHalfW.toFixed(3)} ${duckFront.toFixed(3)}`);
check('thickness page on a phone: every duck has at least 8 px clear above it inside its piece and at least 16 px between the open-air duck and the pieces, at every millimetre',
  everyMm.every((mm) => {
    const f = phoneFit(mm, duckHeight, duckFront);
    return f.headThin >= PHONE_LAYOUT.headPx && f.headThick >= PHONE_LAYOUT.headPx && f.gap >= PHONE_LAYOUT.gapPx;
  }) && PHONE_LAYOUT.headPx >= 8 && PHONE_LAYOUT.gapPx >= 16,
  `fit ${JSON.stringify(phoneFit(40, duckHeight, duckFront))}`);
check('thickness page on a phone: the two pieces stand side by side, each about 160 px wide at 390, and never touch each other',
  everyMm.every((mm) => {
    const px = phoneFit(mm, duckHeight, duckFront).pxPerM;
    const yaw = PHONE_LAYOUT.yaw;
    const faceW = SLAB.phone.w * Math.cos(yaw) * px;
    const deep = 2 * drawnDepth(mm) * Math.sin(yaw);
    const dRight = -PHONE_LAYOUT.slabX + (SLAB.phone.w / 2) * Math.cos(yaw) + drawnDepth(mm) * Math.sin(yaw);
    const tLeft = PHONE_LAYOUT.slabX - (SLAB.phone.w / 2) * Math.cos(yaw) - deep;
    return faceW >= 145 && (tLeft - dRight) * px >= 8 && PHONE_LAYOUT.slabX * px + faceW / 2 + deep * px <= 390 / 2 - 2;
  }),
  'two up');
check('thickness page on a phone is two pieces side by side with the open-air duck behind, from the shared layout numbers',
  /const TWO_UP = phone;/.test(thickSrc) && thickSrc.includes('{ x: -LAY.slabX, z: -LAY.refZ }, { x: -LAY.slabX, z: 0 }, { x: LAY.slabX, z: 0 }')
  && thickSrc.includes('const SIZE = phone ? SLAB.phone : SLAB.desk;') && thickSrc.includes('const YAW = phone ? LAY.yaw : ')
  && thickSrc.includes('const ELEV = (TWO_UP ? LAY.elevDeg : 5)') && thickSrc.includes('frameWorldH(aspect, subjectH, rowW, heightShare, widthShare)')
  && thickSrc.includes('heightShare = PHONE_FRAME.heightShare') && thickSrc.includes('isPhone()')
  && /body\.thick\.twoup/.test(read('applied/11-thickness.css')) && !/STACK/.test(thickSrc),
  'phone two-up');
const thickCss = read('applied/11-thickness.css');
const dimRule = (thickCss.match(/\.dimtag[^{]*\{[^}]*\}/g) || []).join('\n');
check('thickness page edge marks are plain mono text in one span, with the bracket line beside it and never around it',
  thickSrc.includes("const text = document.createElement('span');") && thickSrc.includes("'dimtag mine' : 'dimtag'")
  && !/createElementNS\(SVGNS, 'text'\)/.test(thickSrc) && !/<text/.test(thickHtml.slice(thickHtml.indexOf('id="dims"'), thickHtml.indexOf('id="dims"') + 80))
  && dimRule.length > 40 && /font: [0-9]+ [0-9]+px\/1 var\(--mono\)/.test(dimRule) && !/border|background|stroke|box-shadow|outline|padding/.test(dimRule)
  && !/\.dims \.dim text/.test(thickCss)
  && thickSrc.includes("translate(-50%, -100%)`;") && thickSrc.includes('Math.min(sy(dimC), sy(dimD)) - 4'),
  'dim text');
check('thickness page: a thin catch-light on the side edge at the front corner of each piece',
  thickSrc.includes('new THREE.PlaneGeometry(rimW, TILE_H)') && thickSrc.includes('const rimMaterial = ()') && /vec3\(0\.[0-9]+, 0\.[0-9]+, 0\.[0-9]+\) \* k/.test(thickSrc)
  && thickSrc.includes('mesh.add(rim);') && thickSrc.includes('tile.rim.position.set(TILE_W / 2'),
  'rim');
const thickVisible = thickHtml.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]*>/g, ' ');
const thickCallout = read('demos/11-thickness.html').match(/applied-callout-desc">[^<]*/)?.[0] || '';
check('thickness page names no colour in its copy', !/\b(?:coral|orange|steel|chrome|green|red|blue|yellow|amber|gold|tint(?:ed)? (?:green|red|blue))\b/i.test(thickVisible) && !/\b(?:coral|orange|steel|chrome|green|red|blue|yellow|amber|gold)\b/i.test(thickCallout) && (thickCallout === '' || thickCallout.length > 20), 'colour');
check('thickness page gives a learner try-this and no developer wording',
  /Try this/.test(thickHtml) && /Set d to 10 mm and read T at 550 nm\. Now set 20 mm\. Is the new T half the old one, or something else\?/.test(thickHtml)
  && !/probe|debug|console|TODO|test|mutation|CI\b/i.test(thickVisible),
  'try');
check('thickness page puts the one accent on the glass whose thickness you set',
  /class="tag mine" data-tag="1"/.test(thickHtml) && (thickHtml.match(/class="tag mine"/g) || []).length === 1
  && /<b><span class="gl">Glass · <\/span>d <i data-mm>/.test(thickHtml)
  && /body\.thick\.card-open \.idea/.test(read('applied/11-thickness.css')) && /--steel: #5b7088/.test(read('applied/11-thickness.css')),
  'accent');
check('thickness page names the ducks, the two pieces and the squaring',
  /No glass/.test(thickHtml) && /Glass · <\/span>d /.test(thickHtml) && /Glass · <\/span>2d /.test(thickHtml) && thickHtml.includes('T(2d) = T(d)²') && thickHtml.includes('id="sq-0"') && thickHtml.includes('T(d)²'),
  'names');
check('thickness page credits the duck and the room light, and says the tint and glass are drawn',
  thickHtml.includes('Rubber Duck Toy by Plat251') && thickHtml.includes('Studio Small 09 by Sergej Majboroda') && thickHtml.includes('CC0')
  && /not a catalogue glass/.test(thickHtml) && /glass tiles and their stands are drawn for this lesson/.test(thickHtml)
  && /drawn deeper than the glass it stands for/.test(thickHtml) && /less as the glass gets thicker/.test(thickHtml) && /exactly twice as deep/.test(thickHtml)
  && fs.existsSync(path.join(ROOT, 'assets/applied/duck-toy.glb')) && fs.existsSync(path.join(ROOT, 'assets/applied/studio_small_09_1k.hdr')),
  'credit');
check('thickness licenses are listed', /Rubber Duck Toy/.test(read('assets/applied/LICENSES.md')) && /plat251/i.test(read('assets/applied/LICENSES.md')) && /\| 11 \|/.test(read('assets/applied/LICENSES.md')), 'licenses');
check('thickness lesson page no longer links to the applied page, and its still is kept',
  !/<aside class="applied-callout|<a class="sts-chip|href="\.\.\/applied\/11-thickness\.html"/.test(read('demos/11-thickness.html'))
  && fs.existsSync(path.join(ROOT, 'applied/11-thickness-still.jpg')),
  'callout');
check('thickness page restores the view and loads webgl-restore.js', thickHtml.includes('src="../assets/webgl-restore.js"') && thickSrc.includes('createStage('), 'restore');

const restore = read('assets/webgl-restore.js');
check('restore listens for context loss', restore.includes('webglcontextlost') && restore.includes('webglcontextrestored'), 'context');
check('restore reloads a persisted page', restore.includes('pageshow') && restore.includes('persisted'), 'pageshow');

// —— Page 12: gloss. 100 GU is black glass, not F0 × 100. ——
const glassStd = glossReading(GLOSS_FINISH.standard);
check(
  'applied gloss black-glass standard reads 100 at 20, 60 and 85',
  near(glassStd.g20, 100, 0.05) && near(glassStd.g60, 100, 0.05) && near(glassStd.g85, 100, 0.05)
    && glassStd.standard === true
    && near(glossUnits(GLOSS_STANDARD.reflectance[20], 20), 100, 1e-12)
    && near(glossUnits(GLOSS_STANDARD.reflectance[60], 60), 100, 1e-12)
    && near(glossUnits(GLOSS_STANDARD.reflectance[85], 85), 100, 1e-12),
  `${glassStd.g20} ${glassStd.g60} ${glassStd.g85}`,
);
check(
  'applied gloss standard reflectances are 4.908%, 10.006% and 61.915%',
  near(GLOSS_STANDARD.reflectance[20] * 100, 4.908, 1e-9)
    && near(GLOSS_STANDARD.reflectance[60] * 100, 10.006, 1e-9)
    && near(GLOSS_STANDARD.reflectance[85] * 100, 61.915, 1e-9),
  JSON.stringify(GLOSS_STANDARD.reflectance),
);
check(
  'applied gloss F0 of the standard is 4.879% and is not the gloss number',
  near(glassStd.f0 * 100, 4.879, 0.0005) && Math.abs(glassStd.f0 * 100 - 100) > 50,
  `${(glassStd.f0 * 100).toFixed(3)}`,
);
check('applied gloss advice above 70 is 20', glossAngleAdvice(80) === 20 && glossAngleAdvice(70.01) === 20, `${glossAngleAdvice(80)}`);
check('applied gloss advice below 10 is 85', glossAngleAdvice(5) === 85 && glossAngleAdvice(9.99) === 85, `${glossAngleAdvice(5)}`);
check('applied gloss advice between is 60', glossAngleAdvice(40) === 60 && glossAngleAdvice(70) === 60 && glossAngleAdvice(10) === 60, `${glossAngleAdvice(40)}`);
const near80 = glossReading(GLOSS_FINISH.near80);
const near40 = glossReading(GLOSS_FINISH.near40);
const near5 = glossReading(GLOSS_FINISH.near5);
check(
  'applied gloss finish near 80, 40 and 5 at 60° (tolerance 1.5 GU)',
  near(near80.g60, 80, 1.5) && near(near40.g60, 40, 1.5) && near(near5.g60, 5, 1.5)
    && near80.advice === 20 && near40.advice === 60 && near5.advice === 85,
  `${near80.g60.toFixed(1)} ${near40.g60.toFixed(1)} ${near5.g60.toFixed(1)}`,
);
check(
  'applied gloss finish uses pictureGlossReflectance and glossUnits, not a second formula',
  near(near80.g60, glossUnits(pictureGlossReflectance(60, GLOSS_FINISH.near80), 60), 1e-12)
    && near(near40.g60, glossUnits(pictureGlossReflectance(60, GLOSS_FINISH.near40), 60), 1e-12)
    && near(near5.g60, glossUnits(pictureGlossReflectance(60, GLOSS_FINISH.near5), 60), 1e-12),
  'same path',
);
check(
  'applied gloss sheen names come only from MPI_GLOSS_LEVELS',
  MPI_GLOSS_LEVELS.levels.some((level) => level.id === 'flat')
    && MPI_GLOSS_LEVELS.levels.some((level) => level.id === 'eggshell')
    && MPI_GLOSS_LEVELS.levels.some((level) => level.id === 'satin')
    && MPI_GLOSS_LEVELS.levels.some((level) => level.id === 'semi')
    && /Master Painters Institute/.test(MPI_GLOSS_LEVELS.source),
  MPI_GLOSS_LEVELS.levels.map((level) => level.id).join(','),
);

const glossSrc = read('applied/12-gloss.js');
const glossHtml = read('applied/12-gloss.html');
const glossVisible = glossHtml.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]*>/g, ' ');
check(
  'gloss page rows come from glossReading and the picture from the same finish control',
  glossSrc.includes('glossReading(')
    && glossSrc.includes('GLOSS_FINISH')
    && glossSrc.includes("from '../assets/applied-readout.mjs'")
    && glossSrc.includes("$('gu20')")
    && glossSrc.includes("$('gu60')")
    && glossSrc.includes("$('gu85')"),
  'wiring',
);
check(
  'gloss page has no second copy of the gloss-unit or reflectance formulas',
  !/100\s*\*\s*reflectance|reflectance\s*\/\s*standard|Math\.exp\(\s*\(-\(r/i.test(glossSrc)
    && !/const\s+GLOSS_STANDARD\s*=/.test(glossSrc),
  'formula',
);
check(
  'gloss page publishes the ASTM / NIST / NPL source text and the three reflectances',
  glossHtml.includes('ASTM D523')
    && glossHtml.includes('NIST Special Publication 250-70')
    && glossHtml.includes('NPL Measurement Good Practice Guide No. 94')
    && glossHtml.includes('4.908%')
    && glossHtml.includes('10.006%')
    && glossHtml.includes('61.915%')
    && glossHtml.includes('4.879%')
    && glossHtml.includes('n = 1.567')
    && glossHtml.includes(MPI_GLOSS_LEVELS.source),
  'sources',
);
check(
  'gloss page names a coatings inspector or paint specifier and has no personal names',
  /(coatings inspector|paint specifier)/i.test(glossVisible)
    && !NAMES.some((name) => glossVisible.includes(name)),
  'job',
);
check(
  'gloss page puts the one accent on the meter the angle rule asks for',
  glossSrc.includes('advice') && /class="tag mine"|classList.*mine|\.mine/.test(glossSrc + glossHtml)
    && glossHtml.includes('id="gu60"') && glossHtml.includes('id="advice"'),
  'accent',
);
check(
  'gloss page restores the view and loads webgl-restore.js',
  glossHtml.includes('src="../assets/webgl-restore.js"') && glossSrc.includes('createStage('),
  'restore',
);
check(
  'gloss lesson page no longer links to the applied page, and its still is kept',
  !/<aside class="applied-callout|<a class="sts-chip|href="\.\.\/applied\/12-gloss\.html"/.test(read('demos/12-gloss.html'))
    && fs.existsSync(path.join(ROOT, 'applied/12-gloss-still.jpg')),
  'callout',
);
check(
  'gloss page uses InstancedMesh for the rack of test panels',
  glossSrc.includes('InstancedMesh'),
  'instances',
);


const bfcache = spawnSync(process.execPath, ['--test', 'tests/bfcache-restore.test.mjs'], { cwd: ROOT, encoding: 'utf8' });
check('bfcache restore: pageshow, canvas and video guards, and every canvas or video page loads the script',
  bfcache.status === 0,
  (bfcache.stdout + bfcache.stderr).trim().split('\n').slice(-8).join(' | '));

if (failures.length) {
  console.error(`\n${failures.length} applied known-answer check(s) failed.`);
  process.exit(1);
}
console.log('\nAll applied known-answer checks passed.');
