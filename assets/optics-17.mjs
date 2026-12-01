/**
 * Formulas for Lessons 06–14.
 * Re-exported from assets/optics-core.mjs. The lesson pages and tests/known-answers.mjs
 * import these functions from that module, so a wrong formula fails the same check.
 *
 * Measured rows are copied from the cited tables. EXAMPLE_TINTED_GLASS is not measured.
 */

import { fresnelUnpolarized, f0FromIndex } from './optics-core.mjs';

const DEG = Math.PI / 180;

/**
 * GGX / Trowbridge–Reitz normal distribution.
 * D(m) = α² / [π ((n·m)² (α² − 1) + 1)²] when n·m > 0, else 0.
 * Walter, Marschner, Li, and Torrance, “Microfacet Models for Refraction through Rough Surfaces,”
 * Eurographics Symposium on Rendering (2007). Same family as Trowbridge and Reitz,
 * J. Opt. Soc. Am. 65, 531–536 (1975).
 * At n·m = 1 this is 1 / (π α²).
 */
export function ggxD(nDotM, alpha) {
  if (!(alpha > 0) || !Number.isFinite(alpha) || !Number.isFinite(nDotM)) return NaN;
  if (!(nDotM > 0)) return 0;
  const a2 = alpha * alpha;
  const denom = nDotM * nDotM * (a2 - 1) + 1;
  return a2 / (Math.PI * denom * denom);
}

/** D at the surface normal. */
export function ggxDNormal(alpha) {
  return ggxD(1, alpha);
}

/**
 * Art-to-α remap α = roughness².
 * Burley, “Physically-Based Shading at Disney,” SIGGRAPH 2012 course notes.
 */
export function alphaFromRoughness(roughness) {
  if (!Number.isFinite(roughness)) return NaN;
  const r = Math.min(1, Math.max(0, roughness));
  return r * r;
}

/**
 * Incident irradiance factor, Lambert’s cosine law.
 * E/E₀ = cos θᵢ for 0° ≤ θᵢ < 90°, and 0 at and beyond the horizon.
 */
export function irradianceFactor(thetaDeg) {
  if (!Number.isFinite(thetaDeg) || thetaDeg < 0) return NaN;
  if (thetaDeg >= 90) return 0;
  return Math.cos(thetaDeg * DEG);
}

/**
 * Lambertian BRDF fᵣ = ρ / π. ρ outside [0, 1] is rejected.
 */
export function lambertianBrdf(rho) {
  if (!Number.isFinite(rho) || rho < 0 || rho > 1) return NaN;
  return rho / Math.PI;
}

/** Exitant radiance L = ρ E / π. Independent of view angle. */
export function lambertianRadiance(rho, irradiance) {
  const fr = lambertianBrdf(rho);
  if (!Number.isFinite(fr) || !Number.isFinite(irradiance)) return NaN;
  return fr * irradiance;
}

/**
 * Hemispherical integral ∫ (ρ/π) cos θ dω. Equals ρ for a physical albedo.
 * Returns NaN when ρ is outside [0, 1].
 */
export function hemisphericalReflectanceLambert(rho, steps = 720) {
  if (!Number.isFinite(rho) || rho < 0 || rho > 1) return NaN;
  const fr = rho / Math.PI;
  const dTheta = (Math.PI / 2) / steps;
  let sum = 0;
  for (let i = 0; i < steps; i += 1) {
    const theta = (i + 0.5) * dTheta;
    sum += fr * Math.cos(theta) * Math.sin(theta) * dTheta * 2 * Math.PI;
  }
  return sum;
}

/** Unpolarized Fresnel split. A non-absorbing interface has R + T = 1. */
export function interfaceSplit(nIncident, nTransmit, cosTheta) {
  const R = fresnelUnpolarized(nIncident, nTransmit, cosTheta);
  return { R, T: 1 - R };
}

/** Opaque conductor at normal incidence: T = 0, A = 1 − F0. */
export function conductorSplit(f0) {
  if (!Number.isFinite(f0)) return { R: NaN, T: NaN, A: NaN };
  return { R: f0, T: 0, A: 1 - f0 };
}

/**
 * White furnace of radiance L_f.
 * A uniform incoming field puts irradiance E = π L_f on a flat surface,
 * so a Lambertian surface returns L = ρ L_f.
 * conserve true: diffuse is scaled by (1 − specular), so the sum stays ≤ L_f when ρ ≤ 1.
 * conserve false: specular is added on top of a full diffuse lobe. That path can exceed L_f.
 */
