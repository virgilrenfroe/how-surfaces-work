/**
 * The only lesson order for How Surfaces Work.
 * Slugs stay as they are. Numbers run 01–14 with no gaps.
 * How Textures Work is a separate site and is not a number in this list.
 */
export const LESSONS = [
  { n: 1, dir: '.', pill: 'Surfaces' },
  { n: 2, dir: 'sheen', pill: 'Soft' },
  { n: 3, dir: 'index-mirror', pill: 'Index' },
  { n: 4, dir: 'wet', pill: 'Wet' },
  { n: 5, dir: 'sign', pill: 'Signs' },
  { n: 6, dir: 'spread', pill: 'Spread' },
  { n: 7, dir: 'matte', pill: 'Matte' },
  { n: 8, dir: 'budget', pill: 'Budget' },
  { n: 9, dir: 'gold', pill: 'Gold' },
  { n: 10, dir: 'glow', pill: 'Glow' },
  { n: 11, dir: 'thickness', pill: 'Thickness' },
  { n: 12, dir: 'gloss', pill: 'Gloss' },
  { n: 13, dir: 'trace', pill: 'Trace' },
  { n: 14, dir: 'albedo', pill: 'Albedo' },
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
