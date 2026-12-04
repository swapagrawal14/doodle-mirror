import type { Facing } from '../camera/facing';

/** Front/back camera button for the control bar. Hidden until the device has more than one camera. */
export function createCameraSwitch(
  bar: HTMLElement,
  onSwitch: () => void,
): { setVisible(v: boolean): void; setFacing(f: Facing): void; setBusy(b: boolean): void } {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'chip camera-switch';
  b.textContent = 'Flip camera';
  b.hidden = true;
  const setFacing = (f: Facing): void => {
    b.setAttribute('aria-label', f === 'user' ? 'Switch to the back camera' : 'Switch to the front camera');
  };
  setFacing('user');
  b.addEventListener('click', onSwitch);
  bar.appendChild(b);
  return {
    setVisible: (v) => (b.hidden = !v),
    setFacing,
    setBusy: (busy) => (b.disabled = busy),
  };
}

/** "Low power" toggle plus the small badge shown while the mode is active. */
export function createLowPowerControls(
  bar: HTMLElement,
  parent: HTMLElement,
  onToggle: (on: boolean) => void,
  initialOn: boolean,
): { setOn(on: boolean): void; setActive(active: boolean): void } {
  let on = initialOn;
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'chip';
  toggle.textContent = 'Low power';
  toggle.setAttribute('aria-label', 'Low power mode: below 20 frames per second, update the cut-out and face paint every 2nd frame');
  toggle.title = 'Below 20 fps the cut-out and face paint update every 2nd frame.';
  const badge = document.createElement('p');
  badge.className = 'low-power-badge';
  badge.textContent = 'Low power';
  badge.hidden = true;
  badge.setAttribute('role', 'status');
  const set = (next: boolean, notify: boolean): void => {
    on = next;
    toggle.setAttribute('aria-pressed', String(on));
    if (!on) badge.hidden = true;
    if (notify) onToggle(on);
  };
  toggle.addEventListener('click', () => set(!on, true));
  set(on, false);
  bar.appendChild(toggle);
  parent.appendChild(badge);
  return { setOn: (v) => set(v, false), setActive: (a) => (badge.hidden = !(a && on)) };
}
