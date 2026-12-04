import { CONFIG } from '../config';

/**
 * Validates the ?src= video URL. Only same-origin URLs are accepted (relative paths resolve against the app base, for
 * example /doodle-mirror/), so nothing is ever fetched from a third party. Pure, no DOM.
 */
export function resolveSrcParam(search: string, origin: string, baseUrl: string): string | null {
  const raw = new URLSearchParams(search).get('src');
  if (raw === null) return null;
  const value = raw.trim();
  if (value === '' || value.length > CONFIG.SRC_MAX_LENGTH) return null;
  // Control characters and backslashes are parsed differently by browsers: refuse them rather than guess.
  for (const ch of value) {
    const c = ch.charCodeAt(0);
    if (c < 0x20 || c === 0x7f || ch === '\\') return null;
  }
  let base: URL;
  let url: URL;
  try {
    base = new URL(baseUrl.endsWith('/') ? baseUrl : baseUrl + '/', origin);
    url = new URL(value, base);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  if (url.origin !== base.origin) return null;
  if (url.username !== '' || url.password !== '') return null;
  return url.href;
}
