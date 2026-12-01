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
export const GLOW_INTRO_HOLD = 0.9;
export const GLOW_INTRO_FADE = 2.4;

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

/**
 * What the picture does at one reading. Everything that comes from a lamp scales with
 * the room lights. Everything that is emitted does not.
 */
export function glowLook(reading) {
  const l = reading.lights;
  return {
    lamp: l,
    room: l,
    contact: l,
    wall: l,
    litEmissive: reading.litEmitted / GLOW_EMITTED,
    chromeEmissive: reading.chromeEmitted / GLOW_EMITTED,
  };
}

/** Room lights while nobody has touched anything: full, held, then down to rest. */
export function glowIntroLights(seconds, rest = GLOW_REST_LIGHTS) {
  if (seconds <= GLOW_INTRO_HOLD) return 1;
  const u = Math.min(1, (seconds - GLOW_INTRO_HOLD) / GLOW_INTRO_FADE);
  const ease = u * u * (3 - 2 * u);
  return 1 + (rest - 1) * ease;
}

/** Lamp azimuth in radians for the lamp-angle slider, in degrees. */
export function glowLampAzimuth(degrees) {
  return (Math.min(70, Math.max(-70, degrees)) * Math.PI) / 180;
}
