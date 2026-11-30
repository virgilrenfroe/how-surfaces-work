/**
 * Shared optics for Lessons 01–14.
 * Pages and test/known-answers.mjs import these same functions.
 * Numbers are pinned from the sources named on each constant.
 * A worked example is labeled measured: false and is not a catalog value.
 */

const DEG = 180 / Math.PI;

/** Sellmeier form used by refractiveindex.info "formula 1": C terms are wavelengths, squared in the denominator. */
export function sellmeierFormula1(wavelengthUm, coefficients) {
  const L2 = wavelengthUm * wavelengthUm;
  let n2 = 1 + coefficients[0];
  for (let i = 1; i + 1 < coefficients.length; i += 2) {
    const pole = coefficients[i + 1] * coefficients[i + 1];
    n2 += (coefficients[i] * L2) / (L2 - pole);
  }
  return Math.sqrt(n2);
}

/** Sellmeier form used by refractiveindex.info "formula 2": C terms are already λ². */
export function sellmeierFormula2(wavelengthUm, coefficients) {
  const L2 = wavelengthUm * wavelengthUm;
  let n2 = 1 + coefficients[0];
  for (let i = 1; i + 1 < coefficients.length; i += 2) {
    n2 += (coefficients[i] * L2) / (L2 - coefficients[i + 1]);
  }
  return Math.sqrt(n2);
}

/** F. Peter, Z. Phys. 15, 358–368 (1923), as formula 1 on refractiveindex.info. Room temperature. */
export const PETER_DIAMOND = {
  coefficients: [0, 0.3306, 0.1750, 4.3356, 0.1060],
  wavelengthUm: 0.5876,
  wavelengthNm: 587.6,
  source:
    'F. Peter, Zeitschrift für Physik 15, 358–368 (1923), Sellmeier formula 1 as published on refractiveindex.info (CC0 database).',
};

/** M. Daimon and A. Masumura, Appl. Opt. 46, 3811–3820 (2007). HPLC distilled water, 20.0 °C. */
export const DAIMON_WATER_20C = {
  coefficients: [
    0,
    5.684027565e-1, 5.101829712e-3,
    1.726177391e-1, 1.821153936e-2,
    2.086189578e-2, 2.620722293e-2,
    1.130748688e-1, 1.069792721e1,
  ],
  wavelengthUm: 0.5893,
  wavelengthNm: 589.3,
  temperatureC: 20.0,
  source:
    'M. Daimon and A. Masumura, Applied Optics 46, 3811–3820 (2007), Sellmeier formula 2 at 20.0 °C as published on refractiveindex.info.',
};

/** SCHOTT N-BK7 catalog header, helium d line. */
export const NBK7 = {
  n: 1.5168,
  nExact: 1.51680,
  wavelengthNm: 587.6,
  source: 'SCHOTT N-BK7 optical glass data sheet, catalog refractive index n_d = 1.51680 at 587.6 nm.',
};

export function peterDiamondN(wavelengthUm = PETER_DIAMOND.wavelengthUm) {
  return sellmeierFormula1(wavelengthUm, PETER_DIAMOND.coefficients);
}

export function daimonWaterN(wavelengthUm = DAIMON_WATER_20C.wavelengthUm) {
  return sellmeierFormula2(wavelengthUm, DAIMON_WATER_20C.coefficients);
}

/** Normal-incidence dielectric reflectance in air. Fresnel reduction F0 = ((n−1)/(n+1))². */
export function f0FromIndex(n) {
  if (!(n > 0) || !Number.isFinite(n)) return NaN;
  const r = (n - 1) / (n + 1);
  return r * r;
}

/**
 * Schlick 1994: F(θ) ≈ F0 + (1−F0)(1−cos θ)⁵.
 * Exact at 0° and at 90°. θ is the angle from the surface normal.
 */
export function schlick(f0, cosTheta) {
  const c = Math.min(1, Math.max(0, cosTheta));
  const oneMinus = 1 - c;
  const p = oneMinus * oneMinus * oneMinus * oneMinus * oneMinus;
  return f0 + (1 - f0) * p;
}

