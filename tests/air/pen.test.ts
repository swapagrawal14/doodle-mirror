import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { AirPen } from '../../src/air/pen';
import { fistHand, openHand, withPinch } from './helpers';

function slide(lm: ReturnType<typeof openHand>, dx: number) {
  return lm.map((p) => ({ x: p.x + dx, y: p.y }));
}

describe('AirPen', () => {
  it('draws while pinching and lifts when the hand opens', () => {
    const pen = new AirPen();
    let t = 0;
    for (let i = 0; i < 10; i++) pen.update(slide(withPinch(openHand(), 0.1), i * 0.03), 1, (t += 33));
    expect(pen.store.drawing).toBe(true);
    expect(pen.store.strokes[0].points.length).toBeGreaterThan(3);
    pen.update(openHand(), 1, (t += 33));
    expect(pen.store.drawing).toBe(false);
    expect(pen.store.strokes[0].endMs).toBe(t);
  });
  it('does not draw with an open hand', () => {
    const pen = new AirPen();
    for (let i = 0; i < 10; i++) pen.update(slide(openHand(), i * 0.03), 1, i * 33);
    expect(pen.store.strokes).toHaveLength(0);
  });
  it('starts a new stroke with the current colour and brush', () => {
    const pen = new AirPen();
    pen.color = '#123456';
    pen.brush = 'glow';
    pen.update(withPinch(openHand(), 0.1), 1, 0);
    expect(pen.store.strokes[0]).toMatchObject({ color: '#123456', brush: 'glow' });
  });
  it('clears after a 1 s fist and only then', () => {
    const pen = new AirPen();
    pen.update(withPinch(openHand(), 0.1), 1, 0);
    expect(pen.store.strokes).toHaveLength(1);
    pen.update(fistHand(), 1, 100);
    pen.update(fistHand(), 1, 100 + CONFIG.AIR_FIST_HOLD_MS - 1);
    expect(pen.store.strokes).toHaveLength(1);
    pen.update(fistHand(), 1, 100 + CONFIG.AIR_FIST_HOLD_MS);
    expect(pen.store.strokes).toHaveLength(0);
    expect(pen.cleared).toBe(true);
  });
  it('fades strokes after 8 s unless keep is on', () => {
    const fade = CONFIG.AIR_FADE_AFTER_MS + CONFIG.AIR_FADE_MS + 10;
    for (const keep of [false, true]) {
      const pen = new AirPen();
      pen.keep = keep;
      pen.update(withPinch(openHand(), 0.1), 1, 0);
      pen.update(openHand(), 1, 50);
      pen.update(openHand(), 1, 50 + fade);
      expect(pen.store.strokes).toHaveLength(keep ? 1 : 0);
    }
  });
  it('lifts the pen when the hand disappears', () => {
    const pen = new AirPen();
    pen.update(withPinch(openHand(), 0.1), 1, 0);
    pen.update(null, 1, 33);
    expect(pen.store.drawing).toBe(false);
    expect(pen.hasCursor).toBe(false);
  });
});
