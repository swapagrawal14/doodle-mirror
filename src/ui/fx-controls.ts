/** "Spooky fx" toggle, added to the control bar. Blink, open wide, raise brows, smile or wave to trigger effects. */
export function createFxToggle(bar: HTMLElement, onToggle: (on: boolean) => void, initialOn: boolean): { setOn(on: boolean): void } {
  let on = initialOn;
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'chip';
  toggle.textContent = 'Spooky fx';
  toggle.setAttribute('aria-label', 'Spooky effects: blink for bats, open wide for a ghost breath, raise brows to bounce your hat, smile for candy corn, wave to change costume');
  toggle.title = 'Blink: bats. Mouth wide: ghost breath. Brows up: hat bounce. Smile: candy corn. Wave: next costume.';
  const set = (next: boolean, notify: boolean): void => {
    on = next;
    toggle.setAttribute('aria-pressed', String(on));
    if (notify) onToggle(on);
  };
  toggle.addEventListener('click', () => set(!on, true));
  set(on, false);
  bar.appendChild(toggle);
  return { setOn: (v) => set(v, false) };
}
