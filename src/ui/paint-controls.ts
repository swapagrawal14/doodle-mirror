import { CONFIG } from '../config';
import { PAINT_IDS, PAINT_LABELS, type PaintId } from '../lens/paint';

export interface PaintHandlers {
  onToggle(on: boolean): void;
  onPaint(id: PaintId): void;
  onOpacity(value: number): void;
}

/** Face paint toggle, paint picker and opacity slider, added to the control bar. The picker shows only while on. */
export function createPaintControls(
  bar: HTMLElement,
  h: PaintHandlers,
  initial: { on: boolean; paint: PaintId; opacity: number },
): { setOn(on: boolean): void; setPaint(id: PaintId): void } {
  let on = initial.on;
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'chip';
  toggle.textContent = 'Face paint';
  toggle.setAttribute('aria-label', 'Face paint on your face');
  toggle.title = 'Face paint: skeleton, vampire, ghost, pumpkin, sugar skull, witch green or devil red on your face';
  toggle.addEventListener('click', () => set(!on, true));

  const picker = document.createElement('div');
  picker.className = 'chip-group paint-picker';
  picker.setAttribute('role', 'group');
  picker.setAttribute('aria-label', 'Face paint');

  const chips: Array<[PaintId, HTMLButtonElement]> = [];
  for (const id of PAINT_IDS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip';
    b.textContent = PAINT_LABELS[id];
    b.setAttribute('aria-label', `Paint: ${PAINT_LABELS[id]}`);
    b.setAttribute('aria-pressed', String(id === initial.paint));
    b.addEventListener('click', () => {
      for (const [cid, cb] of chips) cb.setAttribute('aria-pressed', String(cid === id));
      h.onPaint(id);
    });
    chips.push([id, b]);
    picker.appendChild(b);
  }

  const label = document.createElement('label');
  label.className = 'paint-opacity';
  label.textContent = 'Opacity';
  const slider = document.createElement('input');
  slider.type = 'range';
  slider.min = '0';
  slider.max = '1';
  slider.step = String(CONFIG.PAINT_OPACITY_STEP);
  slider.value = String(initial.opacity);
  slider.setAttribute('aria-label', 'Face paint opacity');
  slider.addEventListener('input', () => h.onOpacity(Number(slider.value)));
  label.appendChild(slider);
  picker.appendChild(label);

  const set = (next: boolean, notify: boolean): void => {
    on = next;
    toggle.setAttribute('aria-pressed', String(on));
    picker.hidden = !on;
    if (notify) h.onToggle(on);
  };
  set(on, false);
  bar.append(toggle, picker);
  return {
    setOn: (v) => set(v, false),
    setPaint(id) {
      for (const [cid, cb] of chips) cb.setAttribute('aria-pressed', String(cid === id));
    },
  };
}
