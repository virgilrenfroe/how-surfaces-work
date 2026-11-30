/**
 * Known-answer checks for Lessons 14, 15, and 16.
 * Imports the same functions the pages use. Exits 1 on any miss.
 */
import {
  f0FromIndex,
  schlick,
  fresnelUnpolarized,
  criticalAngleDeg,
  peterDiamondN,
  daimonWaterN,
  PETER_DIAMOND,
  NBK7,
  angstromTrappedFraction,
  leknerTrappedFraction,
  weakAbsorptionRatio,
  leknerWetAlbedo,
  bodyAlbedo,
  ANGSTROM_PAIRS,
  angstromPair,
  minimumRetroreflection,
  sheetingRatio,
  FHWA_TABLE1,
  MUTCD_WHITE_ON_RED,
  whiteOnRedPasses,
  whiteOnRedContrast,
  mirrorReturn,
  signReturn,
  retroreflectorBeatsMirror,
} from '../lib/optics.mjs';

const failures = [];

function check(id, ok, detail) {
  if (ok) {
    console.log(`PASS  ${id}`);
  } else {
    failures.push({ id, detail });
    console.error(`FAIL  ${id} — ${detail}`);
  }
}

function near(actual, expected, tol) {
  return Number.isFinite(actual) && Math.abs(actual - expected) <= tol;
}

// —— Lesson 14: index to F0 ——
check('f0 n=1.5', near(f0FromIndex(1.5), 0.04, 0.001), `got ${f0FromIndex(1.5)}`);
check('f0 n=1.5 exact', near(f0FromIndex(1.5), 0.04, 1e-12), `got ${f0FromIndex(1.5)}`);

const nWater = daimonWaterN();
check(
  'water n from Daimon 20°C at 589.3 nm',
  near(nWater, 1.33335, 0.00002),
  `got ${nWater}`,
);
check(
  'f0 water',
  near(f0FromIndex(nWater), 0.02041, 0.00005) && near(f0FromIndex(1.33335), 0.02041, 0.00005),
  `n=${nWater} F0=${f0FromIndex(nWater)} pinned=${f0FromIndex(1.33335)}`,
);

check(
  'f0 N-BK7',
  near(f0FromIndex(NBK7.nExact), 0.04216, 0.00005),
  `got ${f0FromIndex(NBK7.nExact)}`,
);

const nDiamond = peterDiamondN(PETER_DIAMOND.wavelengthUm);
const f0Diamond = f0FromIndex(nDiamond);
check(
  'Peter diamond n at 587.6 nm',
  near(nDiamond, 2.41748, 0.00002),
  `got ${nDiamond}`,
);
check(
  'f0 from pinned diamond n',
  near(f0Diamond, f0FromIndex(2.41748), 0.0005) && near(f0Diamond, 0.17204, 0.0005),
  `n=${nDiamond} F0=${f0Diamond}`,
);
check(
  'f0 teaching n=2.42',
  near(f0FromIndex(2.42), 0.1724, 0.0005),
  `got ${f0FromIndex(2.42)}`,
);

const f0Glass = f0FromIndex(1.5);
check('Schlick at 0°', near(schlick(f0Glass, 1), f0Glass, 1e-6), `got ${schlick(f0Glass, 1)}`);
check('Schlick at 90°', near(schlick(f0Glass, 0), 1, 1e-6), `got ${schlick(f0Glass, 0)}`);
check('Schlick water at 90°', near(schlick(f0FromIndex(nWater), 0), 1, 1e-6), `got ${schlick(0.02, 0)}`);

for (const n of [1.33335, 1.5, 1.5168, nDiamond]) {
  const grazing = fresnelUnpolarized(1, n, 0);
  check(`Fresnel grazing n=${n.toFixed(5)}`, near(grazing, 1, 1e-6), `got ${grazing}`);
}
check('Fresnel normal glass', near(fresnelUnpolarized(1, 1.5, 1), 0.04, 1e-6), `got ${fresnelUnpolarized(1, 1.5, 1)}`);

