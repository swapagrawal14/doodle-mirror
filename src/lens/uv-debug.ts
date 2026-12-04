import { flagFromSearch } from '../util/flags';

/*
 * ?uvdebug=1: shows a UV grid on the face mesh instead of the face paint, to check the mapping on a live face.
 * Pure and DOM-free. main.ts draws `uvGridLines` and `UV_DEBUG_LABELS` into a canvas texture.
 */

/** Landmarks labelled in the grid: nose tip, forehead, eye corners, chin, cheeks. */
export const UV_DEBUG_LABELS: readonly number[] = [1, 10, 33, 152, 234, 263, 454];

/** Grid spacing in u and v. */
export const UV_GRID_STEP = 0.1;

/** ?uvdebug=1 on the URL turns it on. It is never stored, so a reload without the flag is back to normal. */
export function parseUvDebug(search: string): boolean {
  return flagFromSearch(search, 'uvdebug') === true;
}

/** Positions (0 to 1) of the grid lines, including both edges: 0, 0.1, ... 1. */
export function uvGridLines(step: number = UV_GRID_STEP): number[] {
  const n = Math.round(1 / step);
  const out: number[] = [];
  for (let i = 0; i <= n; i++) out.push(Math.round((i / n) * 1e6) / 1e6);
  return out;
}

/** The pixel position of a UV on a square texture of `size` pixels. */
export function uvToPixel(u: number, v: number, size: number): [number, number] {
  return [u * size, v * size];
}
