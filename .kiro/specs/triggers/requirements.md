# Expression and gesture triggers: requirements

Spooky effects in Doodle Lens fired by the face and hands. Opt in, off by default.

1. **Blink** (both eyes closed, then open): a few doodle bats flap out from behind the head.
2. **Mouth wide open** (`jawOpen` above 0.5): a ghostly breath puff from the mouth.
3. **Eyebrows up**: the hat or hood bounces.
4. **Smile**: candy-corn sparkles around the face.
5. **Wave** (hand x oscillation): switch to the next costume.
6. Particles are lightweight sprites, at most 40 alive. The existing fps governor lowers that cap (16) when it drops to every 2nd segmentation frame.
7. Behind a **Spooky fx** button and the `?fx=1` URL param (`?fx=0` forces off), default off, persisted like the other flags.
8. Detectors have cooldowns and hysteresis so noisy blendshapes cannot flicker. A wink, a held eye and a one frame spike are not blinks.
9. A wave never fires while the thumb and index are pinched, so it cannot clash with the Air Doodle pen.
10. Lens mode is unchanged with the feature off. The sprites load only the first time it is switched on. No new model.
11. Effects are drawn on the lens output, so recorded clips include them.
