import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const src = readFileSync('src/render/lens.ts', 'utf8');

describe('lens mirror wiring', () => {
  it('mirrors in the shader only when u_mirror is set, and defaults to the selfie mirror', () => {
    expect(src).not.toMatch(/u_mirror > 0\.5 \? 1\.0 - /); // the flip lives in the shared videoU helper
    expect(src.match(/videoU\(uv\.x, u_mirror\)/g)?.length).toBe(3); // base pass cam(), compose maskAt() and camAt()
    expect(src).toMatch(/mirror = true/);
  });
  it('sets u_mirror in both passes from the renderer flag', () => {
    expect(src.match(/gl\.uniform1f\([\w.]+\.u\.u_mirror, this\.mirror \? 1 : 0\)/g)?.length).toBe(2);
  });
});
