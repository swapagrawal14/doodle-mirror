# Monster voice and sound fx: requirements

1. **Voices.** Recordings can use Off, Vampire (pitch down, slight reverb), Ghost (pitch up, echo) or Monster (deep, distortion).
2. **Muxed.** The recorder muxes the processed audio with the lens video. With the voice Off and sfx Off the recording path is the original raw mic path.
3. **Headphones only preview.** Hearing the changed voice live is off by default and needs an explicit "I am wearing headphones" toggle, to avoid speaker to mic feedback. The toggle is never persisted and never on by default.
4. **Sound fx.** Poof (costume switch), bats (blink) and sparkle (smile) are synthesised in Web Audio. No audio files. Silent unless Sound fx is on and an AudioContext made after a user gesture is running.
5. **Recording.** Sound fx go to the speakers and, while recording, into the recording.
6. **Off by default.** `?voice=vampire|ghost|monster|off`, `?sfx=1|0`, or the Monster voice and Sound fx buttons. Lens mode and the fps governor are unchanged with it off.
7. **No extra files or network.** No AudioWorklet file, no Blob URL worker, no audio assets.
