# Photo booth: requirements

A framed photo of the Doodle Lens output. Opt in, off by default.

1. A **Shutter** button (and the B key) starts a 3, 2, 1 countdown, then captures the lens output.
2. The photo goes into a spooky frame (dark card, orange border, corner bats) with the caption `Doodle Mirror · Kiroween 2026` (middle dot) and the costume name.
3. **Burst x4** takes 4 shots (3, 2, 1 before the first, 1 second between the rest) and stacks them into one strip with the caption and costume name.
4. **Save photo** downloads a PNG named like `doodle-mirror-booth-witch-20261031-203015.png` (`doodle-mirror-strip-...` for a burst).
5. **Share** appears only where `navigator.canShare({ files })` accepts the PNG (Web Share level 2). Elsewhere only Save is offered. Cancelling the share sheet is not an error.
6. The captured frame includes Air Doodle strokes and fx. The countdown is a DOM overlay and is never in the photo.
7. Behind a **Photo booth** button and the `?booth=1` URL param (`?booth=0` forces off), default off, persisted like the other flags.
8. Lens mode is unchanged with the feature off. The fps governor is untouched. No new model and no new asset (the frame is drawn in code).
9. The shutter and burst chips have aria-labels. Cancel is available during a countdown (B or the Shutter chip, now labelled Cancel). Leaving lens mode cancels a running session.
