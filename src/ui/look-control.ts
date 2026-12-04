import { INTENSITIES, type LensIntensity } from '../lens/intensity';

const LABEL: Record<LensIntensity, string> = { clean: 'Clean', low: 'Low', medium: 'Medium', strong: 'Strong' };

/** "Look: Clean | Low | Medium | Strong" segmented control for the control bar. Each button has aria-pressed. */
export function createLookControl(
  bar: HTMLElement,
  onChange: (intensity: LensIntensity) => void,
  initial: LensIntensity,
): { set(intensity: LensIntensity): void } {
  const group = document.createElement('div');
  group.className = 'chip-group look-control';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', 'Look strength');
  const caption = document.createElement('span');
  caption.className = 'look-caption';
  caption.textContent = 'Look:';
  group.appendChild(caption);
  const buttons = new Map<LensIntensity, HTMLButtonElement>();
  const set = (intensity: LensIntensity): void => {
    for (const [id, b] of buttons) b.setAttribute('aria-pressed', String(id === intensity));
  };
  for (const id of INTENSITIES) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip';
    b.textContent = LABEL[id];
    b.setAttribute('aria-label', `Look strength: ${LABEL[id]}`);
    b.addEventListener('click', () => {
      set(id);
      onChange(id);
    });
    buttons.set(id, b);
    group.appendChild(b);
  }
  set(initial);
  bar.appendChild(group);
  return { set };
}
