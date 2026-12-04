import { describe, expect, it } from 'vitest';
import { isShareAbort, shareMethod } from '../../src/booth/share';

const file = { name: 'a.png' } as unknown as File;

describe('share decision', () => {
  it('downloads without the Web Share API', () => {
    expect(shareMethod(null, file)).toBe('download');
    expect(shareMethod({}, file)).toBe('download');
    expect(shareMethod({ share: async () => {} }, file)).toBe('download');
  });
  it('downloads when files cannot be shared', () => {
    expect(shareMethod({ share: async () => {}, canShare: () => false }, file)).toBe('download');
    expect(shareMethod({ share: async () => {}, canShare: () => { throw new Error('x'); } }, file)).toBe('download');
  });
  it('shares when canShare accepts the file', () => {
    let seen: File[] | undefined;
    const nav = { share: async () => {}, canShare: (d: { files?: File[] }) => ((seen = d.files), true) };
    expect(shareMethod(nav, file)).toBe('share');
    expect(seen).toEqual([file]);
  });
  it('treats AbortError as a cancel', () => {
    expect(isShareAbort({ name: 'AbortError' })).toBe(true);
    expect(isShareAbort(new Error('x'))).toBe(false);
    expect(isShareAbort(null)).toBe(false);
  });
});
