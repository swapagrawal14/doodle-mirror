/** Every tunable number lives here. */

export type TransitionMode = 'cut' | 'crossfade' | 'smear';

export const CONFIG = {
  /** Target tracking/animation frame rate used to convert frames to ms. */
  FPS: 30,

  // Pose hysteresis (animation.md)
  /** A candidate must beat the current pose's score by this margin to switch. */
  SWITCH_MARGIN: 0.15,
  /** Consecutive frames a candidate must win before switching (6 at 30 fps = 0.2 s). */
  CONFIRM_FRAMES: 6,
  /** After a switch, stay at least this many frames (9 at 30 fps = 0.3 s). */
  MIN_HOLD_FRAMES: 9,
  /** Seconds without a tracked person before returning to idle. */
  LOST_TO_IDLE_SECONDS: 0.5,
  /** Idle score floor: idle never scores below this. */
  IDLE_THRESHOLD: 0.35,
  /** Frames of wrist history used for wrist speed (wave). */
  WRIST_HISTORY_FRAMES: 10,
  /** Hand landmarker runs every Nth frame. */
  HAND_EVERY_N_FRAMES: 2,

  // Eyes
  /** EAR above this is open. */
  EAR_OPEN: 0.24,
  /** EAR below this is closed; between closed and open is half. */
  EAR_CLOSED: 0.17,
  /** EMA alpha for EAR smoothing. */
  EAR_EMA_ALPHA: 0.5,
  /** Blendshape blink value above this is closed (fallback). */
  BLINK_CLOSED: 0.6,
  /** Blendshape blink value above this is half (fallback). */
  BLINK_HALF: 0.3,
  /** Auto-blink interval range in seconds when no face is tracked. */
  AUTO_BLINK_MIN_S: 3,
  AUTO_BLINK_MAX_S: 6,
  /** How long an auto-blink keeps the eyes closed, ms. */
  AUTO_BLINK_MS: 140,

  // Visemes
  /** jawOpen above this with a smile is laugh. */
  VISEME_LAUGH_JAW: 0.55,
  /** Smile blendshape above this counts as smiling for laugh/smile. */
  VISEME_SMILE: 0.45,
  /** funnel/pucker above this is O. */
  VISEME_ROUND: 0.35,
  /** jawOpen above this is A. */
  VISEME_JAW_A: 0.35,
  /** mouthStretch above this with a small jaw is E. */
  VISEME_STRETCH_E: 0.3,
  /** jaw must be below this for E. */
  VISEME_E_MAX_JAW: 0.3,
  /** jaw must be below this for plain smile. */
  VISEME_SMILE_MAX_JAW: 0.15,
  /** Minimum frames each viseme is held. */
  VISEME_HOLD_FRAMES: 2,

  // Transitions (animation.md)
  /** Default transition mode. */
  TRANSITION_MODE: 'cut' as TransitionMode,
  /** Anticipation squash duration, ms, and scale (x, y). */
  ANTICIPATION_MS: 60,
  ANTICIPATION_SCALE: [0.97, 1.03] as readonly [number, number],
  /** Incoming pose warp duration, ms, and start scale (x, y). */
  WARP_MS: 160,
  WARP_START_SCALE: [1.04, 0.96] as readonly [number, number],
  /** Crossfade duration, ms (max 120). */
  CROSSFADE_MS: 120,
  /** Smear duration, ms (max 80) and per-copy alpha. */
  SMEAR_MS: 80,
  SMEAR_ALPHAS: [0.5, 0.3, 0.15] as readonly number[],
  /** Small bob after a switch, px and ms. */
  BOB_PX: 6,
  BOB_MS: 300,

  // Secondary motion (whole drawing only)
  /** Breathing: scale y amplitude (fraction) and period (s). */
  BREATH_AMPLITUDE: 0.008,
  BREATH_PERIOD_S: 3.2,
  /** Sway: x amplitude (stage px) and period (s). */
  SWAY_PX: 4,
  SWAY_PERIOD_S: 4.5,

  // Stage layout
  STAGE_W: 1080,
  STAGE_H: 1920,
  /** Floor line as fraction of stage height. */
  FLOOR_FRACTION: 0.93,
  /** Character height as fraction of stage height. */
  CHARACTER_HEIGHT_FRACTION: 0.8,
  /** Face patches fade ms when the person is lost. */
  FACE_FADE_MS: 250,

  // Skins and background
  /** Fog poof duration, ms. */
  POOF_MS: 600,
  BG_SEED: 1031,
  BAT_COUNT: 6,
  FOG_BANDS: 3,
  /** Multiplier on background motion when prefers-reduced-motion is set. */
  REDUCED_MOTION_FACTOR: 0.25,

  // Recording
  RECORD_MAX_SECONDS: 30,
  RECORD_FPS: 30,
  RECORD_COUNTDOWN_S: 3,
} as const;

export type Config = typeof CONFIG;
