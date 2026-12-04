/** Every tunable number lives here. */

/** `smear` was cut from the deadline scope. */
export type TransitionMode = 'cut' | 'crossfade';

export const CONFIG = {
  /** Target tracking/animation frame rate used to convert frames to ms. */
  FPS: 30,

  // Pose hysteresis (animation.md)
  /** A candidate must beat the current pose's score by this margin to switch. */
  SWITCH_MARGIN: 0.15,
  /** Consecutive frames a candidate must win before switching (4 at 30 fps = about 0.13 s). */
  CONFIRM_FRAMES: 4,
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
  /** mouthFunnel above this is O on its own. */
  VISEME_FUNNEL_O: 0.45,
  /** mouthPucker above this is O only together with a little jaw opening. */
  VISEME_PUCKER_O: 0.6,
  /** jawOpen must exceed this for pucker to count as O (closed lips never show O). */
  VISEME_PUCKER_MIN_JAW: 0.08,
  /** Keep the last viseme this long (ms) when the face is lost or covered, then go neutral (M). */
  VISEME_LOST_HOLD_MS: 300,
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
  /** Small bob of the whole drawing after the cut, px and ms (ends inside the 250 ms transition budget). */
  BOB_PX: 6,
  BOB_MS: 180,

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

  // Rig mode (live mirror)
  /** Default mode: live rig. false keeps the legacy pose-classifier path. */
  RIG_MODE: true,
  /** One Euro filter for bone angles, lean and bob. */
  ONE_EURO_MIN_CUTOFF: 1.0,
  ONE_EURO_BETA: 0.02,
  ONE_EURO_D_CUTOFF: 1.0,
  /** Arm mesh grid: cells across and down. */
  RIG_MESH_COLS: 10,
  RIG_MESH_ROWS: 40,
  /** Width in rig px of the smoothstep skin-weight blend centred on the elbow. */
  ELBOW_BLEND_PX: 80,
  /** Max whole-body lean from the shoulder line, degrees. */
  LEAN_MAX_DEG: 8,
  /** A bone with a landmark below this visibility counts as lost (it holds, then eases to rest). */
  RIG_VISIBILITY_MIN: 0.3,
  /** How long a bone holds its last tracked angle after its landmark is lost, ms, before easing to rest. */
  RIG_HOLD_MS: 1000,
  /** Time to ease a bone to rest (and back), ms. */
  REST_EASE_MS: 300,
  /** Shoulder height to vertical bob: stage px per unit of normalized image height, and its clamp. */
  BOB_GAIN_PX: 300,
  BOB_MAX_PX: 14,
  /** Time constant of the slow shoulder-height baseline, ms. */
  BOB_BASELINE_MS: 4000,
  /** Mouth: mouthFunnel above this shows O, mouthSmile above this shows the smile. */
  RIG_FUNNEL_O: 0.45,
  RIG_SMILE: 0.45,
  /** jawOpen below this reads as a closed mouth (M patch). */
  RIG_JAW_CLOSED: 0.06,
  /** Smallest vertical scale of the open mouth patch. */
  RIG_MOUTH_MIN_SCALE: 0.2,
  /** EMA alpha for jawOpen. */
  RIG_JAW_EMA: 0.6,

  // Recording
  RECORD_MAX_SECONDS: 30,
  RECORD_FPS: 30,
  RECORD_COUNTDOWN_S: 3,

  // Doodle Lens (render/lens.ts)
  /** Camera sizes asked for in order (ideal, not exact): 720p, then 540p, then VGA. */
  CAMERA_RESOLUTIONS: [
    { width: 1280, height: 720 },
    { width: 960, height: 540 },
    { width: 640, height: 480 },
  ] as readonly { width: number; height: number }[],
  /** Camera frame rate asked for (ideal and max). */
  CAMERA_FPS: 30,
  /** The lens canvas long side never exceeds this many pixels. */
  LENS_MAX_SIDE: 1280,
  /** The lens canvas short side is never smaller than this, so the picture stays sharp. */
  LENS_MIN_SHORT_SIDE: 480,
  /** devicePixelRatio is capped here when sizing the lens canvas. */
  LENS_DPR_CAP: 2,
  /** Resolution scale rungs of the ResGovernor, best first. */
  LENS_RES_STEPS: [1, 0.875, 0.75] as readonly number[],
  /** The resolution scale never goes below this (a sharp look). */
  LENS_MIN_RES_SCALE: 0.75,
  /** The ResGovernor drops one rung when the smoothed frame rate stays under this. */
  LENS_RES_DROP_FPS: 28,
  /** While the ResGovernor is under full scale (fps short of the 30 target) the internal long side is capped at this many pixels. */
  LENS_RES_CAP_SIDE: 720,
  /** The ResGovernor raises one rung when the smoothed frame rate stays above this. */
  LENS_RES_RAISE_FPS: 50,
  /** Frames under LENS_RES_DROP_FPS before a drop. */
  LENS_RES_DROP_DWELL_FRAMES: 60,
  /** Frames above LENS_RES_RAISE_FPS before a raise (longer than the drop dwell, so it cannot flip-flop). */
  LENS_RES_RAISE_DWELL_FRAMES: 240,
  /** Smoothing and ink passes run at this fraction of the lens size. Lower it on slow phones. */
  LENS_SCALE: 0.75,
  /** Flat tone multipliers per band, dark to light, for 3 and 4 band looks (all at most 1 so the bright band is the pure hue). */
  LENS_BAND_TONES: {
    3: [0.62, 0.84, 1],
    4: [0.58, 0.76, 0.9, 1],
  } as Readonly<Record<3 | 4, readonly number[]>>,
  /** Luma range stretched to 0..1 before the band split, so faces fill all the bands. */
  LENS_LUMA_LO: 0.1,
  LENS_LUMA_HI: 0.88,
  /**
   * Pixels darker than this luma (stretched and saturated, so about hair and deep shadow) get the dark multiplier on their
   * flat tone. It was 0.12 and 0.4, so hair at luma 0.12 to 0.19 got the full band tone 0.62 of its pure hue and turned light
   * grey-blue. A crisp step keeps the bands flat while darks stay dark.
   */
  LENS_DARK_LUMA: 0.19,
  LENS_DARK_MUL: 0.3,
  /** Band edge transition width in output pixels (crisp, not a gradient). */
  LENS_BAND_EDGE_PX: 1.5,
  /** Smallest band edge half width in luma units, so sensor noise cannot flip flat areas between tones. */
  LENS_BAND_MIN_SOFT: 0.01,
  /** The look used when there is no ?look= and nothing stored. */
  LENS_DEFAULT_LOOK: 'clean' as 'clean' | 'low' | 'medium' | 'strong',
  /** Three looks. Even `low` keeps flat bands and an ink line of at least 2 css px. */
  LENS_INTENSITY_PRESETS: {
    // Clean: real camera pixels. No bands, no ink, no wobble, no grain; see the CLEAN_* settings for what it adds.
    clean: { bands: 4, saturation: 1, inkPx: 0, inkStrength: 0, wobbleAmpPx: 0, grain: 0, vignette: 0, skinWarm: 0, smoothRadius: 1, clean: 1 },
    low: { bands: 4, saturation: 1.25, inkPx: 2, inkStrength: 0.85, wobbleAmpPx: 0.8, grain: 0.1, vignette: 0.25, skinWarm: 0.05, smoothRadius: 0.75, clean: 0 },
    medium: { bands: 4, saturation: 1.4, inkPx: 3, inkStrength: 0.95, wobbleAmpPx: 1.1, grain: 0.14, vignette: 0.35, skinWarm: 0.07, smoothRadius: 1, clean: 0 },
    strong: { bands: 3, saturation: 1.55, inkPx: 3.5, inkStrength: 1, wobbleAmpPx: 1.5, grain: 0.18, vignette: 0.45, skinWarm: 0.09, smoothRadius: 1.5, clean: 0 },
  } as Readonly<
    Record<
      'clean' | 'low' | 'medium' | 'strong',
      { bands: 3 | 4; saturation: number; inkPx: number; inkStrength: number; wobbleAmpPx: number; grain: number; vignette: number; skinWarm: number; smoothRadius: number; clean: number }
    >
  >,
  /** Clean look: how much the face oval is blended toward the bilateral base (eyes, brows and lips stay sharp). */
  CLEAN_SKIN_SMOOTH: 0.55,
  /** Clean look: eyebrow and outer lip preserve rings grow by this factor, and their soft edge (fraction of the radius). */
  CLEAN_BROW_GROW: 1.3,
  CLEAN_LIPS_GROW: 1.12,
  CLEAN_PRESERVE_FEATHER: 0.3,
  /** Clean look: corner darkening (0..1) and where it starts and ends (0 centre, 1 corner). */
  CLEAN_VIGNETTE: 0.2,
  CLEAN_VIGNETTE_START: 0.55,
  CLEAN_VIGNETTE_END: 1.05,
  /** Clean look bloom: strength, luma threshold and tap radius in css px (8 taps, single pass). */
  CLEAN_BLOOM: 0.28,
  CLEAN_BLOOM_THRESHOLD: 0.7,
  CLEAN_BLOOM_RADIUS_PX: 8,
  /** Clean look: how far the costume colour grade applies (0 none, 1 full table values). */
  CLEAN_LUT_STRENGTH: 0.7,
  /** Legacy XDoG gain and sharpness, kept for the inkAmount helper. */
  LENS_INK_GAIN: 8,
  LENS_INK_SHARPNESS: 6,
  /** The ink line boils (changes shape) this many times a second. */
  LENS_WOBBLE_HZ: 4,
  /** Number of distinct wobble patterns cycled by the boil. */
  LENS_WOBBLE_VARIANTS: 3,
  /** Wobble noise cells per lens height. */
  LENS_WOBBLE_FREQ: 9,
  /** Ink colour (near black, slightly purple). */
  LENS_INK_COLOR: [0.047, 0.039, 0.063] as readonly number[],
  /** Luma edge strength range that maps to no ink .. full ink. */
  LENS_INK_EDGE_LO: 0.08,
  LENS_INK_EDGE_HI: 0.22,
  /** Skin tones never go darker than this band tone, so faces stay warm and clean. */
  LENS_SKIN_MIN_TONE: 0.76,
  /** Skin saturation is capped to this multiplier (no orange faces). */
  LENS_SKIN_MAX_SAT: 1.2,
  /** Face landmark ink strokes (lens/face-ink.ts). Widths are multiples of the lens ink width. */
  FACE_INK_JAW_WIDTH: 1,
  FACE_INK_BROW_WIDTH: 1.15,
  FACE_INK_EYE_WIDTH: 0.6,
  FACE_INK_NOSE_WIDTH: 0.8,
  FACE_INK_LIP_WIDTH: 0.9,
  /** Eyes and mouth keep the real camera pixels: ellipse fitted to the landmark ring, grown by this factor. */
  LENS_PRESERVE_EYE_GROW: 1.2,
  LENS_PRESERVE_MOUTH_GROW: 1.1,
  /** Soft edge of the preserve ellipses, as a fraction of their radius. */
  LENS_PRESERVE_FEATHER: 0.25,
  /** Cel look strength inside the face oval (1 = full cel flattening, 0 = real camera pixels). Skin keeps texture. */
  LENS_FACE_SMOOTH: 0.45,
  /** Soft edge of the face oval, as a fraction of its radius. */
  LENS_FACE_FEATHER: 0.2,
  /** Stroke point wobble in css px (before pxScale). */
  FACE_INK_WOBBLE_PX: 0.9,
  /** Alpha of the face strokes. */
  FACE_INK_ALPHA: 0.92,
  /** One Euro settings of the stroke points. */
  FACE_INK_MIN_CUTOFF: 2.5,
  FACE_INK_BETA: 0.08,
  /** Face stroke fade in and out time in ms. */
  FACE_INK_FADE_MS: 200,
  /** Vignette: normalised distance (centre 0, corner 1) where it starts and where it is full. */
  LENS_VIGNETTE_START: 0.45,
  LENS_VIGNETTE_END: 1,
  /** Paper tints: warm brown vignette, cream and brown grain flecks. */
  LENS_VIGNETTE_COLOR: [0.2, 0.1, 0.05] as readonly number[],
  LENS_GRAIN_LIGHT: [1, 0.96, 0.85] as readonly number[],
  /** Light grain flecks are this fraction as strong as dark ones, so the paper never lifts black hair to grey. */
  LENS_GRAIN_LIGHT_SCALE: 0.3,
  LENS_GRAIN_DARK: [0.25, 0.14, 0.08] as readonly number[],
  /** Grain fibre noise size in css px. */
  LENS_GRAIN_FIBRE_PX: 6,
  /** Person mask edge feather in output pixels (2 to 4). */
  LENS_FEATHER_PX: 3,
  /** The mask edge is centred this far above 0.5 confidence, so the cut sits just inside the person and never keeps room pixels (white halo). */
  LENS_MASK_ERODE: 0.06,
  /** Segmentation runs every frame until the frame rate drops under this, then every 2nd frame. */
  LENS_MIN_FPS: 24,
  /**
   * Segmentation goes back to every frame once the render loop (requestAnimationFrame, which also feels the
   * segmentation cost) is above this. Kept under 60 so a 60 Hz display can reach it.
   */
  LENS_RECOVER_FPS: 45,
  /** Smoothing of the frame time average used by the segmentation governor (0..1, higher reacts faster). */
  LENS_FPS_EMA: 0.1,
  /** Minimum frames between segmentation rate changes, so the governor cannot flip-flop. */
  LENS_GOVERNOR_DWELL_FRAMES: 90,
  /** Doodle Lens runs the segmenter at most every Nth frame and reuses the last mask in between. */
  LENS_SEGMENT_MIN_INTERVAL: 2,
  /** Doodle Lens runs pose (only when a collar needs shoulders) on every Nth tracked frame. */
  LENS_POSE_EVERY_N_FRAMES: 2,
  /** A detection pass that takes longer than this (ms) makes the tracker rest for the overrun, so work never queues up. */
  TRACK_BUDGET_MS: 40,
  /** Smoothing of the ?debug=1 fps badge averages (0..1). */
  DEBUG_FPS_EMA: 0.1,

  // Doodle Lens costumes (lens/accessories.ts)
  /** Default mode: Doodle Lens. false starts in the puppet rig (the Puppet button still toggles at runtime). */
  LENS_MODE: true,
  /** Fangs show only while jawOpen is above this. */
  FANG_JAW_OPEN: 0.15,
  /** Once shown, fangs hide again only when jawOpen falls below FANG_JAW_OPEN minus this (stops flicker at the gate). */
  FANG_JAW_HYSTERESIS: 0.03,
  /** Fang width as a multiple of the mouth width (landmarks 61 to 291). */
  FANG_WIDTH_PER_MOUTH: 1.15,
  /** Collar width as a multiple of the shoulder width when both shoulders are visible. */
  COLLAR_WIDTH_PER_SHOULDER: 2.4,
  /** Collar width as a multiple of the face width when shoulders are not tracked. */
  COLLAR_WIDTH_PER_FACE: 3.2,
  /** How far below the chin the collar anchor sits, in face widths. */
  COLLAR_DROP_FACES: 0.12,
  /** The face is redrawn over the collar through an ellipse: half width in face widths, half height in face oval heights. */
  COLLAR_FACE_CLIP_RX: 0.5,
  COLLAR_FACE_CLIP_RY: 0.5,
  /** Body clip: sample grid over a collar or ribcage box, mask value (0..255) that counts as person, and the on/off thresholds (fraction of points on the person) with hysteresis. */
  BODY_CLIP_GRID_X: 5,
  BODY_CLIP_GRID_Y: 3,
  BODY_CLIP_MASK_MIN: 128,
  BODY_CLIP_ON: 0.35,
  BODY_CLIP_OFF: 0.15,
  /** Ghost hood: face oval width in the art maps to this multiple of the tracked face width. */
  HOOD_OVAL_PER_FACE: 1.15,
  /** Hair clip width as a multiple of the face width. */
  CLIP_WIDTH_PER_FACE: 0.35,
  /** Hair clip sits this many face widths above the screen-left temple, along the face's up axis. */
  CLIP_RISE_FACES: 0.5,
  /** Hair clip shifts this many face widths toward the face centre from the temple. */
  CLIP_INSET_FACES: 0.05,
  /** Hats (witch hat, pumpkin stem, devil horns): default width as a multiple of the face width (items may set widthPerFace). */
  HAT_WIDTH_PER_FACE: 1.2,
  /** Hats sit this many face widths above the forehead top landmark, along the face's up axis. */
  HAT_RISE_FACES: 0.02,
  /** Forehead bandage: default width in face widths, and how far below the forehead top its centre sits. */
  FOREHEAD_WIDTH_PER_FACE: 1.0,
  FOREHEAD_DROP_FACES: 0.12,
  /** One Euro filter for accessory placement (x, y, width in lens px; rotation in radians). */
  ACCESSORY_MIN_CUTOFF: 1.4,
  ACCESSORY_BETA: 0.04,
  ACCESSORY_D_CUTOFF: 1.0,
  /** Accessories fade in and out over this time, ms (face found or lost, fangs gate). */
  ACCESSORY_FADE_MS: 150,
  /** Costume switch: fade and scale pop duration, ms, and the starting scale of the pop. */
  SWITCH_FADE_MS: 350,
  SWITCH_POP_FROM: 0.85,
  /** Ribcage: drawn width as a multiple of the shoulder width, hips estimated this many shoulder widths below the shoulders when not tracked. */
  TORSO_WIDTH_PER_SHOULDER: 1.05,
  TORSO_LENGTH_PER_SHOULDER: 1.5,
  /** Ribcage without shoulders: shoulder width as a multiple of the face width, and the shoulder line this many face widths below the chin. */
  TORSO_SHOULDER_PER_FACE: 1.4,
  TORSO_DROP_FACES: 0.6,
  /** Face lost: keep drawing the last placement for this long, then fade out over ACCESSORY_LOST_FADE_MS. */
  ACCESSORY_LOST_HOLD_MS: 150,
  ACCESSORY_LOST_FADE_MS: 250,
  /** Head orientation limits (radians) and the One Euro filter of yaw and pitch. */
  HEAD_MAX_YAW: (50 * Math.PI) / 180,
  HEAD_MAX_PITCH: (35 * Math.PI) / 180,
  HEAD_MIN_CUTOFF: 1.2,
  HEAD_BETA: 0.02,
  /** One Euro filter of the face transformation matrix: rotation (quaternion components), translation (cm) and scale. */
  MATRIX_ROT_MIN_CUTOFF: 1.2,
  MATRIX_ROT_BETA: 0.3,
  MATRIX_POS_MIN_CUTOFF: 1.0,
  MATRIX_POS_BETA: 0.05,
  MATRIX_SCALE_MIN_CUTOFF: 0.8,
  MATRIX_SCALE_BETA: 0.02,
  /** Occlusion: yaw (rad) beyond which the far side clip sticker goes behind the head, and the band of a hat hidden behind it. */
  OCCLUDE_FAR_YAW: (35 * Math.PI) / 180,
  /** The hat back band starts this many hat widths above the anchor, so the rim inside the head outline is covered. */
  OCCLUDE_BAND_RISE: 0.02,
  /** Head proxy behind the face oval (hair, skull): ellipse centre rise above the cheek line, and radii, in face widths. */
  OCCLUDE_CRANIUM_RISE: 0.2,
  OCCLUDE_CRANIUM_RX: 0.62,
  OCCLUDE_CRANIUM_RY: 0.8,
  /** 3D head accessories (WebGL2 depth test against the face mesh). Depth in lens px = landmark z * image width * Z_SCALE. Not device tested. */
  HEAD3D_Z_SCALE: 1,
  /** Cranium extension ring behind the face oval: growth of the ring (fraction of the oval radius) and its depth behind the oval (face widths). */
  HEAD3D_RING_GROW: 0.3,
  HEAD3D_RING_BACK: 0.3,
  /** Sprites are pulled toward the camera by this many face widths so the front of a piece wins the depth test against the mesh. Hoods cover the face, so they get more. */
  HEAD3D_BIAS: 0.05,
  HEAD3D_BIAS_HOOD: 0.6,
  /** Landmark fallback: nose tip height between the eye line (0) and the chin (1) when the head is level. Not device tested. */
  HEAD_PITCH_NEUTRAL_T: 0.45,
  /** Landmark fallback: radians of pitch per unit of nose height change (fraction of eye line to chin). */
  HEAD_PITCH_GAIN: 1.6,
  /** Sticker perspective: focal length in sticker half widths, slices per sticker, and the angle below which no slicing is done. */
  PERSPECTIVE_FOCAL: 3,
  PERSPECTIVE_SLICES: 10,
  PERSPECTIVE_MIN_RAD: (1.5 * Math.PI) / 180,
  /** How much of the head yaw and pitch each sticker kind follows (the collar rides lower on the neck). */
  YAW_WEIGHT: { hat: 1, hood: 1, clip: 1, clipRight: 1, forehead: 1, collar: 0.6, fangs: 0.8, torso: 0 } as Readonly<Record<string, number>>,
  /** Hats shift sideways with yaw by this many face widths per radian of yaw. */
  HAT_YAW_SHIFT_FACES: 0.12,
  /** Fang anchor: weights of the inner (82, 13, 312) and outer (37, 0, 267) upper lip landmarks. */
  FANG_LIP_INNER: 0.7,
  FANG_LIP_OUTER: 0.3,
  /** Ink outline drawn around each accessory sprite, as a fraction of the sprite width. */
  ACCESSORY_OUTLINE: 0.012,
  /** Pass scale used while the frame governor has dropped segmentation to every 2nd frame (the loop is slow). */
  LENS_SCALE_LOW: 0.5,

  // Air Doodle (src/air). The feature is off by default: enable with ?air=1 or the Air doodle button.
  /** Pen goes down when thumb tip to index tip distance / hand size falls below this. */
  AIR_PINCH_ON: 0.28,
  /** Pen goes up when the same ratio rises above this (higher than AIR_PINCH_ON: hysteresis). */
  AIR_PINCH_OFF: 0.42,
  /** A finger counts as curled when its tip is closer to the wrist than its middle joint times this. */
  AIR_FIST_CURL: 1.0,
  /** Fingers that must be curled (of 4) for a fist. */
  AIR_FIST_MIN_FINGERS: 4,
  /** A fist must be held this long to clear every stroke. */
  AIR_FIST_HOLD_MS: 1000,
  /** Strokes fade out starting this long after the pen lifts (unless keep is on). */
  AIR_FADE_AFTER_MS: 8000,
  /** Fade-out duration once a stroke starts to fade. */
  AIR_FADE_MS: 1000,
  /** One Euro min cutoff and beta for the pen position (normalised coordinates, per second). */
  AIR_SMOOTH_MIN_CUTOFF: 1.5,
  AIR_SMOOTH_BETA: 8,
  /** New points closer than this to the last one (fraction of the frame height) are dropped. */
  AIR_MIN_POINT_DIST: 0.004,
  /** Hard cap on points per stroke and on strokes kept, so memory stays bounded. */
  AIR_MAX_POINTS: 600,
  AIR_MAX_STROKES: 40,
  /** Ink line width as a fraction of the frame height, and the glow brush width multiplier. */
  AIR_LINE_WIDTH: 0.012,
  AIR_GLOW_WIDTH_MULT: 1.8,
  /** Wobble amplitude (fraction of frame height) and wavelength (fraction of frame height along the stroke). */
  AIR_WOBBLE_AMP: 0.0025,
  AIR_WOBBLE_WAVELENGTH: 0.05,
  /** Dark ink colour used for the outline, same as the XDoG lines in the lens shader. */
  AIR_INK_COLOR: '#120f17',
  /** Spooky stroke colours: name and hex. */
  AIR_COLORS: [
    { id: 'pumpkin', hex: '#ff8a1f' },
    { id: 'slime', hex: '#7dff3a' },
    { id: 'witch', hex: '#b04bff' },
    { id: 'blood', hex: '#ff2d4a' },
    { id: 'ghost', hex: '#e8f7ff' },
  ],

  // Face paint (src/lens/face-mesh.ts, paint.ts). Off by default: enable with ?paint=1 (or ?paint=<id>) or the Face paint button.
  /** Starting paint opacity, 0 to 1. The slider changes it live. */
  PAINT_OPACITY: 0.85,
  /** Opacity slider step. */
  PAINT_OPACITY_STEP: 0.05,
  /** How the paint blends with the face: 'soft-light' or 'multiply'. Both let skin texture show through. */
  PAINT_BLEND: 'soft-light' as 'soft-light' | 'multiply',
  /** Share of the opacity also drawn as a plain overlay, so pale paint and dark ink keep their strength. 0 to 1. */
  PAINT_SOLID_SHARE: 0.6,

  // Expression and gesture triggers (src/triggers/). Off by default: ?fx=1 or the Spooky fx button.
  /** Both eyeBlink blendshapes above this count as closed. */
  FX_BLINK_CLOSE: 0.55,
  /** Both below this count as open again (lower than FX_BLINK_CLOSE: hysteresis). */
  FX_BLINK_OPEN: 0.3,
  /** A blink fires on reopening if the eyes were closed for at least this long (ms). */
  FX_BLINK_MIN_MS: 60,
  /** Closed longer than this (ms) is a held shut eye, not a blink, and does not fire. */
  FX_BLINK_MAX_MS: 700,
  /** Minimum time between blink bursts (ms). */
  FX_BLINK_COOLDOWN_MS: 1500,
  /** jawOpen above this releases a ghostly breath puff. */
  FX_JAW_ON: 0.5,
  /** The mouth must close below this before another puff can fire. */
  FX_JAW_OFF: 0.3,
  FX_JAW_COOLDOWN_MS: 1500,
  /** Eyebrow raise (mean of browInnerUp and the outer brow average) above this bounces the hat or hood. */
  FX_BROW_ON: 0.6,
  FX_BROW_OFF: 0.35,
  FX_BROW_COOLDOWN_MS: 800,
  /** Smile (mean of mouthSmileLeft and mouthSmileRight) above this throws candy-corn sparkles. */
  FX_SMILE_ON: 0.6,
  FX_SMILE_OFF: 0.4,
  FX_SMILE_COOLDOWN_MS: 2000,
  /** Wave: the hand x history window (ms), the minimum swing between direction reversals (fraction of frame width), and the reversals needed. */
  FX_WAVE_WINDOW_MS: 1200,
  FX_WAVE_AMPLITUDE: 0.06,
  FX_WAVE_REVERSALS: 3,
  /** After a wave switches costume, the next one is ignored for this long (ms). */
  FX_WAVE_COOLDOWN_MS: 2000,
  /** Waving is ignored while thumb and index are closer than this pinch ratio (the Air Doodle pen is down or about to be). */
  FX_WAVE_PINCH_BLOCK: 0.42,
  /** Particle pool size: the most that are ever alive. */
  FX_MAX_PARTICLES: 40,
  /** Cap while the fps governor has dropped to every 2nd segmentation frame. Fewer particles are spawned and drawn. */
  FX_MAX_PARTICLES_LOW: 16,
  /** Bats per blink, puff size per jaw open, sparkles per smile (before the cap trims them). */
  FX_BAT_COUNT: 4,
  FX_PUFF_COUNT: 4,
  FX_SPARKLE_COUNT: 8,
  /** Particle life (ms) per kind: bat, puff, candy corn, spark. */
  FX_LIFE_MS: [1600, 1400, 1300, 800],
  /** Particle drawn size as a multiple of the face width: bat, puff, candy corn, spark. */
  FX_SIZE_FACES: [0.4, 0.5, 0.18, 0.14],
  /** Bat wing flap period (ms per frame of the two frame flap). */
  FX_BAT_FLAP_MS: 110,
  /** Hat and hood bounce spring: stiffness (1/s^2), damping (1/s), kick velocity (face widths/s), clamp (face widths). */
  FX_BOUNCE_STIFFNESS: 260,
  FX_BOUNCE_DAMPING: 12,
  FX_BOUNCE_KICK: 3.2,
  FX_BOUNCE_MAX: 0.35,

  // Photo booth (src/booth). Off by default: ?booth=1 or the Photo booth button.
  /** Countdown seconds before the first shot. */
  BOOTH_COUNTDOWN_S: 3,
  /** Countdown seconds before each later shot of a burst. */
  BOOTH_BURST_COUNTDOWN_S: 1,
  /** Shots in a burst strip. */
  BOOTH_BURST_SHOTS: 4,
  /** Frame border thickness as a fraction of the photo width. */
  BOOTH_BORDER_FRACTION: 0.045,
  /** Caption band height as a fraction of the photo width (single frame). */
  BOOTH_CAPTION_FRACTION: 0.2,
  /** Burst strip: width of each photo in px, gap between photos as a fraction of that width, and the caption band height as a fraction of it. */
  BOOTH_STRIP_PHOTO_WIDTH: 480,
  BOOTH_STRIP_GAP_FRACTION: 0.04,
  BOOTH_STRIP_CAPTION_FRACTION: 0.4,
  /** Caption printed on every photo. The separator is a middle dot, not a dash. */
  BOOTH_CAPTION: 'Doodle Mirror \u00b7 Kiroween 2026',

  // Extra costumes (lens/costumes.ts, assets/lens/lens.json). Off by default: ?costumes=1 or the More costumes button.
  // The five pieces are lens only; the puppet shows the default skin for them.

  // Monster voice and sound fx (src/audio). Off by default: ?voice=vampire|ghost|monster, ?sfx=1 or the buttons.
  /**
   * Voice presets. pitchSemitones: negative is deeper. reverb: impulse length (s), decay exponent, wet gain.
   * echo: delay (s), feedback (below 1), wet gain. distortion: waveshaper drive (0 clean) and output trim.
   */
  VOICE_PRESETS: {
    vampire: { pitchSemitones: -3, reverb: { seconds: 0.9, decay: 3, wet: 0.22 }, echo: null, distortion: null },
    ghost: { pitchSemitones: 4, reverb: null, echo: { delayS: 0.28, feedback: 0.42, wet: 0.4 }, distortion: null },
    monster: { pitchSemitones: -7, reverb: null, echo: null, distortion: { drive: 14, trim: 0.5 } },
  },
  /** Pitch shifter delay window (s). Longer is smoother for deep voices but adds latency and slight stutter. */
  VOICE_WINDOW_S: 0.1,
  /** Samples in the generated ramp, crossfade and distortion curve tables. */
  VOICE_TABLE_SIZE: 2048,
  /** Master gain of the sound effects. */
  SFX_GAIN: 0.35,

  // Judge friendly modes (.kiro/specs/judge-modes)
  /** Runway mode: total length of the auto show in seconds. Every costume gets an equal slot. */
  RUNWAY_TOTAL_S: 30,
  /** Runway: seconds the title card stays up at the start of each costume slot (capped to the slot). */
  RUNWAY_CARD_S: 2.4,
  /** Runway: title card fade in and fade out time in seconds. */
  RUNWAY_CARD_FADE_S: 0.4,
  /** Video file source: longest ?src= value accepted, in characters. */
  SRC_MAX_LENGTH: 512,
  // Polish: low-power mode, camera switch, offline cache (spec: .kiro/specs/polish)
  /**
   * Low-power mode (off unless ?lowpower=1 or its toggle). It extends the segmentation governor: the governor works at
   * LENS_MIN_FPS (24) and LENS_RECOVER_FPS (45) for segmentation and the shader pass scale; low power enters under
   * LOWPOWER_ENTER_FPS and adds paint on every 2nd frame, a forced 2nd frame segmentation and a badge.
   */
  LOWPOWER_ENTER_FPS: 20,
  /** Low power ends only above this frame rate (hysteresis, so 20 to 26 fps keeps the current state). */
  LOWPOWER_EXIT_FPS: 26,
  /** Smoothing of the low power frame time average (0..1, higher reacts faster). */
  LOWPOWER_EMA: 0.1,
  /** Minimum frames between low power changes. */
  LOWPOWER_DWELL_FRAMES: 90,
  /** Automatic switch on: fps under this for LOWPOWER_AUTO_HOLD_MS in a row (never at startup). */
  LOWPOWER_AUTO_FPS: 15,
  LOWPOWER_AUTO_HOLD_MS: 5000,
  /** The automatic watch ignores the first this many ms of rendering (model load, camera warm-up). */
  LOWPOWER_AUTO_WARMUP_MS: 4000,
  /** Service worker cache name prefix. The build appends a content version, so old caches are deleted on activate. */
  SW_CACHE_PREFIX: 'doodle-mirror-',
  /** Fade duration of the skin swap poof when prefers-reduced-motion is set, ms (the normal fog burst is POOF_MS). */
  POOF_REDUCED_MS: 250,
  /** Peak opacity of the reduced-motion poof fade. */
  POOF_REDUCED_ALPHA: 0.5,
} as const;