export function whiteFurnaceOutgoing({ rho, specular = 0, furnace = 1, conserve = true }) {
  if (!Number.isFinite(rho) || rho < 0 || rho > 1) return NaN;
  if (!Number.isFinite(specular) || specular < 0 || specular > 1) return NaN;
  if (!Number.isFinite(furnace)) return NaN;
  const diffuse = conserve ? rho * (1 - specular) : rho;
  return (diffuse + specular) * furnace;
}

/** True when the non-conserving path sends out more than the furnace. */
export function whiteFurnaceIllegal(rho, specular, furnace = 1) {
  const outgoing = whiteFurnaceOutgoing({ rho, specular, furnace, conserve: false });
  return Number.isFinite(outgoing) && outgoing > furnace * (1 + 1e-9);
}

/**
 * Normal-incidence reflectance from a complex index in air.
 * F0 = ((n − 1)² + k²) / ((n + 1)² + k²).
 */
export function f0FromComplexIndex(n, k) {
  if (!Number.isFinite(n) || !Number.isFinite(k)) return NaN;
  const num = (n - 1) * (n - 1) + k * k;
  const den = (n + 1) * (n + 1) + k * k;
  return num / den;
}

/**
 * A conductor uses the complex-index formula.
 * A dielectric control, even with the same base color, uses F0 = ((n−1)/(n+1))².
 */
export function mirrorStrength({ conductor, n, k, dielectricN = 1.5 }) {
  if (conductor) return f0FromComplexIndex(n, k);
  return f0FromIndex(dielectricN);
}

/**
 * Visible-range rows from refractiveindex.info (CC0).
 * Gold, silver, copper: P. B. Johnson and R. W. Christy, Phys. Rev. B 6, 4370–4379 (1972).
 * Aluminum: A. D. Rakić, Applied Optics 34, 4755–4767 (1995).
 * Wavelengths are micrometers, as tabulated. Aluminum 0.56357 µm is the row
 * often quoted to four decimals as 0.5636 µm.
 */
export const METAL_NK = {
  gold: {
    id: 'gold',
    label: 'Gold',
    source: 'P. B. Johnson and R. W. Christy, “Optical constants of the noble metals,” Phys. Rev. B 6, 4370–4379 (1972), as tabulated on refractiveindex.info.',
    rows: [
      [0.3542, 1.5, 1.866],
      [0.3679, 1.48, 1.895],
      [0.3815, 1.46, 1.933],
      [0.3974, 1.47, 1.952],
      [0.4133, 1.46, 1.958],
      [0.4305, 1.45, 1.948],
      [0.4509, 1.38, 1.914],
      [0.4714, 1.31, 1.849],
      [0.4959, 1.04, 1.833],
      [0.5209, 0.62, 2.081],
      [0.5486, 0.43, 2.455],
      [0.5821, 0.29, 2.863],
      [0.6168, 0.21, 3.272],
      [0.6595, 0.14, 3.697],
      [0.7045, 0.13, 4.103],
    ],
  },
  silver: {
    id: 'silver',
    label: 'Silver',
    source: 'P. B. Johnson and R. W. Christy, “Optical constants of the noble metals,” Phys. Rev. B 6, 4370–4379 (1972), as tabulated on refractiveindex.info.',
    rows: [
      [0.3542, 0.1, 1.419],
      [0.3679, 0.07, 1.657],
      [0.3815, 0.05, 1.864],
      [0.3974, 0.05, 2.07],
      [0.4133, 0.05, 2.275],
      [0.4305, 0.04, 2.462],
      [0.4509, 0.04, 2.657],
      [0.4714, 0.05, 2.869],
      [0.4959, 0.05, 3.093],
      [0.5209, 0.05, 3.324],
      [0.5486, 0.06, 3.586],
      [0.5821, 0.05, 3.858],
      [0.6168, 0.06, 4.152],
      [0.6595, 0.05, 4.483],
      [0.7045, 0.04, 4.838],
    ],
  },
  copper: {
    id: 'copper',
    label: 'Copper',
    source: 'P. B. Johnson and R. W. Christy, “Optical constants of the noble metals,” Phys. Rev. B 6, 4370–4379 (1972), as tabulated on refractiveindex.info.',
    rows: [
      [0.3542, 1.37, 1.916],
      [0.3679, 1.36, 1.975],
      [0.3815, 1.33, 2.045],
      [0.3974, 1.32, 2.116],
      [0.4133, 1.28, 2.207],
      [0.4305, 1.25, 2.305],
      [0.4509, 1.24, 2.397],
      [0.4714, 1.25, 2.483],
      [0.4959, 1.22, 2.564],
      [0.5209, 1.18, 2.608],
      [0.5486, 1.02, 2.577],
      [0.5821, 0.7, 2.704],
      [0.6168, 0.3, 3.205],
      [0.6595, 0.22, 3.747],
      [0.7045, 0.21, 4.205],
    ],
  },
  aluminum: {
    id: 'aluminum',
    label: 'Aluminum',
    source: 'A. D. Rakić, “Algorithm for the determination of intrinsic optical constants of metal films: application to aluminum,” Applied Optics 34, 4755–4767 (1995), as tabulated on refractiveindex.info.',
    rows: [
      [0.36466, 0.39877, 4.3957],
      [0.41328, 0.52135, 5.0008],
      [0.4428, 0.6079, 5.3676],
      [0.47687, 0.7278, 5.7781],
      [0.5166, 0.8734, 6.2418],
      [0.56357, 1.0728, 6.7839],
      [0.61993, 1.366, 7.4052],
      [0.65225, 1.5724, 7.7354],
      [0.68881, 1.8301, 8.0601],
      [0.72932, 2.1606, 8.3565],
    ],
  },
};

