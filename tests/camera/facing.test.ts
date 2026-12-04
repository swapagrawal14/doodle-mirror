import { describe, expect, it } from 'vitest';
import { cameraAttempts, canSwitchCamera, mirrorX, nextDeviceId, resolveFacing, shouldMirror, toggleFacing, videoConstraints } from '../../src/camera/facing';

describe('camera facing', () => {
  it('toggles between front and back', () => {
    expect(toggleFacing('user')).toBe('environment');
    expect(toggleFacing('environment')).toBe('user');
  });

  it('mirrors the front camera and video files, not the back camera', () => {
    expect(shouldMirror('user')).toBe(true);
    expect(shouldMirror('environment')).toBe(false);
    expect(shouldMirror('environment', 'file')).toBe(true);
  });

  it('prefers what the track reports', () => {
    expect(resolveFacing('environment', 'user')).toBe('environment');
    expect(resolveFacing(undefined, 'environment')).toBe('environment');
    expect(resolveFacing('left', 'user')).toBe('user');
  });

  it('builds constraints: deviceId wins, facingMode is ideal', () => {
    expect(videoConstraints({ facing: 'environment' }).facingMode).toEqual({ ideal: 'environment' });
    const c = videoConstraints({ facing: 'user', deviceId: 'abc' });
    expect(c.deviceId).toEqual({ exact: 'abc' });
    expect(c.facingMode).toBeUndefined();
  });

  it('asks for 1280x720 ideal at 30 fps first', () => {
    const c = videoConstraints({ facing: 'user' });
    expect(c.width).toEqual({ ideal: 1280 });
    expect(c.height).toEqual({ ideal: 720 });
    expect(c.frameRate).toEqual({ ideal: 30, max: 30 });
  });

  it('falls back 1280x720, 960x540, 640x480, all at 30 fps', () => {
    const list = cameraAttempts({ facing: 'user' });
    expect(list.map((c) => [c.width, c.height])).toEqual([
      [{ min: 1280, ideal: 1280 }, { min: 720, ideal: 720 }],
      [{ ideal: 960 }, { ideal: 540 }],
      [{ ideal: 640 }, { ideal: 480 }],
    ]);
    for (const c of list) {
      expect(c.frameRate).toEqual({ ideal: 30, max: 30 });
      expect(c.facingMode).toEqual({ ideal: 'user' });
    }
  });

  it('keeps the exact deviceId on every rung', () => {
    const list = cameraAttempts({ facing: 'environment', deviceId: 'abc' });
    expect(list).toHaveLength(3);
    for (const c of list) {
      expect(c.deviceId).toEqual({ exact: 'abc' });
      expect(c.facingMode).toBeUndefined();
    }
  });

  it('mirrors x only when asked', () => {
    expect(mirrorX(0.2, true)).toBeCloseTo(0.8);
    expect(mirrorX(0.2, false)).toBe(0.2);
  });

  it('cycles devices', () => {
    expect(nextDeviceId(['a', 'b', 'c'], 'a')).toBe('b');
    expect(nextDeviceId(['a', 'b', 'c'], 'c')).toBe('a');
    expect(nextDeviceId(['a', 'b'], null)).toBe('a');
    expect(nextDeviceId(['a'], 'a')).toBeNull();
  });

  it('shows the switch only with 2+ cameras and no file', () => {
    expect(canSwitchCamera(2, false)).toBe(true);
    expect(canSwitchCamera(1, false)).toBe(false);
    expect(canSwitchCamera(3, true)).toBe(false);
  });
});
