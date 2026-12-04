import { CONFIG } from '../config';
import type { Brush } from '../air/strokes';

export interface AirHandlers {
  onToggle(on: boolean): void;
  onColor(hex: string): void;
  onBrush(brush: Brush): void;
  onKeep(keep: boolean): void;
}

function chip(text: string, label: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'chip';
  b.textContent = text;
  b.setAttribute('aria-label', label);
  b.setAttribute('aria-pressed', 'false');
  b.addEventListener('click', onClick);
  return b;
}

/** Air Doodle toggle plus colour, brush and keep pickers, added to the control bar. The pickers show only while on. */
export function createAirControls(bar: HTMLElement, h: AirHandlers, initialOn: boolean): { setOn(on: boolean): void } {
  let on = initialOn;
  const toggle = chip('Air doodle', 'Draw in the air: pinch to draw', () => set(!on, true));
  toggle.title = 'Air doodle: pinch thumb and index to draw, hold a fist for 1 second to clear';

  const picker = document.createElement('div');
  picker.className = 'chip-group air-picker';
  picker.setAttribute('role', 'group');
  picker.setAttribute('aria-label', 'Air doodle pen');

  const swatches: HTMLButtonElement[] = [];
  CONFIG.AIR_COLORS.forEach((c, i) => {
    const b = chip('', `Pen colour: ${c.id}`, () => {
      swatches.forEach((s, j) => s.setAttribute('aria-pressed', String(j === i)));
      h.onColor(c.hex);
    });
    b.classList.add('swatch');
    b.style.setProperty('--swatch', c.hex);
    b.setAttribute('aria-pressed', String(i === 0));
    swatches.push(b);
    picker.appendChild(b);
  });

  const brushes: Array<[Brush, HTMLButtonElement]> = [];
  for (const [id, text] of [['ink', 'Ink'], ['glow', 'Glow']] as const) {
    const b = chip(text, `Brush: ${text}`, () => {
      for (const [bid, bb] of brushes) bb.setAttribute('aria-pressed', String(bid === id));
      h.onBrush(id);
    });
    b.setAttribute('aria-pressed', String(id === 'ink'));
    brushes.push([id, b]);
    picker.appendChild(b);
  }
  let keep = false;
  const keepChip = chip('Keep', 'Keep strokes instead of fading them after 8 seconds', () => {
    keep = !keep;
    keepChip.setAttribute('aria-pressed', String(keep));
    h.onKeep(keep);
  });
  picker.appendChild(keepChip);

  const set = (next: boolean, notify: boolean): void => {
    on = next;
    toggle.setAttribute('aria-pressed', String(on));
    picker.hidden = !on;
    if (notify) h.onToggle(on);
  };
  set(on, false);
  bar.append(toggle, picker);
  return { setOn: (v) => set(v, false) };
}
