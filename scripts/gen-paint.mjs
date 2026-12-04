// Draws the face paint textures as SVG in the assets/lens doodle style (thick wobbly ink outline, flat fills,
// paper grain) and rasterises them with @resvg/resvg-js to assets/lens/paint/<id>.png (512x512).
//
// The textures live in MediaPipe canonical face UV space: u runs left to right as seen in the unmirrored camera
// image, v runs top to bottom. The shape coordinates below were read from the canonical UVs (see
// src/lens/face-mesh-data.ts): eyes at about (0.34, 0.38) and (0.66, 0.38), mouth at (0.5, 0.69), nose tip at
// (0.5, 0.55). The mesh cuts the eye and mouth holes, so the art may run over them.
//
// Run: node scripts/gen-paint.mjs   (also writes assets/lens/paint/paint.json)
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Resvg } from '@resvg/resvg-js';

const SIZE = 512;
const INK = '#120f17';
const OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'lens', 'paint');

/** Deterministic PRNG so the PNGs are reproducible. */
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const px = (v) => +(v * SIZE).toFixed(1);

/** Closed or open smooth path through points (normalised), each point nudged by up to `wob` for a hand-drawn line. */
function line(rand, pts, { closed = false, wob = 0.004 } = {}) {
  const p = pts.map(([x, y]) => [px(x + (rand() - 0.5) * 2 * wob), px(y + (rand() - 0.5) * 2 * wob)]);
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  let d;
  if (closed) {
    const start = mid(p[p.length - 1], p[0]);
    d = `M${start[0]} ${start[1]}`;
    for (let i = 0; i < p.length; i++) {
      const m = mid(p[i], p[(i + 1) % p.length]);
      d += ` Q${p[i][0]} ${p[i][1]} ${m[0].toFixed(1)} ${m[1].toFixed(1)}`;
    }
    return `${d}Z`;
  }
  d = `M${p[0][0]} ${p[0][1]}`;
  for (let i = 1; i < p.length - 1; i++) {
    const m = mid(p[i], p[i + 1]);
    d += ` Q${p[i][0]} ${p[i][1]} ${m[0].toFixed(1)} ${m[1].toFixed(1)}`;
  }
  const last = p[p.length - 1];
  return `${d} L${last[0]} ${last[1]}`;
}

function ellipsePts(cx, cy, rx, ry, n = 14, rot = 0) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const x = Math.cos(a) * rx;
    const y = Math.sin(a) * ry;
    pts.push([cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot)]);
  }
  return pts;
}

/** The whole painted face region: a wobbly oval slightly bigger than the mesh, clipped by the mesh itself. */
function faceBase(rand, fill) {
  const d = line(rand, ellipsePts(0.5, 0.52, 0.55, 0.5, 18), { closed: true, wob: 0.006 });
  return `<path d="${d}" fill="${fill}"/>`;
}

const shape = (d, fill, sw = 7) =>
  `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round"/>`;
const stroke = (d, sw = 7, color = INK) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round"/>`;

const EYES = [
  [0.34, 0.38],
  [0.66, 0.38],
];

function skeleton(rand) {
  let s = faceBase(rand, '#f4f1e6');
  // Flat shadow on the lower cheeks.
  s += shape(line(rand, [[0.12, 0.62], [0.22, 0.78], [0.34, 0.88], [0.3, 0.7], [0.2, 0.58]], { closed: true }), '#d9d4c3', 0);
  s += shape(line(rand, [[0.88, 0.62], [0.78, 0.78], [0.66, 0.88], [0.7, 0.7], [0.8, 0.58]], { closed: true }), '#d9d4c3', 0);
  // Big dark eye sockets.
  for (const [x, y] of EYES) s += shape(line(rand, ellipsePts(x, y, 0.15, 0.115, 14, x < 0.5 ? 0.18 : -0.18), { closed: true }), INK, 8);
  // Nose hole.
  s += shape(line(rand, [[0.5, 0.5], [0.455, 0.6], [0.48, 0.585], [0.5, 0.6], [0.52, 0.585], [0.545, 0.6]], { closed: true, wob: 0.003 }), INK, 6);
  // Cheekbone cracks.
  s += stroke(line(rand, [[0.1, 0.5], [0.17, 0.56], [0.22, 0.6]]), 6);
  s += stroke(line(rand, [[0.9, 0.5], [0.83, 0.56], [0.78, 0.6]]), 6);
  s += stroke(line(rand, [[0.5, 0.15], [0.48, 0.2], [0.51, 0.25]]), 5);
  // Teeth: a row of boxes across the mouth with ink gaps.
  s += stroke(line(rand, [[0.3, 0.665], [0.4, 0.655], [0.5, 0.652], [0.6, 0.655], [0.7, 0.665]]), 7);
  s += stroke(line(rand, [[0.3, 0.725], [0.4, 0.735], [0.5, 0.738], [0.6, 0.735], [0.7, 0.725]]), 7);
  for (let i = 0; i < 9; i++) {
    const x = 0.3 + i * 0.05;
    s += stroke(line(rand, [[x, 0.655 + (i % 2) * 0.004], [x + 0.002, 0.7], [x, 0.735]], { wob: 0.002 }), 6);
  }
  // Jaw line.
  s += stroke(line(rand, [[0.16, 0.74], [0.3, 0.88], [0.5, 0.93], [0.7, 0.88], [0.84, 0.74]]), 6);
  return s;
}