/**
 * Unpolarized Fresnel reflectance for a dielectric interface.
 * Returns 1 when the ray is totally internally reflected.
 * cosThetaI is cosine of the angle in the incident medium.
 */
export function fresnelUnpolarized(nIncident, nTransmit, cosThetaI) {
  const cosI = Math.min(1, Math.max(-1, cosThetaI));
  const sinI2 = 1 - cosI * cosI;
  const ratio = nIncident / nTransmit;
  const sinT2 = ratio * ratio * sinI2;
  if (sinT2 >= 1) return 1;
  const cosT = Math.sqrt(Math.max(0, 1 - sinT2));
  const absCos = Math.abs(cosI);
  const rs = (nIncident * absCos - nTransmit * cosT) / (nIncident * absCos + nTransmit * cosT);
  const rp = (nTransmit * absCos - nIncident * cosT) / (nTransmit * absCos + nIncident * cosT);
  return 0.5 * (rs * rs + rp * rp);
}

/** Critical angle, in degrees, for a ray going from nFrom toward nTo. */
export function criticalAngleDeg(nFrom, nTo = 1) {
  const s = nTo / nFrom;
  if (s >= 1) return 90;
  return Math.asin(s) * DEG;
}

const rbarCache = new Map();

/**
 * Hemispherical average reflectance of an isotropically illuminated
 * dielectric surface, light arriving from air. Lekner & Dorf eq. (7),
 * which is Stern's average (Appl. Opt. 3, 111, 1964) for unpolarized light:
 * R̄(n) = ∫₀¹ R(sin²θ) d(sin²θ).
 */
export function averageReflectance(n, steps = 4000) {
  if (!(n > 1)) return NaN;
  const key = `${n.toFixed(8)}:${steps}`;
  const hit = rbarCache.get(key);
  if (hit !== undefined) return hit;
  let sum = 0;
  for (let i = 0; i < steps; i++) {
    const x = (i + 0.5) / steps;
    const cosI = Math.sqrt(1 - x);
    sum += fresnelUnpolarized(1, n, cosI);
  }
  const value = sum / steps;
  rbarCache.set(key, value);
  return value;
}

/** Ångström's estimate: fraction of Lambertian light outside the critical cone. p = 1 − 1/n². */
export function angstromTrappedFraction(nLiquid) {
  return 1 - 1 / (nLiquid * nLiquid);
}

/**
 * Lekner & Dorf eq. (9): p = 1 − n⁻² [1 − R̄(n)].
 * For water near 4/3 this is about 0.475, against Ångström's 0.437.
 */
export function leknerTrappedFraction(nLiquid) {
  return 1 - (1 / (nLiquid * nLiquid)) * (1 - averageReflectance(nLiquid));
}

/**
 * Single-pass absorption when wet, Lekner & Dorf interpolation (11).
 * a(0) raises absorption because liquid replaces air at the solid.
 * a(1) = a_dry when absorption is already strong.
 * Weights are (1 − a_dry) and a_dry.
 * nr is a model assumption for the solid (the paper uses 2 in Fig. 3).
 */
export function wetSinglePassAbsorption(dryAbsorption, nSolid, nLiquid) {
  const ad = dryAbsorption;
  const a0 = ad * (1 - averageReflectance(nSolid / nLiquid)) / (1 - averageReflectance(nSolid));
  const a1 = ad;
  return (1 - ad) * a0 + ad * a1;
}

/** Total absorption A after repeated trapping. Lekner & Dorf eq. (1). R_l is air–liquid reflectance. */
export function totalWetAbsorption(singlePass, trappedFraction, airLiquidReflectance) {
  return ((1 - airLiquidReflectance) * singlePass) / (1 - trappedFraction * (1 - singlePass));
}

/**
 * Lekner & Dorf wet albedo for a rough film.
 * Dry albedo is 1 − a_dry. Wet albedo is 1 − A.
 * Normal illumination: R_l = ((n−1)/(n+1))², as in their Fig. 2 caption.
 * This is the model, not a measured coupon.
 */
