---
inclusion: always
---

# Product: Doodle Mirror

Doodle Mirror is a browser toy for Kiroween 2026 (Costume Contest category). **Doodle Lens is the default mode:** your live camera becomes a hand-drawn doodle (shader), cut out over a haunted background and dressed in costume pieces placed from your face landmarks, so every gesture and expression is 1:1. A **Puppet** toggle switches to the second mode, where a hand-drawn doodle character, Swapnil's own cartoon self, mirrors you: your pose, your blinks and your mouth as you talk. Pick a Halloween costume (default, vampire, ghost) and the whole character changes outfit. Record a 9:16 clip with your voice and post it.

## Who it is for
- Kiroween judges and visitors who want a delightful 30-second "wow" in the browser.
- Creators who want a short vertical clip of a talking doodle without any editing software.

## What must feel great
1. **It reads as hand-drawn animation, not a puppet.** The character always shows a complete pre-drawn pose. It never bends limbs, never shows joints, never stretches arms to follow a wrist.
2. **It responds right away.** A held gesture switches the pose within about 0.4 s. Blinks and mouth shapes follow live.
3. **It is calm.** Noisy tracking must never make the character flicker between poses.
4. **It is private.** Video and audio never leave the device. No uploads, no analytics, no accounts.
5. **It is spooky but cute.** Fog, bats, candle flicker, a moon. Hot pink + sunny yellow brand palette stays visible through the Halloween palette.

## Doodle Lens (default mode)
- Camera frame to a Snapchat-style cartoon with a WebGL2 shader (flat cel tone bands, thick wobbling black ink, face ink strokes, paper grain and vignette, Look: Low, Medium, Strong), person segmentation over `assets/bg/haunted.png`, sized to the screen (dpr capped at 2, long side at most 1280). The target is a steady 30 fps on a mid-range Android phone.
- Costume accessories per skin from `assets/lens/lens.json`: default = tulip clip, vampire = collar + fangs (only when jawOpen > 0.15) + bat clip, ghost = hood + ghost clip.
- Stickers turn with the head (yaw and pitch perspective) and fade out when the face is lost. Costume, look and feature buttons are in a bottom dock that never covers the face.
- Outfit buttons and the fog poof change the accessory set. The Puppet button switches to the rig mode below.
- The recorder captures the lens composite in lens mode.

## Core features (v1, puppet mode)
- Live webcam mirror with face, hand and pose tracking (MediaPipe Tasks Vision, on device).
- Pose classifier choosing among 8 drawn poses: idle, wave, point, thumbs_up, hands_up, open_arms, facepalm, dab.
- Face patches on top: eyes open/half/closed, mouths A/E/O/M/smile/laugh.
- Extra lens only costumes behind `?costumes=1` / More costumes (off by default): witch, pumpkin, skeleton, mummy, devil; each may select a face paint. The puppet shows the default skin for them.
- Costume skins: default, vampire, ghost (each a full pose pack + face patches).
- Animated spooky background.
- Record button: 9:16 WebM clip of the stage with mic audio, downloadable.
- Optional "haunt" voice: WebAudio effect on the mic (pitch-down + echo) that also goes into the recording.

## Out of scope (v1)
- Server code of any kind, user accounts, cloud storage, sharing to social networks from inside the app.
- Multiple people at once (track the most prominent person only).
- Free-form limb rigging or IK.

## Tone of UI copy
Short, playful, a little spooky. Example: "Strike a pose, mortal." Never scold the user. Camera-denied state explains how to allow it in one sentence.
