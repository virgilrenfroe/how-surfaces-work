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

const restore = read('assets/webgl-restore.js');
check('restore listens for context loss', restore.includes('webglcontextlost') && restore.includes('webglcontextrestored'), 'context');
check('restore reloads a persisted page', restore.includes('pageshow') && restore.includes('persisted'), 'pageshow');

if (failures.length) {
  console.error(`\n${failures.length} applied known-answer check(s) failed.`);
  process.exit(1);
}
console.log('\nAll applied known-answer checks passed.');
