export interface BoothHandlers {
  onToggle(on: boolean): void;
  onShutter(mode: 'single' | 'burst'): void;
  onCancel(): void;
  onSave(): void;
  onShare(): void;
}

export interface BoothControls {
  setOn(on: boolean): void;
  /** Shows the countdown number, or hides the overlay for 0. The overlay is a DOM element, never drawn on the canvas, so it is not in the photo. */
  setCountdown(n: number): void;
  setBusy(busy: boolean): void;
  /** Shows the result chips. `canShare` hides the Share chip when the browser cannot share files. */
  showResult(opts: { canShare: boolean; filename: string }): void;
  hideResult(): void;
}

function chip(text: string, label: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'chip';
  b.textContent = text;
  b.setAttribute('aria-label', label);
  b.addEventListener('click', onClick);
  return b;
}

/** Photo booth toggle plus shutter, burst, save and share chips, added to the control bar. The key B takes a photo while it is on. */
export function createBoothControls(bar: HTMLElement, overlayParent: HTMLElement, h: BoothHandlers, initialOn: boolean): BoothControls {
  let on = initialOn;
  let busy = false;
  const toggle = chip('Photo booth', 'Photo booth: take a spooky framed photo', () => set(!on, true));
  toggle.title = 'Photo booth: 3, 2, 1 then a framed photo (B)';

  const group = document.createElement('div');
  group.className = 'chip-group booth-group';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', 'Photo booth');
  const shutter = chip('Shutter', 'Take a photo after a 3 second countdown', () => (busy ? h.onCancel() : h.onShutter('single')));
  shutter.title = 'Shutter (B)';
  const burst = chip('Burst x4', 'Take four photos in a strip', () => h.onShutter('burst'));
  const save = chip('Save photo', 'Save the photo as a PNG', h.onSave);
  const share = chip('Share', 'Share the photo', h.onShare);
  save.hidden = true;
  share.hidden = true;
  group.append(shutter, burst, save, share);

  const overlay = document.createElement('div');
  overlay.className = 'booth-countdown';
  overlay.setAttribute('aria-hidden', 'true');
  overlay.hidden = true;
  overlayParent.appendChild(overlay);

  const set = (next: boolean, notify: boolean): void => {
    on = next;
    toggle.setAttribute('aria-pressed', String(on));
    group.hidden = !on;
    if (!on) overlay.hidden = true;
    if (notify) h.onToggle(on);
  };
  window.addEventListener('keydown', (e) => {
    if (e.key.toLowerCase() !== 'b' || e.ctrlKey || e.metaKey || e.altKey || !on || e.repeat) return;
    const t = e.target;
    if (t instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
    if (busy) h.onCancel();
    else h.onShutter('single');
  });
  set(on, false);
  bar.append(toggle, group);
  return {
    setOn: (v) => set(v, false),
    setCountdown(n) {
      overlay.hidden = n <= 0;
      overlay.textContent = n > 0 ? String(n) : '';
    },
    setBusy(b) {
      busy = b;
      shutter.textContent = b ? 'Cancel' : 'Shutter';
      shutter.setAttribute('aria-label', b ? 'Cancel the photo' : 'Take a photo after a 3 second countdown');
      burst.disabled = b;
      if (b) {
        save.hidden = true;
        share.hidden = true;
      }
    },
    showResult({ canShare, filename }) {
      save.hidden = false;
      save.setAttribute('aria-label', `Save the photo as ${filename}`);
      share.hidden = !canShare;
    },
    hideResult() {
      save.hidden = true;
      share.hidden = true;
    },
  };
}
