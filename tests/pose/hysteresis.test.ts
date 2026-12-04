import { describe, expect, it } from 'vitest';
import type { PoseId } from '../../src/assets/manifest';
import { CONFIG } from '../../src/config';
import { createScores, type PoseScores } from '../../src/pose/classifier';
import { Hysteresis } from '../../src/pose/hysteresis';
import { createPrng } from '../../src/util/math';

function scores(winner: PoseId, win = 0.9, rest = 0.1): PoseScores {
  const s = createScores();
  for (const k of Object.keys(s) as PoseId[]) s[k] = rest;
  s[winner] = win;
  return s;
}

const idleScores = (): PoseScores => scores('idle', 0.9, 0.05);

describe('Hysteresis', () => {
  it('starts idle and stays idle on idle scores', () => {
    const h = new Hysteresis();
    for (let i = 0; i < 50; i++) expect(h.update(idleScores()).pose).toBe('idle');
  });

  it('switches after a steady candidate, within 400 ms at 30 fps', () => {
    const h = new Hysteresis();
    let switchedAt = -1;
    for (let frame = 1; frame <= 30; frame++) {
      if (h.update(scores('wave')).changed) {
        switchedAt = frame;
        break;
      }
    }
    expect(switchedAt).toBeGreaterThan(0);
    expect((switchedAt / CONFIG.FPS) * 1000).toBeLessThanOrEqual(400);
    expect(h.current).toBe('wave');
  });

  it('never flips on jitter that does not hold for CONFIRM_FRAMES', () => {
    const h = new Hysteresis();
    for (let i = 0; i < 200; i++) {
      // Wave wins for one frame short of confirm, then idle for 1.
      const s = i % CONFIG.CONFIRM_FRAMES === CONFIG.CONFIRM_FRAMES - 1 ? idleScores() : scores('wave');
      expect(h.update(s).changed).toBe(false);
    }
    expect(h.current).toBe('idle');
  });

  it('never flips on random noise around a close call', () => {
    const rand = createPrng(7);
    const h = new Hysteresis();
    for (let i = 0; i < 500; i++) {
      const s = createScores();
      s.idle = 0.5 + (rand() - 0.5) * 0.1;
      s.wave = 0.5 + (rand() - 0.5) * 0.1; // never beats idle by the 0.15 margin
      expect(h.update(s).changed).toBe(false);
    }
  });

  it('ignores a candidate that does not beat the current pose by the margin', () => {
    const h = new Hysteresis();
    const s = scores('idle', 0.5, 0.1);
    s.wave = 0.6;
    for (let i = 0; i < 60; i++) h.update(s);
    expect(h.current).toBe('idle');
  });

  it('respects the minimum hold after a switch', () => {
    const h = new Hysteresis();
    while (!h.update(scores('wave')).changed);
    expect(h.current).toBe('wave');
    let frames = 0;
    let changed = false;
    while (!changed && frames < 100) {
      frames++;
      changed = h.update(scores('point')).changed;
    }
    // Confirm frames are satisfied sooner, but the hold keeps wave on screen.
    expect(frames).toBe(CONFIG.MIN_HOLD_FRAMES + 1);
    expect(h.current).toBe('point');
  });

  it('shows each pose for at least MIN_HOLD_FRAMES even when scores flip every frame block', () => {
    const h = new Hysteresis();
    let shown = 0;
    let last: PoseId = h.current;
    const runs: number[] = [];
    for (let i = 0; i < 300; i++) {
      const target: PoseId = Math.floor(i / 7) % 2 === 0 ? 'wave' : 'point';
      const { pose } = h.update(scores(target));
      if (pose !== last) {
        if (shown > 0 && last !== 'idle') runs.push(shown);
        shown = 0;
        last = pose;
      }
      shown++;
    }
    for (const r of runs) expect(r).toBeGreaterThanOrEqual(CONFIG.MIN_HOLD_FRAMES);
  });

  it('returns to idle after tracking is lost for more than 0.5 s, ignoring min hold', () => {
    const h = new Hysteresis();
    for (let i = 0; i < 20; i++) h.update(scores('wave'));
    expect(h.current).toBe('wave');
    const lostLimit = Math.round(CONFIG.LOST_TO_IDLE_SECONDS * CONFIG.FPS);
    for (let i = 0; i < lostLimit; i++) expect(h.update(null).pose).toBe('wave');
    const r = h.update(null);
    expect(r.pose).toBe('idle');
    expect(r.changed).toBe(true);
  });

  it('a short tracking dropout does not change the pose', () => {
    const h = new Hysteresis();
    for (let i = 0; i < 20; i++) h.update(scores('wave'));
    for (let i = 0; i < 5; i++) h.update(null);
    expect(h.update(scores('wave')).pose).toBe('wave');
  });
});
