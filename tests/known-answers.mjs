/**
 * Known-answer checks for Lessons 01–14.
 * Imports the same functions the pages use. Exits 1 on any miss.
 */
import fs from 'fs';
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
  ggxD,
  ggxDNormal,
  alphaFromRoughness,
  irradianceFactor,
  lambertianBrdf,
  lambertianRadiance,
  hemisphericalReflectanceLambert,
  interfaceSplit,
  conductorSplit,
  whiteFurnaceOutgoing,
  whiteFurnaceIllegal,
  f0FromComplexIndex,
  mirrorStrength,
  metalAt,
  metalReflectanceRGB,
  outgoingRadiance,
  lightsOffRadiance,
  shineOnlyCheat,
  absorptionCoefficient,
  beerLambertTransmittance,
  EXAMPLE_TINTED_GLASS,
  NBK7_EXTINCTION,
  GLOSS_STANDARD,
  glossUnits,
  glossAngleAdvice,
  pictureGlossReflectance,
  arithmeticalMeanDeviation,
  rootMeanSquareDeviation,
  bennettPorteusSmallTIS,
  bennettPorteusTIS,
  ALBEDO_GUIDANCE,
  WARREN_LATE_WINTER_ALBEDO,
  unit3,
  dot3,
  reflectTravel,
  householderMatrix,
  apply3,
  det3,
  yawMatrix,
  apply4,
  asPoint,
  asDirection,
  lambertTravel,
  incidenceCosFromTravel,
  WATER_FILM_N,
  waterFilmFresnel,
  waterFilmFresnelFromTravel,
  ASPHALT_MODEL_N_SOLID,
  leknerWetAlbedoEnds,
  RETRO_VIEW_POWER,
  retroViewPicture,
  retroPictureReturn,
  MPI_GLOSS_LEVELS,
  mpiLevel,
  meterAngleForRange,
  meterAngleForLevel,
} from '../assets/optics-core.mjs';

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

// —— Lesson 03: index to F0 ——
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

// —— Lesson 04: wet surface ——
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

// —— Lesson 05: retroreflection ——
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

// —— Lesson 06: GGX spread ——
check('GGX α=0.2', near(ggxDNormal(0.2), 7.957747, 0.001), `got ${ggxDNormal(0.2)}`);
check('GGX α=1', near(ggxDNormal(1), 1 / Math.PI, 0.0001), `got ${ggxDNormal(1)}`);
check('GGX α=0.1', near(ggxDNormal(0.1), 31.830989, 0.001), `got ${ggxDNormal(0.1)}`);
check('GGX backface', ggxD(0, 0.2) === 0 && ggxD(-0.2, 0.2) === 0, `got ${ggxD(0, 0.2)}`);
const alphaMid = alphaFromRoughness(0.5);
check('α = r² at r=0.5', near(alphaMid, 0.25, 1e-6), `got ${alphaMid}`);
check(
  'D uses α, not r',
  near(ggxDNormal(alphaMid), 1 / (Math.PI * 0.25 * 0.25), 1e-6)
    && Math.abs(ggxDNormal(alphaMid) - ggxDNormal(0.5)) > 1,
  `D(α)=${ggxDNormal(alphaMid)} D(r)=${ggxDNormal(0.5)}`,
);

