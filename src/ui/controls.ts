import { SKIN_IDS, type Manifest, type SkinId } from '../assets/manifest';
import type { CostumeId } from '../lens/costumes';

export interface ControlHandlers {
  onSkin(id: CostumeId): void;
  onRecordToggle(): void;
  onPipToggle(): void;
  onDebugToggle(): void;
  onPuppetToggle(): void;
}

export interface ControlBar {
  /** The slim bottom dock: costume carousel, record button and the More button. */
  element: HTMLElement;
  /** The More bottom sheet. Every other control is appended here. Closed by default. */
  sheet: HTMLElement;
  /** Closes the More sheet. */
  closeSheet(): void;
  show(): void;
  /** Marks the active skin chip. */
  setSkin(id: CostumeId): void;
  /** Adds lens only costume chips after the puppet skins, hidden until `setVisible(true)`. They scroll with the rest of the outfit bar. */
  addCostumes(items: ReadonlyArray<{ id: CostumeId; label: string }>): { setVisible(on: boolean): void };
  setPip(on: boolean): void;
  /** Puppet button pressed state (true = puppet rig mode). Hidden when `available` is false. */
  setPuppet(on: boolean, available?: boolean): void;
  /** remainingS is the countdown while recording. */
  setRecording(active: boolean, remainingS?: number): void;
  setRecordAvailable(available: boolean): void;
  /** Polite status message (for example "No microphone: recording without sound"). `error` uses the error colours. */
  notify(text: string, error?: boolean): void;
  /** Shows a download link for a finished clip. */
  offerDownload(blob: Blob, filename: string): void;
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

export type Shortcut = 'record' | 'pip' | 'debug' | 'puppet';

/** R records, C shows the camera, D toggles debug, P toggles puppet mode. Case-insensitive. */
export function shortcutForKey(key: string): Shortcut | null {
  switch (key.toLowerCase()) {
    case 'r':
      return 'record';
    case 'c':
      return 'pip';
    case 'd':
      return 'debug';
    case 'p':
      return 'puppet';
    default:
      return null;
  }
}

export function formatCountdown(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `0:${String(s).padStart(2, '0')}`;
}

function button(className: string, text: string, label: string, onClick: () => void): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = className;
  b.textContent = text;
  b.setAttribute('aria-label', label);
  b.addEventListener('click', onClick);
  return b;
}

