import { CONFIG } from '../config';

export interface CharacterLayout {
  /** Uniform scale from pose-image px to stage px, shared by every pose. */
  scale: number;
  /** Stage x of the character centre line. */
  centreX: number;
  /** Stage y of the shared floor line. */
  floorLineY: number;
}

/** One floor line and one scale for every pose and skin (Req 5.4). */
export function computeLayout(canvas: { w: number; h: number; floorY: number }): CharacterLayout {
  return {
    scale: (CONFIG.CHARACTER_HEIGHT_FRACTION * CONFIG.STAGE_H) / canvas.h,
    centreX: CONFIG.STAGE_W / 2,
    floorLineY: CONFIG.FLOOR_FRACTION * CONFIG.STAGE_H,
  };
}