export function leknerWetAlbedo(dryAlbedo, nSolid, nLiquid) {
  const ad = 1 - dryAlbedo;
  const a = wetSinglePassAbsorption(ad, nSolid, nLiquid);
  const Rl = f0FromIndex(nLiquid);
  const p = leknerTrappedFraction(nLiquid);
  const A = totalWetAbsorption(a, p, Rl);
  return 1 - A;
}

/** Ratio a_wet / a_dry in the weak-absorption limit. Paper quotes 1.07, 1.08, 1.10. */
export function weakAbsorptionRatio(nSolid, nLiquid) {
  return (1 - averageReflectance(nSolid / nLiquid)) / (1 - averageReflectance(nSolid));
}

/**
 * Body albedo the picture uses.
 * Rough: blend from the dry value to the Lekner wet albedo.
 * Polished: the paper says a smooth face does not feed the trapped cone, so the body albedo stays dry.
 */
export function bodyAlbedo({ dryAlbedo, wetness, polished, nSolid, nLiquid }) {
  const w = Math.min(1, Math.max(0, wetness));
  if (polished) return dryAlbedo;
  const wet = leknerWetAlbedo(dryAlbedo, nSolid, nLiquid);
  return dryAlbedo + (wet - dryAlbedo) * w;
}

/**
 * Ångström's measured pairs as quoted by Lekner & Dorf, Appl. Opt. 27, 1278–1280 (1988),
 * from Ångström, Geogr. Ann. 7, 323 (1925), Table III.
 * Black-mold wet value is the average of 0.091, 0.081, and 0.081.
 * These are measurements. They are not the output of the model.
 */
export const ANGSTROM_PAIRS = [
  {
    id: 'sand',
    label: 'Sand',
    dry: 0.182,
    wet: 0.091,
    note: 'Ångström Table III, as quoted by Lekner and Dorf (1988): dry sand 0.182, wet sand 0.091.',
  },
  {
    id: 'mold',
    label: 'Black mold',
    dry: 0.141,
    wet: 0.084,
    note: 'Ångström Table III, as quoted by Lekner and Dorf (1988): dry black mold 0.141, wet 0.084, the average of 0.091, 0.081, and 0.081.',
  },
];

export function angstromPair(id) {
  return ANGSTROM_PAIRS.find((row) => row.id === id) || null;
}

/**
 * FHWA, “III. Sign Materials,” Table 1, sourced there as ASTM D4956-09.
 * Minimum initial coefficient of retroreflection for new rigid-sign sheeting
 * at 0.2° observation and −4° entrance, in cd/lx/m².
 * Fluorescent yellow is omitted where that table prints N/A.
 */
export const FHWA_TABLE1 = {
  observationDeg: 0.2,
  entranceDeg: -4,
  unit: 'cd/lx/m²',
  source: 'FHWA, “III. Sign Materials,” Table 1, cited there as ASTM D4956-09. Geometry: 0.2° observation, −4° entrance.',
  rows: {
    I: { white: 70, yellow: 50, green: 9, red: 14 },
    II: { white: 140, yellow: 100, green: 30, red: 30 },
    III: { white: 250, yellow: 170, green: 45, red: 45 },
    IV: { white: 360, yellow: 270, green: 50, red: 65 },
    VIII: { white: 700, yellow: 525, green: 70, red: 105 },
    IX: { white: 380, yellow: 285, green: 38, red: 76 },
    XI: { white: 580, yellow: 435, green: 58, red: 87 },
  },
};

/**
 * ASTM D4956-19 Tables 1 and 4. Minimum R_A in cd/lx/m² (the standard also prints cd/fc/ft²; the values match).
 * The 0.2° / −4° white, yellow, green, and red cells agree with FHWA Table 1.
 * Type XI is not given extra angles here; only the FHWA 0.2° / −4° row is pinned for Type XI.
 */
