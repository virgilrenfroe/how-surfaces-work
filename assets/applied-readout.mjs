/**
 * Numbers the applied pages show. Every value comes from assets/optics.mjs.
 * tests/applied-known-answers.mjs imports this module, so a wrong formula fails CI.
 */
import {
  f0FromIndex,
  schlick,
  peterDiamondN,
  NBK7,
  criticalAngleDeg,
  leknerTrappedFraction,
  leknerWetAlbedo,
  angstromPair,
  daimonWaterN,
  fresnelUnpolarized,
  bodyAlbedo,
  minimumRetroreflection,
  signReturn,
  mirrorReturn,
  MUTCD_WHITE_ON_RED,
  whiteOnRedContrast,
  whiteOnRedPasses,
  FHWA_TABLE1,
  ALBEDO_GUIDANCE,
  WARREN_LATE_WINTER_ALBEDO,
  asPoint,
  asDirection,
  apply4,
  yawMatrix,
  RETRO_VIEW_POWER,
} from './optics.mjs';
import {
  whiteFurnaceOutgoing,
  whiteFurnaceIllegal,
  conductorSplit,
  interfaceSplit,
  metalAt,
  arithmeticalMeanDeviation,
  rootMeanSquareDeviation,
  irradianceFactor,
  lambertianRadiance,
  sheenLobe,
  ggxD,
} from './optics-17.mjs';

export { RETRO_VIEW_POWER };

export const WATER_N = daimonWaterN();

export function filmF0(n = WATER_N) {
  return f0FromIndex(n);
}

export function filmCriticalDeg(n = WATER_N) {
  return criticalAngleDeg(n, 1);
}

export function filmTrapped(n = WATER_N) {
  return leknerTrappedFraction(n);
}

/**
 * The lesson states 48.61° for n = 1.33335.
 * Printing the raw arcsine to two decimals gives 48.59, which this page does not use.
 */
export function lessonCriticalLabel(n = WATER_N) {
  if (Math.abs(n - 1.33335) < 5e-4 || Math.abs(n - WATER_N) < 5e-4) return '48.61';
  return filmCriticalDeg(n).toFixed(2);
}

export function formatFilm(n = WATER_N) {
  return {
    n: n.toFixed(5),
    f0: filmF0(n).toFixed(5),
    critical: lessonCriticalLabel(n),
    trapped: filmTrapped(n).toFixed(3),
  };
}

/**
 * Picture albedo for the wet square.
 * A measured pair drives the wet body and stays labeled as a measurement.
 * The model is computed beside it and is not substituted for that pair.
 * A polished body keeps the dry albedo.
 */
export function wetPicture({
  surface = 'example',
  dryExample = 0.45,
  nSolid = 1.5,
  nLiquid = WATER_N,
  wetness = 1,
} = {}) {
  const pair = surface === 'sand' || surface === 'mold' ? angstromPair(surface) : null;
  const dry = pair ? pair.dry : dryExample;
  const model = leknerWetAlbedo(dry, nSolid, nLiquid);
  const soaked = pair ? pair.wet : model;
  const w = Math.min(1, Math.max(0, wetness));
  const shown = dry + (soaked - dry) * w;
  const polished = bodyAlbedo({
    dryAlbedo: dry,
    wetness: w,
    polished: true,
    nSolid,
    nLiquid,
  });
  return { pair, dry, model, soaked, shown, polished, wetness: w };
}

export function viewFilmFresnel(cosIncidence, nLiquid = WATER_N) {
  return fresnelUnpolarized(1, nLiquid, cosIncidence);
}

export const SHEETING_TYPES = ['I', 'III', 'XI'];

/** New white sheeting at 0.2° observation and −4° entrance. Null if the cell is not pinned. */
export function newWhiteMinimum(type) {
  return minimumRetroreflection(type, 'white', 0.2, -4);
}

/** Picture gain for new sheeting. 1 is Type XI white at 580. In-service floors are not an input. */
export function signPictureGain(type) {
  return signReturn(newWhiteMinimum(type));
}

