import { CONFIG } from '../config';
import type { Viseme } from '../assets/manifest';

const get = (bs: ReadonlyMap<string, number>, k: string): number => bs.get(k) ?? 0;

/** Maps face blendshapes to a mouth shape (priority order from animation.md). Pure. */
export function mapViseme(bs: ReadonlyMap<string, number>): Viseme {
  const jaw = get(bs, 'jawOpen');
  const smile = (get(bs, 'mouthSmileLeft') + get(bs, 'mouthSmileRight')) / 2;
  const round = Math.max(get(bs, 'mouthFunnel'), get(bs, 'mouthPucker'));
  const stretch = (get(bs, 'mouthStretchLeft') + get(bs, 'mouthStretchRight')) / 2;

  if (jaw > CONFIG.VISEME_LAUGH_JAW && smile > CONFIG.VISEME_SMILE) return 'laugh';
  if (round > CONFIG.VISEME_ROUND) return 'O';
  if (jaw > CONFIG.VISEME_JAW_A) return 'A';
  if (stretch > CONFIG.VISEME_STRETCH_E && jaw < CONFIG.VISEME_E_MAX_JAW) return 'E';
  if (smile > CONFIG.VISEME_SMILE && jaw < CONFIG.VISEME_SMILE_MAX_JAW) return 'smile';
  return 'M';
}

/** Holds each viseme at least VISEME_HOLD_FRAMES frames to avoid chatter. Pass null when no face. */
export class VisemeTracker {
  current: Viseme = 'smile';
  private held: number = CONFIG.VISEME_HOLD_FRAMES;

  update(bs: ReadonlyMap<string, number> | null): Viseme {
    const target: Viseme = bs && bs.size > 0 ? mapViseme(bs) : 'smile';
    this.held++;
    if (target !== this.current && this.held >= CONFIG.VISEME_HOLD_FRAMES) {
      this.current = target;
      this.held = 0;
    }
    return this.current;
  }
}