function vampire(rand) {
  let s = faceBase(rand, '#d9d4e8');
  s += shape(line(rand, [[0.1, 0.58], [0.2, 0.78], [0.32, 0.88], [0.28, 0.7], [0.18, 0.56]], { closed: true }), '#bdb4d6', 0);
  s += shape(line(rand, [[0.9, 0.58], [0.8, 0.78], [0.68, 0.88], [0.72, 0.7], [0.82, 0.56]], { closed: true }), '#bdb4d6', 0);
  // Dark purple eye rings.
  for (const [x, y] of EYES) {
    s += shape(line(rand, ellipsePts(x, y + 0.01, 0.13, 0.1, 14, x < 0.5 ? 0.15 : -0.15), { closed: true }), '#3c2552', 7);
    s += shape(line(rand, ellipsePts(x, y + 0.012, 0.085, 0.062, 12), { closed: true }), INK, 6);
  }
  // Sharp brows.
  s += stroke(line(rand, [[0.2, 0.28], [0.32, 0.24], [0.44, 0.27]]), 8);
  s += stroke(line(rand, [[0.8, 0.28], [0.68, 0.24], [0.56, 0.27]]), 8);
  // Blood red lips and a drip from the corner.
  s += shape(line(rand, [[0.37, 0.69], [0.43, 0.65], [0.5, 0.66], [0.57, 0.65], [0.63, 0.69], [0.57, 0.74], [0.5, 0.745], [0.43, 0.74]], { closed: true }), '#b0143a', 6);
  s += shape(line(rand, [[0.41, 0.74], [0.415, 0.8], [0.43, 0.84], [0.44, 0.78], [0.45, 0.74]], { closed: true, wob: 0.002 }), '#b0143a', 5);
  // Cheek veins.
  s += stroke(line(rand, [[0.2, 0.5], [0.26, 0.56], [0.24, 0.62]]), 4, '#6d3a80');
  s += stroke(line(rand, [[0.8, 0.5], [0.74, 0.56], [0.76, 0.62]]), 4, '#6d3a80');
  return s;
}

function ghost(rand) {
  let s = faceBase(rand, '#f7f9ff');
  s += shape(line(rand, [[0.08, 0.55], [0.18, 0.78], [0.3, 0.9], [0.27, 0.7], [0.16, 0.54]], { closed: true }), '#dfe6f7', 0);
  s += shape(line(rand, [[0.92, 0.55], [0.82, 0.78], [0.7, 0.9], [0.73, 0.7], [0.84, 0.54]], { closed: true }), '#dfe6f7', 0);
  // Soft blue rings around the eyes and a blush.
  for (const [x, y] of EYES) {
    s += shape(line(rand, ellipsePts(x, y + 0.015, 0.125, 0.1, 14), { closed: true }), '#cfdcf7', 6);
  }
  s += shape(line(rand, ellipsePts(0.24, 0.58, 0.06, 0.035, 10), { closed: true }), '#ffc6dd', 0);
  s += shape(line(rand, ellipsePts(0.76, 0.58, 0.06, 0.035, 10), { closed: true }), '#ffc6dd', 0);
  // Wavy ghost seam at the jaw.
  s += stroke(line(rand, [[0.14, 0.82], [0.24, 0.86], [0.34, 0.82], [0.44, 0.88], [0.56, 0.82], [0.66, 0.86], [0.76, 0.82], [0.86, 0.82]]), 6);
  return s;
}

function pumpkin(rand) {
  let s = faceBase(rand, '#ff9a2a');
  // Darker orange segment shading, then the dark vertical pumpkin ribs.
  s += shape(line(rand, [[0.04, 0.5], [0.12, 0.8], [0.3, 0.92], [0.22, 0.6]], { closed: true }), '#e87410', 0);
  s += shape(line(rand, [[0.96, 0.5], [0.88, 0.8], [0.7, 0.92], [0.78, 0.6]], { closed: true }), '#e87410', 0);
  const ribs = [0.5, 0.36, 0.64, 0.22, 0.78, 0.1, 0.9];
  for (const x of ribs) {
    const bow = (0.5 - x) * 0.12;
    s += stroke(line(rand, [[x, 0.08], [x + bow, 0.3], [x + bow * 1.4, 0.55], [x + bow, 0.8], [x, 0.96]]), 9, '#8a3d05');
  }
  // Stripes above the brows and under the eyes.
  s += stroke(line(rand, [[0.18, 0.27], [0.3, 0.23], [0.44, 0.26]]), 12);
  s += stroke(line(rand, [[0.82, 0.27], [0.7, 0.23], [0.56, 0.26]]), 12);
  for (const [x, y] of EYES) s += shape(line(rand, ellipsePts(x, y, 0.13, 0.1, 14), { closed: true }), INK, 8);
  // Triangle nose and a toothy zig-zag mouth line.
  s += shape(line(rand, [[0.5, 0.5], [0.46, 0.58], [0.54, 0.58]], { closed: true, wob: 0.002 }), INK, 6);
  const zig = [];
  for (let i = 0; i <= 10; i++) zig.push([0.27 + i * 0.046, 0.66 + (i % 2 ? 0.07 : 0)]);
  s += stroke(line(rand, zig, { wob: 0.002 }), 9);
  return s;
}