// —— Lesson 07: Lambert ——
check('E/E0 at 0°', near(irradianceFactor(0), 1, 0.001), `got ${irradianceFactor(0)}`);
check('E/E0 at 60°', near(irradianceFactor(60), 0.5, 0.002), `got ${irradianceFactor(60)}`);
check('E/E0 at 90°', near(irradianceFactor(90), 0, 0.001), `got ${irradianceFactor(90)}`);
check('E/E0 past horizon', irradianceFactor(120) === 0, `got ${irradianceFactor(120)}`);
const rhoWall = 0.6;
const Ewall = 2.5;
const Lwall = lambertianRadiance(rhoWall, Ewall);
check(
  'Lambertian radiance',
  near(Lwall, (0.6 * Ewall) / Math.PI, Math.abs((0.6 * Ewall) / Math.PI) * 0.01),
  `got ${Lwall}`,
);
check('view does not enter radiance', Lwall === lambertianRadiance(rhoWall, Ewall), 'view leaked in');
check('hemisphere ρ=1', near(hemisphericalReflectanceLambert(1), 1, 0.002), `got ${hemisphericalReflectanceLambert(1)}`);
check('hemisphere ρ=0.6', near(hemisphericalReflectanceLambert(0.6), 0.6, 0.002), `got ${hemisphericalReflectanceLambert(0.6)}`);
check('ρ=1.2 rejected', !Number.isFinite(lambertianBrdf(1.2)) && !Number.isFinite(hemisphericalReflectanceLambert(1.2)), 'should reject');

// —— Lesson 08: energy ——
check('furnace ρ=1', near(whiteFurnaceOutgoing({ rho: 1, furnace: 1, conserve: true }), 1, 0.02), 'ρ=1');
check('furnace ρ=0.5', near(whiteFurnaceOutgoing({ rho: 0.5, furnace: 1, conserve: true }), 0.5, 0.01), 'ρ=0.5');
const glassSplit = interfaceSplit(1, 1.5, 1);
check('glass R+T', near(glassSplit.R, 0.04, 0.002) && near(glassSplit.T, 0.96, 0.002) && near(glassSplit.R + glassSplit.T, 1, 0.002), JSON.stringify(glassSplit));
const goldF0 = metalAt('gold', 0.5486).f0;
const goldSplit = conductorSplit(goldF0);
check('gold A = 1 − F0', near(goldSplit.A, 1 - goldF0, 1e-12) && goldSplit.T === 0, JSON.stringify(goldSplit));
check('illegal furnace flagged', whiteFurnaceIllegal(1, 0.04) === true, 'should flag');
check(
  'legal furnace stays at Lf',
  near(whiteFurnaceOutgoing({ rho: 1, specular: 0.04, conserve: true }), 1, 0.02),
  `got ${whiteFurnaceOutgoing({ rho: 1, specular: 0.04, conserve: true })}`,
);

// —— Lesson 09: metal color ——
check('gold F0 548.6 nm', near(goldF0, 0.7869, 0.001) && near(f0FromComplexIndex(0.43, 2.455), 0.7869, 0.001), `got ${goldF0}`);
check('silver F0 548.6 nm', near(metalAt('silver', 0.5486).f0, 0.9828, 0.001), `got ${metalAt('silver', 0.5486).f0}`);
check('copper F0 548.6 nm', near(metalAt('copper', 0.5486).f0, 0.6195, 0.001), `got ${metalAt('copper', 0.5486).f0}`);
const goldBlue = metalAt('gold', 0.4509).f0;
const goldRed = metalAt('gold', 0.6168).f0;
const copperBlue = metalAt('copper', 0.4509).f0;
const copperRed = metalAt('copper', 0.6168).f0;
check('gold blue', near(goldBlue, 0.4082, 0.001), `got ${goldBlue}`);
check('gold red', near(goldRed, 0.9310, 0.001), `got ${goldRed}`);
check('gold order', goldBlue < goldF0 && goldF0 < goldRed, `${goldBlue} ${goldF0} ${goldRed}`);
check('copper order', copperBlue < metalAt('copper', 0.5486).f0 && metalAt('copper', 0.5486).f0 < copperRed, 'order');
check('silver blue', near(metalAt('silver', 0.4509).f0, 0.9803, 0.001), `got ${metalAt('silver', 0.4509).f0}`);
check('silver red', near(metalAt('silver', 0.6168).f0, 0.9869, 0.001), `got ${metalAt('silver', 0.6168).f0}`);
const aluminum = metalAt('aluminum', 0.5166);
check('aluminum F0 516.6 nm', near(aluminum.f0, 0.9177, 0.001) && aluminum.n === 0.8734 && aluminum.k === 6.2418, JSON.stringify(aluminum));
check('aluminum 563.6 nm row', near(metalAt('aluminum', 0.5636).f0, 0.9147, 0.001), `got ${metalAt('aluminum', 0.5636).f0}`);
const goldRgb = metalReflectanceRGB('gold');
const dielectricGold = mirrorStrength({ conductor: false, n: 0.43, k: 2.455, dielectricN: 1.5 });
check('dielectric control ignores conductor F0', near(dielectricGold, f0FromIndex(1.5), 1e-12) && Math.abs(dielectricGold - goldRgb.g) > 0.2, `dielectric ${dielectricGold} goldG ${goldRgb.g}`);