export function metalRows(id) {
  const table = METAL_NK[id];
  if (!table) return [];
  return table.rows.map(([wavelengthUm, n, k]) => ({
    wavelengthUm,
    wavelengthNm: wavelengthUm * 1000,
    n,
    k,
    f0: f0FromComplexIndex(n, k),
  }));
}

/** Exact tabulated row, or the nearest row when the caller passes a rounded wavelength. */
export function metalAt(id, wavelengthUm) {
  const rows = metalRows(id);
  if (!rows.length || !Number.isFinite(wavelengthUm)) return null;
  let best = rows[0];
  let bestD = Math.abs(rows[0].wavelengthUm - wavelengthUm);
  for (const row of rows) {
    const d = Math.abs(row.wavelengthUm - wavelengthUm);
    if (d < bestD) {
      best = row;
      bestD = d;
    }
  }
  return best;
}

/**
 * Sphere color from pinned F0 at the rows nearest 450.9 nm, 548.6 nm, and 616.8 nm.
 * Those three wavelengths are exact rows for gold, silver, and copper.
 * Aluminum uses the nearest tabulated rows. This is not a new measurement.
 */
export function metalReflectanceRGB(id) {
  return {
    r: metalAt(id, 0.6168).f0,
    g: metalAt(id, 0.5486).f0,
    b: metalAt(id, 0.4509).f0,
  };
}

/**
 * Outgoing radiance split: emitted plus reflected.
 * Nicodemus; Pharr, Jakob, and Humphreys, Physically Based Rendering.
 */
export function outgoingRadiance(emitted, reflected) {
  if (!Number.isFinite(emitted) || !Number.isFinite(reflected)) return NaN;
  return emitted + reflected;
}

/** Lights off: the reflected term is 0, so only emission remains. */
export function lightsOffRadiance(emitted) {
  return outgoingRadiance(emitted, 0);
}

/** A surface labeled “only shine” must not carry its own emission. */
export function shineOnlyCheat(emitted, labeledShineOnly) {
  return Boolean(labeledShineOnly) && emitted > 1e-8;
}

/**
 * Linear absorption coefficient α = 4π k / λ.
 * Internal transmittance T = exp(−α d) = exp(−4π k d / λ).
 * wavelength and thickness must use the same length unit.
 */
export function absorptionCoefficient(k, wavelength) {
  if (!(k >= 0) || !(wavelength > 0)) return NaN;
  return (4 * Math.PI * k) / wavelength;
}

export function beerLambertTransmittance(k, wavelength, thickness) {
  if (!Number.isFinite(thickness) || thickness < 0) return NaN;
  const alpha = absorptionCoefficient(k, wavelength);
  if (!Number.isFinite(alpha)) return NaN;
  if (thickness === 0) return 1;
  return Math.exp(-alpha * thickness);
}

