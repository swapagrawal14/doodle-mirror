import { describe, expect, it } from 'vitest';
import { copyMirrored, createTrackingResult } from '../../src/tracking/types';

describe('tracking types', () => {
  it('mirrors x and reuses the destination array', () => {
    const r = createTrackingResult();
    const pose = r.pose;
    copyMirrored([{ x: 0.25, y: 0.5, z: 0.1, visibility: 0.9 }], pose);
    expect(pose[0]).toEqual({ x: 0.75, y: 0.5, z: 0.1, visibility: 0.9 });
    expect(r.pose).toBe(pose);
    expect(pose).toHaveLength(33);
    expect(r.face.landmarks).toHaveLength(478);
  });
  it('defaults visibility to 1 when absent', () => {
    const r = createTrackingResult();
    copyMirrored([{ x: 0, y: 0, z: 0 }], r.hands[0].landmarks);
    expect(r.hands[0].landmarks[0].visibility).toBe(1);
  });
});

describe('copyMirrored with the mirror flag', () => {
  it('keeps x as is for the back camera', () => {
    const { pose } = createTrackingResult();
    copyMirrored([{ x: 0.25, y: 0.5, z: 0 }], pose, false);
    expect(pose[0].x).toBe(0.25);
    copyMirrored([{ x: 0.25, y: 0.5, z: 0 }], pose, true);
    expect(pose[0].x).toBe(0.75);
  });
});
