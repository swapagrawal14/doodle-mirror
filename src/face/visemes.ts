import { CONFIG } from '../config';
import type { Viseme } from '../assets/manifest';

const get = (bs: ReadonlyMap<string, number>, k: string): number => bs.get(k) ?? 0;

/** Maps face blendshapes to a mouth shape (priority order from animation.md). Pure. */
export function mapViseme(bs: ReadonlyMap<string, number>): Viseme {
  const jaw = get(bs, 'jawOpen');
  const smile = (get(bs, 'mouthSmileLeft') + get(bs, 'mouthSmileRight')) / 2;
  const funnel = get(bs, 'mouthFunnel');
  const pucker = get(bs, 'mouthPucker');
  const stretch = (get(bs, 'mouthStretchLeft') + get(bs, 'mouthStretchRight')) / 2;

  if (jaw > CONFIG.VISEME_LAUGH_JAW && smile > CONFIG.VISEME_SMILE) return 'laugh';
  // Pucker alone never triggers O: closed lips often pucker slightly.
  if (funnel > CONFIG.VISEME_FUNNEL_O) return 'O';
  if (pucker > CONFIG.VISEME_PUCKER_O && jaw > CONFIG.VISEME_PUCKER_MIN_JAW) return 'O';
  if (jaw > CONFIG.VISEME_JAW_A) return 'A';
  if (stretch > CONFIG.VISEME_STRETCH_E && jaw < CONFIG.VISEME_E_MAX_JAW) return 'E';
  if (smile > CONFIG.VISEME_SMILE && jaw < CONFIG.VISEME_SMILE_MAX_JAW) return 'smile';
  // Nothing matched: small closed mouth.
  return 'M';
}

/**
 * Holds each viseme at least VISEME_HOLD_FRAMES frames to avoid chatter.
 * Pass null blendshapes when no face is tracked, or `covered` when a hand is over the face.
 * The last viseme is kept for VISEME_LOST_HOLD_MS, then the mouth goes neutral (M).
 */
export class VisemeTracker {
  current: Viseme = 'M';
  private held: number = CONFIG.VISEME_HOLD_FRAMES;
  private lostSince: number | null = null;

  update(bs: ReadonlyMap<string, number> | null, nowMs = 0, covered = false): Viseme {
    this.held++;
    if (!bs || bs.size === 0 || covered) {
      this.lostSince ??= nowMs;
      if (nowMs - this.lostSince >= CONFIG.VISEME_LOST_HOLD_MS && this.current !== 'M') {
        this.current = 'M';
        this.held = 0;
      }
      return this.current;
    }
    this.lostSince = null;
    const target = mapViseme(bs);
    if (target !== this.current && this.held >= CONFIG.VISEME_HOLD_FRAMES) {
      this.current = target;
      this.held = 0;
    }
    return this.current;
  }
}
