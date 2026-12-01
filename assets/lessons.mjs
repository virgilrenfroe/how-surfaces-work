/**
 * The only lesson order for How Surfaces Work.
 * Slugs stay as they are. Numbers run 01–14 with no gaps.
 * How Textures Work is a separate site and is not a number in this list.
 */
export const LESSONS = [
  { n: 1, dir: 'demos/01-materials.html', pill: 'Surfaces' },
  { n: 2, dir: 'demos/02-sheen.html', pill: 'Soft' },
  { n: 3, dir: 'demos/03-index-mirror.html', pill: 'Index' },
  { n: 4, dir: 'demos/04-wet.html', pill: 'Wet' },
  { n: 5, dir: 'demos/05-sign.html', pill: 'Signs' },
  { n: 6, dir: 'demos/06-spread.html', pill: 'Spread' },
  { n: 7, dir: 'demos/07-matte.html', pill: 'Matte' },
  { n: 8, dir: 'demos/08-budget.html', pill: 'Budget' },
  { n: 9, dir: 'demos/09-gold.html', pill: 'Gold' },
  { n: 10, dir: 'demos/10-glow.html', pill: 'Glow' },
  { n: 11, dir: 'demos/11-thickness.html', pill: 'Thickness' },
  { n: 12, dir: 'demos/12-gloss.html', pill: 'Gloss' },
  { n: 13, dir: 'demos/13-trace.html', pill: 'Trace' },
  { n: 14, dir: 'demos/14-albedo.html', pill: 'Albedo' },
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
