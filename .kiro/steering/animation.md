---
inclusion: fileMatch
fileMatchPattern: "src/{render,rig,pose,face}/**/*.ts"
---

# Animation rules

Doodle Lens (see tech.md and product.md) is the default app mode. Behind its **Puppet** toggle, two puppet modes exist. **Rig mode is the puppet default** (`CONFIG.RIG_MODE = true`). The legacy pose mode (below, "Pose mode") stays in the code and runs only when `RIG_MODE` is false or when WebGL or the rig assets fail to load.

## Rig mode (default): live 1:1 mirror
- Art: `assets/rig/rig.json`, per skin an armless body, two arm textures hanging straight down and two sleeve overlays. Use only this art; read it through `rig.json` and `BASE_URL`.
- Draw order: body, face patches, left arm, right arm, left sleeve, right sleeve. The body and face are drawn on the 2D stage; the arms and sleeves are WebGL (offscreen canvas composited onto the stage, so the recorder still captures the 2D stage).
- Each arm is one textured mesh (10 x 40 cells, precomputed per skin) skinned to two bones: shoulder to elbow and elbow to wrist. Skin weight is a smoothstep across `ELBOW_BLEND_PX` (80 px) centred on the elbow, so the bend is a single smooth curve. **Never** draw an arm as two rigid pieces or show a joint.
- Bone angles come from pose landmarks every frame: angle of the vector from straight down (rest = 0, positive toward screen right), x scaled by the video aspect. Landmarks are already x-mirrored by the tracker, so landmarks 12/14/16 drive the arm on the right of the screen and 11/13/15 the arm on the left.
- Smoothing: One Euro filter (`ONE_EURO_MIN_CUTOFF` 1.0, `ONE_EURO_BETA` 0.02), time based, angles unwrapped.
- Low visibility (below `RIG_VISIBILITY_MIN`) on an elbow or wrist eases that bone to rest linearly over `REST_EASE_MS` (300 ms), never snaps. If either shoulder is not visible (close-up selfie) all arms and the lean ease to rest and only the face drives.
- Whole body: lean from the shoulder line tilt, clamped to +/-`LEAN_MAX_DEG` (8), pivot at the feet, face patches move with it. A small vertical bob (clamped to `BOB_MAX_PX`) follows the shoulder height against a slow baseline. Breathing and sway stay, scaled by reduced motion.
- Face is continuous: the mouth patch scales vertically with `jawOpen` (closed uses the M patch), `O` only when `mouthFunnel` > 0.45, the smile patch when the mean of `mouthSmileLeft/Right` > 0.45 (laugh when also jaw > 0.55). Eyes use `eyeBlinkLeft/Right` per eye with the open/half/closed patches (thresholds `BLINK_HALF`, `BLINK_CLOSED`); the left blendshape is the user's left eye, which is on the left of the mirrored screen. Patches sit on the idle head anchor from `manifest.json`. Without a face: smile patch and auto-blink.
- No per-frame allocation in the render loop; meshes and textures are built once per skin. Every tunable lives in `src/config.ts`.

# Pose mode (legacy, pose first, motion second)

The rules below apply only to the legacy pose mode.

Source: Swapnil's Rigpop Motion rules, https://github.com/swapagrawal14/rigpop-motion/blob/main/AGENTS.md

## The character is always a complete drawing
- At any moment the stage shows one full pre-drawn pose PNG from the active skin (plus, during a transition, the outgoing pose for at most the transition window).
- **Never** rotate, stretch, skew or IK individual limbs. **No visible joints**, no shoulder balls, no separately drawn arms. The tracked skeleton only *chooses* which drawing to show.
- If a gesture is not in the pose pack, map it to the nearest drawn pose (usually `idle`). Do not invent motion for it.

## Choosing the pose
- Landmarks → normalised features (divide by shoulder width, origin at the shoulder midpoint, mirror x for selfie view).
- Classifier returns a score 0..1 for every pose. Pick the best.
- **Hysteresis:** only switch when the candidate beats the current pose's score by `SWITCH_MARGIN` (default 0.15) for `CONFIRM_FRAMES` consecutive frames (default 4 at 30 fps ≈ 0.13 s).
- **Minimum hold:** after a switch, stay at least `MIN_HOLD_FRAMES` (default 9 ≈ 0.3 s), except for switching back to `idle` when tracking is lost for >0.5 s.
- When no person is detected, ease to `idle` and fade the face patches to `eyes_open` + `smile`.

## Moving between poses
- The swap lands as a **cut on the beat**, sold by a short **pose warp**: the incoming drawing starts at scale (1.04, 0.96) anchored at the feet and eases to (1, 1) over ~160 ms with `easeOutBack`; an anticipation squash of (0.97, 1.03) for ~60 ms precedes it.
- **Default transition mode is `cut`.** Swapnil's Rigpop rule found that cross-dissolving two painted poses reads as a ghosted double character. A `crossfade` mode (≤120 ms, `easeInOutCubic`) and a `smear` mode (outgoing pose motion-blurred by drawing it 3 times at decreasing alpha along the gesture direction for ≤80 ms) exist as options in `config.ts` and the debug panel, but stay off by default unless Swapnil chooses them after seeing them.
- Secondary motion only as small offsets on the whole current drawing: breathing (scale y ±0.8%, 3.2 s sine), sway (x ±4 px, 4.5 s), a tiny bob after a switch. Never per-limb.
- Everything eased. No linear moves.

## Face on top of the pose
- Every pose in the manifest has a `head` anchor `{x, y, size}` in pose-image pixels: x,y is the face centre (between the eyes and mouth), size is the face width.
- Eye and mouth patches are drawn at that anchor, scaled by `head.size / skin.face.refSize`, using the patch rects stored in the manifest (relative to the face centre).
- The mouth patch must cover the drawn mouth completely so only one mouth is ever visible. Same for eyes.
- Each pose has a `face` mode in the manifest: `full`, `eyes-only`, `mouth-only` or `none`. `facepalm` is `mouth-only` because the hand covers one eye; drawing eye patches there would paint over the fingers. Honour the mode.
- Eyes: eye-aspect ratio (EAR) from FaceLandmarker eye landmarks, averaged over both eyes and smoothed (EMA α=0.5). EAR > 0.24 → open, 0.17–0.24 → half, < 0.17 → closed (tunable). Fall back to the `eyeBlinkLeft/Right` blendshapes if landmarks are missing. Add an idle auto-blink every 3–6 s when the face is not tracked.
- Mouth (visemes) from blendshapes, priority order: `jawOpen > 0.55` and smile → `laugh`; `mouthFunnel`/`mouthPucker > 0.35` → `O`; `jawOpen > 0.35` → `A`; `mouthStretch`/wide + small jaw → `E`; smile > 0.45 and jaw < 0.15 → `smile`; otherwise `M`. Hold each viseme at least 2 frames to avoid chatter. When the face is lost but mic is on, use mic RMS to alternate `M`/`A`/`E`.
