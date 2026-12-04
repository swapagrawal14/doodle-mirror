# Kiro showcase: design

- Pure logic lives in `scripts/lib/lens-check.mjs` (`checkLens`, `pngSizeFromBuffer`) and `scripts/lib/readme-features.mjs` (`specTitle`, `specSummary`, `buildFeatureList`, `replaceFeatures`). Each has a `.d.mts` file so the tests under `tests/scripts/` type check.
- `scripts/check-lens.mjs` and `scripts/gen-readme-features.mjs` are thin wrappers that read files and call the pure functions. npm scripts: `check:lens`, `readme:features`.
- `checkLens(lens, io)` takes `io.pngSize(file)` and `io.paintFile(paint)` so tests need no files. Paint ids map to `lens/paint/<id>.png`, the same path `src/lens/paint.ts` uses.
- The feature list line is `- **Title** (\`.kiro/specs/<dir>/\`): first sentence`. Title is the first heading minus ": requirements", or the humanised folder name for a generic heading. The summary is the first prose line with list markers and bold removed, cut at the first sentence, 160 characters at most.
- Hooks use trigger `PostFileSave` with a regex matcher and action type `command`, like `validate-manifest.json`.
