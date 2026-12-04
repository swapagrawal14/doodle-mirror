# Lens quality: tasks

- [x] 1. Spec: requirements, design and tasks (this folder).
- [x] 2. Look: cel shader, ink, wobble, paper overlay, face ink strokes, intensity presets and Look control (`render/lens*`, `lens/face-ink`, `lens/intensity`, `config.ts`).
- [x] 3. Output size and camera: resolution ladder, `outputSize`, `ResGovernor`, mirror helpers and mirror test (`ui/camera`, `camera/facing`, `render/res-governor`).
- [x] 4. Smoothness: tracker schedule, lazy model loading, staggered detection, `DetectGate`, segment interval, `?debug=1` FPS counter (`tracking/*`, `ui/debug`).
- [x] 5. Stickers: head pose, perspective slices, fang anchors, One Euro tuning, face lost fade (`lens/head-pose`, `lens/perspective`, `lens/accessories`, `render/costumes`, `util/fade`).
- [x] 6. UI: bottom dock, bigger status and error text, non-modal onboarding, start button yield (`index.html`, `ui/*`, `styles.css`).
- [x] 7. Docs and checks: README, steering, lint, tests, `GITHUB_PAGES=true npm run build`.
- [ ] 8. Device check (not possible in the sandbox): look and fps on a real Android Chrome phone, 1280x720 negotiation, MediaPipe delegate, perspective feel, tuned One Euro numbers, head pose constants, selfie mirror with a raised right hand.
