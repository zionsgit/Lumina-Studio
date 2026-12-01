# Changelog

## 1.8.0

Lumina Studio 1.8 adds editing conveniences and Polish on both platforms. All changes below are
new or expanded relative to 1.7.0.

### Added

- **Undo / redo** — state-level history covering the generator, seed, palette, parameters and
  rotation; available from the Edit menu and `Cmd/Ctrl+Z`.
- **Custom presets** — save a named palette, or a named scene that captures the palette,
  generator, seed and parameters together.
- **Palette shaping** — global lightness and saturation steppers, fully reversible.
- **Crossfade control** — export crossfade now defaults to 2 s and is clamped to 1–3 s.

### Changed

- **Language switch** — replaced with an iPhone-style sliding toggle.
- **Export buttons** — PNG and MP4 now share the same size and gold styling.
- **Fonts** — Latin-first stack with Segoe UI + Microsoft YaHei, so numbers and terms like
  PNG / MP4 keep the same face and size in both languages on Windows.
- Package version bumped to 1.8.0; macOS and Windows builds regenerated.

### Verified

- All 14 generators render in preview.
- Chinese ↔ English: 20 key elements, 0 position mismatches.
- 245 palettes from 9 color4bg.com categories; 5-color palettes cycle the first color to fill 6.
- Four presentation scenes apply generator + colors + parameters + seed.
- Preview matches export within 1.5 mean-abs-diff at 4K for all 13 tested generators.
- 30° rotation exports a filled frame with no black corners.
- Undo / redo, palette shaping, custom presets and the crossfade clamp are all verified.

### Known gaps

- Still unsigned and not notarized. On macOS, remove quarantine with
  `xattr -dr com.apple.quarantine "/path/to/Lumina Studio.app"` if Gatekeeper blocks launch.
- The Windows portable exe is built and structurally verified on macOS but has not been executed
  on Windows hardware; MP4 export there has not been end-to-end tested.
- Some generator defaults and parameters are still being tuned to color4bg.com.

## 1.7.0

Initial published release: 14 generators, 245 palette presets, four presentation scenes,
per-generator transform (rotation 0–360°), 60 fps deterministic preview, and seamless H.264 MP4
export up to 4K (3840×2160) with crossfade, ping-pong and hard-cut loops.
