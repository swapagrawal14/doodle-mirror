// Draws the app icon in the assets/lens doodle style (a ghost in a wobbly purple moon-lit square) and rasterises it with
// @resvg/resvg-js to public/icons/: icon-192.png, icon-512.png and icon-maskable-512.png (art kept inside the 80% safe zone).
// Run: node scripts/gen-icons.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDoodle, ellipsePts, rng, shape, stroke, svgDoc, toPng } from './lib/doodle-svg.mjs';

const SIZE = 512;
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');
const { line, px } = createDoodle(SIZE, 0.008);

/** Ghost with two eyes and a mouth on a night sky with a moon. `scale` shrinks the art toward the centre (maskable). */
function icon(scale, rounded) {
  const rand = rng(1031);
  const t = ([x, y]) => [0.5 + (x - 0.5) * scale, 0.5 + (y - 0.5) * scale];
  const pts = (arr) => arr.map(t);
  const r = rounded ? 0.18 * SIZE : 0;
  let body = `<rect width="${SIZE}" height="${SIZE}" rx="${r}" fill="#2a1d3d"/>`;
  body += shape(line(rand, pts(ellipsePts(0.74, 0.26, 0.1, 0.1, 12)), { closed: true }), '#ffd86b', 6);
  body += shape(
    line(
      rand,
      pts([
        [0.3, 0.8], [0.27, 0.5], [0.33, 0.3], [0.5, 0.2], [0.67, 0.3], [0.73, 0.5], [0.7, 0.8],
        [0.63, 0.74], [0.57, 0.82], [0.5, 0.74], [0.43, 0.82], [0.37, 0.74],
      ]),
      { closed: true },
    ),
    '#f4f0ff',
    9,
  );
  for (const x of [0.42, 0.58]) {
    body += shape(line(rand, pts(ellipsePts(x, 0.44, 0.035, 0.05, 10)), { closed: true }), '#120f17', 4);
  }
  body += stroke(line(rand, pts([[0.44, 0.58], [0.5, 0.62], [0.56, 0.58]])), 7);
  body += `<circle cx="${px(0.18)}" cy="${px(0.78)}" r="${px(0.012)}" fill="#ff7ab8"/>`;
  return svgDoc(body, SIZE);
}

mkdirSync(OUT, { recursive: true });
const normal = icon(1, true);
writeFileSync(join(OUT, 'icon-512.png'), toPng(normal, 512));
writeFileSync(join(OUT, 'icon-192.png'), toPng(normal, 192));
// Maskable: full bleed square, art inside the central 80% so any mask shape keeps it.
writeFileSync(join(OUT, 'icon-maskable-512.png'), toPng(icon(0.74, false), 512));
console.log('icons written to', OUT);
