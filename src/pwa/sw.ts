// Service worker, bundled by vite.config.ts into dist/sw.js with __SW_VERSION__, __SW_ESSENTIALS__ and __SW_ART__ filled
// in from the built files. It is not part of the app bundle. The decisions live in strategy.ts (unit tested).
import { cacheName, isCacheable, staleCaches, strategyFor } from './strategy';

declare const __SW_VERSION__: string;
declare const __SW_ESSENTIALS__: string[];
declare const __SW_ART__: string[];
declare const __SW_PREFIX__: string;

interface ExtendableEventLike extends Event {
  waitUntil(p: Promise<unknown>): void;
}
interface FetchEventLike extends ExtendableEventLike {
  request: Request;
  respondWith(r: Promise<Response>): void;
}
interface MessageEventLike extends ExtendableEventLike {
  data: unknown;
}
interface WorkerScope {
  registration: { scope: string };
  location: { origin: string };
  clients: { claim(): Promise<void> };
  skipWaiting(): Promise<void>;
  addEventListener(type: string, fn: (e: never) => void): void;
}

const sw = self as unknown as WorkerScope;
const CACHE = cacheName(__SW_PREFIX__, __SW_VERSION__);
const BASE = new URL(sw.registration.scope).pathname;
const ORIGIN = sw.location.origin;

async function addAll(urls: readonly string[]): Promise<void> {
  const cache = await caches.open(CACHE);
  // One missing file must not fail the whole install, so each is fetched on its own.
  await Promise.all(
    urls.map(async (u) => {
      try {
        const res = await fetch(u, { cache: 'reload' });
        if (isCacheable(res.status, res.type)) await cache.put(u, res);
      } catch {
        // Offline at install time: it is cached the first time it is fetched.
      }
    }),
  );
}

async function store(req: Request, res: Response): Promise<void> {
  if (!isCacheable(res.status, res.type)) return;
  const cache = await caches.open(CACHE);
  await cache.put(req, res);
}

async function cacheFirst(req: Request): Promise<Response> {
  const hit = await caches.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  void store(req, res.clone());
  return res;
}

async function networkFirst(req: Request): Promise<Response> {
  try {
    const res = await fetch(req);
    void store(req, res.clone());
    return res;
  } catch (err) {
    const hit = (await caches.match(req)) ?? (req.mode === 'navigate' ? await caches.match(BASE) : undefined);
    if (hit) return hit;
    throw err;
  }
}

sw.addEventListener('install', (e: ExtendableEventLike) => {
  e.waitUntil(addAll(__SW_ESSENTIALS__).then(() => sw.skipWaiting()));
});

sw.addEventListener('activate', (e: ExtendableEventLike) => {
  e.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(staleCaches(names, __SW_PREFIX__, CACHE).map((n) => caches.delete(n))))
      .then(() => sw.clients.claim()),
  );
});

sw.addEventListener('fetch', (e: FetchEventLike) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  // A range request (video) gets a 206 that must not be cached or answered from a full cached copy.
  if (req.headers.has('range')) return;
  const strategy = strategyFor(req.url, ORIGIN, BASE, req.mode === 'navigate');
  if (strategy === 'cache-first') e.respondWith(cacheFirst(req));
  else if (strategy === 'network-first') e.respondWith(networkFirst(req));
});

sw.addEventListener('message', (e: MessageEventLike) => {
  const data = e.data as { type?: string } | null;
  if (data?.type === 'precache-assets') e.waitUntil(addAll(__SW_ART__));
});
