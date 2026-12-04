import { describe, expect, it } from 'vitest';
import { resolveSrcParam } from '../../src/video/source';

const O = 'https://example.github.io';
const B = '/doodle-mirror/';
const r = (q: string): string | null => resolveSrcParam(q, O, B);

describe('resolveSrcParam', () => {
  it('returns null without the param', () => {
    expect(r('')).toBeNull();
    expect(r('?air=1')).toBeNull();
    expect(r('?src=')).toBeNull();
  });
  it('resolves relative paths against the base url', () => {
    expect(r('?src=clips/a.mp4')).toBe(`${O}/doodle-mirror/clips/a.mp4`);
    expect(r('?src=./a.webm')).toBe(`${O}/doodle-mirror/a.webm`);
    expect(r('?src=%2Fother%2Fa.mp4')).toBe(`${O}/other/a.mp4`);
  });
  it('accepts a same-origin absolute url', () => {
    expect(r(`?src=${encodeURIComponent(O + '/doodle-mirror/a.mp4')}`)).toBe(`${O}/doodle-mirror/a.mp4`);
  });
  it('rejects other origins and tricks', () => {
    for (const bad of [
      'https://evil.example/a.mp4',
      '//evil.example/a.mp4',
      '/\\evil.example/a.mp4',
      'http://example.github.io/a.mp4',
      'https://example.github.io.evil.example/a.mp4',
      'https://user:pw@example.github.io/a.mp4',
      'javascript:alert(1)',
      'data:video/mp4;base64,AAAA',
      'blob:https://example.github.io/abc',
      'file:///etc/passwd',
      'ftp://example.github.io/a.mp4',
    ]) {
      expect(r(`?src=${encodeURIComponent(bad)}`), bad).toBeNull();
    }
  });
  it('rejects control characters and very long values', () => {
    expect(r('?src=a%0A.mp4')).toBeNull();
    expect(r(`?src=${'a'.repeat(600)}`)).toBeNull();
  });
  it('works with a root base', () => {
    expect(resolveSrcParam('?src=a.mp4', 'http://localhost:5173', '/')).toBe('http://localhost:5173/a.mp4');
  });
});
