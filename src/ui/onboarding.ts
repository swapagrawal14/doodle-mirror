import { nextCard, ONBOARDING_CARDS, prevCard } from '../onboarding/state';

/**
 * Non-modal bottom sheet with the onboarding cards (no scrim, the camera and face stay visible). Next and Back buttons, a Skip button, Escape skips. Focus moves into the
 * dialog and returns to the previously focused element when it closes. `onDone` runs once, on finish or skip.
 */
export function createOnboarding(parent: HTMLElement, onDone: () => void): void {
  const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  const root = document.createElement('div');
  root.className = 'onboarding';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'false');
  root.setAttribute('aria-labelledby', 'onboarding-title');
  root.setAttribute('aria-describedby', 'onboarding-body');
  root.innerHTML = `
    <div class="onboarding-card">
      <p class="onboarding-step" aria-live="polite"></p>
      <h2 id="onboarding-title"></h2>
      <p id="onboarding-body"></p>
      <div class="onboarding-actions">
        <button type="button" class="chip onboarding-skip" aria-label="Skip the tour">Skip</button>
        <button type="button" class="chip onboarding-back" aria-label="Previous card">Back</button>
        <button type="button" class="chip onboarding-next" aria-label="Next card">Next</button>
      </div>
    </div>
  `;
  const q = <T extends HTMLElement>(sel: string): T => {
    const el = root.querySelector<T>(sel);
    if (!el) throw new Error('onboarding markup is broken');
    return el;
  };
  const step = q('.onboarding-step');
  const title = q('#onboarding-title');
  const body = q('#onboarding-body');
  const skip = q<HTMLButtonElement>('.onboarding-skip');
  const back = q<HTMLButtonElement>('.onboarding-back');
  const next = q<HTMLButtonElement>('.onboarding-next');
  let index = 0;
  let closed = false;
  const close = (): void => {
    if (closed) return;
    closed = true;
    root.removeEventListener('keydown', onKey);
    root.remove();
    previous?.focus();
    onDone();
  };
  const render = (): void => {
    const card = ONBOARDING_CARDS[index];
    step.textContent = `${index + 1} of ${ONBOARDING_CARDS.length}`;
    title.textContent = card.title;
    body.textContent = card.body;
    back.hidden = index === 0;
    const last = index === ONBOARDING_CARDS.length - 1;
    next.textContent = last ? 'Got it' : 'Next';
    next.setAttribute('aria-label', last ? 'Finish the tour' : 'Next card');
  };
  next.addEventListener('click', () => {
    const s = nextCard(index);
    if (s.finished) close();
    else {
      index = s.index;
      render();
    }
  });
  back.addEventListener('click', () => {
    index = prevCard(index);
    render();
  });
  skip.addEventListener('click', close);
  function onKey(e: KeyboardEvent): void {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
    } else if (e.key === 'Tab') {
      // Keep Tab cycling inside the sheet while it is open.
      const items = [skip, back, next].filter((b) => !b.hidden);
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  }
  root.addEventListener('keydown', onKey);
  render();
  parent.appendChild(root);
  next.focus();
}