export function createControlBar(parent: HTMLElement, manifest: Manifest, h: ControlHandlers): ControlBar {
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
  group.classList.add('costumes');
  const chips = new Map<CostumeId, HTMLButtonElement>();
  skins.forEach((id, i) => {
    const label = manifest.skins[id].label;
    const b = button('chip', label, `Costume: ${label}`, () => h.onSkin(id));
    b.title = `${label} (key ${i + 1})`;
    b.setAttribute('aria-pressed', 'false');
    group.appendChild(b);
    chips.set(id, b);
  });

  const record = button('chip record', 'Record', 'Record a 30 second clip', h.onRecordToggle);
  record.title = 'Record (R)';
  record.setAttribute('aria-pressed', 'false');
  const pip = button('chip', 'Camera', 'Show camera picture-in-picture', h.onPipToggle);
  pip.title = 'Show camera (C)';
  pip.setAttribute('aria-pressed', 'false');

  const puppet = button('chip', 'Puppet', 'Switch to the puppet rig', h.onPuppetToggle);
  puppet.title = 'Puppet mode (P)';
  puppet.setAttribute('aria-pressed', 'false');

  const status = document.createElement('p');
  status.className = 'bar-status';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');

  const link = document.createElement('a');
  link.className = 'chip download';
  link.textContent = 'Save clip';
  link.hidden = true;
  let objectUrl: string | null = null;

  // Slim dock: costume carousel (left), record (centre), More (right). Everything else lives in the sheet.
  const extra = document.createElement('div');
  extra.className = 'bar-extra';
  extra.append(status, link);
  const row = document.createElement('div');
  row.className = 'dock-row';
  const more = button('chip more-button', 'More', 'More controls', () => setSheet(Boolean(sheet.hidden)));
  more.title = 'More controls';
  more.setAttribute('aria-haspopup', 'dialog');
  more.setAttribute('aria-expanded', 'false');
  const sheetId = 'more-sheet';
  more.setAttribute('aria-controls', sheetId);
  row.append(group, record, more);
  bar.append(extra, row);

  const backdrop = document.createElement('div');
  backdrop.className = 'sheet-backdrop';
  backdrop.hidden = true;
  backdrop.addEventListener('click', () => setSheet(false));
  const sheet = document.createElement('div');
  sheet.id = sheetId;
  sheet.className = 'more-sheet';
  sheet.hidden = true;
  sheet.setAttribute('role', 'dialog');
  sheet.setAttribute('aria-modal', 'false');
  sheet.setAttribute('aria-label', 'More controls');
  sheet.append(puppet, pip);
  function setSheet(open: boolean): void {
    if (sheet.hidden === !open) return;
    sheet.hidden = !open;
    backdrop.hidden = !open;
    more.setAttribute('aria-expanded', String(open));
    if (open) sheet.querySelector<HTMLElement>('button:not([hidden]), a[href]')?.focus();
    else more.focus();
  }
  parent.append(bar, backdrop, sheet);

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !sheet.hidden) {
      setSheet(false);
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.target;
    if (target instanceof HTMLElement && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return;
    const skin = skinForKey(e.key, skins);
    if (skin) return h.onSkin(skin);
    const shortcut = shortcutForKey(e.key);
    if (shortcut === 'record' && !record.hidden) h.onRecordToggle();
    else if (shortcut === 'pip') h.onPipToggle();
    else if (shortcut === 'debug') h.onDebugToggle();
    else if (shortcut === 'puppet' && !puppet.hidden) h.onPuppetToggle();
  });

  return {
    element: bar,
    sheet,
    closeSheet: () => setSheet(false),
    show() {
      bar.hidden = false;
    },
    setSkin(id) {
      for (const [chipId, b] of chips) b.setAttribute('aria-pressed', String(chipId === id));
    },
    addCostumes(items) {
      const added: HTMLButtonElement[] = [];
      for (const { id, label } of items) {
        const b = button('chip', label, `Costume: ${label}`, () => h.onSkin(id));
        b.title = `${label} (Doodle Lens only)`;
        b.setAttribute('aria-pressed', 'false');
        b.hidden = true;
        group.appendChild(b);
        chips.set(id, b);
        added.push(b);
      }
      return {
        setVisible(on) {
          for (const b of added) b.hidden = !on;
        },
      };
    },
    setPip(on) {
      pip.setAttribute('aria-pressed', String(on));
    },
    setPuppet(on, available = true) {
      puppet.hidden = !available;
      puppet.setAttribute('aria-pressed', String(on));
      puppet.setAttribute('aria-label', on ? 'Switch back to Doodle Lens' : 'Switch to the puppet rig');
    },
    setRecording(active, remainingS = 0) {
      record.setAttribute('aria-pressed', String(active));
      record.textContent = active ? `Stop ${formatCountdown(remainingS)}` : 'Record';
      record.setAttribute('aria-label', active ? 'Stop recording' : 'Record a 30 second clip');
      if (active) link.hidden = true;
    },
    setRecordAvailable(available) {
      record.hidden = !available;
    },
    notify(text, error = false) {
      status.textContent = text;
      status.classList.toggle('error', error);
    },
    offerDownload(blob, filename) {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      objectUrl = URL.createObjectURL(blob);
      link.href = objectUrl;
      link.download = filename;
      link.hidden = false;
      link.setAttribute('aria-label', `Save clip ${filename}`);
    },
  };
}
