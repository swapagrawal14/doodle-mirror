/** Service worker decisions as pure functions (cache names, caching strategy per URL, precache lists). No DOM. */

export type Strategy = 'network-first' | 'cache-first' | 'network-only';

/** Folders under the app base whose files never change under the same URL (hashed bundle) or are big and static. */
const CACHE_FIRST_DIRS = ['models/', 'wasm/', 'assets/', 'bundle/', 'icons/'];

/** Versioned cache name, e.g. "doodle-mirror-3f2a9c1". */
export function cacheName(prefix: string, version: string): string {
  return `${prefix}${version}`;
}

/** Unversioned cache for models and wasm: static by file name, so a deploy must not drop about 60 MB of them. */
export function staticCacheName(prefix: string): string {
  return `${prefix}static`;
}

/** Caches from this app that are neither the current one nor in `keep`: they are deleted on activate. Other apps' caches are kept. */
export function staleCaches(names: readonly string[], prefix: string, current: string, keep: readonly string[] = []): string[] {
  return names.filter((n) => n.startsWith(prefix) && n !== current && !keep.includes(n));
}

/** Connection hints from `navigator.connection` (all optional, not every browser has them). */
export interface ConnectionHint {
  saveData?: boolean;
  effectiveType?: string;
}

/** Whether the rest of the art may be downloaded in the background: not on data saver and not on a slow connection. */
export function shouldPrecacheArt(online: boolean, conn?: ConnectionHint | null): boolean {
  if (!online) return false;
  if (conn?.saveData) return false;
  return conn?.effectiveType !== 'slow-2g' && conn?.effectiveType !== '2g' && conn?.effectiveType !== '3g';
}

/** Path of `url` relative to `base` ("/doodle-mirror/"), or null when outside the base or on another origin. */
export function relativePath(url: string, origin: string, base: string): string | null {
  let u: URL;
  try {
    u = new URL(url, origin);
  } catch {
    return null;
  }
  if (u.origin !== origin || !u.pathname.startsWith(base)) return null;
  return u.pathname.slice(base.length);
}

/**
 * How a GET request is answered. The page (index.html, the base URL itself) is network-first so a new deploy shows up,
 * with the cache as the offline fallback. Models, wasm, art, the hashed bundle and icons are cache-first and are stored
 * the first time they are fetched. The worker file itself and everything outside the base or origin go to the network.
 */
export function strategyFor(url: string, origin: string, base: string, isNavigation = false): Strategy {
  const rel = relativePath(url, origin, base);
  if (rel === null) return 'network-only';
  if (rel === 'sw.js') return 'network-only';
  if (isNavigation || rel === '' || rel === 'index.html' || rel === 'manifest.webmanifest') return 'network-first';
  if (CACHE_FIRST_DIRS.some((d) => rel.startsWith(d))) return 'cache-first';
  return 'network-first';
}

/** Only complete, same origin successes are stored. A 206 (range) or an opaque response would poison the cache. */
export function isCacheable(status: number, type: string): boolean {
  return status === 200 && (type === 'basic' || type === 'default');
}

/** True for the files kept in the unversioned static cache (same set as the lazy files). */
export function isStaticPath(rel: string): boolean {
  return rel.startsWith('models/') || rel.startsWith('wasm/');
}

/** True for the large files that are cached lazily on first use instead of at install. */
export function isLazyFile(rel: string): boolean {
  return rel.startsWith('models/') || rel.startsWith('wasm/');
}

export interface PrecacheLists {
  /** Small files fetched at install so the shell works offline: the page, manifest, icons, bundle, art manifests, background. */
  essentials: string[];
  /** The rest of the art, fetched on request (message "precache-assets") when the device is idle. */
  art: string[];
}

const ESSENTIAL_FILES = new Set(['manifest.webmanifest', 'assets/manifest.json', 'assets/lens/lens.json', 'assets/rig/rig.json']);

/**
 * Splits the built files (paths relative to dist) into the install list and the on-demand art list. Models and wasm are in
 * neither (lazy). URLs come back prefixed with `base`. The page itself is the base URL.
 */
export function precacheLists(files: readonly string[], base: string): PrecacheLists {
  const essentials: string[] = [base];
  const art: string[] = [];
  for (const f of [...files].sort()) {
    if (f === 'index.html' || f === 'sw.js' || isLazyFile(f) || f.endsWith('.map')) continue;
    const essential = ESSENTIAL_FILES.has(f) || f.startsWith('bundle/') || f.startsWith('icons/') || f.startsWith('assets/bg/');
    if (essential) essentials.push(base + f);
    else if (f.startsWith('assets/')) art.push(base + f);
  }
  return { essentials, art };
}
