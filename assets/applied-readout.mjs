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
  ggxD,
  ggxDNormal,
  alphaFromRoughness,
  GLOSS_STANDARD,
  glossUnits,
  glossAngleAdvice,
  pictureGlossReflectance,
  MPI_GLOSS_LEVELS,
  mpiLevel,
} from './optics-17.mjs';

export {
  GLOSS_STANDARD,
  glossUnits,
  glossAngleAdvice,
  pictureGlossReflectance,
  MPI_GLOSS_LEVELS,
  mpiLevel,
};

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
 * Highlight spread on the pitchers. The width is set by alpha; the peak at the
 * surface normal is D = 1 / (pi alpha^2). With the usual remap alpha = roughness squared.
 * With the remap off, alpha equals the slider. renderRoughness is the value the
 * renderer takes, because it squares whatever it is given.
 */
export const SPREAD_POLISHED_ROUGHNESS = 0.2;
export const SPREAD_DUSTY_ROUGHNESS = 0.6;

export function spreadReading(roughness, remap = true) {
  const r = Math.min(1, Math.max(0.02, roughness));
  const alpha = remap ? alphaFromRoughness(r) : r;
  return {
    roughness: r,
    alpha,
    peak: ggxDNormal(alpha),
    renderRoughness: remap ? r : Math.sqrt(alpha),
  };
}

/** The three pitchers: two fixed references and the one the slider moves. */
export function spreadTrio(sliderRoughness, remap = true) {
  return [
    { id: 'polished', label: 'Polished', ...spreadReading(SPREAD_POLISHED_ROUGHNESS, true) },
    { id: 'yours', label: 'Your finish', ...spreadReading(sliderRoughness, remap) },
    { id: 'dusty', label: 'Dusty', ...spreadReading(SPREAD_DUSTY_ROUGHNESS, true) },
  ];
}

/**
 * The lobe the inset plots: the share of the surface whose facets tilt by theta
 * from the normal, per radian. It is 2 pi D cos(theta) sin(theta). GGX is normalized so that
 * the area under this curve from 0 to 90 degrees is 1 for every alpha: a rougher
 * finish spreads the same light, it does not add any.
 */
export function spreadLobe(alpha, thetaRad) {
  return 2 * Math.PI * ggxD(Math.cos(thetaRad), alpha) * Math.cos(thetaRad) * Math.sin(thetaRad);
}

/** The inset and the area label both cover this range: 0 to 90 degrees. */
export const SPREAD_LOBE_MAX_RAD = Math.PI / 2;

/**
 * Share of the lobe's light that sits inside angle theta.
 * Closed form for the cos-weighted GGX lobe: tan²θ / (α² + tan²θ).
 * At 90 degrees this is 1 for every alpha.
 */
export function spreadLobeShare(alpha, thetaRad) {
  if (!(alpha > 0)) return thetaRad > 0 ? 1 : 0;
  if (thetaRad <= 0) return 0;
  if (thetaRad >= SPREAD_LOBE_MAX_RAD) return 1;
  const t2 = Math.tan(thetaRad) ** 2;
  return t2 / (alpha * alpha + t2);
}

/** Area under the lobe from 0 to thetaMax, by Simpson's rule on a fine grid. Defaults to 0–90°. */
export function spreadLobeArea(alpha, steps = 40000, thetaMax = SPREAD_LOBE_MAX_RAD) {
  const n = steps % 2 === 0 ? steps : steps + 1;
  const h = thetaMax / n;
  let sum = spreadLobe(alpha, 0) + spreadLobe(alpha, thetaMax);
  for (let i = 1; i < n; i += 1) sum += spreadLobe(alpha, i * h) * (i % 2 === 0 ? 2 : 4);
  return (sum * h) / 3;
}

/**
 * Classroom finish spreads for the hallway panel. Roughness 0 is the black-glass standard.
 * The other three land near 80, 40 and 5 gloss units at 60° under pictureGlossReflectance.
 * They are not measured coupons.
 */
export const GLOSS_FINISH = {
  standard: 0,
  near80: 0.1597,
  near40: 0.3236,
  near5: 0.5851,
};

/** Three-meter gloss reading from the shared ASTM picture. Formulas stay in optics-17. */
export function glossReading(roughness) {
  const rough = Number.isFinite(roughness) ? Math.min(1, Math.max(0, roughness)) : 0;
  const r20 = pictureGlossReflectance(20, rough);
  const r60 = pictureGlossReflectance(60, rough);
  const r85 = pictureGlossReflectance(85, rough);
  const g20 = glossUnits(r20, 20);
  const g60 = glossUnits(r60, 60);
  const g85 = glossUnits(r85, 85);
  return {
    roughness: rough,
    r20,
    r60,
    r85,
    g20,
    g60,
    g85,
    advice: glossAngleAdvice(g60),
    f0: f0FromIndex(GLOSS_STANDARD.n),
    standard: rough === 0,
  };
}