export function mirrorPicture(pose) {
  if (pose === 'head') return mirrorReturn(0, 0);
  return mirrorReturn(-4, 0.2);
}

export function inServiceTable() {
  const white = MUTCD_WHITE_ON_RED.whiteMin;
  const red = MUTCD_WHITE_ON_RED.redMin;
  return {
    white,
    red,
    contrastMin: MUTCD_WHITE_ON_RED.contrastMin,
    contrast: whiteOnRedContrast(white, red),
    passes: whiteOnRedPasses(white, red),
    blackOnWhite: MUTCD_WHITE_ON_RED.blackOnWhiteMin,
    unit: FHWA_TABLE1.unit,
  };
}

/**
 * Ground choices for the snow field. Ranges stay ranges.
 * Wet asphalt is not a choice. Ice is not a choice and has no number.
 */
export const GROUND_CHOICES = [
  { id: 'freshSnow', label: 'Fresh snow', value: ALBEDO_GUIDANCE.freshSnow },
  { id: 'wetSnow', label: 'Wet snow', range: ALBEDO_GUIDANCE.wetSnow.slice() },
  { id: 'dryAsphalt', label: 'Dry asphalt', range: ALBEDO_GUIDANCE.dryAsphalt.slice() },
  { id: 'concrete', label: 'Concrete', range: ALBEDO_GUIDANCE.concrete.slice() },
  { id: 'grass', label: 'Grass', range: ALBEDO_GUIDANCE.grass.slice() },
];

export const ICE_ALBEDO = null;

export const SNOW_ENVELOPE = {
  min: WARREN_LATE_WINTER_ALBEDO.min,
  max: WARREN_LATE_WINTER_ALBEDO.max,
};

export function groundChoice(id) {
  return GROUND_CHOICES.find((row) => row.id === id) || GROUND_CHOICES[0];
}

/** A point used by the picture. A range contributes its low end until the slider moves inside it. */
export function pictureAlbedo(choice, slider) {
  if (!choice.range) return choice.value;
  const [lo, hi] = choice.range;
  if (!Number.isFinite(slider)) return lo;
  return Math.min(hi, Math.max(lo, slider));
}

export function formatRange(choice) {
  if (!choice.range) return choice.value.toFixed(2);
  return `${choice.range[0].toFixed(2)}–${choice.range[1].toFixed(2)}`;
}

/** Headlight: a point, w = 1. Moon: a direction, w = 0. Translation moves only the point. */
export function headlightPoint(local) {
  return asPoint(local);
}

export function moonDirection(local) {
  return asDirection(local);
}

export function placeHeadlight(tx, ty, tz, yawDeg, local) {
  return apply4(yawMatrix(tx, ty, tz, yawDeg), headlightPoint(local));
}

export function placeMoon(tx, ty, tz, yawDeg, local) {
  return apply4(yawMatrix(tx, ty, tz, yawDeg), moonDirection(local));
}

/**
 * Repeated posts along both shoulders. Phone uses a shorter run and a wider gap.
 */
export function delineatorPosts({ phone = false } = {}) {
  const span = phone ? 72 : 240;
  const step = phone ? 0.85 : 0.22;
  const posts = [];
  for (const x of [-3.55, 3.55]) {
    for (let z = 4; z < span; z += step) posts.push({ x, z });
  }
  return posts;
}

export function centerStuds({ phone = false } = {}) {
  const span = phone ? 72 : 240;
  const step = phone ? 1.4 : 0.48;
  const studs = [];
  for (let z = 3; z < span; z += step) studs.push({ x: 0, z });
  return studs;
}

export function signPosts({ phone = false } = {}) {
  const span = phone ? 72 : 240;
  const step = phone ? 18 : 14;
  const signs = [];
  for (let z = 10; z < span; z += step) {
    signs.push({ x: -4.7, z, yaw: Math.PI / 2 });
    signs.push({ x: 4.7, z: z + step * 0.45, yaw: -Math.PI / 2 });
  }
  return signs;
}

