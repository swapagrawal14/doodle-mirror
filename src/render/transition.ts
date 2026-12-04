import { CONFIG, type TransitionMode } from '../config';
import { easeInOutCubic, easeOutBack } from '../util/easing';
import { clamp, lerp } from '../util/math';

/** What to draw at a moment of a pose change. Pure, so it is unit-testable. Reused every frame. */
export interface TransitionSample {
  showOutgoing: boolean;
  showIncoming: boolean;
  outScaleX: number;
  outScaleY: number;
  inScaleX: number;
  inScaleY: number;
  outAlpha: number;
  inAlpha: number;
  /** Small vertical offset of the whole drawing (px, negative is up). */
  bobY: number;
  done: boolean;
}

export function createTransitionSample(): TransitionSample {
  return {
    showOutgoing: false,
    showIncoming: true,
    outScaleX: 1,
    outScaleY: 1,
    inScaleX: 1,
    inScaleY: 1,
    outAlpha: 1,
    inAlpha: 1,
    bobY: 0,
    done: true,
  };
}

/** Total length of a transition in ms. */
export function transitionDuration(mode: TransitionMode): number {
  return mode === 'crossfade' ? CONFIG.CROSSFADE_MS : CONFIG.ANTICIPATION_MS + Math.max(CONFIG.WARP_MS, CONFIG.BOB_MS);
}

/**
 * cut (default): anticipation squash on the outgoing drawing, cut on the beat, incoming drawing warps
 * from (1.04, 0.96) to (1, 1) with easeOutBack. crossfade: alpha blend with easeInOutCubic.
 * Scales pivot at the feet (the caller applies them there).
 */
export function sampleTransition(mode: TransitionMode, tMs: number, out: TransitionSample): TransitionSample {
  out.done = tMs >= transitionDuration(mode);
  out.bobY = 0;
  out.outScaleX = out.outScaleY = out.inScaleX = out.inScaleY = 1;
  out.outAlpha = out.inAlpha = 1;

  if (mode === 'crossfade') {
    const e = easeInOutCubic(clamp(tMs / CONFIG.CROSSFADE_MS, 0, 1));
    out.showOutgoing = e < 1;
    out.showIncoming = true;
    out.outAlpha = 1 - e;
    out.inAlpha = e;
    return out;
  }

  const A = CONFIG.ANTICIPATION_MS;
  if (tMs < A) {
    const e = easeInOutCubic(clamp(tMs / A, 0, 1));
    out.showOutgoing = true;
    out.showIncoming = false;
    out.outScaleX = lerp(1, CONFIG.ANTICIPATION_SCALE[0], e);
    out.outScaleY = lerp(1, CONFIG.ANTICIPATION_SCALE[1], e);
    return out;
  }
  out.showOutgoing = false;
  out.showIncoming = true;
  const u = clamp((tMs - A) / CONFIG.WARP_MS, 0, 1);
  const e = easeOutBack(u);
  out.inScaleX = lerp(CONFIG.WARP_START_SCALE[0], 1, e);
  out.inScaleY = lerp(CONFIG.WARP_START_SCALE[1], 1, e);
  const v = clamp((tMs - A) / CONFIG.BOB_MS, 0, 1);
  out.bobY = -CONFIG.BOB_PX * Math.sin(Math.PI * v) * (1 - v);
  return out;
}
