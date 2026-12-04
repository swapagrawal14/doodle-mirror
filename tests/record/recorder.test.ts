import { describe, expect, it } from 'vitest';
import { CONFIG } from '../../src/config';
import { clipFilename, extensionForMime, pickMimeType, pickRecordSource, remainingSeconds } from '../../src/record/recorder';

describe('pickMimeType', () => {
  it('prefers vp9, then vp8, then mp4', () => {
    expect(pickMimeType(() => true)).toBe('video/webm;codecs=vp9,opus');
    expect(pickMimeType((m) => !m.includes('vp9'))).toBe('video/webm;codecs=vp8,opus');
    expect(pickMimeType((m) => m === 'video/mp4')).toBe('video/mp4');
  });
  it('returns null when nothing is supported', () => {
    expect(pickMimeType(() => false)).toBeNull();
  });
});

describe('clip naming and countdown', () => {
  it('names clips doodle-mirror-<timestamp> with the right extension', () => {
    const d = new Date('2025-12-04T09:08:07.123Z');
    expect(clipFilename(d, 'video/webm;codecs=vp9,opus')).toBe('doodle-mirror-2025-12-04-09-08-07.webm');
    expect(clipFilename(d, 'video/mp4')).toMatch(/^doodle-mirror-.*\.mp4$/);
    expect(extensionForMime('video/mp4;codecs=avc1')).toBe('mp4');
    expect(extensionForMime('video/webm')).toBe('webm');
  });
  it('counts down from 30 s and stops at 0', () => {
    expect(remainingSeconds(0)).toBe(CONFIG.RECORD_MAX_SECONDS);
    expect(remainingSeconds(1)).toBe(30);
    expect(remainingSeconds(1001)).toBe(29);
    expect(remainingSeconds(29_999)).toBe(1);
    expect(remainingSeconds(30_000)).toBe(0);
    expect(remainingSeconds(99_000)).toBe(0);
  });
});

describe('pickRecordSource', () => {
  it('records the lens composite in lens mode and the rig stage in puppet mode', () => {
    expect(pickRecordSource('lens', 'lensCanvas', 'stageCanvas')).toBe('lensCanvas');
    expect(pickRecordSource('puppet', 'lensCanvas', 'stageCanvas')).toBe('stageCanvas');
  });
});
