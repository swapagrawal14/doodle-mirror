// Shared helpers for the art generators (gen-paint.mjs, gen-costumes.mjs): a seeded PRNG, wobbly hand-drawn
// paths, ink-outlined shapes and the paper-grain SVG wrapper, plus the resvg rasteriser.
import { Resvg } from '@resvg/resvg-js';

export const INK = '#120f17';

/** Deterministic PRNG so the PNGs are reproducible. */
export function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Drawing helpers for one coordinate space. Points are multiplied by `scale` (512 for normalised paint UVs, 1 for
 * pixel art). `defaultWob` is the hand-drawn jitter in input units.
 */
export function createDoodle(scale, defaultWob) {
  const px = (v) => +(v * scale).toFixed(1);

  /** Closed or open smooth path through points, each point nudged by up to `wob` for a hand-drawn line. */
  function line(rand, pts, { closed = false, wob = defaultWob } = {}) {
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
  return { px, line };
}

export function ellipsePts(cx, cy, rx, ry, n = 14, rot = 0) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const x = Math.cos(a) * rx;
    const y = Math.sin(a) * ry;
    pts.push([cx + x * Math.cos(rot) - y * Math.sin(rot), cy + x * Math.sin(rot) + y * Math.cos(rot)]);
  }
  return pts;
}

export const shape = (d, fill, sw = 7) =>
  `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round"/>`;
export const stroke = (d, sw = 7, color = INK) =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round"/>`;

/** SVG document with a faint paper grain overlay on the art. */
export function svgDoc(body, width, height = width) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
<defs><filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="3" result="n"/><feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.2 0.75"/><feComposite in2="SourceGraphic" operator="in"/></filter></defs>
<g id="art">${body}</g>
<use href="#art" filter="url(#grain)" opacity="0.18"/>
</svg>`;
}

/** Rasterises an SVG string to PNG bytes at its own width. */
export function toPng(svg, width) {
  return new Resvg(svg, { fitTo: { mode: 'width', value: width } }).render().asPng();
}
