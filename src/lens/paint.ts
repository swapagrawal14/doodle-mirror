import { clamp } from '../util/math';

/**
 * Face paint ids. They match the files in assets/lens/paint (written by scripts/gen-paint.mjs) and are the
 * ids that costumes reference through the "paints" map in lens.json. Pure, no DOM.
 */
export const PAINT_IDS = ['skeleton', 'vampire', 'ghost', 'pumpkin', 'sugar-skull', 'witch', 'devil'] as const;
export type PaintId = (typeof PAINT_IDS)[number];

export const DEFAULT_PAINT: PaintId = 'skeleton';

/** Picker labels. */
export const PAINT_LABELS: Record<PaintId, string> = {
  skeleton: 'Skeleton',
  vampire: 'Vampire',
  ghost: 'Ghost',
  pumpkin: 'Pumpkin',
  'sugar-skull': 'Sugar skull',
  witch: 'Witch green',
  devil: 'Devil red',
};

export function isPaintId(v: unknown): v is PaintId {
  return typeof v === 'string' && (PAINT_IDS as readonly string[]).includes(v);
}

/** Parses a ?paint= value. Unknown or missing values return null. */
export function parsePaintParam(search: string): PaintId | null {
  const v = new URLSearchParams(search).get('paint');
  return isPaintId(v) ? v : null;
}

/** Texture path relative to the assets folder (lens.json style), e.g. "lens/paint/skeleton.png". */
export function paintFile(id: PaintId): string {
  return `lens/paint/${id}.png`;
}

/** Clamps the opacity slider value to [0, 1]. Non-finite values fall back to `fallback`. */
export function clampOpacity(v: number, fallback: number): number {
  return Number.isFinite(v) ? clamp(v, 0, 1) : fallback;
}