// —— Lesson 10: glow versus shine ——
check('lights off, no emission', near(lightsOffRadiance(0), 0, 1e-12), `got ${lightsOffRadiance(0)}`);
check('lights off, emission L', near(lightsOffRadiance(0.8), 0.8, 0.016), `got ${lightsOffRadiance(0.8)}`);
check('emitted term ignores the key light', outgoingRadiance(0.8, 0.1) - 0.1 === 0.8, 'emitted moved');
check('shine-only cheat fails', shineOnlyCheat(0.2, true) === true && shineOnlyCheat(0, true) === false, 'cheat flag');

// —— Lesson 11: Beer–Lambert ——
const exampleBand = EXAMPLE_TINTED_GLASS.bands.find((band) => band.name === 'green');
const exampleT = beerLambertTransmittance(exampleBand.k, exampleBand.wavelengthNm, 10);
const exampleFormula = Math.exp((-4 * Math.PI * exampleBand.k * 10) / exampleBand.wavelengthNm);
check('example glass is not a measurement', EXAMPLE_TINTED_GLASS.measured === false, 'must stay labeled');
check('example T', near(exampleT, exampleFormula, 0.001), `got ${exampleT} formula ${exampleFormula}`);
check('T(0)=1', near(beerLambertTransmittance(exampleBand.k, exampleBand.wavelengthNm, 0), 1, 1e-6), 'T0');
const Td = beerLambertTransmittance(exampleBand.k, 550, 4);
const T2 = beerLambertTransmittance(exampleBand.k, 550, 8);
check('exponential doubling', near(T2 / (Td * Td), 1, 0.002), `ratio ${T2 / (Td * Td)}`);
const alphaEx = absorptionCoefficient(exampleBand.k, exampleBand.wavelengthNm);
check('α from k', near(alphaEx, (4 * Math.PI * exampleBand.k) / exampleBand.wavelengthNm, Math.abs(alphaEx) * 0.001), `got ${alphaEx}`);
const nbk7T = beerLambertTransmittance(NBK7_EXTINCTION.k, NBK7_EXTINCTION.wavelengthNm, 10);
check('N-BK7 k pinned', NBK7_EXTINCTION.k === 6.9658e-9 && NBK7_EXTINCTION.measured === true, 'k');
check('clear glass stays nearly clear', nbk7T > 0.99, `got ${nbk7T}`);

