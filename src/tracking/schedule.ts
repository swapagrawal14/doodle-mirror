/** Which tracking models run on which frame. Pure and DOM-free so it can be unit tested. */

export type TrackMode = 'lens' | 'puppet';

export interface NeedsInput {
  mode: TrackMode;
  /** An active costume item that sizes itself from the shoulders (the collar). */
  shoulderItems: boolean;
  airOn: boolean;
  /** The wave trigger (fx flag) is on. */
  waveOn: boolean;
}

export interface TrackerNeeds {
  mode: TrackMode;
  face: boolean;
  pose: boolean;
  hand: boolean;
}

export interface FramePlan {
  face: boolean;
  pose: boolean;
  hand: boolean;
}

export function createNeeds(): TrackerNeeds {
  return { mode: 'puppet', face: true, pose: true, hand: true };
}

export function createPlan(): FramePlan {
  return { face: true, pose: false, hand: false };
}

/** Lens: face always, pose only for shoulder items, hands only for Air Doodle or the wave trigger. Puppet: everything. */
export function trackerNeeds(input: NeedsInput, out: TrackerNeeds = createNeeds()): TrackerNeeds {
  out.mode = input.mode;
  out.face = true;
  if (input.mode === 'puppet') {
    out.pose = true;
    out.hand = true;
  } else {
    out.pose = input.shoulderItems;
    out.hand = input.airOn || input.waveOn;
  }
  return out;
}

/**
 * What runs on tracked frame `frame` (0, 1, 2, ...). Face runs every frame. Hands run on every `handEveryN`th frame.
 * Pose runs on every `lensPoseEveryN`th frame in lens mode and every `puppetPoseEveryN`th frame (offset from the hands) in puppet mode.
 */
export function plan(
  frame: number,
  needs: TrackerNeeds,
  handEveryN: number,
  lensPoseEveryN = 2,
  out: FramePlan = createPlan(),
  puppetPoseEveryN = 1,
): FramePlan {
  out.face = true;
  out.hand = needs.hand && frame % Math.max(1, handEveryN) === 0;
  if (needs.mode === 'lens') {
    out.pose = needs.pose && frame % Math.max(1, lensPoseEveryN) === 0;
  } else {
    // Puppet: pose on the frames the hand pass skips, so the two heavy models do not land on the same frame.
    const every = Math.max(1, puppetPoseEveryN);
    out.pose = needs.pose && (every === 1 || frame % every === every - 1);
  }
  return out;
}

/**
 * Stops detection work from queueing up: a pass is skipped while the previous one is still running, and after a pass
 * that overran the budget the tracker rests for the overrun, so rendering gets the time back.
 */
export class DetectGate {
  private running = false;
  private resumeAt = 0;

  constructor(private readonly budgetMs: number) {}

  get busy(): boolean {
    return this.running;
  }

  /** True (and marks the pass as running) when a pass may start at `nowMs`. */
  tryBegin(nowMs: number): boolean {
    if (this.running || nowMs < this.resumeAt) return false;
    this.running = true;
    return true;
  }

  /** Call when the pass started at `startMs` is done at `nowMs`. */
  end(startMs: number, nowMs: number): void {
    this.running = false;
    const took = nowMs - startMs;
    this.resumeAt = took > this.budgetMs ? nowMs + (took - this.budgetMs) : 0;
  }
}
