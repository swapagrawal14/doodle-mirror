// Guards against the look sliding back to a blurry gradient. Pure maths plus shader source checks (no GPU here).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { CARTOON_INTENSITIES, presetFor } from '../../src/lens/intensity';
import { bandSoftHalf, celColour, inkWidthCanvasPx, toneBand, wobbleFrame, wobbleSeed } from '../../src/render/lens-math';

const lensSrc = readFileSync('src/render/lens.ts', 'utf8');

describe('look guard', () => {
  for (const id of CARTOON_INTENSITIES) {
    const p = presetFor(id);
    describe(id, () => {
      it('has 3 to 4 bands and an ink line of 2 to 4 css px', () => {
        expect(p.bands === 3 || p.bands === 4).toBe(true);
        expect(p.inkPx).toBeGreaterThanOrEqual(2);
        expect(p.inkPx).toBeLessThanOrEqual(4);
        expect(p.inkStrength).toBeGreaterThanOrEqual(0.8);
        expect(inkWidthCanvasPx(p.inkPx, 1)).toBeGreaterThanOrEqual(2);
      });
      it('maps a luma ramp to at most `bands` flat tones', () => {
        const tones = CONFIG.LENS_BAND_TONES[p.bands as 3 | 4];
        const seen = new Set<number>();
        for (let i = 0; i <= 1000; i++) seen.add(toneBand(i / 1000, p.bands, tones));
        expect(seen.size).toBeLessThanOrEqual(p.bands);
        expect(seen.size).toBe(p.bands);
      });
      it('keeps tones distinct and increasing so the bands read', () => {
        const tones = CONFIG.LENS_BAND_TONES[p.bands as 3 | 4];
        for (let i = 1; i < tones.length; i++) expect(tones[i] - tones[i - 1]).toBeGreaterThan(0.08);
      });
      it('quantises a smooth colour ramp to a handful of colours', () => {
        const seen = new Set<string>();
        for (let i = 0; i <= 200; i++) {
          const v = 0.4 + (0.6 * i) / 200;
          seen.add(celColour([v * 0.3, v * 0.6, v], p).map((c) => c.toFixed(3)).join());
        }
        expect(seen.size).toBeLessThanOrEqual(p.bands + 1);
      });
      it('applies the skin tone floor', () => {
        const c = celColour([0.38, 0.27, 0.21], p);
        expect(Math.max(...c)).toBeGreaterThanOrEqual(CONFIG.LENS_SKIN_MIN_TONE - 1e-6);
      });
      it('has visible grain', () => {
        expect(p.grain).toBeGreaterThanOrEqual(0.1);
      });
    });
  }

  it('the clean look has no ink, bands, wobble or grain and the shader returns before any of them', () => {
    const c = presetFor('clean');
    expect(c.clean).toBe(1);
    expect(c.inkStrength).toBe(0);
    expect(c.inkPx).toBe(0);
    expect(c.wobbleAmpPx).toBe(0);
    expect(c.grain).toBe(0);
    expect(c.vignette).toBe(0);
    for (const id of CARTOON_INTENSITIES) expect(presetFor(id).clean).toBe(0);
    const main = lensSrc.slice(lensSrc.indexOf('void main() {\n  vec3 bg'));
    const cleanBranch = main.indexOf('if (u_clean > 0.5)');
    expect(cleanBranch).toBeGreaterThan(0);
    expect(cleanBranch).toBeLessThan(main.indexOf('wobble(v_uv)'));
    expect(cleanBranch).toBeLessThan(main.indexOf('celColour('));
    const cleanFn = lensSrc.slice(lensSrc.indexOf('vec3 cleanColour'), lensSrc.indexOf('void main() {\n  vec3 bg'));
    expect(cleanFn).not.toMatch(/celColour|wobble\(|INK|inkL|u_bands/);
  });

  it('band edges are at most 1.5 px wide', () => {
    expect(CONFIG.LENS_BAND_EDGE_PX).toBeLessThanOrEqual(1.5);
    const gradPerPx = 0.02;
    const soft = bandSoftHalf(gradPerPx);
    const tones = CONFIG.LENS_BAND_TONES[4];
    // Count the pixels (at gradPerPx luma per pixel) whose tone is strictly between two bands.
    let between = 0;
    for (let x = 0; x < 100; x++) {
      const t = toneBand(x * gradPerPx * 0.1, 4, tones, soft);
      if (!tones.includes(t)) between += 0.1;
    }
    expect(between).toBeLessThanOrEqual(3 * CONFIG.LENS_BAND_EDGE_PX + 1e-6); // 3 edges
  });

  it('the wobble frame changes 3 to 6 times a second and is constant inside a frame', () => {
    expect(CONFIG.LENS_WOBBLE_HZ).toBeGreaterThanOrEqual(3);
    expect(CONFIG.LENS_WOBBLE_HZ).toBeLessThanOrEqual(6);
    let changes = 0;
    let last = wobbleFrame(0);
    for (let ms = 1; ms <= 1000; ms++) {
      const f = wobbleFrame(ms);
      if (f !== last) changes++;
      last = f;
    }
    expect(changes).toBeGreaterThanOrEqual(3);
    expect(changes).toBeLessThanOrEqual(6);
    expect(wobbleFrame(1)).toBe(wobbleFrame(240));
    expect(CONFIG.LENS_WOBBLE_VARIANTS).toBeGreaterThanOrEqual(2);
    expect(new Set([0, 1, 2, 3].map((f) => wobbleSeed(f))).size).toBeGreaterThanOrEqual(2);
  });

  it('the shader no longer has Kuwahara or quantise passes', () => {
    expect(lensSrc).not.toMatch(/kuwahara/i);
    expect(lensSrc).not.toContain('vec3 mean[');
    expect(lensSrc).not.toContain('u_levels');
    expect(lensSrc).not.toContain('SMOOTH_FRAG');
  });

  it('every uniform the renderer sets is in a link() uniform list', () => {
    const listed = new Set<string>();
    for (const m of lensSrc.matchAll(/\[\s*((?:'u_\w+',?\s*)+)\]/g)) for (const n of m[1].matchAll(/'(u_\w+)'/g)) listed.add(n[1]);
    const used = [...lensSrc.matchAll(/\b(?:c|pp|baseP|pg\.prog)\.u\.(u_\w+)/g)].map((m) => m[1]);
    expect(used.length).toBeGreaterThan(20);
    for (const u of used) expect(listed.has(u), u).toBe(true);
  });

  it('every uniform the renderer lists is declared in the GLSL', () => {
    const declared = new Set([...lensSrc.matchAll(/uniform\s+\w+\s+(u_\w+)/g)].map((m) => m[1]));
    for (const m of lensSrc.matchAll(/\[\s*((?:'u_\w+',?\s*)+)\]/g)) {
      for (const n of m[1].matchAll(/'(u_\w+)'/g)) expect(declared.has(n[1]), n[1]).toBe(true);
    }
  });
});