/**
 * Worked numeric example for a green-tinted clear glass.
 * These k values are not a measured product. A public colored-glass k
 * was not pinned from a catalog table for this page.
 * N-BK7 below is a real tabulated extinction for clear optical glass.
 */
export const EXAMPLE_TINTED_GLASS = {
  measured: false,
  label: 'Worked numeric example. Not a measured glass.',
  bands: [
    { name: 'blue', wavelengthNm: 450, k: 6.0e-6 },
    { name: 'green', wavelengthNm: 550, k: 1.2e-6 },
    { name: 'red', wavelengthNm: 650, k: 7.0e-6 },
  ],
};

/** SCHOTT N-BK7 tabulated k on refractiveindex.info, at 0.546 µm. Clear glass, not a color filter. */
export const NBK7_EXTINCTION = {
  measured: true,
  k: 6.9658e-9,
  wavelengthUm: 0.546,
  wavelengthNm: 546,
  source: 'SCHOTT N-BK7 tabulated extinction coefficient on refractiveindex.info: k = 6.9658×10⁻⁹ at 0.546 µm.',
};

/**
 * ASTM D523 theoretical standard: polished black glass, n = 1.567 at 589.3 nm, defined as 100 gloss units
 * at 20°, 60°, and 85°. The same definition is in NIST Special Publication 250-70, Specular Gloss.
 * Unpolarized reflectances that equal 100 gloss units are the NPL values
 * (Measurement Good Practice Guide No. 94, and the same table in earlier NPL gloss notes):
 * 4.908% at 20°, 10.006% at 60°, 61.915% at 85°.
 */
export const GLOSS_STANDARD = {
  n: 1.567,
  wavelengthNm: 589.3,
  reflectance: { 20: 0.04908, 60: 0.10006, 85: 0.61915 },
  highGlossAbove: 70,
  lowGlossBelow: 10,
  source: 'ASTM D523 defines n = 1.567 black glass as 100 gloss units at 20°, 60°, and 85°. NPL Good Practice Guide No. 94 lists the matching unpolarized reflectances as 4.908%, 10.006%, and 61.915%. NIST SP 250-70 restates the same theoretical standard.',
};

/** Gloss units from a specular reflectance at one of the three standard angles. */
export function glossUnits(reflectance, angleDeg) {
  const standard = GLOSS_STANDARD.reflectance[angleDeg];
  if (!Number.isFinite(reflectance) || !Number.isFinite(standard)) return NaN;
  return (100 * reflectance) / standard;
}

/**
 * ASTM D523 angle rule, as restated by NPL: stay at 60° for most readings;
 * move to 20° when the 60° reading is higher than 70; move to 85° when it is lower than 10.
 */
export function glossAngleAdvice(gloss60) {
  if (!Number.isFinite(gloss60)) return null;
  if (gloss60 > GLOSS_STANDARD.highGlossAbove) return 20;
  if (gloss60 < GLOSS_STANDARD.lowGlossBelow) return 85;
  return 60;
}

/**
 * Classroom picture of the fraction of a specular lobe a narrow meter still catches.
 * Roughness 0 returns 1, so a smooth surface keeps its Fresnel reflectance.
 * This is not an ASTM equation and not a measured coupon.
 */
export function pictureSpecularCatch(angleDeg, roughness) {
  if (!Number.isFinite(angleDeg) || !Number.isFinite(roughness)) return NaN;
  const aperture = angleDeg >= 80 ? 3.2 : angleDeg >= 50 ? 1.6 : 1;
  const r = Math.min(1, Math.max(0, roughness));
  return Math.exp((-(r * r) * 14) / aperture);
}

/** Picture reflectance = Fresnel(n, angle) × pictureSpecularCatch. Roughness 0 is pure Fresnel. */
export function pictureGlossReflectance(angleDeg, roughness, n = GLOSS_STANDARD.n) {
  const cos = Math.cos(angleDeg * DEG);
  const fresnel = fresnelUnpolarized(1, n, cos);
  const caught = pictureSpecularCatch(angleDeg, roughness);
  if (!Number.isFinite(fresnel) || !Number.isFinite(caught)) return NaN;
  return fresnel * caught;
}

/**
 * ISO 4287 arithmetical mean deviation, after the mean line is removed.
 * Ra = (1/N) Σ |Zᵢ|.
 */
