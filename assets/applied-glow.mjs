/**
 * Numbers for applied page 10, glow and shine.
 * The page and tests/applied-known-answers.mjs import these same functions.
 * Outgoing radiance is emitted light plus reflected light (Lesson 10).
 * The emitted term 0.80 is the lesson's teaching target, not a measured luminance.
 */
import { outgoingRadiance, lightsOffRadiance, shineOnlyCheat } from './optics-core.mjs';

/** The lit bulb's emitted term, as on the lesson page. */
export const GLOW_EMITTED = 0.8;
/** Reflected light the chrome bulb returns at full room light, as on the lesson page. */
export const SHINE_GAIN = 0.8;
/** Reflected light the lit bulb's own surface returns at full room light, as on the lesson page. */
export const GLOW_SURFACE_GAIN = 0.05;
/** Where the room lights come to rest when nobody touches anything. */
export const GLOW_REST_LIGHTS = 0.15;
/** The intro holds the lights up, then brings them down. Seconds. */
export const GLOW_INTRO_HOLD = 0.5;
export const GLOW_INTRO_FADE = 1.5;
/** The room lamp swings this many degrees for every degree on the lamp-angle slider. */
export const GLOW_SWING_PER_DEGREE = 20 / 70;

const clamp01 = (v) => Math.min(1, Math.max(0, Number.isFinite(v) ? v : 0));

/** Emitted, reflected, and outgoing numbers for both bulbs at one room-light level. */
export function glowReading(lights, { cheat = false } = {}) {
  const l = clamp01(lights);
  const chromeEmitted = cheat ? GLOW_EMITTED : 0;
  const chromeReflected = l * SHINE_GAIN;
  const litEmitted = GLOW_EMITTED;
  const litReflected = l * GLOW_SURFACE_GAIN;
  return {
    lights: l,
    chromeEmitted,
    chromeReflected,
    chromeOut: outgoingRadiance(chromeEmitted, chromeReflected),
    litEmitted,
    litReflected,
    litOut: outgoingRadiance(litEmitted, litReflected),
    fails: shineOnlyCheat(chromeEmitted, cheat),
    chromeDark: lightsOffRadiance(chromeEmitted),
    litDark: lightsOffRadiance(litEmitted),
  };
}

/** The lit bulb's globe, and the filament inside it: a near-white warm core, a step brighter. sRGB hex. */
export const GLOW_GLOBE_COLOR = 0xfae2b0;
export const GLOW_FILAMENT_CORE = 0xfffdf4;
export const GLOW_FILAMENT_EDGE = 0xffeec8;

/**
 * Reflections in the mirrored bulb follow the room lights on a curve: 0 stays 0, full stays full,
 * and the resting level stays a faint dot instead of a window.
 */
export function glowMirrorCurve(level) {
  return level * level;
}

/** How much the room lamp's globe goes grey and cool as it dims: 0 at full lights, 0.7 at none. */
export function glowShadeCool(level) {
  return 0.7 * (1 - level) * (1 - level);
}

/**
 * What the picture does at one reading. Everything that comes from a lamp scales with
 * the room lights: the lamp itself, the room around the bulbs, and every reflection in the
 * mirrored bulb. Everything that is emitted does not: the lit bulb's globe and filament.
 */
export function glowLook(reading) {
  const l = reading.lights;
  return {
    lamp: l,
    room: l,
    contact: l,
    wall: l,
    mirrorLamp: glowMirrorCurve(l),
    mirrorRoom: glowMirrorCurve(l),
    shadeCool: glowShadeCool(l),
    pendant: l,
    litGlobe: reading.litEmitted / GLOW_EMITTED,
    litFilament: reading.litEmitted / GLOW_EMITTED,
  };
}

/**
 * Brightness of the floor under each bulb, as a share of full room light. Only the room
 * lights the floor. The lit bulb's glow is drawn on the bulb and adds nothing to it.
 */
export function glowFloor(reading) {
  return {
    underMirrored: reading.lights,
    underLit: reading.lights,
  };
}

/** Room lights while nobody has touched anything: full, held, then down to rest. */
export function glowIntroLights(seconds, rest = GLOW_REST_LIGHTS) {
  if (seconds <= GLOW_INTRO_HOLD) return 1;
  const u = Math.min(1, (seconds - GLOW_INTRO_HOLD) / GLOW_INTRO_FADE);
  const ease = u * u * (3 - 2 * u);
  return 1 + (rest - 1) * ease;
}

/** How far the room lamp swings, in radians, for the lamp-angle slider in degrees. */
export function glowLampSwing(degrees) {
  return (Math.min(70, Math.max(-70, degrees)) * GLOW_SWING_PER_DEGREE * Math.PI) / 180;
}