// —— Lesson 15: wet surface ——
const thetaC = criticalAngleDeg(1.33335, 1);
check('critical angle water', near(thetaC, 48.61, 0.05), `got ${thetaC}`);
check(
  'critical angle matches arcsin',
  near(thetaC, Math.asin(1 / 1.33335) * (180 / Math.PI), 1e-6),
  `got ${thetaC}`,
);

const tirAt = fresnelUnpolarized(1.33335, 1, Math.cos((thetaC * Math.PI) / 180));
const tirAbove = fresnelUnpolarized(1.33335, 1, Math.cos(((thetaC + 5) * Math.PI) / 180));
const tirBelow = fresnelUnpolarized(1.33335, 1, Math.cos(((thetaC - 5) * Math.PI) / 180));
check('TIR at critical', near(tirAt, 1, 1e-6), `got ${tirAt}`);
check('TIR above critical', near(tirAbove, 1, 1e-6), `got ${tirAbove}`);
check('not TIR below critical', tirBelow < 0.5, `got ${tirBelow}`);

check('air-water F0', near(f0FromIndex(1.33335), 0.02041, 0.00005), `got ${f0FromIndex(1.33335)}`);

const pAng = angstromTrappedFraction(4 / 3);
const pLek = leknerTrappedFraction(4 / 3);
check('Ångström p for n=4/3', near(pAng, 0.437, 0.001), `got ${pAng}`);
check('Lekner p for n=4/3', near(pLek, 0.475, 0.002), `got ${pLek}`);
check('Lekner p exceeds Ångström p', pLek > pAng + 0.03, `lekner ${pLek} angstrom ${pAng}`);

check('weak ratio nr=1.5', near(weakAbsorptionRatio(1.5, 4 / 3), 1.07, 0.005), `got ${weakAbsorptionRatio(1.5, 4 / 3)}`);
check('weak ratio nr=2', near(weakAbsorptionRatio(2, 4 / 3), 1.08, 0.005), `got ${weakAbsorptionRatio(2, 4 / 3)}`);
check('weak ratio nr=2.5', near(weakAbsorptionRatio(2.5, 4 / 3), 1.10, 0.005), `got ${weakAbsorptionRatio(2.5, 4 / 3)}`);

const sand = angstromPair('sand');
const mold = angstromPair('mold');
check('Ångström sand dry', sand && sand.dry === 0.182, JSON.stringify(sand));
check('Ångström sand wet', sand && sand.wet === 0.091, JSON.stringify(sand));
check('Ångström mold dry', mold && mold.dry === 0.141, JSON.stringify(mold));
check('Ångström mold wet', mold && mold.wet === 0.084, JSON.stringify(mold));
check('pair count', ANGSTROM_PAIRS.length === 2, `got ${ANGSTROM_PAIRS.length}`);

const sandModel = leknerWetAlbedo(0.182, 2, 4 / 3);
const moldModel = leknerWetAlbedo(0.141, 2, 4 / 3);
check('model sand darker than dry', sandModel < 0.182 && sandModel > 0, `got ${sandModel}`);
check('model mold darker than dry', moldModel < 0.141 && moldModel > 0, `got ${moldModel}`);
check(
  'model is not forced to the measured wet number',
  Math.abs(sandModel - 0.091) > 0.005,
  `model ${sandModel} should stay distinct from the measured 0.091`,
);

const roughWet = bodyAlbedo({ dryAlbedo: 0.45, wetness: 1, polished: false, nSolid: 1.5, nLiquid: 1.33335 });
const roughDry = bodyAlbedo({ dryAlbedo: 0.45, wetness: 0, polished: false, nSolid: 1.5, nLiquid: 1.33335 });
const polishWet = bodyAlbedo({ dryAlbedo: 0.45, wetness: 1, polished: true, nSolid: 1.5, nLiquid: 1.33335 });
check('rough body darkens', roughWet < roughDry - 0.02, `wet ${roughWet} dry ${roughDry}`);
check('polished body does not use the trapped-light albedo', polishWet === 0.45, `got ${polishWet}`);
check('example input stays labeled by being inside (0,1)', roughDry === 0.45, `got ${roughDry}`);

