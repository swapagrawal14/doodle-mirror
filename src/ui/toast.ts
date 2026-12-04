/** A small, polite toast near the top of the stage. It hides itself after a few seconds. */
export function createToast(parent: HTMLElement): { show(text: string, ms?: number): void } {
  const el = document.createElement('p');
  el.className = 'toast';
  el.hidden = true;
  el.setAttribute('role', 'status');
  el.setAttribute('aria-live', 'polite');
  parent.appendChild(el);
  let timer = 0;
  return {
    show(text, ms = 4000) {
      el.textContent = text;
      el.hidden = false;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => (el.hidden = true), ms);
    },
  };
}
