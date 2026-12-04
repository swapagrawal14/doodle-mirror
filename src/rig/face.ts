import { CONFIG } from '../config';
import type { EyeState, Viseme } from '../assets/manifest';
import { clamp, lerp } from '../util/math';
import { eyeStateFromBlink } from '../face/eyes';

export interface MouthShape {
  patch: Viseme;
  /** Vertical scale of the patch about the centre of its rect. */
  scaleY: number;
}

/** Continuous mouth: O for funnel, smile for smile, otherwise the A patch scaled by jawOpen (M when closed). */
export function mouthShape(jawOpen: number, funnel: number, smile: number, out: MouthShape): MouthShape {
  if (funnel > CONFIG.RIG_FUNNEL_O) {
    out.patch = 'O';
    out.scaleY = 1;
  } else if (smile > CONFIG.RIG_SMILE) {
    out.patch = jawOpen > CONFIG.VISEME_LAUGH_JAW ? 'laugh' : 'smile';
    out.scaleY = 1;
  } else if (jawOpen < CONFIG.RIG_JAW_CLOSED) {
    out.patch = 'M';
    out.scaleY = 1;
  } else {
    out.patch = 'A';
    out.scaleY = lerp(CONFIG.RIG_MOUTH_MIN_SCALE, 1, clamp(jawOpen, 0, 1));
  }
  return out;
}

/**
 * Per-eye state from blink blendshapes. MediaPipe's "Left" is the subject's left eye; the image is
 * mirrored like a selfie, so it is on the left of the screen and drives the left half of the eye patch.
 */
export function eyeStatesFromBlendshapes(
  blendshapes: ReadonlyMap<string, number>,
  out: { left: EyeState; right: EyeState },
): boolean {
  const l = blendshapes.get('eyeBlinkLeft');
  const r = blendshapes.get('eyeBlinkRight');
  if (l === undefined || r === undefined) return false;
  out.left = eyeStateFromBlink(l);
  out.right = eyeStateFromBlink(r);
  return true;
}
