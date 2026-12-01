/**
 * The only lesson order for How Surfaces Work.
 * Slugs stay as they are. Numbers run 01–14 with no gaps.
 * How Textures Work is a separate site and is not a number in this list.
 */
export const LESSONS = [
  { n: 1, dir: '.', pill: 'Surfaces' },
  { n: 2, dir: 'demos/sheen', pill: 'Soft' },
  { n: 3, dir: 'demos/index-mirror', pill: 'Index' },
  { n: 4, dir: 'demos/wet', pill: 'Wet' },
  { n: 5, dir: 'demos/sign', pill: 'Signs' },
  { n: 6, dir: 'demos/spread', pill: 'Spread' },
  { n: 7, dir: 'demos/matte', pill: 'Matte' },
  { n: 8, dir: 'demos/budget', pill: 'Budget' },
  { n: 9, dir: 'demos/gold', pill: 'Gold' },
  { n: 10, dir: 'demos/glow', pill: 'Glow' },
  { n: 11, dir: 'demos/thickness', pill: 'Thickness' },
  { n: 12, dir: 'demos/gloss', pill: 'Gloss' },
  { n: 13, dir: 'demos/trace', pill: 'Trace' },
  { n: 14, dir: 'demos/albedo', pill: 'Albedo' },
];

export function lessonPad(n) {
  return String(n).padStart(2, '0');
}

export function lessonByDir(dir) {
  return LESSONS.find((lesson) => lesson.dir === dir) || null;
}

export function neighbor(index, step) {
  const count = LESSONS.length;
  return LESSONS[(index + step + count) % count];
}
