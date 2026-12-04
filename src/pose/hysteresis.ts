import { CONFIG } from '../config';
import { POSE_IDS, type PoseId } from '../assets/manifest';
import type { PoseScores } from './classifier';

export interface HysteresisResult {
  pose: PoseId;
  changed: boolean;
}

export interface HysteresisOptions {
  switchMargin: number;
  confirmFrames: number;
  minHoldFrames: number;
  /** Frames of lost tracking before returning to idle. */
  lostFrames: number;
}

export const DEFAULT_HYSTERESIS: HysteresisOptions = {
  switchMargin: CONFIG.SWITCH_MARGIN,
  confirmFrames: CONFIG.CONFIRM_FRAMES,
  minHoldFrames: CONFIG.MIN_HOLD_FRAMES,
  lostFrames: Math.round(CONFIG.LOST_TO_IDLE_SECONDS * CONFIG.FPS),
};

/** Stable pose state machine. Call update() once per frame. */
export class Hysteresis {
  current: PoseId = 'idle';
  candidate: PoseId | null = null;
  candidateFrames = 0;
  heldFrames = 0;
  lostFrames = 0;
  private readonly result: HysteresisResult = { pose: 'idle', changed: false };

  constructor(private readonly opts: HysteresisOptions = DEFAULT_HYSTERESIS) {}

  /** Pass scores, or null when no person is tracked. Returns a reused result object. */
  update(scores: PoseScores | null): HysteresisResult {
    const o = this.opts;
    let changed = false;
    this.heldFrames++;

    if (scores === null) {
      this.lostFrames++;
      this.candidate = null;
      this.candidateFrames = 0;
      if (this.lostFrames > o.lostFrames && this.current !== 'idle') {
        changed = this.switchTo('idle');
      }
    } else {
      this.lostFrames = 0;
      let best: PoseId = this.current;
      let bestScore = scores[this.current];
      for (const id of POSE_IDS) {
        if (scores[id] > bestScore) {
          best = id;
          bestScore = scores[id];
        }
      }
      if (best === this.current || bestScore < scores[this.current] + o.switchMargin) {
        this.candidate = null;
        this.candidateFrames = 0;
      } else {
        if (best === this.candidate) {
          this.candidateFrames++;
        } else {
          this.candidate = best;
          this.candidateFrames = 1;
        }
        if (this.candidateFrames >= o.confirmFrames && this.heldFrames > o.minHoldFrames) {
          changed = this.switchTo(best);
        }
      }
    }
    this.result.pose = this.current;
    this.result.changed = changed;
    return this.result;
  }

  private switchTo(pose: PoseId): boolean {
    this.current = pose;
    this.candidate = null;
    this.candidateFrames = 0;
    this.heldFrames = 0;
    return true;
  }
}
