import { VOICE_IDS, type VoiceId } from '../audio/presets';

export interface VoiceHandlers {
  onPanel(on: boolean): void;
  onVoice(v: VoiceId): void;
  onHeadphones(on: boolean): void;
  onSfx(on: boolean): void;
}

const LABELS: Record<VoiceId, string> = { off: 'Off', vampire: 'Vampire', ghost: 'Ghost', monster: 'Monster' };

function chip(text: string, label: string): HTMLButtonElement {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'chip';
  b.textContent = text;
  b.setAttribute('aria-label', label);
  return b;
}

/** "Monster voice" toggle with Off, Vampire, Ghost, Monster chips, an "I am wearing headphones" toggle and "Sound fx". */
export function createVoiceControls(
  bar: HTMLElement,
  h: VoiceHandlers,
  initial: { panelOn: boolean; voice: VoiceId; sfx: boolean },
): { setHeadphones(on: boolean): void } {
  let panelOn = initial.panelOn;
  let voice = initial.voice;
  let headphones = false;
  let sfx = initial.sfx;

  const toggle = chip('Monster voice', 'Monster voice: change your voice in recordings');
  toggle.title = 'Change your voice in recordings (vampire, ghost, monster)';
  const group = document.createElement('div');
  group.className = 'chip-group voice-group';
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', 'Voice');
  const voiceChips = new Map<VoiceId, HTMLButtonElement>();
  for (const id of VOICE_IDS) {
    const c = chip(LABELS[id], `Voice: ${LABELS[id]}`);
    c.addEventListener('click', () => {
      voice = id;
      refresh();
      h.onVoice(id);
    });
    voiceChips.set(id, c);
    group.appendChild(c);
  }
  const phones = chip('I am wearing headphones', 'I am wearing headphones: hear your changed voice while speaking');
  phones.title = 'Hear your changed voice live. Only with headphones, speakers would cause feedback.';
  phones.addEventListener('click', () => {
    headphones = !headphones;
    refresh();
    h.onHeadphones(headphones);
  });
  group.appendChild(phones);
  const sfxChip = chip('Sound fx', 'Sound effects: poof, bats and sparkle');
  sfxChip.title = 'Short spooky sounds, also in recordings';
  sfxChip.addEventListener('click', () => {
    sfx = !sfx;
    refresh();
    h.onSfx(sfx);
  });
  toggle.addEventListener('click', () => {
    panelOn = !panelOn;
    refresh();
    h.onPanel(panelOn);
  });

  const refresh = (): void => {
    toggle.setAttribute('aria-pressed', String(panelOn));
    group.hidden = !panelOn;
    for (const [id, c] of voiceChips) c.setAttribute('aria-pressed', String(id === voice));
    phones.setAttribute('aria-pressed', String(headphones));
    phones.disabled = voice === 'off';
    sfxChip.setAttribute('aria-pressed', String(sfx));
  };
  refresh();
  bar.append(toggle, group, sfxChip);
  return {
    setHeadphones(on) {
      headphones = on;
      refresh();
    },
  };
}
