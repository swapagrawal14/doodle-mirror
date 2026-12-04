# Air Doodle: requirements

Draw in the air with your index finger on top of the Doodle Lens output, Snapchat-lens style.

## User stories and acceptance criteria

1. **Pen control.** As a user, I pinch my thumb and index finger to draw and open my hand to stop.
   - 1.1 The pen goes down when thumb tip to index tip distance divided by hand size (wrist to middle knuckle) is below `AIR_PINCH_ON`, and up above `AIR_PINCH_OFF` (hysteresis, so it does not flicker).
   - 1.2 The pen lifts when the hand is lost.
   - 1.3 A closed fist never draws.
2. **Strokes.** Strokes follow the index fingertip in screen space.
   - 2.1 The fingertip is smoothed with a One Euro filter.
   - 2.2 Strokes have a slight, stable hand-drawn wobble.
   - 2.3 The ink brush has a dark outline in the XDoG line colour under a coloured core. The glow brush has a bright core and a blurred halo.
   - 2.4 There are 5 spooky colours (pumpkin, slime, witch, blood, ghost) and 2 brushes (ink, glow).
3. **Clear.** Holding a fist for `AIR_FIST_HOLD_MS` (1 s) clears all strokes. A ring around the pen shows the hold progress. The fist must be released before it can clear again.
4. **Fade.** Strokes fade out starting `AIR_FADE_AFTER_MS` (8 s) after the pen lifts. A Keep toggle disables fading.
5. **Recording.** Strokes are drawn onto the lens output canvas, so recorded clips contain them.
6. **Opt in.** The feature is off by default. It is turned on with the Air doodle button or `?air=1` (`?air=0` forces it off). The button state is remembered in localStorage. With it off, Doodle Lens behaves exactly as before.
7. **Performance.** The feature adds no model, keeps the fps governor untouched, and bounds memory (`AIR_MAX_POINTS`, `AIR_MAX_STROKES`). It is default off until it is measured at 24+ fps on a mid-range Android phone at 720p.
8. **Scope.** Air Doodle is available in Doodle Lens mode only. Puppet mode is unchanged.
