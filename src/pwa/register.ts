/** Registers the service worker in production builds only (not in dev, not for ?src= test runs). DOM code. */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  if (new URLSearchParams(window.location.search).has('src')) return;
  const base = import.meta.env.BASE_URL;
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register(`${base}sw.js`, { scope: base })
      .then((reg) => {
        // When idle and online, store the remaining art too, so every costume works offline.
        const ask = (): void => reg.active?.postMessage({ type: 'precache-assets' });
        if (reg.active) ask();
        else navigator.serviceWorker.ready.then(ask, () => undefined);
      })
      .catch((err: unknown) => console.warn('Service worker not registered', err));
  });
}
