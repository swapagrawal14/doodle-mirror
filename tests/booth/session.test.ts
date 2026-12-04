import { describe, expect, it } from 'vitest';
import { IDLE, cancel, countdownValue, isBusy, shotTaken, startSession, tick, type BoothOptions } from '../../src/booth/session';

const O: BoothOptions = { countdownS: 3, burstCountdownS: 1, burstShots: 4 };

describe('booth session', () => {
  it('counts 3, 2, 1 then fires', () => {
    const s = startSession('single', 1000, O);
    expect(countdownValue(s, 1000)).toBe(3);
    expect(countdownValue(s, 1999)).toBe(3);
    expect(countdownValue(s, 2000)).toBe(2);
    expect(countdownValue(s, 3500)).toBe(1);
    expect(tick(s, 3999).phase).toBe('counting');
    expect(countdownValue(s, 4000)).toBe(0);
    expect(tick(s, 4000).phase).toBe('capture');
  });

  it('a single shot finishes after one capture', () => {
    const c = tick(startSession('single', 0, O), 3000);
    expect(shotTaken(c, 3100, O)).toEqual({ state: IDLE, finished: true });
  });

  it('a burst takes 4 shots with the short countdown between', () => {
    let s = startSession('burst', 0, O);
    let now = 3000;
    for (let i = 0; i < 4; i++) {
      s = tick(s, now);
      expect(s.phase).toBe('capture');
      const r = shotTaken(s, now, O);
      s = r.state;
      expect(r.finished).toBe(i === 3);
      if (!r.finished) {
        expect(countdownValue(s, now)).toBe(1);
        now += 1000;
      }
    }
    expect(s.phase).toBe('idle');
  });

  it('does not fire early and ignores shotTaken outside capture', () => {
    const s = startSession('burst', 0, O);
    expect(tick(s, 2999)).toBe(s);
    expect(shotTaken(s, 0, O)).toEqual({ state: s, finished: false });
  });

  it('cancel returns to idle and idle is not busy', () => {
    expect(isBusy(startSession('single', 0, O))).toBe(true);
    expect(cancel()).toBe(IDLE);
    expect(isBusy(IDLE)).toBe(false);
    expect(countdownValue(IDLE, 5)).toBe(0);
  });

  it('never has fewer than one shot', () => {
    const s = startSession('burst', 0, { ...O, burstShots: 0 });
    expect(s.phase === 'counting' && s.shots).toBe(1);
  });
});
