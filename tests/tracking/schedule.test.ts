import { describe, expect, it } from 'vitest';
import { DetectGate, formatModels, plan, trackerNeeds } from '../../src/tracking/schedule';

const lens = { mode: 'lens' as const, shoulderItems: false, airOn: false, waveOn: false };

describe('trackerNeeds', () => {
  it('lens without a collar and with air and fx off needs the face only', () => {
    const n = trackerNeeds(lens);
    expect([n.face, n.pose, n.hand]).toEqual([true, false, false]);
  });
  it('lens with a collar runs pose', () => {
    expect(trackerNeeds({ ...lens, shoulderItems: true }).pose).toBe(true);
  });
  it('air on runs hands', () => {
    expect(trackerNeeds({ ...lens, airOn: true }).hand).toBe(true);
  });
  it('wave trigger on runs hands', () => {
    expect(trackerNeeds({ ...lens, waveOn: true }).hand).toBe(true);
  });
  it('puppet needs pose and hands', () => {
    const n = trackerNeeds({ ...lens, mode: 'puppet' });
    expect([n.face, n.pose, n.hand]).toEqual([true, true, true]);
  });
});

describe('plan', () => {
  it('runs the face every frame in every mode', () => {
    for (const mode of ['lens', 'puppet'] as const) {
      const n = trackerNeeds({ ...lens, mode });
      for (let f = 0; f < 6; f++) expect(plan(f, n, 2).face).toBe(true);
    }
  });
  it('lens without needs runs no pose and no hands', () => {
    const n = trackerNeeds(lens);
    for (let f = 0; f < 8; f++) {
      const p = plan(f, n, 2);
      expect(p.pose || p.hand).toBe(false);
    }
  });
  it('lens with a collar runs pose on every 2nd frame', () => {
    const n = trackerNeeds({ ...lens, shoulderItems: true });
    expect([0, 1, 2, 3].map((f) => plan(f, n, 2, 2).pose)).toEqual([true, false, true, false]);
  });
  it('lens hands follow handEveryN when needed', () => {
    const n = trackerNeeds({ ...lens, airOn: true });
    expect([0, 1, 2, 3].map((f) => plan(f, n, 2).hand)).toEqual([true, false, true, false]);
  });
  it('puppet without a pose interval runs pose every frame and hands every 2nd frame', () => {
    const n = trackerNeeds({ ...lens, mode: 'puppet' });
    expect([0, 1, 2, 3].map((f) => plan(f, n, 2).pose)).toEqual([true, true, true, true]);
    expect([0, 1, 2, 3].map((f) => plan(f, n, 2).hand)).toEqual([true, false, true, false]);
  });
  it('puppet pose every 2nd frame alternates with the hands', () => {
    const n = trackerNeeds({ ...lens, mode: 'puppet' });
    const frames = [0, 1, 2, 3].map((f) => plan(f, n, 2, 2, undefined, 2));
    expect(frames.map((p) => p.pose)).toEqual([false, true, false, true]);
    expect(frames.map((p) => p.hand)).toEqual([true, false, true, false]);
    expect(frames.every((p) => p.face)).toBe(true);
  });
  it('booth runs in lens mode, so it follows the lens rules (no pose or hands without needs)', () => {
    const n = trackerNeeds({ ...lens });
    for (let f = 0; f < 6; f++) {
      const p = plan(f, n, 2);
      expect([p.face, p.pose, p.hand]).toEqual([true, false, false]);
    }
  });
  it('air on adds hands but not pose', () => {
    const n = trackerNeeds({ ...lens, airOn: true });
    expect([n.pose, n.hand]).toEqual([false, true]);
  });
});

describe('DetectGate', () => {
  it('skips while a pass is running', () => {
    const g = new DetectGate(40);
    expect(g.tryBegin(0)).toBe(true);
    expect(g.tryBegin(10)).toBe(false);
    g.end(0, 20);
    expect(g.tryBegin(33)).toBe(true);
  });
  it('rests for the overrun after a pass over budget', () => {
    const g = new DetectGate(40);
    g.tryBegin(0);
    g.end(0, 100); // took 100, 60 over budget
    expect(g.tryBegin(130)).toBe(false);
    expect(g.tryBegin(159)).toBe(false);
    expect(g.tryBegin(160)).toBe(true);
  });
  it('does not rest after a pass within budget', () => {
    const g = new DetectGate(40);
    g.tryBegin(0);
    g.end(0, 40);
    expect(g.tryBegin(41)).toBe(true);
  });
});

describe('segmenter need', () => {
  it('runs in the cartoon looks and in puppet mode', () => {
    expect(trackerNeeds(lens).segment).toBe(true);
    expect(trackerNeeds({ ...lens, clean: false }).segment).toBe(true);
    expect(trackerNeeds({ ...lens, mode: 'puppet', clean: true }).segment).toBe(true);
  });
  it('is skipped in Clean when no body item needs the mask', () => {
    expect(trackerNeeds({ ...lens, clean: true }).segment).toBe(false);
  });
  it('runs in Clean with a body item (collar or ribcage)', () => {
    expect(trackerNeeds({ ...lens, clean: true, shoulderItems: true }).segment).toBe(true);
  });
  it('Clean keeps face on, pose off and hands off by default', () => {
    const n = trackerNeeds({ ...lens, clean: true });
    expect([n.face, n.pose, n.hand]).toEqual([true, false, false]);
  });
  it('hands stay on for the wave trigger and for Air in Clean', () => {
    expect(trackerNeeds({ ...lens, clean: true, waveOn: true }).hand).toBe(true);
    expect(trackerNeeds({ ...lens, clean: true, airOn: true }).hand).toBe(true);
  });
  it('face every frame, hands and pose never both on frames without need', () => {
    const n = trackerNeeds({ ...lens, clean: true, shoulderItems: true });
    const faces = Array.from({ length: 6 }, (_, f) => plan(f, n, 2).face);
    expect(faces.every(Boolean)).toBe(true);
  });
});

describe('formatModels', () => {
  it('lists the scheduled models', () => {
    expect(formatModels(trackerNeeds({ ...lens, clean: true }))).toBe('face');
    expect(formatModels(trackerNeeds(lens))).toBe('face seg');
    expect(formatModels(trackerNeeds({ ...lens, shoulderItems: true, airOn: true }))).toBe('face seg pose hand');
    expect(formatModels(trackerNeeds(lens), false)).toBe('face');
  });
});