function sugarSkull(rand) {
  let s = faceBase(rand, '#fffdf4');
  s += shape(line(rand, [[0.1, 0.6], [0.2, 0.78], [0.3, 0.9], [0.27, 0.7], [0.18, 0.56]], { closed: true }), '#efe8d2', 0);
  s += shape(line(rand, [[0.9, 0.6], [0.8, 0.78], [0.7, 0.9], [0.73, 0.7], [0.82, 0.56]], { closed: true }), '#efe8d2', 0);
  const petalColors = ['#ff4f8b', '#ffb21f', '#3fc3e8', '#8a5bd6'];
  for (const [i, [x, y]] of EYES.entries()) {
    // Flower: petals around a dark eye ring.
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + 0.2;
      s += shape(line(rand, ellipsePts(x + Math.cos(a) * 0.115, y + Math.sin(a) * 0.1, 0.055, 0.04, 8, a), { closed: true, wob: 0.002 }), petalColors[(k + i) % 4], 6);
    }
    s += shape(line(rand, ellipsePts(x, y, 0.1, 0.082, 12), { closed: true }), INK, 7);
    s += shape(line(rand, ellipsePts(x, y, 0.035, 0.03, 8), { closed: true, wob: 0.001 }), '#ffb21f', 5);
  }
  // Heart on the forehead and dots on the cheeks.
  s += shape(line(rand, [[0.5, 0.2], [0.455, 0.145], [0.48, 0.115], [0.5, 0.14], [0.52, 0.115], [0.545, 0.145]], { closed: true, wob: 0.002 }), '#ff4f8b', 6);
  for (const [x, y, c] of [[0.18, 0.56, '#3fc3e8'], [0.82, 0.56, '#3fc3e8'], [0.22, 0.64, '#ff4f8b'], [0.78, 0.64, '#ff4f8b'], [0.26, 0.7, '#ffb21f'], [0.74, 0.7, '#ffb21f']]) {
    s += shape(line(rand, ellipsePts(x, y, 0.02, 0.02, 7, 0), { closed: true, wob: 0.001 }), c, 5);
  }
  // Nose and stitched mouth.
  s += shape(line(rand, [[0.5, 0.5], [0.46, 0.58], [0.5, 0.565], [0.54, 0.58]], { closed: true, wob: 0.002 }), INK, 6);
  s += stroke(line(rand, [[0.26, 0.68], [0.4, 0.665], [0.5, 0.66], [0.6, 0.665], [0.74, 0.68]]), 7);
  s += stroke(line(rand, [[0.26, 0.72], [0.4, 0.735], [0.5, 0.74], [0.6, 0.735], [0.74, 0.72]]), 7);
  for (let i = 0; i < 9; i++) {
    const x = 0.28 + i * 0.055;
    s += stroke(line(rand, [[x, 0.675], [x, 0.73]], { wob: 0.002 }), 6);
  }
  // Chin ornament.
  s += stroke(line(rand, [[0.5, 0.8], [0.44, 0.86], [0.5, 0.91], [0.56, 0.86], [0.5, 0.8]]), 6);
  return s;
}

/** Order here is the picker order. Ids are mirrored by PAINTS in src/lens/paint.ts. */
const PAINTS = [
  ['skeleton', skeleton, 11],
  ['vampire', vampire, 12],
  ['ghost', ghost, 13],
  ['pumpkin', pumpkin, 14],
  ['sugar-skull', sugarSkull, 15],
];

function svg(body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="0 0 ${SIZE} ${SIZE}">
<defs><filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="3" result="n"/><feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.2 0.75"/><feComposite in2="SourceGraphic" operator="in"/></filter></defs>
<g id="art">${body}</g>
<use href="#art" filter="url(#grain)" opacity="0.18"/>
</svg>`;
}

mkdirSync(OUT, { recursive: true });
for (const [id, draw, seed] of PAINTS) {
  const png = new Resvg(svg(draw(rng(seed))), { fitTo: { mode: 'width', value: SIZE } }).render().asPng();
  writeFileSync(join(OUT, `${id}.png`), png);
  console.log(`assets/lens/paint/${id}.png ${png.length} bytes`);
}
const manifest = {
  version: 1,
  notes: 'Face paint textures for Doodle Lens. 512x512 in MediaPipe canonical face UV space (u left to right in the unmirrored camera image, v top to bottom). Ids match PAINTS in src/lens/paint.ts. Generated by scripts/gen-paint.mjs.',
  paints: Object.fromEntries(PAINTS.map(([id]) => [id, { file: `lens/paint/${id}.png`, size: [SIZE, SIZE] }])),
};
writeFileSync(join(OUT, 'paint.json'), `${JSON.stringify(manifest, null, 1)}\n`);