export function subtractMeanLine(heights) {
  if (!heights?.length) return [];
  const mean = heights.reduce((sum, value) => sum + value, 0) / heights.length;
  return heights.map((value) => value - mean);
}

export function arithmeticalMeanDeviation(heights) {
  const z = subtractMeanLine(heights);
  if (!z.length) return NaN;
  return z.reduce((sum, value) => sum + Math.abs(value), 0) / z.length;
}

/** Root-mean-square height of the same mean-line profile. This is Rq, not Ra. */
export function rootMeanSquareDeviation(heights) {
  const z = subtractMeanLine(heights);
  if (!z.length) return NaN;
  return Math.sqrt(z.reduce((sum, value) => sum + value * value, 0) / z.length);
}

/**
 * Bennett and Porteus, J. Opt. Soc. Am. 51, 123–129 (1961).
 * For an optically smooth surface at normal incidence,
 * R_specular / R_total ≈ exp[−(4π σ / λ)²].
 * σ is the RMS height, not Ra. σ and λ must share a unit; the ratio is what enters.
 */
export function bennettPorteusExponent(sigmaOverLambda) {
  if (!Number.isFinite(sigmaOverLambda) || sigmaOverLambda < 0) return NaN;
  const x = 4 * Math.PI * sigmaOverLambda;
  return x * x;
}

export function bennettPorteusSpecularFraction(sigmaOverLambda) {
  const exponent = bennettPorteusExponent(sigmaOverLambda);
  if (!Number.isFinite(exponent)) return NaN;
  return Math.exp(-exponent);
}

export function bennettPorteusTIS(sigmaOverLambda) {
  const fraction = bennettPorteusSpecularFraction(sigmaOverLambda);
  if (!Number.isFinite(fraction)) return NaN;
  return 1 - fraction;
}

/** Small-roughness form TIS ≈ (4π σ / λ)². */
export function bennettPorteusSmallTIS(sigmaOverLambda) {
  return bennettPorteusExponent(sigmaOverLambda);
}

/**
 * Engineering albedo guidance quoted by Sandia’s PV Performance Modeling Collaborative
 * from PVsyst. Ranges stay ranges. These are not measurements of one coupon.
 * Wet asphalt is on the same page and is stored so it is not invented later.
 * It is not evidence that a wet surface looks brighter up close.
 */
export const ALBEDO_GUIDANCE = {
  source: 'Sandia National Laboratories, PV Performance Modeling Collaborative, “Albedo,” quoting PVsyst guidance. Engineering estimates, not a measurement of one coupon.',
  freshSnow: 0.82,
  wetSnow: [0.55, 0.75],
  dryAsphalt: [0.09, 0.15],
  concrete: [0.25, 0.35],
  grass: [0.15, 0.25],
  freshGrass: 0.26,
  wetAsphalt: 0.18,
  urban: [0.14, 0.22],
};

/**
 * Reviews of Geophysics 20, 67–89 (1982), “Optical properties of snow.”
 * The paper reports high all-wave albedos of 75–90% in late winter and early spring,
 * then a drop toward about 60% as snowmelt begins.
 */
export const WARREN_LATE_WINTER_ALBEDO = {
  min: 0.75,
  max: 0.9,
  source: 'S. G. Warren, “Optical properties of snow,” Reviews of Geophysics 20, 67–89 (1982). High all-wave albedos of 75–90% in late winter and early spring.',
};

export function albedoInside(value, range) {
  return value >= range[0] && value <= range[1];
}

/**
 * MPI gloss and sheen levels.
 * Maintenance Repainting Manual, Interior Guide Specification, revision August 2024, section 2.5.
 * A missing end is not filled in. "10 maximum" stores only the maximum.
 * "35 minimum" stores only the minimum. "> 85" stores above: 85.
 * An empty 85° cell stays null.
 */
