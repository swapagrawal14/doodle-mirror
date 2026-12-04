import { describe, expect, it } from 'vitest';
import { canSwitchCamera, nextDeviceId, resolveFacing, shouldMirror, toggleFacing, videoConstraints } from '../../src/camera/facing';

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
