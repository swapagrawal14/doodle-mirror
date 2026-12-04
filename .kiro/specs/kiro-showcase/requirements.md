# Kiro showcase: requirements

Show how the app was built with Kiro: hooks, checks, a generated README feature list and an honest usage log.

1. **Hooks.** `.kiro/hooks/` has one hook that runs the tests when a file under `src/` is saved, one that runs `npm run check:lens` when `assets/lens/lens.json` or a lens PNG is saved, and one that regenerates the README feature list when a spec's `requirements.md` is saved. Same JSON schema as the existing hooks.
2. **Lens check.** `scripts/check-lens.mjs` reads `assets/lens/lens.json` and fails with one line per problem when: an item file is missing, the PNG header size differs from `size`, an anchor or face oval is outside the image, a skin references an undefined item, or a paint PNG is missing. Exit code is non-zero on any problem.
3. **README feature list.** `scripts/gen-readme-features.mjs` rewrites the text between `<!-- features:start -->` and `<!-- features:end -->` in `README.md` from the title and first sentence of each `.kiro/specs/*/requirements.md`, sorted by folder name. Running it twice changes nothing. `--check` exits 1 when the README is stale.
4. **Usage log.** `.kiro/KIRO_USAGE.md` lists, per feature, the spec, steering touched, hook involvement, commit and what is untested on device. It states only what the git history and the repository show. Where a human's tuning cannot be known from the repository, it says so.
5. **README.** One table of all `?flag=` params and keys, and a short list of what is untested on device.
6. **No app change.** This is tooling and docs only. It adds no flag, no UI and no runtime code, so Doodle Lens behaves exactly as before.
