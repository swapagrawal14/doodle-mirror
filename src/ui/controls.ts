import { SKIN_IDS, type Manifest, type SkinId } from '../assets/manifest';

export interface ControlBar {
  element: HTMLElement;
  show(): void;
  /** Marks the active skin chip. */
  setSkin(id: SkinId): void;
}

/** Skin ids in the manifest, in the fixed order used for keys 1 to 3. */
export function skinsInOrder(manifest: Manifest): SkinId[] {
  return SKIN_IDS.filter((id) => id in manifest.skins);
}

/** Skin key shortcut: "1" to "3" maps to the Nth skin, anything else is null. */
export function skinForKey(key: string, skins: readonly SkinId[]): SkinId | null {
  if (!/^[1-9]$/.test(key)) return null;
  return skins[Number(key) - 1] ?? null;
}

export function createControlBar(parent: HTMLElement, manifest: Manifest, onSkin: (id: SkinId) => void): ControlBar {
  const bar = document.createElement('div');
  bar.className = 'control-bar';
  bar.hidden = true;
  bar.setAttribute('role', 'toolbar');
  bar.setAttribute('aria-label', 'Doodle Mirror controls');

  const group = document.createElement('div');
  group.className = 'chip-group';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', 'Costume');
  const skins = skinsInOrder(manifest);
  const chips = new Map<SkinId, HTMLButtonElement>();
  skins.forEach((id, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'chip';
    b.textContent = manifest.skins[id].label;
    b.title = `${manifest.skins[id].label} (key ${i + 1})`;
    b.setAttribute('aria-label', `Costume: ${manifest.skins[id].label}`);
    b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => onSkin(id));
    group.appendChild(b);
    chips.set(id, b);
  });
  bar.appendChild(group);
  parent.appendChild(bar);

  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target;
    if (target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
    const id = skinForKey(e.key, skins);
    if (id) onSkin(id);
  });

  return {
    element: bar,
    show() {
      bar.hidden = false;
    },
    setSkin(id) {
      for (const [chipId, b] of chips) b.setAttribute('aria-pressed', String(chipId === id));
    },
  };
}