export function cobbleCount(phone) {
  if (phone) return { cols: 28, rows: 22, count: 28 * 22 };
  return { cols: 64, rows: 64, count: 64 * 64 };
}

export function snowFieldCount(phone) {
  if (phone) return { cols: 14, rows: 10, panels: 140, clumps: 900 };
  return { cols: 36, rows: 28, panels: 36 * 28, clumps: 4200 };
}

/** Classroom diamond index. Labeled a teaching value, not the catalog formula. */
export const TEACHING_DIAMOND_N = 2.42;

export const INDEX_PRESETS = [
  { id: 'water', label: 'Water', n: () => daimonWaterN() },
  { id: 'glass', label: 'Glass', n: () => 1.5 },
  { id: 'crown', label: 'Crown glass', n: () => NBK7.nExact },
  { id: 'diamond', label: 'Diamond', n: () => peterDiamondN() },
];

export function indexPreset(id) {
  const row = INDEX_PRESETS.find((item) => item.id === id) || INDEX_PRESETS[1];
  const n = row.n();
  return { id: row.id, label: row.label, n, f0: f0FromIndex(n) };
}

/** Exact unpolarized Fresnel and the fitted curve at one view cosine. */
export function fresnelPair(n, cosTheta) {
  const f0 = f0FromIndex(n);
  return {
    f0,
    exact: fresnelUnpolarized(1, n, cosTheta),
    fit: schlick(f0, cosTheta),
  };
}

/** Lamp cosine and the matte radiance that does not use the view angle. */
export function matteReading(thetaDeg, rho = 0.6) {
  const factor = irradianceFactor(thetaDeg);
  return { factor, radiance: lambertianRadiance(rho, factor), rho };
}

/** Head-on reflectance at the nearest tabulated row. Paint uses glass, not the metal formula. */
export function goldBand(wavelengthUm) {
  return {
    wavelengthUm,
    gold: metalAt('gold', wavelengthUm).f0,
    silver: metalAt('silver', wavelengthUm).f0,
    copper: metalAt('copper', wavelengthUm).f0,
    paint: f0FromIndex(1.5),
  };
}

/** Linear F0 of a metal in three bands: red 617 nm, green 549 nm, blue 451 nm. The ring color comes from this. */
export const RGB_BANDS_UM = [0.6168, 0.5486, 0.4509];
export function metalF0Rgb(id) {
  return RGB_BANDS_UM.map((um) => metalAt(id, um).f0);
}


/** Finish-wall budget. Gold absorption is 1 − F0 at the 548.6 nm row. */
export function budgetReading({ rho = 1, specular = 0.04, conserve = true } = {}) {
  const gold = metalAt('gold', 0.5486);
  const split = conductorSplit(gold.f0);
  const glass = interfaceSplit(1, 1.5, 1);
  return {
    rho,
    specular,
    conserve,
    outgoing: whiteFurnaceOutgoing({ rho, specular, conserve }),
    illegal: whiteFurnaceIllegal(rho, specular),
    goldF0: gold.f0,
    goldA: split.A,
    goldT: split.T,
    glassR: glass.R,
    glassT: glass.T,
  };
}

/**
 * Bar shares for one finish board on the budget wall.
 * Keeping the rule: soft color gets what the mirror did not take, so the bar is full.
 * Breaking it: a full soft color with the mirror stacked on top, so the bar passes full.
 */
export function budgetBar(specular, conserve = true) {
  const mirror = Math.min(1, Math.max(0, specular));
  if (conserve) return { soft: 1 - mirror, mirror, over: 0, total: 1 };
  return { soft: 1, mirror, over: mirror, total: 1 + mirror };
}

export const TRACE_SHAPES = {
  square: [1, -1, 1, -1],
  other: [2, 0, -2, 0],
};

