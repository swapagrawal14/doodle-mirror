import type { RunwayFrame } from '../runway/timeline';

/** "Runway" toggle for the control bar. Pressing it starts or stops the 30 second show. */
export function createRunwayToggle(bar: HTMLElement, onToggle: (on: boolean) => void): { setOn(on: boolean): void } {
  let on = false;
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'chip runway-toggle';
  toggle.textContent = 'Runway';
  toggle.setAttribute('aria-label', 'Runway: a 30 second show of every costume');
  toggle.title = 'A 30 second show of every costume with a title card. Any key or tap stops it.';
  const set = (next: boolean, notify: boolean): void => {
    on = next;
    toggle.setAttribute('aria-pressed', String(on));
    if (notify) onToggle(on);
  };
  toggle.addEventListener('click', () => set(!on, true));
  set(false, false);
  bar.appendChild(toggle);
  return { setOn: (v) => set(v, false) };
}

/** DOM title card over the stage (not drawn on the lens canvas, so it never reaches a recording). */
export function createTitleCard(parent: HTMLElement): { update(f: RunwayFrame, opacity: number): void; hide(): void } {
  const root = document.createElement('div');
  root.className = 'runway-card';
  root.hidden = true;
  root.setAttribute('role', 'status');
  root.setAttribute('aria-live', 'polite');
  const counter = document.createElement('p');
  counter.className = 'runway-counter';
  const title = document.createElement('h2');
  title.className = 'runway-title';
  const tagline = document.createElement('p');
  tagline.className = 'runway-tagline';
  root.append(counter, title, tagline);
  parent.appendChild(root);
  let shown = -1;
  return {
    update(f, opacity) {
      if (f.index !== shown) {
        shown = f.index;
        counter.textContent = f.counter;
        title.textContent = f.title;
        tagline.textContent = f.tagline;
      }
      root.hidden = false;
      root.style.opacity = String(opacity);
    },
    hide() {
      shown = -1;
      root.hidden = true;
    },
  };
}