export const MPI_GLOSS_LEVELS = {
  source: 'Master Painters Institute, Maintenance Repainting Manual, Interior Guide Specification, revision August 2024, section 2.5 Gloss/Sheen. Units are gloss units at the stated angle.',
  levels: [
    { id: 'flat', mpi: 'G1', label: 'Flat', g60: { min: 0, max: 5 }, g85: { max: 10 } },
    { id: 'velvet', mpi: 'G2', label: 'Velvet', g60: { max: 10 }, g85: { min: 10, max: 35 } },
    { id: 'eggshell', mpi: 'G3', label: 'Eggshell', g60: { min: 10, max: 25 }, g85: { min: 10, max: 35 } },
    { id: 'satin', mpi: 'G4', label: 'Satin', g60: { min: 20, max: 35 }, g85: { min: 35 } },
    { id: 'semi', mpi: 'G5', label: 'Semi-gloss', g60: { min: 35, max: 70 }, g85: null },
    { id: 'gloss', mpi: 'G6', label: 'Gloss', g60: { min: 70, max: 85 }, g85: null },
    { id: 'high', mpi: 'G7', label: 'High gloss', g60: { above: 85 }, g85: null },
  ],
};

export function mpiLevel(id) {
  return MPI_GLOSS_LEVELS.levels.find((level) => level.id === id) || null;
}

/** The lesson's 20° / 60° / 85° rule at both ends of a closed 60° band. */
export function meterAngleForRange(min60, max60) {
  const atMin = glossAngleAdvice(min60);
  const atMax = glossAngleAdvice(max60);
  if (atMin == null || atMax == null) return { angle: null, split: true, atMin, atMax };
  if (atMin === atMax) return { angle: atMin, split: false, atMin, atMax };
  return { angle: null, split: true, atMin, atMax };
}

/**
 * Which meter geometry the published band asks for.
 * A max-only 60° cell has no published floor. The check uses 0 as the
 * bottom of the gloss-unit scale, not as an MPI endpoint.
 * A cell published as "above N" is tested just above N.
 */
export function meterAngleForLevel(level) {
  if (!level?.g60) return { angle: null, split: true, atMin: null, atMax: null };
  const band = level.g60;
  if (band.above != null) {
    const angle = glossAngleAdvice(band.above + 0.01);
    return { angle, split: false, atMin: angle, atMax: angle };
  }
  if (band.min == null && band.max != null) return meterAngleForRange(0, band.max);
  return meterAngleForRange(band.min, band.max);
}

/**
 * Lesson 02: fiber sheen.
 * The renderer draws velvet sheen with the “Charlie” sheen distribution and the
 * Neubelt visibility term (Estevez and Kulla, “Production Friendly Microfacet Sheen BRDF,”
 * SIGGRAPH 2017; Neubelt and Pettineo, SIGGRAPH 2013 course notes). These mirror the
 * shader in three.js r170 (lights_physical_pars_fragment): sheen roughness is clamped to
 * [0.07, 1], α = roughness², and sin²θh is floored at 2⁻⁷.
 *
 * D(θh) = (2 + 1/α) · sin^(1/α) θh / (2π). It weights fibers whose half vector lies
 * along the cloth, so it is zero head-on and largest at a grazing half vector.
 * Over the hemisphere, ∫ D cosθh dω = 1 for every α.
 */
export const SHEEN_SIN2_FLOOR = 0.0078125;
export function sheenRoughnessClamp(roughness) {
  if (!Number.isFinite(roughness)) return NaN;
  return Math.min(1, Math.max(0.07, roughness));
}
export function charlieD(roughness, cosH, { floor = true } = {}) {
  const r = sheenRoughnessClamp(roughness);
  if (!Number.isFinite(r) || !Number.isFinite(cosH)) return NaN;
  const alpha = r * r;
  const inv = 1 / alpha;
  const sin2 = Math.max(1 - cosH * cosH, floor ? SHEEN_SIN2_FLOOR : 0);
  return (2 + inv) * Math.pow(sin2, inv * 0.5) / (2 * Math.PI);
}
/** V = 1 / (4 (n·l + n·v − n·l n·v)), clamped to [0, 1]. */
export function neubeltV(cosV, cosL) {
  if (!Number.isFinite(cosV) || !Number.isFinite(cosL)) return NaN;
  const den = 4 * (cosL + cosV - cosL * cosV);
  if (!(den > 0)) return 1;
  return Math.min(1, Math.max(0, 1 / den));
}
/** Sheen light sent to the eye per unit lamp: sheen · D · V · n·l. Zero when the lamp or the eye is behind the cloth. */
export function sheenLobe(sheen, roughness, cosH, cosV, cosL) {
  if (!(cosL > 0) || !(cosV > 0)) return 0;
  return sheen * charlieD(roughness, cosH) * neubeltV(cosV, cosL) * cosL;
}