// —— Lesson 12: gloss ——
check('gloss glass F0', near(f0FromIndex(GLOSS_STANDARD.n), 0.04879, 0.00005), `got ${f0FromIndex(GLOSS_STANDARD.n)}`);
const r60 = 0.05;
check('GU60 conversion', near(glossUnits(r60, 60), (100 * r60) / 0.10006, 0.2), `got ${glossUnits(r60, 60)}`);
check('advice 80 GU', glossAngleAdvice(80) === 20, `got ${glossAngleAdvice(80)}`);
check('advice 5 GU', glossAngleAdvice(5) === 85, `got ${glossAngleAdvice(5)}`);
check('advice 40 GU', glossAngleAdvice(40) === 60, `got ${glossAngleAdvice(40)}`);
check('advice at 70 stays on 60', glossAngleAdvice(70) === 60, `got ${glossAngleAdvice(70)}`);
check('advice at 10 stays on 60', glossAngleAdvice(10) === 60, `got ${glossAngleAdvice(10)}`);
const standardGu = glossUnits(GLOSS_STANDARD.reflectance[60], 60);
check('100 GU standard is 100', standardGu === 100 && Math.abs(standardGu - f0FromIndex(GLOSS_STANDARD.n) * 100) > 50, `got ${standardGu}`);
const smooth60 = pictureGlossReflectance(60, 0, 1.567);
check('smooth 60° matches NPL reflectance', near(smooth60, 0.10006, 0.00005), `got ${smooth60}`);
check('smooth preset reads about 100 GU', near(glossUnits(smooth60, 60), 100, 0.2), `got ${glossUnits(smooth60, 60)}`);

// —— Lesson 13: Ra and RMS ——
check('square profile Ra', near(arithmeticalMeanDeviation([1, -1, 1, -1]), 1, 0.001), 'Ra');
check('square profile Rq', near(rootMeanSquareDeviation([1, -1, 1, -1]), 1, 0.001), 'Rq');
check('other profile Ra', near(arithmeticalMeanDeviation([2, 0, -2, 0]), 1, 0.001), 'Ra');
check('other profile Rq', near(rootMeanSquareDeviation([2, 0, -2, 0]), Math.sqrt(2), 0.001), `got ${rootMeanSquareDeviation([2, 0, -2, 0])}`);
check('offset removed', near(arithmeticalMeanDeviation([6, 4, 6, 4]), 1, 0.001), `got ${arithmeticalMeanDeviation([6, 4, 6, 4])}`);
check('sign of Z', near(arithmeticalMeanDeviation([-1, 1, -1, 1]), 1, 0.001), 'sign');
const smallTis = bennettPorteusSmallTIS(0.01);
const expTis = bennettPorteusTIS(0.01);
check('Bennett–Porteus small TIS', near(smallTis, 0.015791, 0.00002), `got ${smallTis}`);
check('Bennett–Porteus exponential', near(expTis, 1 - Math.exp(-((4 * Math.PI * 0.01) ** 2)), 0.00002), `got ${expTis}`);
const opticsSource = fs.readFileSync(new URL('../assets/optics-core.mjs', import.meta.url), 'utf8')
  + fs.readFileSync(new URL('../assets/optics-17.mjs', import.meta.url), 'utf8');
check(
  'no unlabeled Ra-to-roughness conversion',
  !/function\s+(raTo|roughnessFromRa|ggxAlphaFromRa|alphaFromRa)/.test(opticsSource),
  'found a conversion helper',
);

// —— Lesson 14: albedo guidance ——
check('fresh snow', ALBEDO_GUIDANCE.freshSnow === 0.82, `${ALBEDO_GUIDANCE.freshSnow}`);
check('dry asphalt range', ALBEDO_GUIDANCE.dryAsphalt[0] === 0.09 && ALBEDO_GUIDANCE.dryAsphalt[1] === 0.15 && !Number.isFinite(ALBEDO_GUIDANCE.dryAsphalt), 'range');
check('concrete range', ALBEDO_GUIDANCE.concrete[0] === 0.25 && ALBEDO_GUIDANCE.concrete[1] === 0.35, 'concrete');
check('wet snow range', ALBEDO_GUIDANCE.wetSnow[0] === 0.55 && ALBEDO_GUIDANCE.wetSnow[1] === 0.75, 'wet snow');
check('grass range', ALBEDO_GUIDANCE.grass[0] === 0.15 && ALBEDO_GUIDANCE.grass[1] === 0.25 && ALBEDO_GUIDANCE.freshGrass === 0.26, 'grass');
check('snow above asphalt', ALBEDO_GUIDANCE.freshSnow > ALBEDO_GUIDANCE.dryAsphalt[1], 'order');
check('0.82 inside Warren range', WARREN_LATE_WINTER_ALBEDO.min <= 0.82 && 0.82 <= WARREN_LATE_WINTER_ALBEDO.max, 'envelope');
check('snow preview conserves', near(hemisphericalReflectanceLambert(ALBEDO_GUIDANCE.freshSnow), 0.82, 0.002), 'integral');
check('albedo refuses ρ>1', !Number.isFinite(hemisphericalReflectanceLambert(1.2)), 'reject');

