// Draws the trigger particle sprites in the assets/lens doodle style and rasterises them with @resvg/resvg-js to
// assets/lens/fx/<name>.png (128x128): bat_a and bat_b (two wing frames), puff, candy, spark.
// Run: node scripts/gen-fx.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createDoodle, ellipsePts, rng, shape, stroke, svgDoc, toPng } from './lib/doodle-svg.mjs';

const SIZE = 128;
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'lens', 'fx');
const { line } = createDoodle(SIZE, 0.012);

/** Bat seen from the front: body, two ears, two scalloped wings raised (a) or lowered (b). */
function bat(rand, up) {
  const wy = up ? -0.2 : 0.14; // wing tip height offset
  const wing = (s) => [
    [0.5 + s * 0.08, 0.5],
    [0.5 + s * 0.22, 0.4 + wy * 0.5],
    [0.5 + s * 0.42, 0.28 + wy],
    [0.5 + s * 0.46, 0.4 + wy],
    [0.5 + s * 0.38, 0.44 + wy * 0.6],
    [0.5 + s * 0.32, 0.55 + wy * 0.4],
    [0.5 + s * 0.24, 0.52 + wy * 0.3],
    [0.5 + s * 0.14, 0.62],
  ];
  let s = shape(line(rand, wing(-1), { closed: true }), '#3a2a52', 5);
  s += shape(line(rand, wing(1), { closed: true }), '#3a2a52', 5);
  s += shape(line(rand, ellipsePts(0.5, 0.52, 0.09, 0.14, 10), { closed: true }), '#2a1d3d', 5);
  s += shape(line(rand, [[0.43, 0.42], [0.42, 0.3], [0.48, 0.38]], { closed: true, wob: 0.004 }), '#2a1d3d', 4);
  s += shape(line(rand, [[0.57, 0.42], [0.58, 0.3], [0.52, 0.38]], { closed: true, wob: 0.004 }), '#2a1d3d', 4);
  s += `<circle cx="${0.46 * SIZE}" cy="${0.47 * SIZE}" r="3" fill="#ffd23a"/><circle cx="${0.54 * SIZE}" cy="${0.47 * SIZE}" r="3" fill="#ffd23a"/>`;
  return s;
}

/** Soft ghostly cloud: three overlapping blobs in pale blue-white. */
function puff(rand) {
  let s = '';
  for (const [x, y, r] of [[0.36, 0.55, 0.22], [0.62, 0.52, 0.25], [0.5, 0.36, 0.22]]) {
    s += `<path d="${line(rand, ellipsePts(x, y, r, r * 0.9, 12), { closed: true, wob: 0.015 })}" fill="#e8f7ff" fill-opacity="0.85"/>`;
  }
  s += stroke(line(rand, [[0.3, 0.72], [0.5, 0.76], [0.7, 0.7]]), 4, '#9fc4d6');
  return s;
}

/** Candy corn: a rounded triangle in three bands. */
function candy(rand) {
  const tri = [[0.5, 0.1], [0.82, 0.86], [0.18, 0.86]];
  let s = shape(line(rand, tri, { closed: true, wob: 0.01 }), '#ffffff', 0);
  s += `<path d="${line(rand, [[0.5, 0.1], [0.62, 0.38], [0.38, 0.38]], { closed: true, wob: 0.004 })}" fill="#fff4cf"/>`;
  s += `<path d="${line(rand, [[0.62, 0.38], [0.72, 0.62], [0.28, 0.62], [0.38, 0.38]], { closed: true, wob: 0.004 })}" fill="#ff9a1f"/>`;
  s += `<path d="${line(rand, [[0.72, 0.62], [0.82, 0.86], [0.18, 0.86], [0.28, 0.62]], { closed: true, wob: 0.004 })}" fill="#ffd23a"/>`;
  s += stroke(line(rand, [...tri, tri[0]], { closed: false, wob: 0.008 }), 5);
  return s;
}

/** Four pointed sparkle star. */
function spark(rand) {
  const pts = [[0.5, 0.06], [0.58, 0.42], [0.94, 0.5], [0.58, 0.58], [0.5, 0.94], [0.42, 0.58], [0.06, 0.5], [0.42, 0.42]];
  return shape(line(rand, pts, { closed: false, wob: 0.006 }).replace(/ L[^L]*$/, '') + 'Z', '#fff1a8', 4);
}

mkdirSync(OUT, { recursive: true });
const art = { bat_a: bat(rng(11), true), bat_b: bat(rng(11), false), puff: puff(rng(12)), candy: candy(rng(13)), spark: spark(rng(14)) };
for (const [name, body] of Object.entries(art)) {
  writeFileSync(join(OUT, `${name}.png`), toPng(svgDoc(body, SIZE), SIZE));
}
console.log(`wrote ${Object.keys(art).length} sprites to ${OUT}`);
