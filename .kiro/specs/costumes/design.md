# Extra costumes: design

## Data
`assets/lens/lens.json` gains eight items, five skins and a `paints` map (costume id to paint id).
`LensItem.widthPerFace` (optional) sets the drawn width as a multiple of the face width. Items without it use the `CONFIG` default.
`parseLensManifest` validates the new fields: anchors must lie inside the image, `widthPerFace > 0`, paints must be known `PAINT_IDS`, and `paints` may only name existing skins.

| Costume | Items | Paint |
|---|---|---|
| witch | witch_hat, clip_broom | witch (green) |
| pumpkin | pumpkin_face + pumpkin_stem | pumpkin |
| skeleton | skeleton_ribcage | skeleton |
| mummy | mummy_wrap, mummy_bandage | none |
| devil | devil_horns, clip_tail | devil (red) |

Two paints were added to `scripts/gen-paint.mjs` and `PAINT_IDS`: `witch` and `devil`. The original five keep their order and bytes.

## Placement (`src/lens/accessories.ts`)
New kinds: `hat` (witch_hat, pumpkin_stem, devil_horns), `forehead` (mummy_bandage), `clipRight` (clip_tail). `skeleton_ribcage` uses the new `torso` kind (shoulders and hips from pose, shoulders-only estimate, face fallback), `pumpkin_face` reuses `hood`, `mummy_wrap` reuses `hood` (face oval fit), `clip_broom` reuses `clip`.
`FaceMetrics` gains the forehead top (landmark 10) and the screen-right cheek.
- hat: anchor at the forehead top raised `HAT_RISE_FACES` face widths along the face up axis.
- forehead: anchor `FOREHEAD_DROP_FACES` face widths below the forehead top along the face down axis.
- clipRight: mirror of the left clip, about the screen-right cheek.
All rotate with the eye line roll and go through the existing One Euro smoothing and fade.

## Art
`scripts/lib/doodle-svg.mjs` holds the shared PRNG, wobbly path, shape and grain helpers and the resvg rasteriser. `gen-paint.mjs` and `gen-costumes.mjs` both use it. `gen-costumes.mjs` writes the PNGs and merges items, skins and paints into lens.json, leaving existing entries alone.

## UI and wiring
- `ui/costume-controls.ts`: the More costumes toggle. `ControlBar.addCostumes` appends the five chips (hidden until on) to the scrolling `.chip-group.costumes`.
- `main.ts`: `resolveFlag('costumes', ...)`, default false. `Costumes.loadItems(extraItemIds)` loads sprites only when the feature is on. Turning it off while on an extra costume switches to default.
- `puppetSkinFor(id)` maps extra costumes to the default puppet skin. The chip stays highlighted and the poof still plays.
- Costume paint: `selectSkin` sets `paintId` and updates the picker (`setPaint`), and loads the texture only if Face paint is on.

## Tests
Placement math, lens.json validation (files exist with the declared size, anchors inside images, face oval inside the wrap, every skin item defined, every item used, paints known), puppet fallback, lazy item split.