// —— Reflection, point versus direction, water film, sheen bands ——
const down = [0, -1, 0];
const up = [0, 1, 0];
const bounceUp = reflectTravel(down, up);
check('reflect straight down', near(bounceUp[0], 0, 1e-12) && near(bounceUp[1], 1, 1e-12) && near(bounceUp[2], 0, 1e-12), JSON.stringify(bounceUp));
const slantIn = [0.6, -0.8, 0];
const slantOut = reflectTravel(slantIn, up);
check('reflect 0.6, -0.8', near(slantOut[0], 0.6, 1e-12) && near(slantOut[1], 0.8, 1e-12) && near(slantOut[2], 0, 1e-12), JSON.stringify(slantOut));
const tiltN = [0, 0.6, 0.8];
const tiltD = [0, -0.8, -0.6];
const tiltR = reflectTravel(tiltD, tiltN);
check('reflect tilted normal', near(tiltR[0], 0, 1e-12) && near(tiltR[1], 0.352, 1e-12) && near(tiltR[2], 0.936, 1e-12), JSON.stringify(tiltR));
const houseUp = householderMatrix(up);
check('Householder det −1 on axis', near(det3(houseUp), -1, 1e-12), `det ${det3(houseUp)}`);
const houseTilt = householderMatrix([1, 2, 2]);
check('Householder det −1 off axis', near(det3(houseTilt), -1, 1e-9), `det ${det3(houseTilt)}`);
const houseOnDown = apply3(houseUp, down);
check('Householder matches the reflection formula', near(houseOnDown[0], bounceUp[0], 1e-12) && near(houseOnDown[1], bounceUp[1], 1e-12) && near(houseOnDown[2], bounceUp[2], 1e-12), JSON.stringify(houseOnDown));
const houseOnTilt = apply3(householderMatrix(tiltN), tiltD);
check('Householder matches the tilted case', near(houseOnTilt[0], tiltR[0], 1e-12) && near(houseOnTilt[1], tiltR[1], 1e-12) && near(houseOnTilt[2], tiltR[2], 1e-12), JSON.stringify(houseOnTilt));
const flippedNormal = apply3(houseUp, up);
check('Householder sends n to −n', near(flippedNormal[0], 0, 1e-12) && near(flippedNormal[1], -1, 1e-12) && near(flippedNormal[2], 0, 1e-12), JSON.stringify(flippedNormal));
const roundTrip = reflectTravel(reflectTravel(tiltD, tiltN), tiltN);
check('reflect twice returns d', near(roundTrip[0], tiltD[0], 1e-12) && near(roundTrip[1], tiltD[1], 1e-12) && near(roundTrip[2], tiltD[2], 1e-12), JSON.stringify(roundTrip));

