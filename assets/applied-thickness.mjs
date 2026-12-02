/* Numbers for the applied Thickness page. One source for what the table says and what the
   picture does. The tint is the lesson's worked example, not a catalogue glass. */
import { beerLambertTransmittance, absorptionCoefficient, EXAMPLE_TINTED_GLASS } from './optics-core.mjs';

/** Slider range and start, in millimetres of glass. The second piece is always twice as thick. */
export const THICK_MIN_MM = 1;
export const THICK_MAX_MM = 40;
export const THICK_DEFAULT_MM = 5;

/** The intro grows both pieces from almost nothing: a short hold, then a glide. Seconds. */
export const THICK_INTRO_START_MM = 0.4;
export const THICK_INTRO_HOLD = 0.3;
export const THICK_INTRO_GROW = 1.5;

export const THICK_BANDS = EXAMPLE_TINTED_GLASS.bands;

/**
 * Real glass this thin has no edge you could see, so the pieces are drawn deeper than the number on
 * the slider, and the page says so. The drawn depth of the d piece grows with d but flattens out, so
 * the deep piece never gets wider than a third of its face. About four times the real depth at 5 mm,
 * about one and a half times at 40 mm. The light through the face still uses the real path. The 2d
 * piece is always drawn exactly twice as deep as the d piece.
 */
export const DEPTH_MAX = 0.062;
export const DEPTH_KNEE_MM = 12.9;
export function drawnDepth(mm) {
  return DEPTH_MAX * (1 - Math.exp(-clampThickness(mm) / DEPTH_KNEE_MM));
}
/** An edge catches light that has run sideways through the glass: a longer path than the face's. */
export const EDGE_PATHS = 2;

export function clampThickness(mm) {
  return Math.min(THICK_MAX_MM, Math.max(THICK_MIN_MM, Number.isFinite(mm) ? mm : THICK_DEFAULT_MM));
}

/** Share of light through a path of the glass, for one band. Millimetres in, 0 to 1 out. */
export function transmittanceMm(band, mm) {
  return beerLambertTransmittance(band.k, band.wavelengthNm, mm * 1e6);
}

/**
 * What the table shows for a thickness d: every band at d, at 2d, and d's value squared.
 * The last two columns are the same number. That is the exponential.
 */
export function thicknessReading(mm) {
  const d = clampThickness(mm);
  const rows = THICK_BANDS.map((band) => {
    const t1 = transmittanceMm(band, d);
    const t2 = transmittanceMm(band, 2 * d);
    return { nm: band.wavelengthNm, k: band.k, t1, t2, squared: t1 * t1, alpha: absorptionCoefficient(band.k, band.wavelengthNm) };
  });
  const green = rows.find((r) => r.nm === 550);
  return { mm: d, rows, green };
}

/** Linear red, green, blue shares for a path, from the three bands. */
export function tintAt(mm) {
  const byNm = Object.fromEntries(THICK_BANDS.map((b) => [b.wavelengthNm, b]));
  return [transmittanceMm(byNm[650], mm), transmittanceMm(byNm[550], mm), transmittanceMm(byNm[450], mm)];
}

/** The side edge of a piece: its face tint over EDGE_PATHS times the path, so darker and greener. */
export function edgeTint(tint) {
  return tint.map((t) => t ** EDGE_PATHS);
}

/**
 * What the picture does. The open duck gets no glass. The second duck sits behind d, the
 * third behind 2d. Each tint is the table's number for that path, in linear light, red then
 * green then blue. The thickness handed to the glass is the same path in metres.
 */
export function thicknessLook(mm) {
  const r = thicknessReading(mm);
  return {
    openTint: [1, 1, 1],
    thinTint: tintAt(r.mm),
    thickTint: tintAt(2 * r.mm),
    thinMetres: r.mm / 1000,
    thickMetres: (2 * r.mm) / 1000,
    thinGreen: r.green.t1,
    thickGreen: r.green.t2,
    thinDepth: drawnDepth(r.mm),
    thickDepth: 2 * drawnDepth(r.mm),
    thinEdge: edgeTint(tintAt(r.mm)),
    thickEdge: edgeTint(tintAt(2 * r.mm)),
  };
}

/** Intro thickness at a time. Holds near nothing, eases out to the resting value, then stays. */
export function thicknessIntro(seconds, rest = THICK_DEFAULT_MM) {
  const t = Math.max(0, seconds - THICK_INTRO_HOLD);
  const u = Math.min(1, t / THICK_INTRO_GROW);
  const ease = 1 - (1 - u) * (1 - u) * (1 - u);
  return THICK_INTRO_START_MM + (rest - THICK_INTRO_START_MM) * ease;
}

/** Points for the plot: share through the glass, one band, from 0 to maxMm. The plot runs to 2 x the slider's top so the second piece always has a place on it. */
export const THICK_PLOT_MM = THICK_MAX_MM * 2;
export function thicknessCurve(nm, steps = 40, maxMm = THICK_PLOT_MM) {
  const band = THICK_BANDS.find((b) => b.wavelengthNm === nm);
  return Array.from({ length: steps + 1 }, (_, i) => {
    const mm = (maxMm * i) / steps;
    return [mm, transmittanceMm(band, mm)];
  });
}

/**
 * The drawn pieces. Widths and heights in metres. On a phone the open-air duck stands behind and the
 * two pieces stand side by side in front, the camera looking down a little, so the pieces are taller
 * to keep each duck inside its own piece with room above it.
 */
export const SLAB = {
  desk: { w: 0.38, h: 0.34 },
  phone: { w: 0.36, h: 0.42 },
  z: 0.19, // the back face of a piece, just in front of its duck
  foot: 0.012, // how far the piece sits down into its stand
};

export const PHONE_LAYOUT = {
  elevDeg: 22,
  yaw: 0.4,
  refZ: 1.4, // the open-air duck stands this far behind the two pieces
  slabX: 0.212, // the pieces stand this far left and right of the middle
  headPx: 8, // clear room above each duck inside its piece
  gapPx: 16, // clear room between the open-air duck's feet and the top of the pieces
};
/** Visible height in metres of an orthographic view that must show a subject of this size. */
export function frameWorldH(aspect, subjectH, rowW, heightShare, widthShare) {
  return Math.max(subjectH / heightShare, rowW / (widthShare * aspect));
}
export const PHONE_FRAME = { subjectH: 1.0, rowW: 0.8, heightShare: 0.72, widthShare: 0.93 };

/**
 * On a phone, in screen pixels at the given size: the room above the duck inside each piece, and the gap
 * between the open-air duck's feet and the top of the pieces. The duck's height is measured from its model.
 */
export function phoneFit(mm, duckHeight, duckFront, vw = 390, vh = 844) {
  const L = PHONE_LAYOUT;
  const E = (L.elevDeg * Math.PI) / 180;
  const f = PHONE_FRAME;
  const px = vh / frameWorldH(vw / vh, f.subjectH, f.rowW, f.heightShare, f.widthShare);
  const top = SLAB.phone.h + SLAB.foot;
  const head = (depth) => ((top - duckHeight) * Math.cos(E) - (SLAB.z + depth) * Math.sin(E)) * px;
  const highest = top * Math.cos(E) - (SLAB.z - (SLAB.phone.w / 2) * Math.sin(L.yaw)) * Math.sin(E);
  const gap = ((L.refZ - duckFront) * Math.sin(E) - highest) * px;
  return { pxPerM: px, headThin: head(drawnDepth(mm)), headThick: head(2 * drawnDepth(mm)), gap, clearZ: SLAB.z - duckFront };
}
