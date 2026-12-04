import { describe, expect, it } from 'vitest';
import { FpsMeter } from '../../src/tracking/fps-meter';

describe('FpsMeter', () => {
  it('is 0 before two events', () => {
    const m = new FpsMeter(0.1);
    expect(m.fps).toBe(0);
    m.tick(0);
    expect(m.fps).toBe(0);
  });
  it('converges to the event rate', () => {
    const m = new FpsMeter(0.2);
    for (let i = 0; i < 100; i++) m.tick(i * (1000 / 30));
    expect(m.fps).toBeCloseTo(30, 1);
  });
  it('follows a rate change', () => {
    const m = new FpsMeter(0.2);
    let t = 0;
    for (let i = 0; i < 50; i++) m.tick((t += 16.7));
    for (let i = 0; i < 100; i++) m.tick((t += 50));
    expect(m.fps).toBeCloseTo(20, 0);
  });
  it('restarts after a long gap', () => {
    const m = new FpsMeter(0.2);
    m.tick(0);
    m.tick(33);
    m.tick(5000);
    expect(m.fps).toBe(0);
  });
});