check('lambert of a downward ray', lambertTravel(up, down) === 1, `got ${lambertTravel(up, down)}`);
check('lambert is dark when light travels away', lambertTravel(up, [0, 1, 0]) === 0, `got ${lambertTravel(up, [0, 1, 0])}`);
check('lambert of a 45° arrival', near(lambertTravel(up, unit3([1, -1, 0])), Math.SQRT1_2, 1e-12), `got ${lambertTravel(up, unit3([1, -1, 0]))}`);
check('travel dot is negative head-on', dot3(up, down) === -1, `got ${dot3(up, down)}`);
check('Fresnel cosine is −n·d', incidenceCosFromTravel(up, down) === 1 && incidenceCosFromTravel(up, [0, 1, 0]) === 0, `got ${incidenceCosFromTravel(up, down)}`);
check('water film n is 1.33', WATER_FILM_N === 1.33, `${WATER_FILM_N}`);
check('water film F0', near(waterFilmFresnel(1), 0.020059, 0.000001) && near(waterFilmFresnel(1), f0FromIndex(1.33), 1e-12), `got ${waterFilmFresnel(1)}`);
check('water film grazing', waterFilmFresnel(0) === 1, `got ${waterFilmFresnel(0)}`);
check(
  'water film uses the toward-light cosine',
  near(waterFilmFresnelFromTravel(up, down), f0FromIndex(WATER_FILM_N), 1e-12),
  `got ${waterFilmFresnelFromTravel(up, down)}`,
);

const slide = yawMatrix(1.25, 0, -0.4, 0);
const movedPoint = apply4(slide, asPoint([0.2, 0.3, 0.5]));
const stayedDirection = apply4(slide, asDirection([0.2, 0.3, 0.5]));
check('a point picks up the translation', near(movedPoint[0], 1.45, 1e-12) && near(movedPoint[1], 0.3, 1e-12) && near(movedPoint[2], 0.1, 1e-12) && movedPoint[3] === 1, JSON.stringify(movedPoint));
check('a direction ignores the translation', near(stayedDirection[0], 0.2, 1e-12) && near(stayedDirection[1], 0.3, 1e-12) && near(stayedDirection[2], 0.5, 1e-12) && stayedDirection[3] === 0, JSON.stringify(stayedDirection));
const turned = yawMatrix(2, 0, 0, 90);
const turnedPoint = apply4(turned, asPoint([1, 0, 0]));
const turnedDirection = apply4(turned, asDirection([1, 0, 0]));
check('yaw 90 turns a point and keeps w', near(turnedPoint[0], 2, 1e-12) && near(turnedPoint[1], 0, 1e-12) && near(turnedPoint[2], -1, 1e-12) && turnedPoint[3] === 1, JSON.stringify(turnedPoint));
check('yaw 90 turns a direction and drops the translation', near(turnedDirection[0], 0, 1e-12) && near(turnedDirection[2], -1, 1e-12) && turnedDirection[3] === 0, JSON.stringify(turnedDirection));

check('asphalt model index is the figure assumption', ASPHALT_MODEL_N_SOLID === 2, `${ASPHALT_MODEL_N_SOLID}`);
const asphaltWet = leknerWetAlbedoEnds(0.09, 0.15, ASPHALT_MODEL_N_SOLID, 4 / 3);
check('wet asphalt model stays below each dry end', asphaltWet.lowDry < 0.09 && asphaltWet.highDry < 0.15 && asphaltWet.lowDry > 0 && asphaltWet.highDry > asphaltWet.lowDry, JSON.stringify(asphaltWet));
check('wet asphalt model is not the guidance figure 0.18', Math.abs(asphaltWet.lowDry - 0.18) > 0.01 && Math.abs(asphaltWet.highDry - 0.18) > 0.01, JSON.stringify(asphaltWet));
const asphaltPinned = leknerWetAlbedoEnds(ALBEDO_GUIDANCE.dryAsphalt[0], ALBEDO_GUIDANCE.dryAsphalt[1], 2, 4 / 3);
check('model ends match the single-albedo formula', near(asphaltPinned.lowDry, leknerWetAlbedo(0.09, 2, 4 / 3), 1e-12) && near(asphaltPinned.highDry, leknerWetAlbedo(0.15, 2, 4 / 3), 1e-12), JSON.stringify(asphaltPinned));