export const ASTM_D4956_19_ANGLES = {
  source: 'ASTM D4956-19, Table 1 (Type I) and Table 4 (Type III). Minimum coefficient of retroreflection.',
  I: {
    '0.2|-4': { white: 70, yellow: 50, green: 9, red: 14 },
    '0.2|30': { white: 30, yellow: 22, green: 3.5, red: 6 },
    '0.5|-4': { white: 30, yellow: 25, green: 4.5, red: 7.5 },
    '0.5|30': { white: 15, yellow: 13, green: 2.2, red: 3 },
  },
  III: {
    '0.2|-4': { white: 250, yellow: 170, green: 45, red: 45 },
    '0.2|30': { white: 150, yellow: 100, green: 25, red: 25 },
    '0.5|-4': { white: 95, yellow: 62, green: 15, red: 15 },
    '0.5|30': { white: 65, yellow: 45, green: 10, red: 10 },
  },
};

function geometryKey(observationDeg, entranceDeg) {
  const obs = Number(observationDeg);
  const ent = Number(entranceDeg);
  const obsLabel = obs === 0.2 || obs === 0.5 ? String(obs) : null;
  const entLabel = ent === -4 ? '-4' : ent === 30 ? '30' : null;
  if (!obsLabel || !entLabel) return null;
  return `${obsLabel}|${entLabel}`;
}

/**
 * Minimum specified R_A. Returns null when this page has no pinned cell
 * for that type, color, and geometry. Never invents a value.
 */
export function minimumRetroreflection(type, color, observationDeg = 0.2, entranceDeg = -4) {
  const key = geometryKey(observationDeg, entranceDeg);
  if (!key) return null;
  const angled = ASTM_D4956_19_ANGLES[type];
  if (angled && angled[key] && Object.prototype.hasOwnProperty.call(angled[key], color)) {
    return angled[key][color];
  }
  if (key === '0.2|-4') {
    const row = FHWA_TABLE1.rows[type];
    if (row && Object.prototype.hasOwnProperty.call(row, color)) return row[color];
  }
  return null;
}

export function sheetingRatio(numerator, denominator) {
  return numerator / denominator;
}

/**
 * FHWA Table 2, modified from MUTCD 2009.
 * White-on-red regulatory legend: maintained floors 35 (white) and 7 (red),
 * and a white-to-red contrast of at least 3:1.
 */
export const MUTCD_WHITE_ON_RED = {
  whiteMin: 35,
  redMin: 7,
  contrastMin: 3,
  blackOnWhiteMin: 50,
  source: 'FHWA Table 2, modified from the MUTCD, 2009. White-on-red maintained floors and the 3:1 contrast rule.',
};

export function whiteOnRedContrast(white, red) {
  if (!(red > 0)) return NaN;
  return white / red;
}

export function whiteOnRedPasses(white, red) {
  return white >= MUTCD_WHITE_ON_RED.whiteMin
    && red >= MUTCD_WHITE_ON_RED.redMin
    && whiteOnRedContrast(white, red) >= MUTCD_WHITE_ON_RED.contrastMin;
}

/**
 * Ordinary mirror. The eye sits beside the lamp, so it is off the bounce ray
 * whenever the lamp is not head-on. miss = |2 × entrance + observation|, in degrees.
 * Returns a fraction from 0 to 1. This is the picture's mirror lobe, not a sheeting measurement.
 */
export function mirrorReturn(entranceDeg, observationDeg) {
  const miss = Math.abs(2 * entranceDeg + observationDeg);
  const sigma = 2;
  return Math.exp(-(miss * miss) / (2 * sigma * sigma));
}

/**
 * Sign return used by the picture, scaled by a pinned minimum R_A.
 * 1 would be Type XI white at its pinned minimum (580). The angular choice
 * is already inside that minimum; this does not invent values between table cells.
 */
export function signReturn(minimumRa) {
  if (!(minimumRa > 0)) return 0;
  return minimumRa / FHWA_TABLE1.rows.XI.white;
}

/** True when the sign is clearly returning light and the mirror is not, at a retroreflectometer pose. */
export function retroreflectorBeatsMirror(entranceDeg, observationDeg, minimumRa) {
  const mirror = mirrorReturn(entranceDeg, observationDeg);
  const sign = signReturn(minimumRa);
  return mirror < 0.05 && sign > 0.2;
}

export * from './optics-17.mjs';
