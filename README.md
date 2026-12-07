# Lumina Studio 2.0.1

A local desktop studio for ambient, generative backgrounds. Pick a generator, tune colour and
motion, transform the frame, and export a seamless MP4 or a still PNG at your own resolution.

Built with Electron + Chromium WebGL + WebCodecs. Runs on macOS (Apple Silicon) and Windows x64.

界面默认中文，右上角 **中文 / EN** 切换；语言与主题偏好保存在本地，切换语言不改变控件位置。

---

## Download

Both builds are portable — unzip and run, nothing to install.

| Platform | File |
|---|---|
| macOS (Apple Silicon) | `Lumina-Studio-2.0.1-mac-arm64.zip` |
| Windows (x64, portable) | `Lumina-Studio-2.0.1-win-x64-portable.zip` |

**macOS note:** the app is ad-hoc signed, so the first launch may warn. Run this once:

```bash
xattr -dr com.apple.quarantine "/Applications/Lumina Studio.app"
```

---

## Features

### Generators (17)

Displayed in the order you actually reach for them. Each entry shows a real mid-clip frame,
never frame 0 (several generators start on a black frame).

| # | 名称 | What it animates |
|---|---|---|
| 1 | 光晕漂移 | 色雾缓慢游移 |
| 2 | 绸面流动 | 绸面相互推挤 |
| 3 | 色块呼吸 | 色团胀缩聚合 |
| 4 | 圆点浮游 | 光点柔散飘动 |
| 5 | 柔焦推移 | 色带虚化流动 |
| 6 | 日食 | 环体光晕明灭 |
| 7 | 光环流转 | 环上光色旋动 |
| 8 | 形状扭动 | 形体持续变形 |
| 9 | 波纹交错 | 波峰彼此推挤 |
| 10 | 曲线滑移 | 色带沿线爬行 |
| 11 | 方格起伏 | 方格成排律动 |
| 12 | 方块游走 | 立方缓慢漂移 |
| 13 | 色阶跳变 | 层级逐格切换 |
| 14 | 曲线缠绕 | 细线螺旋缠绕 |
| 15 | 三角翻面 | 三角面片翻转 |
| 16 | 波带起伏 | 横向波纹升降 |
| 17 | 缎面掠光 | 绸面明暗掠过 |

### Palettes
- **245 presets** copied from color4bg.com (9 categories, exact site colours)
- Palette **favorites** and **recently used**, persisted locally
- 6-colour palette picker, lightness / saturation offsets, per-generator seed

### Export
- **MP4** (H.264 via WebCodecs) up to 4K, 24–60 fps, 8–40 Mbps
- **PNG** of exactly the frame you paused on
- Loop closure: periodic generators (日食, 光环, 缎面) are seamless by construction —
  frame N *is* frame 0. The rest use a crossfade built from pre-rolled tail frames.
- 日食 and 光环 always export exactly one cycle; their time-range control is disabled.

### Editing
- **Undo / redo covers every control** — sliders, number fields, selects, colour chips,
  generator switches, export settings and keyboard edits. One entry per gesture.
- **Space** toggles playback from anywhere except while typing in a text field.
- Theme follows the OS by default; the toggle cycles system → light → dark.
- Day and night themes, both with matched launch screens.

---

## Build from source

```bash
pnpm install
node node_modules/esbuild/bin/esbuild src/renderer/app.js \
  --bundle --format=iife --platform=browser --outfile=dist/renderer.js
node node_modules/electron-builder/cli.js --mac dir     # macOS
node node_modules/electron-builder/cli.js --win --x64   # Windows (needs a win32 electronDist)
```

`electron-builder` on a Mac needs the win32 Electron distribution for the Windows target:

```bash
unzip ~/Library/Caches/electron/*/electron-v*-win32-x64.zip -d electron-win-x64
node node_modules/electron-builder/cli.js --win --x64 -c.electronDist=electron-win-x64
```

---

## Project layout

```
electron/          main process, preload, save dialogs
src/renderer/      UI shell, styles, generator definitions, thumbnails
src/renderer/surface/   surface (satin) and GradFlow (eclipse) backends
dist/renderer.js   bundled renderer (committed so the app runs without a build)
```

---

## Credits

Generator mathematics and palette presets come from **color4bg.com**. The eclipse generator is
ported from **GradFlow** (MIT). The surface/satin renderer is original.