check('retro picture power', RETRO_VIEW_POWER === 4, `${RETRO_VIEW_POWER}`);
check('retro picture at alignment 1', retroViewPicture(1) === 1, `${retroViewPicture(1)}`);
check('retro picture at alignment 0', retroViewPicture(0) === 0, `${retroViewPicture(0)}`);
check('retro picture at one half', near(retroViewPicture(0.5), 0.0625, 1e-12), `${retroViewPicture(0.5)}`);
check('Type XI picture at the eye is 1', near(retroPictureReturn(580, 1), 1, 1e-12), `${retroPictureReturn(580, 1)}`);
check('Type III picture at the eye', near(retroPictureReturn(250, 1), 250 / 580, 1e-12), `${retroPictureReturn(250, 1)}`);
check('Type I picture at the eye', near(retroPictureReturn(70, 1), 70 / 580, 1e-12), `${retroPictureReturn(70, 1)}`);
check('picture return is zero beside the beam', retroPictureReturn(580, 0) === 0, `${retroPictureReturn(580, 0)}`);

const flat = mpiLevel('flat');
const eggshell = mpiLevel('eggshell');
const satin = mpiLevel('satin');
const semi = mpiLevel('semi');
const gloss = mpiLevel('gloss');
const velvet = mpiLevel('velvet');
const high = mpiLevel('high');
check('MPI flat 60°', flat.g60.min === 0 && flat.g60.max === 5 && flat.g85.max === 10 && flat.g85.min == null, JSON.stringify(flat));
check('MPI eggshell 60°', eggshell.g60.min === 10 && eggshell.g60.max === 25 && eggshell.g85.min === 10 && eggshell.g85.max === 35, JSON.stringify(eggshell));
check('MPI satin 60°', satin.g60.min === 20 && satin.g60.max === 35 && satin.g85.min === 35 && satin.g85.max == null, JSON.stringify(satin));
check('MPI semi-gloss 60°', semi.g60.min === 35 && semi.g60.max === 70 && semi.g85 === null, JSON.stringify(semi));
check('MPI gloss 60°', gloss.g60.min === 70 && gloss.g60.max === 85 && gloss.g85 === null, JSON.stringify(gloss));
check('MPI velvet is max-only at 60°', velvet.g60.max === 10 && velvet.g60.min == null && velvet.g85.min === 10 && velvet.g85.max === 35, JSON.stringify(velvet));
check('MPI high gloss is above 85', high.g60.above === 85 && high.g85 === null, JSON.stringify(high));
check('MPI level count', MPI_GLOSS_LEVELS.levels.length === 7, `${MPI_GLOSS_LEVELS.levels.length}`);
check('flat band moves to 85°', meterAngleForLevel(flat).angle === 85 && meterAngleForLevel(flat).split === false, JSON.stringify(meterAngleForLevel(flat)));
check('eggshell band stays at 60°', meterAngleForLevel(eggshell).angle === 60 && meterAngleForLevel(eggshell).split === false, JSON.stringify(meterAngleForLevel(eggshell)));
check('satin band stays at 60°', meterAngleForLevel(satin).angle === 60, JSON.stringify(meterAngleForLevel(satin)));
check('semi-gloss band stays at 60°', meterAngleForLevel(semi).angle === 60 && meterAngleForLevel(semi).split === false, JSON.stringify(meterAngleForLevel(semi)));
check('gloss band crosses 70', meterAngleForLevel(gloss).split === true && meterAngleForLevel(gloss).atMin === 60 && meterAngleForLevel(gloss).atMax === 20, JSON.stringify(meterAngleForLevel(gloss)));
check('high gloss moves to 20°', meterAngleForLevel(high).angle === 20 && meterAngleForLevel(high).split === false, JSON.stringify(meterAngleForLevel(high)));
check('velvet max-only band is not one angle', meterAngleForLevel(velvet).split === true && meterAngleForRange(0, 10).split === true, JSON.stringify(meterAngleForLevel(velvet)));

if (failures.length) {
  console.error(`\n${failures.length} known-answer check(s) failed.`);
  process.exit(1);
}
console.log('\nAll known-answer checks passed.');