export type Config = typeof CONFIG;

/** Feature extraction and pose scoring tunables (units: shoulder widths, origin at shoulder midpoint, y down). */
export const POSE_CONFIG = {
  /** Shoulder landmarks below this visibility mean no usable person. */
  MIN_SHOULDER_VISIBILITY: 0.35,
  /** Wrist below this visibility is treated as hanging down out of frame. */
  MIN_WRIST_VISIBILITY: 0.3,
  /** Face width fallback when ears are not visible. */
  FACE_WIDTH_DEFAULT: 0.6,
  /** Hand wrist must be this close to a pose wrist to be matched to it. */
  HAND_MATCH_DISTANCE: 0.8,
  /** Finger counts as extended when tip-to-wrist > pip-to-wrist * this. */
  FINGER_EXTENDED_RATIO: 1.12,
  /** Thumb counts as extended when tip is this much farther than the ip from the pinky base. */
  THUMB_EXTENDED_RATIO: 1.1,
  /** Thumb tip must be above the index base by this fraction of hand size for thumbs_up. */
  THUMB_UP_LIFT: 0.35,

  /** Wrist height above nose (hands_up) ramp. */
  HANDS_UP_RAMP: [0.1, 0.7],
  /** Lateral wrist distance from centre (open_arms) ramp. */
  OPEN_ARMS_LATERAL_RAMP: [1.0, 1.8],
  /** Wrist higher than this above the shoulder line is not "level" for open_arms. */
  OPEN_ARMS_LEVEL_RAMP: [0.3, 0.9],
  /** Wrist lower than this below the shoulder line is not "level" for open_arms. */
  OPEN_ARMS_LOW_RAMP: [1.0, 1.8],
  /** Outward wrist reach beyond the shoulder (shoulder widths) for point. */
  POINT_REACH_RAMP: [0.6, 1.2],
  /** Wrist height above the shoulder line where point stops counting. */
  POINT_HIGH_RAMP: [0.6, 1.2],
  /** Wrist height below the shoulder line where point stops counting. */
  POINT_LOW_RAMP: [0.6, 1.2],
  /** Other wrist height below the shoulder line where it counts as "down" (point). */
  POINT_OTHER_DOWN_RAMP: [0.4, 1.0],
  /** Wrist height above shoulder line for wave raised ramp. */
  WAVE_RAISED_RAMP: [0.1, 0.6],
  /** Wrist higher than this above the nose is hands_up, not wave. */
  WAVE_TOO_HIGH_RAMP: [0.7, 1.3],
  /** Wrist x range over the history window (shoulder widths) for wave motion. */
  WAVE_MOTION_RAMP: [0.15, 0.5],
  /** Wave score kept for a raised but still hand. */
  WAVE_STILL_FLOOR: 0.35,
  /** Wave palm factor when hand landmarks are missing. */
  WAVE_NO_HAND_PALM: 0.8,
  /** Wrist below this (shoulder widths below the shoulder line) is not lifted for thumbs_up. */
  THUMBS_LIFT_RAMP: [0.6, 1.4],
  /** Max thumbs_up score from pose landmarks alone. */
  THUMBS_POSE_ONLY_MAX: 0.7,
  /** Pose-landmark thumb above wrist ramp (shoulder widths). */
  THUMBS_POSE_THUMB_RAMP: [0.1, 0.3],
  /** Point finger factor when hand landmarks are missing. */
  POINT_NO_HAND_FACTOR: 0.5,
  /** Point finger factor when the hand is known but not index-only. */
  POINT_WRONG_HAND_FACTOR: 0.15,
  /** Wrist-to-nose distance in face widths: facepalm (tight) and dab cross-face (loose). */
  FACEPALM_RAMP: [1.6, 0.8],
  DAB_CROSS_RAMP: [2.4, 1.2],
  /** Arm extension and raise for the dab diagonal arm. */
  DAB_EXTENSION_RAMP: [1.2, 1.8],
  DAB_RAISED_RAMP: [0.3, 0.9],
  DAB_LATERAL_RAMP: [0.8, 1.4],
  /** How strongly a diagonal other arm suppresses facepalm. */
  FACEPALM_DAB_PENALTY: 0.8,
  /** Close-up fallback: shoulder width as a multiple of face width (ear to ear). */
  CLOSEUP_SHOULDER_PER_FACE: 2.6,
  /** Close-up fallback: shoulder line sits this many face widths below the nose. */
  CLOSEUP_SHOULDER_DROP_FACES: 1.5,
  /** Close-up hands_up: wrist above the nose (shoulder widths), above the top of the head. */
  CLOSEUP_HANDS_UP_RAMP: [0.3, 0.7],
  /** Close-up wave: horizontal distance from the nose (shoulder widths) that counts as beside the head. */
  CLOSEUP_WAVE_LATERAL_RAMP: [0.15, 0.45],
  /** Close-up wave: wrist above the nose beyond this is hands_up, not wave. */
  CLOSEUP_WAVE_TOO_HIGH_RAMP: [0.5, 0.9],
  /** Close-up wave: wrist below the nose by more than this (shoulder widths) is not beside the head. */
  CLOSEUP_WAVE_LOW_RAMP: [-0.9, -0.4],
  /** A palm or wrist closer than this to the nose (face widths) counts as covering the face (mouth cues are untrusted). */
  FACE_COVERED_DIST: 1.0,
  /** Idle = max(IDLE_THRESHOLD, 1 - IDLE_SUPPRESSION * best other score). */
  IDLE_SUPPRESSION: 0.9,
} as const;
