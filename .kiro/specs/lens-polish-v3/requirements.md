# Lens polish v3: requirements

Doodle Lens keeps real eyes and mouths and fixes five visible rough edges found in review of the lens quality pass.

1. **Eyes and face.** Eyes and the mouth keep the real camera pixels at full detail: no cel bands, no smoothing and no ink inside both eyes and the inner mouth, so real pupils never turn into empty white shapes. Face ink draws only a thin outline around the eyes and never fills them. The face oval (from landmarks) uses a weaker cel look so skin keeps some real texture.
2. **Darker darks and clean edge.** Near-black hair and clothes stay dark (higher, harder dark threshold), light grain is weaker, and the mask edge is eroded and feathered by 3 px so no halo shows. Medium is the default look.
3. **Full-screen dock.** The lens canvas fills the viewport (`object-fit: cover`) under a slim dock (costume carousel, record, More). Everything else sits in a More sheet that is closed at start. Low power turns on by itself only after 5 s under 15 fps and shows a toast.
4. **Costumes.** A skeleton ribcage anchored to shoulders and hips, a pumpkin head frame with stem, and a fade-and-pop when the costume changes.
5. **Speed.** Models run only when needed, the resolution governor drops at 28 fps, and the internal long side is capped at 720 px. Puppet mode tracking is unchanged.

Out of scope: changing or enabling any flag that is off by default.
