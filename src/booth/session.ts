/** Photo booth session state machine: countdown, capture, burst. Pure, driven by timestamps in ms. No DOM. */

export type BoothMode = 'single' | 'burst';

export type BoothState =
  | { phase: 'idle' }
  /** Counting down to `fireAt`. `shot` is the 0 based index of the shot being counted to. */
  | { phase: 'counting'; mode: BoothMode; shot: number; shots: number; fireAt: number }
  /** The frame must be captured now. The caller captures, then calls `shotTaken`. */
  | { phase: 'capture'; mode: BoothMode; shot: number; shots: number };

export interface BoothOptions {
  countdownS: number;
  burstCountdownS: number;
  burstShots: number;
}

export const IDLE: BoothState = { phase: 'idle' };

/** Starts a session. A single shot counts down `countdownS`, a burst takes `burstShots` shots. Never starts below 1 shot. */
export function startSession(mode: BoothMode, nowMs: number, o: BoothOptions): BoothState {
  const shots = mode === 'burst' ? Math.max(1, Math.floor(o.burstShots)) : 1;
  return { phase: 'counting', mode, shot: 0, shots, fireAt: nowMs + Math.max(0, o.countdownS) * 1000 };
}

/** Whole seconds left to show (3, 2, 1). 0 once it is time to fire, and 0 outside a countdown. */
export function countdownValue(state: BoothState, nowMs: number): number {
  if (state.phase !== 'counting') return 0;
  const left = state.fireAt - nowMs;
  return left <= 0 ? 0 : Math.ceil(left / 1000);
}

/** Moves counting to capture once the time has come. */
export function tick(state: BoothState, nowMs: number): BoothState {
  if (state.phase === 'counting' && nowMs >= state.fireAt) {
    return { phase: 'capture', mode: state.mode, shot: state.shot, shots: state.shots };
  }
  return state;
}

/** Call after the shot was captured. Returns the next state and whether the whole session is finished. */
export function shotTaken(state: BoothState, nowMs: number, o: BoothOptions): { state: BoothState; finished: boolean } {
  if (state.phase !== 'capture') return { state, finished: false };
  const next = state.shot + 1;
  if (next >= state.shots) return { state: IDLE, finished: true };
  return {
    state: { phase: 'counting', mode: state.mode, shot: next, shots: state.shots, fireAt: nowMs + Math.max(0, o.burstCountdownS) * 1000 },
    finished: false,
  };
}

export function cancel(): BoothState {
  return IDLE;
}

export function isBusy(state: BoothState): boolean {
  return state.phase !== 'idle';
}