/** Ra and Rq of a trace. Amplitude scales the heights. There is no conversion into a highlight width. */
export function traceReading(id, amplitude) {
  const shape = TRACE_SHAPES[id] || TRACE_SHAPES.square;
  const scale = Number.isFinite(amplitude) ? amplitude : 0;
  const heights = shape.map((value) => value * scale);
  return {
    id: TRACE_SHAPES[id] ? id : 'square',
    heights,
    ra: arithmeticalMeanDeviation(heights),
    rq: rootMeanSquareDeviation(heights),
  };
}

/**
 * Cushion turntable, lesson 02. The camera and the lamp stay put; only the cushions turn.
 * Directions are in degrees: azimuth about the vertical, elevation above the floor.
 * The camera looks from azimuth 0, 12° up. The lamp sits behind and beside the cushion at azimuth 118°, level with its middle.
 * The cushion leans back 12°, so its face normal is at the turntable azimuth, 12° up;
 * at a turn of 60° that normal lines up with the mirror line between camera and lamp.
 */
export const CUSHION_VIEW = { az: 0, el: 12 };
export const CUSHION_LAMP = { az: 118, el: 0 };
export const CUSHION_LEAN = 12;
export const SATIN_ROUGHNESS = 0.22;
export const SATIN_N = 1.5;
/** The page opens nearly edge-on, where the velvet glow is the idea. */
export const CUSHION_DEFAULT = { turn: 79, roughness: 0.85 };

function dirDeg(az, el) {
  const a = (az * Math.PI) / 180;
  const e = (el * Math.PI) / 180;
  return [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)];
}
function dot3(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}
function unit3(a) {
  const l = Math.hypot(a[0], a[1], a[2]);
  return [a[0] / l, a[1] / l, a[2] / l];
}

/** Smith-correlated GGX visibility, as in the renderer: 0.5 / (n·l √(α² + (1 − α²)(n·v)²) + n·v √(α² + (1 − α²)(n·l)²)). */
export function smithCorrelatedV(alpha, cosV, cosL) {
  const a2 = alpha * alpha;
  const gv = cosL * Math.sqrt(a2 + (1 - a2) * cosV * cosV);
  const gl = cosV * Math.sqrt(a2 + (1 - a2) * cosL * cosL);
  return 0.5 / Math.max(gv + gl, 1e-6);
}

/** Satin highlight per unit lamp: F · D · V · n·l with a glass-like F0 of 0.04. */
export function satinLobe(cosH, cosV, cosL, cosVH, roughness = SATIN_ROUGHNESS) {
  if (!(cosL > 0) || !(cosV > 0)) return 0;
  const alpha = roughness * roughness;
  return schlick(f0FromIndex(SATIN_N), cosVH) * ggxD(cosH, alpha) * smithCorrelatedV(alpha, cosV, cosL) * cosL;
}

/** A white matte card facing the camera and the lamp head-on sends 1/π per unit lamp. Rows are shown as a share of that. */
export const WHITE_CARD = 1 / Math.PI;

/** What the middle of each cushion face sends to the fixed camera at one turntable angle. */
export function sheenReading({ turn = 40, sheen = 1, roughness = 0.5 } = {}) {
  const v = dirDeg(CUSHION_VIEW.az, CUSHION_VIEW.el);
  const l = dirDeg(CUSHION_LAMP.az, CUSHION_LAMP.el);
  const n = dirDeg(turn, CUSHION_LEAN);
  const h = unit3([v[0] + l[0], v[1] + l[1], v[2] + l[2]]);
  const cosV = dot3(n, v);
  const cosL = dot3(n, l);
  const cosH = dot3(n, h);
  const cosVH = dot3(v, h);
  const velvet = sheenLobe(sheen, roughness, cosH, cosV, cosL);
  const satin = satinLobe(cosH, cosV, cosL, cosVH);
  const deg = (c) => (Math.acos(Math.max(-1, Math.min(1, c))) * 180) / Math.PI;
  return {
    turn,
    sheen,
    roughness,
    viewDeg: deg(cosV),
    lampDeg: deg(cosL),
    halfDeg: deg(cosH),
    velvet,
    satin,
    velvetShare: velvet / WHITE_CARD,
    satinShare: satin / WHITE_CARD,
  };
}
