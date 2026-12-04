import { describe, expect, it } from 'vitest';
import { BodyClipState, aboveNeckQuad, clipHysteresis, clipWeight, isClipKind, neckHeight, visibleItemAlpha } from '../../src/lens/body-clip';

/** 10 x 10 mask, person in the left half (columns 0..4) unmirrored. */
function halfMask(): Uint8Array {
  const m = new Uint8Array(100);
  for (let y = 0; y < 10; y++) for (let x = 0; x < 5; x++) m[y * 10 + x] = 255;
  return m;
}

describe('clipWeight', () => {
  const m = halfMask();
  it('is 1 over the person and 0 off it', () => {
    expect(clipWeight(m, 10, 10, false, 20, 10, 30, 40, 0, 100, 100)).toBe(1);
    expect(clipWeight(m, 10, 10, false, 80, 10, 30, 40, 0, 100, 100)).toBe(0);
  });
  it('flips the lookup when mirrored (mask is the unmirrored frame)', () => {
    expect(clipWeight(m, 10, 10, true, 80, 10, 30, 40, 0, 100, 100)).toBe(1);
    expect(clipWeight(m, 10, 10, true, 20, 10, 30, 40, 0, 100, 100)).toBe(0);
  });
  it('is partial when the box straddles the edge', () => {
    const w = clipWeight(m, 10, 10, false, 50, 10, 60, 40, 0, 100, 100);
    expect(w).toBeGreaterThan(0.3);
    expect(w).toBeLessThan(0.7);
  });
  it('is 0 for an empty mask', () => {
    expect(clipWeight(new Uint8Array(0), 0, 0, false, 10, 10, 10, 10, 0, 100, 100)).toBe(0);
  });
});

describe('clip decision', () => {
  it('has hysteresis', () => {
    expect(clipHysteresis(false, 0.3)).toBe(false);
    expect(clipHysteresis(false, 0.5)).toBe(true);
    expect(clipHysteresis(true, 0.3)).toBe(true);
    expect(clipHysteresis(true, 0.1)).toBe(false);
  });
  it('is disabled with no mask yet, so the item draws as before', () => {
    const s = new BodyClipState(4);
    expect(s.decide(0, null, 1)).toBe(false);
    expect(s.isOn(0)).toBe(false);
  });
  it('turns on with a mask and keeps state per item', () => {
    const s = new BodyClipState(4);
    const mask = new Uint8Array(1);
    expect(s.decide(0, mask, 0.9)).toBe(true);
    expect(s.decide(1, mask, 0.0)).toBe(false);
    expect(s.decide(0, mask, 0.25)).toBe(true);
    s.decide(0, null, 0);
    expect(s.isOn(0)).toBe(false);
  });
  it('clips only collar and torso', () => {
    expect(isClipKind('collar')).toBe(true);
    expect(isClipKind('torso')).toBe(true);
    expect(isClipKind('hood')).toBe(false);
    expect(isClipKind('hat')).toBe(false);
  });
});

describe('compositing maths', () => {
  it('removes item pixels outside the mask', () => {
    expect(visibleItemAlpha(1, 0, false, true)).toBe(0);
    expect(visibleItemAlpha(1, 1, false, true)).toBe(1);
  });
  it('leaves an unclipped item unchanged', () => {
    expect(visibleItemAlpha(0.8, 0, false, false)).toBe(0.8);
    expect(visibleItemAlpha(0.8, 1, true, false)).toBe(0.8);
  });
  it('keeps hair above the neck line over the item', () => {
    expect(visibleItemAlpha(1, 1, true, true)).toBe(0);
  });
  it('quad covers the side above the neck line', () => {
    const q = new Float64Array(8);
    aboveNeckQuad(100, 200, 0, 1000, q);
    expect(q[5]).toBeLessThan(200);
    expect(q[7]).toBeLessThan(200);
    expect(neckHeight(100, 150, 100, 200, 0)).toBeGreaterThan(0);
    expect(neckHeight(100, 250, 100, 200, 0)).toBeLessThan(0);
  });
  it('rolled head: up axis rotates with the roll', () => {
    const roll = Math.PI / 2; // clockwise: up points to screen right
    expect(neckHeight(150, 200, 100, 200, roll)).toBeGreaterThan(0);
    const q = new Float64Array(8);
    aboveNeckQuad(100, 200, roll, 1000, q);
    expect(q[4]).toBeGreaterThan(100);
  });
  it('reuses buffers: the quad is written in place', () => {
    const q = new Float64Array(8);
    aboveNeckQuad(1, 2, 0.1, 10, q);
    const first = q.slice();
    aboveNeckQuad(1, 2, 0.1, 10, q);
    expect(Array.from(q)).toEqual(Array.from(first));
  });
});