// —— Lesson 16: retroreflection ——
check('Type I white', minimumRetroreflection('I', 'white', 0.2, -4) === 70, `got ${minimumRetroreflection('I', 'white')}`);
check('Type III white', minimumRetroreflection('III', 'white', 0.2, -4) === 250, `got ${minimumRetroreflection('III', 'white')}`);
check('Type XI white', minimumRetroreflection('XI', 'white', 0.2, -4) === 580, `got ${minimumRetroreflection('XI', 'white')}`);
check(
  'Type III / Type I',
  sheetingRatio(250, 70) === 250 / 70
    && sheetingRatio(
      minimumRetroreflection('III', 'white', 0.2, -4),
      minimumRetroreflection('I', 'white', 0.2, -4),
    ) === 250 / 70,
  'ratio drifted',
);
check('FHWA yellow III', minimumRetroreflection('III', 'yellow', 0.2, -4) === 170, 'yellow');
check('FHWA green I', minimumRetroreflection('I', 'green', 0.2, -4) === 9, 'green');
check('FHWA red XI', minimumRetroreflection('XI', 'red', 0.2, -4) === 87, 'red');
check('Type I wider angle', minimumRetroreflection('I', 'white', 0.5, 30) === 15, `got ${minimumRetroreflection('I', 'white', 0.5, 30)}`);
check('Type III at +30', minimumRetroreflection('III', 'white', 0.2, 30) === 150, `got ${minimumRetroreflection('III', 'white', 0.2, 30)}`);
check(
  'Type XI has no invented off-axis cell',
  minimumRetroreflection('XI', 'white', 0.5, 30) === null,
  `got ${minimumRetroreflection('XI', 'white', 0.5, 30)}`,
);
check('table unit stays cd/lx/m²', FHWA_TABLE1.unit === 'cd/lx/m²', FHWA_TABLE1.unit);

check('MUTCD floors', MUTCD_WHITE_ON_RED.whiteMin === 35 && MUTCD_WHITE_ON_RED.redMin === 7, 'floors');
check('MUTCD 3:1', MUTCD_WHITE_ON_RED.contrastMin === 3, 'contrast');
check('35/7 passes', whiteOnRedPasses(35, 7) === true && near(whiteOnRedContrast(35, 7), 5, 1e-9), 'pass');
check('contrast below 3:1 fails', whiteOnRedPasses(20, 7) === false, 'should fail');
check('below the red floor fails', whiteOnRedPasses(35, 6) === false, 'should fail');

const type3 = minimumRetroreflection('III', 'white', 0.2, -4);
check(
  'sign beats mirror at 0.2° / −4°',
  retroreflectorBeatsMirror(-4, 0.2, type3) === true,
  `mirror ${mirrorReturn(-4, 0.2)} sign ${signReturn(type3)}`,
);
check(
  'mirror is bright head-on',
  mirrorReturn(0, 0) > 0.95,
  `got ${mirrorReturn(0, 0)}`,
);
check(
  'mirror fails the meter pose',
  mirrorReturn(-4, 0.2) < 0.05,
  `got ${mirrorReturn(-4, 0.2)}`,
);
check(
  'sign scales with the pinned minimum',
  near(signReturn(70), 70 / 580, 1e-12) && near(signReturn(580), 1, 1e-12),
  `I ${signReturn(70)} XI ${signReturn(580)}`,
);
check(
  'wider geometry is dimmer in the table, and the picture follows it',
  signReturn(minimumRetroreflection('III', 'white', 0.5, -4))
    < signReturn(minimumRetroreflection('III', 'white', 0.2, -4)),
  'Type III did not dim from 0.2°/−4° to 0.5°/−4°',
);

if (failures.length) {
  console.error(`\n${failures.length} known-answer check(s) failed.`);
  process.exit(1);
}
console.log('\nAll known-answer checks passed.');
