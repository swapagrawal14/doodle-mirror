import { describe, expect, it } from 'vitest';
import { blendChannel, multiplyChannel, paintPasses, softLightChannel } from '../../src/lens/paint-blend';

describe('multiply', () => {
  it('multiplies and never lightens', () => {
    expect(multiplyChannel(0.8, 0.5)).toBeCloseTo(0.4);
    expect(multiplyChannel(0.8, 1)).toBeCloseTo(0.8);
    expect(multiplyChannel(0.8, 0)).toBe(0);
  });
});

describe('soft light', () => {
  it('leaves the backdrop unchanged for a mid grey source', () => {
    for (const b of [0, 0.1, 0.3, 0.6, 1]) expect(softLightChannel(b, 0.5)).toBeCloseTo(b);
  });
  it('darkens for a dark source and lightens for a light one', () => {
    expect(softLightChannel(0.6, 0.1)).toBeLessThan(0.6);
    expect(softLightChannel(0.6, 0.9)).toBeGreaterThan(0.6);
  });
  it('matches the W3C formula at known points', () => {
    expect(softLightChannel(0.5, 1)).toBeCloseTo(0.5 + (Math.sqrt(0.5) - 0.5));
    expect(softLightChannel(0.2, 1)).toBeCloseTo(0.2 + (((16 * 0.2 - 12) * 0.2 + 4) * 0.2 - 0.2));
    expect(softLightChannel(0.5, 0)).toBeCloseTo(0.25);
  });
  it('keeps black and white fixed', () => {
    expect(softLightChannel(0, 0.2)).toBe(0);
    expect(softLightChannel(1, 0.9)).toBeCloseTo(1);
  });
});

describe('blendChannel', () => {
  it('shows the backdrop where the paint is clear and the blend where solid', () => {
    expect(blendChannel('multiply', 0.8, 0.5, 0)).toBeCloseTo(0.8);
    expect(blendChannel('multiply', 0.8, 0.5, 1)).toBeCloseTo(0.4);
    expect(blendChannel('soft-light', 0.8, 0.5, 0.5)).toBeCloseTo(0.8);
  });
});

describe('paintPasses', () => {
  it('draws a blended pass then a weaker plain pass', () => {
    const p = paintPasses(0.8, 'soft-light', 0.5);
    expect(p).toEqual([
      { op: 'soft-light', alpha: 0.8 },
      { op: 'source-over', alpha: 0.4 },
    ]);
  });
  it('draws nothing at zero opacity and clamps', () => {
    expect(paintPasses(0, 'multiply', 0.5)).toEqual([]);
    expect(paintPasses(5, 'multiply', 0)).toEqual([{ op: 'multiply', alpha: 1 }]);
  });
});
