// Clips body costumes (collar, ribcage) with the person mask so they sit on the body, not over the hair or the arms
// beside it. Pure and DOM-free: main.ts does the canvas compositing, this file holds the decisions and the maths it
// mirrors, so they can be unit tested without a camera.
//
// Approach (fits the existing `lens.render('person')` layer): the person layer already has the feathered mask as its
// alpha. A clipped item is drawn onto its own offscreen layer, then `destination-in` with the person layer keeps only
// the pixels on the person. Hair above the neck line is put back over the item by redrawing the person layer through
// the half plane above the chin (this replaces the face oval redraw while an item is clipped). The model gives one
// person mask, so an arm in front of the torso cannot be told from the torso and stays under the item.
import { CONFIG } from '../config';
import type { AccessoryKind } from './accessories';

/** Kinds the mask clips. Hoods and hats are head items and are not clipped. */
export function isClipKind(kind: AccessoryKind): boolean {
  return kind === 'collar' || kind === 'torso';
}

/**
 * Fraction (0..1) of a grid of sample points over an item box that lie on the person. The box is `w` wide and `h` tall
 * starting at (`x`, `y`) and extends down along the rotated axis, in lens pixels of size `lw` x `lh`. The mask is the
 * unmirrored camera frame, so `mirror` flips the horizontal lookup. Allocation free.
 */
export function clipWeight(
  mask: Uint8Array,
  mw: number,
  mh: number,
  mirror: boolean,
  x: number,
  y: number,
  w: number,
  h: number,
  rotation: number,
  lw: number,
  lh: number,
): number {
  if (mw < 1 || mh < 1 || mask.length < mw * mh || lw < 1 || lh < 1) return 0;
  const gx = CONFIG.BODY_CLIP_GRID_X;
  const gy = CONFIG.BODY_CLIP_GRID_Y;
  const cos = Math.cos(rotation);
  const sin = Math.sin(rotation);
  let hit = 0;
  for (let j = 0; j < gy; j++) {
    const v = (j + 0.5) / gy;
    for (let i = 0; i < gx; i++) {
      const u = (i + 0.5) / gx - 0.5;
      const lx = u * w;
      const ly = v * h;
      const px = x + lx * cos - ly * sin;
      const py = y + lx * sin + ly * cos;
      let mu = px / lw;
      if (mirror) mu = 1 - mu;
      const mv = py / lh;
      if (mu < 0 || mu >= 1 || mv < 0 || mv >= 1) continue;
      if (mask[((mv * mh) | 0) * mw + ((mu * mw) | 0)] >= CONFIG.BODY_CLIP_MASK_MIN) hit++;
    }
  }
  return hit / (gx * gy);
}

/** Schmitt trigger: on at or above BODY_CLIP_ON, off at or below BODY_CLIP_OFF, otherwise unchanged. */
export function clipHysteresis(prev: boolean, weight: number): boolean {
  if (weight >= CONFIG.BODY_CLIP_ON) return true;
  if (weight <= CONFIG.BODY_CLIP_OFF) return false;
  return prev;
}

/** Clip flags of the body items, one per item index. Buffers are allocated once. */
export class BodyClipState {
  private readonly flags: Uint8Array;

  constructor(capacity: number) {
    this.flags = new Uint8Array(capacity);
  }

  /**
   * Decides for item `i`. With no mask yet (`mask` null) nothing is clipped and the item is drawn as before. Returns true
   * when the item is clipped.
   */
  decide(i: number, mask: Uint8Array | null, weight: number): boolean {
    if (i < 0 || i >= this.flags.length) return false;
    if (!mask) {
      this.flags[i] = 0;
      return false;
    }
    const on = clipHysteresis(this.flags[i] === 1, weight);
    this.flags[i] = on ? 1 : 0;
    return on;
  }

  /** Last decision for item `i`. */
  isOn(i: number): boolean {
    return i >= 0 && i < this.flags.length && this.flags[i] === 1;
  }

  reset(): void {
    this.flags.fill(0);
  }
}

/**
 * Quad covering the half plane above the neck line, in lens pixels, written to `out` as 4 x,y pairs. The line passes
 * through the chin, perpendicular to the head up axis (rotated by `roll`, clockwise positive on screen). Hair, ears and
 * the face are inside it, the shoulders and chest below. `reach` is how far the quad extends (use canvas width + height).
 */
export function aboveNeckQuad(chinX: number, chinY: number, roll: number, reach: number, out: Float64Array): void {
  const tx = Math.cos(roll); // along the line
  const ty = Math.sin(roll);
  const ux = ty; // up axis
  const uy = -tx;
  out[0] = chinX - tx * reach;
  out[1] = chinY - ty * reach;
  out[2] = chinX + tx * reach;
  out[3] = chinY + ty * reach;
  out[4] = chinX + tx * reach + ux * reach;
  out[5] = chinY + ty * reach + uy * reach;
  out[6] = chinX - tx * reach + ux * reach;
  out[7] = chinY - ty * reach + uy * reach;
}

/** Signed distance of a point above the neck line (positive above, toward the top of the head). */
export function neckHeight(x: number, y: number, chinX: number, chinY: number, roll: number): number {
  return (x - chinX) * Math.sin(roll) - (y - chinY) * Math.cos(roll);
}

/**
 * Visible alpha of a body item pixel after compositing, mirroring the canvas steps in main.ts. `itemA` is the item alpha,
 * `personA` the person layer alpha (the mask), `aboveNeck` whether the pixel is above the neck line, `clipped` the
 * decision of `BodyClipState.decide`. Unclipped items are unchanged. Clipped items keep only pixels on the person, and
 * above the neck line the person is drawn back over the item.
 */
export function visibleItemAlpha(itemA: number, personA: number, aboveNeck: boolean, clipped: boolean): number {
  if (!clipped) return itemA;
  if (aboveNeck) return itemA * (1 - personA) * personA;
  return itemA * personA;
}
