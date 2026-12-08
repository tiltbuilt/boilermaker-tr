---
name: color-scheme-swatches
description: Regenerate the preview-image swatches (SVG data URLs) for the Button Box "Color Scheme" and "Page Header Color Scheme" fields from the color schemes in src/css/app-theme-project.css, write them into the field's project config, and apply it. Use when the user asks to update, regenerate or refresh the color scheme swatches/previews, or after color schemes are added or their colors change.
---

# Color Scheme swatches

Two Button Box Visual Choice fields, shown as swatches, offer the color schemes:
- **Color Scheme** (`colorScheme`), on sections and blocks.
- **Page Header Color Scheme** (`pageHeaderColorScheme`), on Pages. It was converted from Pickture.

Both get the same swatches: one preview image per scheme. The handles are listed in `FIELD_HANDLES` at the top of
`generate.mjs`; add any new scheme-picker field there. Each image is an SVG data URL built from that scheme's CSS
variables:

| Part of the tile | Comes from |
|---|---|
| Tile background | `--color-bg-primary` |
| Large "Aa" | `--color-text` |
| Small "Link" | `--color-link` |
| Bar along the bottom | the default button background: the `background-color` var in `.btn, .btn-standard` (src/css/components/button.css), resolved for the scheme (currently `--color-link`) |
| Border | fixed `#c8ccd2` hairline, so dark tiles still stand out in the control panel |

`generate.mjs` (next to this file) does the work: it reads the schemes and the `@theme` color tokens, resolves
`var()` chains, builds the SVGs, and edits only the image lines of the field's YAML. Each scheme is the first
`.color-theme-*` class in its rule. The aliases `.color-theme-default` and `.color-theme-page-header-default` are
skipped, and the option is matched on that value (e.g. `color-theme-light`).

## Steps

Run everything from the project root.

1. **Dry run.** See what would change and create a preview page:
   ```bash
   node .claude/skills/color-scheme-swatches/generate.mjs --preview <scratchpad>/color-scheme-swatches.html
   ```
   The output lists each scheme's resolved colors. For each field option it says `update`, `same` or `keep`. `keep`
   means the option has no matching CSS rule; it is left alone, so tell the user about it. `MISSING` means a scheme
   has no field option yet.
2. **Show the user the swatches.** Screenshot the preview page and send it. In this project a headless Chrome
   screenshot works; the app's file pane may not render it.
3. **If any scheme is `MISSING`,** ask the user whether to add it and what label it should have. The default label is
   the class suffix in Title Case plus " Mode", e.g. `color-theme-high-contrast` becomes "High Contrast Mode". Don't
   add options unasked.
4. **Write.** Pass `--add` and `--label` only if the user agreed to add options:
   ```bash
   node .claude/skills/color-scheme-swatches/generate.mjs --write [--add] [--label color-theme-x="Label"]
   ```
5. **Apply to the database.** Mutagen sync comes first, so the container sees the edited YAML:
   ```bash
   ddev mutagen sync && ddev craft project-config/apply
   ```
   Then confirm `ddev craft project-config/diff` reports no pending changes.
6. **Report and stop.** Tell the user what changed. Don't commit unless the user asks.

## Notes

- **Changing the design:** edit `svg()` in generate.mjs. The tile is 40×40, and Button Box draws it at 48×48 at the
  field's "auto" image size.
- **Colors:** any CSS color is allowed (`#hex`, `rgb()`, `oklch()`), as long as it ends up in a `--color-*` token in an
  `@theme` block or is set directly in the scheme rule. A `var()` the script can't resolve stops it with an error
  naming the variable.
- **Field type:** the script refuses to run if either field isn't a Button Box Visual Choice field.
- **`--add`:** adds a missing scheme to every field in `FIELD_HANDLES`. If a scheme should appear in only one of
  them, add it to that field in the control panel and run the script without `--add`.
- **CP sizing rule:** the 48×32 swatch-size CSS in `modules/iconvolumesvg/IconVolumeSvg.php` only applies to fields
  that also contain solid colour swatches, so these square images aren't affected.
