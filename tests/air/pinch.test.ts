import { describe, expect, it } from 'vitest';
import { PinchDetector, pinchRatio } from '../../src/air/pinch';
import { openHand, withPinch } from './helpers';

describe('pinchRatio', () => {
  it('is thumb to index distance over hand size', () => {
    expect(pinchRatio(withPinch(openHand(), 0.2), 1)).toBeCloseTo(0.2, 5);
  });
  it('is scale invariant', () => {
    const a = withPinch(openHand(), 0.3);
    const b = a.map((p) => ({ x: p.x * 0.5, y: p.y * 0.5 }));
    expect(pinchRatio(b, 1)).toBeCloseTo(pinchRatio(a, 1), 5);
  });
});

describe('PinchDetector', () => {
  it('puts the pen down below the on threshold and lifts above the off threshold', () => {
    const d = new PinchDetector(0.3, 0.5);
    expect(d.update(0.2)).toBe(true);
    expect(d.update(0.6)).toBe(false);
  });
  it('holds its state between the thresholds (hysteresis)', () => {
    const d = new PinchDetector(0.3, 0.5);
    expect(d.update(0.4)).toBe(false);
    d.update(0.2);
    expect(d.update(0.4)).toBe(true);
    d.update(0.6);
    expect(d.update(0.4)).toBe(false);
  });
  it('lifts when the hand is lost', () => {
    const d = new PinchDetector(0.3, 0.5);
    d.update(0.1);
    expect(d.update(null)).toBe(false);
  });
});
