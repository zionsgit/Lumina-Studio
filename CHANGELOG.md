# Changelog

## 1.8.3

This release focuses on startup performance and preview stability. Everything below was verified
on macOS 26 / Apple Silicon and is new relative to 1.8.0.

### Added

- **Splash screen** — a 760×460 transparent, frameless window with an 18 px rounded shell. It is
  shown before the main window paints and closes on `ready-to-show`. Design explorations are in
  [`docs/splash/`](docs/splash/).
- **Maximize on launch** — the main window maximizes on `ready-to-show` (disable with the
  `STUDIO_NO_MAXIMIZE` environment variable).

### Changed

- **Windows package format** — the portable self-extracting exe has been replaced by a plain
  unpack-and-run zip. The old exe re-extracted 313 MB on every launch, which caused roughly 30 s
  cold starts; the zip is extracted once, so subsequent launches take only a few seconds. See
  the bundled `使用说明.txt` for setup details.
- **Preview stability** — the preview render surface is pinned to a fixed pixel size and scaled
  only by CSS. Previously a global `window.resize` listener registered by color4bg could rewrite
  `canvasW`/`canvasH` and the camera when the window was resized, changing the composition.
- Package version bumped to 1.8.3; macOS and Windows builds regenerated.

### Verified

- Startup: Windows no longer re-extracts on every launch; splash appears before the first main-window paint.
- Preview: resizing the window no longer re-derives the composition.
- All 14 generators render in preview.
- Chinese ↔ English: 20 key elements, 0 position mismatches.
- 245 palettes from 9 color4bg.com categories; 5-color palettes cycle the first color to fill 6.
- Four presentation scenes apply generator + colors + parameters + seed.
- Preview matches export within 1.5 mean-abs-diff at 4K for all 13 tested generators.
- Undo / redo, palette shaping, custom presets and the crossfade clamp remain functional.

### Known gaps

- Still unsigned and not notarized. On macOS, remove quarantine with
  `xattr -dr com.apple.quarantine "/path/to/Lumina Studio.app"` if Gatekeeper blocks launch.
- The Windows zip was built and structurally verified on macOS but has not been executed on
  Windows hardware; MP4 export there has not been end-to-end tested.
- Some generator defaults and parameters are still being tuned to color4bg.com.

## 1.8.0

Added undo/redo, named palette/scene presets, lightness/saturation shaping, a 2 s default crossfade
clamped to 1–3 s, an iPhone-style language toggle, unified gold export buttons, and a Latin-first
font stack for consistent PNG/MP4 labels on Windows.

## 1.7.0

Initial published release: 14 generators, 245 palette presets, four presentation scenes,
per-generator transform (rotation 0–360°), 60 fps deterministic preview, and seamless H.264 MP4
export up to 4K with crossfade, ping-pong and hard-cut loops.
