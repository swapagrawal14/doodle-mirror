import { describe, expect, it } from 'vitest';
import { VIDEO_FAILED_MESSAGE, cameraMessage, canRetry, classifyCameraError } from '../../src/camera/errors';

describe('camera errors', () => {
  it('classifies getUserMedia error names', () => {
    expect(classifyCameraError('NotAllowedError')).toBe('denied');
    expect(classifyCameraError('SecurityError')).toBe('denied');
    expect(classifyCameraError('NotReadableError')).toBe('busy');
    expect(classifyCameraError('NotFoundError')).toBe('unavailable');
    expect(classifyCameraError('OverconstrainedError')).toBe('unavailable');
    expect(classifyCameraError('')).toBe('unavailable');
  });

  it('an insecure page wins over the error name', () => {
    expect(classifyCameraError('NotAllowedError', false)).toBe('insecure');
  });

  it('every message is distinct and mentions the video file fallback (except insecure retry)', () => {
    const kinds = ['denied', 'busy', 'unavailable', 'insecure'] as const;
    const texts = kinds.map((k) => cameraMessage(k));
    expect(new Set(texts).size).toBe(4);
    for (const t of texts) expect(t).toContain('video file');
    expect(cameraMessage('denied')).toContain('Try again');
  });

  it('a failed video file has its own message', () => {
    expect(cameraMessage('unavailable', true)).toBe(VIDEO_FAILED_MESSAGE);
  });

  it('retry is offered except on an insecure page', () => {
    expect(canRetry('denied')).toBe(true);
    expect(canRetry('insecure')).toBe(false);
  });
});
