import { shouldPrecacheArt, type ConnectionHint } from './strategy';

/** Registers the service worker in production builds only (not in dev, not for ?src= test runs). DOM code. */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  if (new URLSearchParams(window.location.search).has('src')) return;
  const base = import.meta.env.BASE_URL;
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register(`${base}sw.js`, { scope: base })
      .then((reg) => {
        // When idle, online and not on data saver or a slow link, store the remaining art too (the worker skips what it has).
        const send = (): void => reg.active?.postMessage({ type: 'precache-assets' });
        const ask = (): void => {
          const conn = (navigator as Navigator & { connection?: ConnectionHint }).connection;
          if (!shouldPrecacheArt(navigator.onLine, conn)) return;
          const idle = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
          if (idle) idle.call(window, send, { timeout: 15000 });
          else window.setTimeout(send, 5000);
        };
        if (reg.active) ask();
        else navigator.serviceWorker.ready.then(ask, () => undefined);
      })
      .catch((err: unknown) => console.warn('Service worker not registered', err));
  });
}
