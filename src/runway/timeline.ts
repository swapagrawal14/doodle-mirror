import { CONFIG } from '../config';
import { EXTRA_COSTUMES } from '../lens/costumes';

/** Runway mode timeline: which costume and title card is up at time t. Pure, no DOM. */

export interface RunwayTitle {
  title: string;
  /** Short second line under the title. */
  tagline: string;
}

export const RUNWAY_TITLES: Record<string, RunwayTitle> = {
  default: { title: 'The Doodle', tagline: 'Plain, but ready to haunt' },
  vampire: { title: 'Count Doodula', tagline: 'Fangs out, collar up' },
  ghost: { title: 'Ghost of Doodle Manor', tagline: 'Boo, in pencil' },
  witch: { title: 'The Wicked Witch', tagline: 'Hat first, magic second' },
  pumpkin: { title: 'Pumpkin King', tagline: 'Carved to perfection' },
  skeleton: { title: 'Rattle Bones', tagline: 'Nothing to hide' },
  mummy: { title: 'Mummy Dearest', tagline: 'Wrapped up in style' },
  devil: { title: 'Little Devil', tagline: 'Sweetly wicked' },
};

/** Every costume the show visits: the three core ones, then all the extras. */
export function runwayOrder(): string[] {
  return ['default', 'vampire', 'ghost', ...EXTRA_COSTUMES.map((c) => c.id)];
}

export interface RunwayFrame {
  /** Index into the costume list. */
  index: number;
  id: string;
  title: string;
  tagline: string;
  /** "Look 2 of 8" */
  counter: string;
  /** 0..1 opacity of the title card. */
  cardOpacity: number;
  /** 0..1 progress through the whole show. */
  progress: number;
  /** True once t has reached the end. */
  done: boolean;
}

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/** Seconds each costume gets. */
export function slotSeconds(count: number, total: number = CONFIG.RUNWAY_TOTAL_S): number {
  return total / Math.max(1, count);
}

/** Start time of every costume slot. The costume switch (with its fog poof) happens at each of these. */
export function poofTimes(count: number, total: number = CONFIG.RUNWAY_TOTAL_S): number[] {
  const slot = slotSeconds(count, total);
  return Array.from({ length: count }, (_, i) => i * slot);
}

/** Title card opacity `s` seconds into a slot of `slot` seconds: fades in, holds, fades out, then stays 0. */
export function cardOpacity(s: number, slot: number, show: number = CONFIG.RUNWAY_CARD_S, fade: number = CONFIG.RUNWAY_CARD_FADE_S): number {
  const hold = Math.min(show, slot);
  if (s < 0 || s >= hold) return 0;
  if (fade <= 0) return 1;
  return clamp01(Math.min(s / fade, (hold - s) / fade));
}

/** State of the show `t` seconds after it started. `ids` must not be empty. */
export function runwayFrame(t: number, ids: readonly string[] = runwayOrder(), total: number = CONFIG.RUNWAY_TOTAL_S): RunwayFrame {
  const n = ids.length;
  const slot = slotSeconds(n, total);
  const done = t >= total;
  const tt = Math.max(0, t);
  const index = done ? n - 1 : Math.min(n - 1, Math.floor(tt / slot));
  const id = ids[index];
  const info = RUNWAY_TITLES[id] ?? { title: id, tagline: '' };
  return {
    index,
    id,
    title: info.title,
    tagline: info.tagline,
    counter: `Look ${index + 1} of ${n}`,
    cardOpacity: done ? 0 : cardOpacity(tt - index * slot, slot),
    progress: clamp01(tt / total),
    done,
  };
}
