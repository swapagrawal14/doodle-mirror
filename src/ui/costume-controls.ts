/** "More costumes" toggle, added to the control bar. It shows or hides the five lens only costume chips. */
export function createCostumeToggle(
  bar: HTMLElement,
  onToggle: (on: boolean) => void,
  initialOn: boolean,
): { setOn(on: boolean): void } {
  let on = initialOn;
  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.className = 'chip';
  toggle.textContent = 'More costumes';
  toggle.setAttribute('aria-label', 'More costumes: witch, pumpkin, skeleton, mummy and devil');
  toggle.title = 'More costumes (Doodle Lens only): witch, pumpkin, skeleton, mummy, devil';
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
