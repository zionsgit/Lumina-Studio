import { ColorInfluence } from './color-influence.js';
import { fillPalette, paletteSlots, projectPalette } from './palette-slots.js';
import { GENERATOR_CATEGORIES } from './generator-categories.js';
import {
  AbstractShapeBg, AestheticFluidBg, AmbientLightBg, BigBlobBg,
  BlurDotBg, BlurGradientBg, ChaosWavesBg, CurveGradientBg,
  GridArrayBg, RandomCubesBg, StepGradientBg, SwirlingCurvesBg,
  TrianglesMosaicBg, WavyWavesBg
} from 'color4bg';
import { Muxer, ArrayBufferTarget } from 'mp4-muxer';
import { I18N, GEN_I18N, PARAM_I18N } from './i18n.js';
import { PALETTE_CATEGORIES } from './palettes.js';
import { growToOutput, capturePreviewSize, getPreviewSize, pinPreview, clearPreviewPin } from './normalize.js';
import { SurfaceBackend, SURFACE_GENERATORS } from './surface/backend.js';
import { GradFlowBackend } from './surface/gradflow-backend.js';
import { PARAM_I18N_EXTRA, SURFACE_GEN_I18N, SURFACE_GROUP_I18N } from './surface/labels.js';

/* ------------------------------------------------------------------ *
 * generators
 * ------------------------------------------------------------------ */

function presetColors(category, name) {
  const cat = PALETTE_CATEGORIES.find((c) => c.name === category);
  const p = cat?.palettes.find((x) => x.name === name);
  if (!p) return null;
  const six = p.colors.slice(0, 6);
  while (six.length < 6) six.push(p.colors[six.length % p.colors.length]);
  return six;
}

const PALETTES = {
  vivid: ['#F00911', '#F3AA00', '#F6EE0B', '#39E90D', '#195ED2', '#F00911'],
  pastel: ['#D1ADFF', '#98D69B', '#FAE390', '#FFACD8', '#7DD5FF', '#D1ADFF'],
  pastelglossy: ['#FE8BFC', '#BD9FFB', '#8EDBFD', '#C4F5EF', '#E7F9FE', '#E9FFE0'],
  blue: ['#007FFE', '#3099FE', '#60B2FE', '#90CCFE', '#C0E5FE', '#F0FFFE'],
  deep: ['#0F0B2C', '#1C193E', '#453E55', '#112D4A', '#0B1E3E', '#02101D']
};

const GENERATORS = [
  {
    id: 'ambient-light', name: 'Ambient Light', sub: 'Curl noise · RTT',
    cls: AmbientLightBg, colors: presetColors('Black', 'Shades Of Dark Blue') || PALETTES.deep,
    params: [
      { name: 'speed', label: 'Speed', min: 1, max: 10, step: 1, value: 1 },
      { name: 'pattern scale', label: 'Scale', min: 0, max: 1, step: 0.05, value: 1 },
      { name: 'edge blur', label: 'Blur', min: 0, max: 1, step: 0.01, value: 0 },
      { name: 'brightness', label: 'Shape', min: 0, max: 1.2, step: 0.01, value: 0.2 },
      { name: 'darkness', label: 'Background', min: 0, max: 1, step: 0.01, value: 0 }
    ]
  },
  {
    id: 'aesthetic-fluid', name: 'Aesthetic Fluid', sub: 'Fluid gradient · RTT',
    cls: AestheticFluidBg, colors: presetColors('Red', 'Red Monotone') || PALETTES.pastel,
    params: [{ name: 'scale', label: 'Scale', min: 0.01, max: 0.3, step: 0.01, value: 0.15 }]
  },
  {
    id: 'abstract-shape', name: 'Abstract Shape', sub: 'Noise shape',
    cls: AbstractShapeBg, colors: presetColors('Black', 'Cold & Dark') || PALETTES.blue,
    params: [
      { name: 'noise', label: 'Noise', min: 0, max: 0.5, step: 0.01, value: 0.1 },
      { name: 'wavy', label: 'Wavy', min: 0, max: 20, step: 1, value: 10 }
    ]
  },
  {
    id: 'big-blob', name: 'Big Blob', sub: 'Soft blob',
    cls: BigBlobBg, colors: presetColors('Black', 'Black-Purple Gradient') || PALETTES.pastel, params: []
  },
  {
    id: 'blur-dot', name: 'Blur Dot', sub: 'Soft dots',
    cls: BlurDotBg, colors: presetColors('Black and White', 'It’s In Black & White') || PALETTES.pastelglossy, params: []
  },
  {
    id: 'blur-gradient', name: 'Blur Gradient', sub: 'Soft gradient',
    cls: BlurGradientBg, colors: presetColors('Blue', 'Dark Ocean Waters') || PALETTES.pastelglossy,
    params: [{ name: 'noise', label: 'Noise', min: 0, max: 0.5, step: 0.01, value: 0.1 }]
  },
  {
    id: 'chaos-waves', name: 'Chaos Waves', sub: 'Wave field',
    cls: ChaosWavesBg, colors: presetColors('Green', 'Dark Grass') || PALETTES.pastel,
    params: [
      { name: 'noise', label: 'Noise', min: 0, max: 0.5, step: 0.01, value: 0.1 },
      { name: 'speed', label: 'Speed', min: 1, max: 20, step: 1, value: 1 }
    ]
  },
  {
    id: 'curve-gradient', name: 'Curve Gradient', sub: 'Curved bands',
    cls: CurveGradientBg, colors: presetColors('Red', 'Dark Reds Sample') || PALETTES.pastelglossy,
    params: [
      { name: 'noise', label: 'Noise', min: 0, max: 0.5, step: 0.01, value: 0.1 },
      { name: 'speed', label: 'Speed', min: 1, max: 20, step: 1, value: 1 },
      { name: 'scale', label: 'Scale', min: 0.01, max: 4, step: 0.01, value: 1 }
    ]
  },
  {
    id: 'grid-array', name: 'Grid Array', sub: 'Animated grid',
    cls: GridArrayBg, colors: presetColors('Blue', 'Dark Blue Monotone') || PALETTES.blue,
    params: [
      { name: 'scale', label: 'Scale', min: 1, max: 200, step: 1, value: 100 },
      { name: 'u_w', label: 'Width', min: 0.1, max: 0.99, step: 0.01, value: 0.8 },
      { name: 'u_h', label: 'Height', min: 0.1, max: 0.99, step: 0.01, value: 0.8 },
      { name: 'amplitude', label: 'Amplitude', min: 0, max: 5, step: 0.01, value: 0.5 },
      { name: 'radius', label: 'Radius', min: 0, max: 1, step: 0.01, value: 0.1 },
      { name: 'borderwidth', label: 'Border', min: 0.01, max: 0.1, step: 0.01, value: 0.01 },
      { name: 'rotateCanvas', label: 'Rotate canvas', min: 0, max: 360, step: 1, value: 0 },
      { name: 'rotateUnit', label: 'Rotate unit', min: 0, max: 360, step: 1, value: 0 },
      { name: 'speed', label: 'Speed', min: 1, max: 10, step: 1, value: 5 }
    ]
  },
  {
    id: 'random-cubes', name: 'Random Cubes', sub: 'Cubes',
    cls: RandomCubesBg, colors: presetColors('Black', 'Shades Of Indigo') || PALETTES.pastelglossy, params: []
  },
  {
    id: 'step-gradient', name: 'Step Gradient', sub: 'Band steps',
    cls: StepGradientBg, colors: presetColors('Black', 'Black-Purple Gradient') || PALETTES.pastel, params: []
  },
  {
    id: 'swirling-curves', name: 'Swirling Curves', sub: 'Curve field',
    cls: SwirlingCurvesBg, colors: presetColors('Black', 'Cold & Dark') || PALETTES.pastelglossy,
    params: [
      { name: 'noise', label: 'Noise', min: 0, max: 0.5, step: 0.01, value: 0.1 },
      { name: 'speed', label: 'Speed', min: 0.1, max: 5, step: 0.01, value: 1 },
      { name: 'density', label: 'Density', min: 100, max: 2000, step: 100, value: 1500 },
      { name: 'scale', label: 'Scale', min: 0.1, max: 50, step: 0.1, value: 8 }
    ]
  },
  {
    id: 'triangles-mosaic', name: 'Triangles Mosaic', sub: 'Triangle field',
    cls: TrianglesMosaicBg, colors: presetColors('Green', 'Trees In The Amazon') || PALETTES.pastel,
    params: [
      { name: 'noise', label: 'Noise', min: 0, max: 0.5, step: 0.01, value: 0.1 },
      { name: 'speed', label: 'Speed', min: 1, max: 10, step: 1, value: 10 }
    ]
  },
  {
    id: 'wavy-waves', name: 'Wavy Waves', sub: 'Wave bands',
    cls: WavyWavesBg, colors: presetColors('Blue', 'Shades Of Dark Blue') || PALETTES.pastelglossy, params: []
  }
].concat(SURFACE_GENERATORS);

/* ---- display order ----
 * The order people actually reach for. Everything named here is pinned to the
 * front in exactly this sequence; anything else keeps its natural order after
 * them, so adding a generator later never disturbs these seven.
 */
const GENERATOR_PRIORITY = [
  'ambient-light',    // 环境光
  'aesthetic-fluid',  // 唯美流体
  'big-blob',         // 大色团
  'blur-dot',         // 模糊圆点
  'blur-gradient',    // 模糊渐变
  'gradflow',         // 日食
  'surface-ring'      // 光环
];

(function orderGenerators() {
  const rank = new Map(GENERATOR_PRIORITY.map((id, i) => [id, i]));
  const before = GENERATORS.slice();
  const pinned = GENERATOR_PRIORITY
    .map((id) => before.find((g) => g.id === id))
    .filter(Boolean);
  const rest = before.filter((g) => !rank.has(g.id));
  GENERATORS.length = 0;
  GENERATORS.push(...pinned, ...rest);
})();


const SCENE_PRESETS = [
  {
    id: 'black-red',
    image: './scenes/black-red.jpg',
    generator: 'blur-gradient',
    zh: '黑红模糊背景',
    en: 'Black-red blurred background',
    themeZh: '黑红',
    themeEn: 'black-and-red',
    colors: ['#ff000d', '#2b1e90', '#09001f', '#040f00'],
    params: { noise: 0.1 },
    seed: 94634
  },
  {
    id: 'blue-ambient',
    image: './scenes/blue-ambient.jpg',
    generator: 'ambient-light',
    zh: '蓝色氛围光背景',
    en: 'Blue ambient light background',
    themeZh: '蓝色',
    themeEn: 'blue',
    colors: ['#007ffe', '#3099fe', '#60b2fe', '#90ccfe', '#c0e5fe', '#f0fffe'],
    params: { speed: 1, 'pattern scale': 1, 'edge blur': 0, brightness: 0.2, darkness: 0 },
    seed: 1000
  },
  {
    id: 'black-blur',
    image: './scenes/black-blur.jpg',
    generator: 'blur-gradient',
    zh: '黑色模糊渐变背景',
    en: 'Black blur gradient background',
    themeZh: '黑色',
    themeEn: 'black',
    colors: ['#212832', '#3f4659', '#8592a7', '#17181c'],
    params: { noise: 0.1 },
    seed: 94634
  },
  {
    id: 'red-blur',
    image: './scenes/red-blur.jpg',
    generator: 'blur-gradient',
    zh: '红色模糊渐变背景',
    en: 'Red blur gradient background',
    themeZh: '红色',
    themeEn: 'red',
    colors: ['#ff6601', '#ffae00', '#ff2e2e', '#cb000a'],
    params: { noise: 0.1 },
    seed: 94634
  }
];

const PREVIEW_FPS = 60;
/* Loop period of the surface generator, in seconds. The shader advances one
   full cycle over this span, so every render path must use the same value:
   the preview clock, the still export and the video export. Deriving it from
   the export in/out points would desynchronise preview from output. */
const SURFACE_LOOP_SECONDS = 6;
/* GradFlow (eclipse) loop period.
 *
 * FRAMED AS A FORMULA, because the speed control is derived from it:
 *
 *     motion = turns / period       (turns per second)
 *
 * `turns` must be a whole number >= 1 or the loop reopens, so it can never go
 * below 1 and cannot make the animation slower by itself. Slowing down is only
 * possible by LENGTHENING the period. That is why `speed` now chooses the
 * period instead of the turn count: one turn always, and a longer cycle when
 * the slider asks for slower motion.
 *
 * Default period is 40 s (0.025 turns/sec) — the calm rotation the reference
 * called for, and still well inside the 60 s export ceiling.
 */

/** Period for a given speed value: slower speed -> longer cycle. */
function gradflowPeriodForSpeed(speed) {
  const sv = Number.isFinite(speed) ? speed : 0.5;
  /* 0.1 -> 40 s (slowest) ... 2.0 -> 10 s (fastest), clamped to sane bounds */
  /* 20 / speed, clamped to 10..45 s. The slider starts at 0.5 (40 s), which is
     one slow rotation per cycle; pushing it right shortens the cycle. */
  const p = 20 / Math.max(0.1, Math.min(2.0, sv));
  return Math.round(Math.max(10, Math.min(45, p)));
}
const MAX_SECONDS = 60;
const MAX_PIXELS = 3840 * 2160;

const state = {
  generator: 'aesthetic-fluid',
  lang: 'zh',
  colors: [],
  seed: 1000,
  params: {},
  previewFrame: 0,
  playing: true,
  exporting: false,
  transform: { rotation: 0, scale: 1 },
  paletteCategory: 'Pastel',
  favorites: [],
  recent: [],
  customPalettes: [],
  customScenes: [],
  lightnessOffset: 0,
  saturationOffset: 0,
  /* which inspector groups the user has expanded; per generator id */
  groupOpen: {}
};

let previewBg = null;
/* Non-null only when the current generator renders through the surface
   backend instead of color4bg. Exactly one of previewBg / previewBackend is
   live at any time; `renderAnyFrame` below is the single entry point. */
let previewBackend = null;
let previewRaf = null;
let lastNow = 0;
let acc = 0;

/* ------------------------------------------------------------------ *
 * dom
 * ------------------------------------------------------------------ */

const $ = (id) => document.getElementById(id);
const els = {
  generatorList: $('generator-list'),
  colorRow: $('color-row'),
  random: $('btn-random'),
  seed: $('seed'),
  stage: $('stage'),
  frame: $('preview-frame'),
  badge: $('preview-badge'),
  play: $('btn-play'),
  scrub: $('scrub'),
  time: $('time-label'),
  params: $('params'),
  preset: $('preset'),
  width: $('exp-w'),
  height: $('exp-h'),
  fps: $('exp-fps'),
  bitrate: $('exp-bitrate'),
  inPoint: $('in-point'),
  outPoint: $('out-point'),
  loop: $('loop-mode'),
  fade: $('fade'),
  fadeRow: $('fade-row'),
  summary: $('export-summary'),
  progressBar: $('progress-bar'),
  progressText: $('progress-text'),
  status: $('status'),
  exportBtn: $('btn-export'),
  pngBtn: $('btn-png'),
  rot: $('rot'),
  rotOut: $('rot-out'),
  paletteBtn: $('btn-palettes'),
  paletteModal: $('palette-modal'),
  paletteCats: $('palette-cats'),
  paletteGrid: $('palette-grid'),
  paletteClose: $('palette-close'),
  sceneBtn: $('btn-scenes'),
  sceneModal: $('scene-modal'),
  sceneGrid: $('scene-grid'),
  sceneCustomGrid: $('scene-custom-grid'),
  sceneClose: $('scene-close'),
  langSlider: $('lang-slider'),
  lightUp: $('btn-light-up'),
  lightDown: $('btn-light-down'),
  lightVal: $('light-val'),
  satUp: $('btn-sat-up'),
  satDown: $('btn-sat-down'),
  satVal: $('sat-val'),
  savePaletteBtn: $('btn-save-palette'),
  saveSceneBtn: $('btn-save-scene'),
  nameModal: $('name-modal'),
  nameInput: $('name-input'),
  nameOk: $('name-ok'),
  nameCancel: $('name-cancel'),
  nameTitle: $('name-title')
};

const colorInfluence = $('color-influence')
  ? new ColorInfluence($('color-influence'), $('color-influence-note'), $('color-playback-note'), getColorProbeState, makeColorProbe)
  : null;
let hoveredColor, focusedColor, pinnedColor;

function selectColorInfluence() {
  colorInfluence?.show(hoveredColor ?? focusedColor ?? pinnedColor);
  for (const locate of els.colorRow.querySelectorAll('.color-locate')) {
    locate.setAttribute('aria-pressed', String(Number(locate.dataset.slot) === pinnedColor));
  }
}

function clearColorSelection() {
  hoveredColor = focusedColor = pinnedColor = undefined;
  selectColorInfluence();
}

function currentGen() {
  return GENERATORS.find((g) => g.id === state.generator) || GENERATORS[0];
}

function t(key, params = {}) {
  const dict = I18N[state.lang] || I18N.zh;
  let out = dict[key] ?? I18N.zh[key] ?? key;
  for (const [k, v] of Object.entries(params)) out = out.replaceAll(`{${k}}`, String(v));
  return out;
}

function genName(g) {
  if (state.lang !== 'zh') return g.name;
  return GEN_I18N[g.id]?.name || SURFACE_GEN_I18N[g.id]?.name || g.zh || g.name;
}

function genSub(g) {
  if (state.lang !== 'zh') return g.sub;
  return GEN_I18N[g.id]?.sub || SURFACE_GEN_I18N[g.id]?.sub || g.sub;
}

function paramLabel(p) {
  if (state.lang !== 'zh') return p.label;
  return PARAM_I18N[p.label] || PARAM_I18N_EXTRA[p.label] || p.label;
}

function groupLabel(label) {
  if (state.lang !== 'zh') return label;
  return SURFACE_GROUP_I18N[label] || label;
}

let lastStatus = { key: 'ready', params: {}, kind: '' };

function setStatusKey(key, params = {}, kind = '') {
  lastStatus = { key, params, kind };
  els.status.textContent = t(key, params);
  els.status.className = 'status' + (kind ? ' ' + kind : '');
}

function setStatusRaw(text, kind = '') {
  lastStatus = { raw: text, kind };
  els.status.textContent = text;
  els.status.className = 'status' + (kind ? ' ' + kind : '');
}

function translateError(err) {
  const msg = err?.message || String(err);
  const map = {
    'An export is already running.': 'alreadyExporting',
    'No H.264 encoder configuration supported on this machine.': 'noEncoder',
    'Width and height must be at least 64.': 'minSize',
    'Resolution exceeds the 3840 × 2160 pixel budget.': 'pixelBudget',
    'Duration must be between 1 and 60 seconds.': 'durationRange',
    'Direct save is unavailable.': 'directSave'
  };
  return map[msg] ? t(map[msg]) : msg;
}

/* ------------------------------------------------------------------ *
 * deterministic render
 * ------------------------------------------------------------------ */

function stopLibraryLoop(bg) {
  // The constructor schedules a RAF. Swap _update for a no-op so the
  // currently queued callback stops rescheduling after one frame.
  bg.loop = true;
  bg._update = () => {};
}

function cycleStretch() {
  const stretch = state.params.cycleStretch;
  return Number.isFinite(stretch) ? Math.max(1, Math.min(3, stretch)) : 1;
}

function destroyColorBackground(bg) {
  const gl = bg.gl;
  try {
    bg.destroy();
  } finally {
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  }
}

function renderBgFrame(bg, frame, stretch = cycleStretch()) {
  bg.frame = frame / stretch;
  if (typeof bg._animate === 'function') bg._animate();

  /* ---- order matters ----
     Render-target generators (ambient light, abstract shapes, ...) draw their
     content into `bg.rtt` and then sample that texture in the main pass. The
     main pass must therefore run AFTER the RTT is filled.

     It used to run first, so the main pass sampled the PREVIOUS frame's
     texture. On the very first render that texture is empty, which is why
     frame 0 of those generators came out black no matter what frame index was
     requested — the exported clip then opened on a black frame and appeared
     to flicker at the loop point. */
  if (bg.isRenderTarget && bg.rttPlane && bg.rttCamera) {
    bg.gl.clearColor(0, 0, 0, 1);
    bg.renderer.render({ scene: bg.rttPlane, camera: bg.rttCamera, target: bg.rtt });
  }

  bg.gl.clearColor(0, 0, 0, 1);
  bg.renderer.render({ scene: bg.scene, camera: bg.camera });

  bg.gl.finish();
}

/* ------------------------------------------------------------------ *
 * render adapters
 *
 * Two render paths now exist:
 *   - color4bg generators: OGL scene graph, driven frame-by-frame through
 *     renderBgFrame()
 *   - surface generators: plain WebGL2 with its own HDR chain, driven by a
 *     time in seconds
 *
 * Everything else in the editor stays unaware of the difference: it calls
 * these three helpers instead of touching `bg` directly.
 * ------------------------------------------------------------------ */

/** Draw one frame for whichever backend is live. */
function renderAnyFrame(target, frame) {
  if (target && target.backend) {
    target.backend.renderFromFrame(frame);
    return;
  }
  if (target) renderBgFrame(target, frame);
}

/** The canvas a screenshot / video frame should be read from. */
function sourceCanvasOf(target) {
  if (!target) return null;
  if (target.backend) return target.backend.captureCanvas();
  return target.gl ? target.gl.canvas : null;
}

/** Apply the current palette to whichever backend is live. */
function setColorsOn(target, colors) {
  if (!target) return;
  if (target.backend) { target.backend.setColors(colors); return; }
  try { target.colors(colors.slice()); } catch (_) {}
}

function applyPreviewPalette() {
  const target = previewBg || previewBackend;
  setColorsOn(target, state.colors);
  if (!target || state.playing) return;
  if (target.img) {
    const redraw = () => {
      if (target === previewBg && !state.playing) renderAnyFrame(target, state.previewFrame);
    };
    target.img.decode().then(() => requestAnimationFrame(redraw)).catch(() => {});
  } else {
    renderAnyFrame(target, state.previewFrame);
  }
}

function getColorProbeState() {
  const target = previewBg || previewBackend;
  const source = sourceCanvasOf(target);
  if (!source?.width || state.playing || state.exporting || document.hidden ||
      document.querySelector('.modal.open, dialog[open]')) return null;
  return {
    gen: currentGen(), target, source,
    colors: state.colors.slice(), params: { ...state.params },
    seed: state.seed, stretch: cycleStretch(), duration: loopPeriodOf(), frame: state.previewFrame
  };
}

function makeColorProbe({ gen, target, source, colors, seed }) {
  const host = document.createElement('div');
  host.id = 'color-probe-stage';
  host.style.cssText = `position:fixed;left:-20000px;top:0;width:${target.canvasW || source.width}px;height:${target.canvasH || source.height}px;pointer-events:none`;
  document.body.appendChild(host);
  let probe;
  try {
    if (target.backend) {
      probe = createBackendFor(gen, host);
      probe.mount();
      const ratio = Math.min(1, 384 / Math.max(source.width, source.height));
      probe.setSurface(Math.round(source.width * ratio), Math.round(source.height * ratio));
    } else {
      probe = createBgPreserved(gen.cls, { dom: host.id, colors: colors.slice(), seed, loop: true });
      stopLibraryLoop(probe);
      // The probe shares the preview's fixed composition during window resizes.
      probe.resize = () => {};
    }
  } catch (error) {
    host.remove();
    throw error;
  }
  let disposed = false;
  let frameKey;
  return {
    async render(snapshot, palette) {
      if (disposed) return null;
      if (probe.backend) {
        probe.setDuration(snapshot.duration);
        probe.setParams(snapshot.params);
        probe.setColors(palette);
        probe.renderFromFrame(snapshot.frame, PREVIEW_FPS);
      } else {
        if (seed !== snapshot.seed) {
          seed = snapshot.seed;
          probe.reset(seed);
          frameKey = undefined;
        }
        const key = JSON.stringify(snapshot.params);
        if (frameKey !== key) {
          for (const param of gen.params) probe.update(param.name, snapshot.params[param.name]);
          frameKey = key;
        }
        probe.colors(palette.slice());
        if (probe.img) await probe.img.decode();
        if (disposed) return null;
        renderBgFrame(probe, snapshot.frame, snapshot.stretch);
      }
      return sourceCanvasOf(probe);
    },
    dispose() {
      disposed = true;
      if (probe.backend) probe.destroy();
      else destroyColorBackground(probe);
      host.remove();
    }
  };
}

/* ------------------------------------------------------------------ *
 * preview
 * ------------------------------------------------------------------ */

/**
 * Mount the surface backend inside the preview box.
 *
 * The surface bakes the frame composition into its render surface, exactly
 * like the pixel-based color4bg generators do. So the surface is sized from
 * the preview box once, at build time, and only re-derived when the aspect
 * preset changes. Window resizes are absorbed by CSS, never by re-rendering
 * at a new size.
 */

/* ------------------------------------------------------------------ *
 * backend factory
 *
 * Three render paths now share one editor: color4bg's OGL scene graph,
 * the surface sheet / ring, and GradFlow's 20 gradient types. Everything
 * below the editor goes through backend-neutral calls, so the only place
 * that needs to know the difference is here.
 * ------------------------------------------------------------------ */
function isBackendGen(gen) {
  return gen && (gen.backend === 'surface' || gen.backend === 'gradflow');
}

function createBackendFor(gen, container) {
  if (gen.backend === 'gradflow') {
    return new GradFlowBackend({ container, type: gen.type });
  }
  return new SurfaceBackend({ container, mode: gen.surfaceMode || 'surface' });
}

function makeSurfacePreview(gen) {
  const backend = createBackendFor(gen, els.stage);
  backend.mount();

  const box = els.frame;
  const size = backend.fitToBox(box);
  if (!size) {
    // the preview box has not been laid out yet; retry once it has
    requestAnimationFrame(() => {
      if (previewBackend !== backend) return;
      const retry = backend.fitToBox(els.frame);
      if (retry) backend.render(state.previewFrame / PREVIEW_FPS);
    });
  }

  /* GradFlow presets carry their own palettes; let the backend publish them
     back so the colour chips always describe the picture on screen. */
  if (typeof backend.onColorsChanged === 'function' || gen.backend === 'gradflow') {
    backend.onColorsChanged = (colors) => {
      if (!colors || !colors.length) return;
      const six = colors.slice();
      while (six.length < 6) six.push(six[six.length - 1]);
      state.colors = six.slice(0, 6);
      state.colorBases = state.colors.slice();
      renderColors();
    };
  }

  backend.setColors(state.colors.slice(), true);
  const values = {};
  for (const p of gen.params) values[p.name] = state.params[p.name];
  backend.setParams(values);
  backend.setDuration(loopPeriodOf(gen));

  previewBackend = backend;
  applyPreviewTransform();
  state.previewFrame = 0;
  els.scrub.value = '0';

  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (previewBackend !== backend) return;
    backend.render(0);
    updateTimeUI();
  }));

  if (!new URLSearchParams(location.search).has('live')) startPreviewLoop();
}

function makePreviewBg() {
  colorInfluence?.resetProbe();
  syncScrubRange(currentGen());
  if (previewBg) {
    clearPreviewPin();
    try { destroyColorBackground(previewBg); } catch (_) {}
    previewBg = null;
  }
  if (previewBackend) {
    try { previewBackend.destroy(); } catch (_) {}
    previewBackend = null;
  }
  els.stage.innerHTML = '';

  const gen = currentGen();

  /* surface generators have no ColorBg class: they render through their own
     backend, and the rest of the editor talks to them through the same few
     helpers the color4bg path uses. */
  if (isBackendGen(gen)) {
    makeSurfacePreview(gen);
    return;
  }

  const bg = new gen.cls({
    dom: 'stage',
    colors: state.colors.slice(),
    seed: state.seed,
    loop: true
  });
  const livePreview = new URLSearchParams(location.search).has('live');
  if (!livePreview) stopLibraryLoop(bg);
  bg.loop = true;

  for (const p of gen.params) {
    try { bg.update(p.name, state.params[p.name]); } catch (_) {}
  }

  previewBg = bg;
  const surface = capturePreviewSize(bg.gl && bg.gl.canvas);
  if (surface && surface.width > 0) {
    pinPreview(bg, surface.width, surface.height);
  }
  applyPreviewTransform();
  state.previewFrame = 0;
  els.scrub.value = '0';

  // let the queued RAF from the constructor settle
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (!previewBg) return;
    renderAnyFrame(previewBg, 0);
    updateTimeUI();
  }));

  if (!livePreview && !previewRaf) startPreviewLoop();
}

function startPreviewLoop() {
  if (previewRaf !== null) return;
  lastNow = performance.now();
  acc = 0;
  const step = 1000 / PREVIEW_FPS;

  const tick = (now) => {
    previewRaf = requestAnimationFrame(tick);
    if ((!previewBg && !previewBackend) || !state.playing || state.exporting) {
      lastNow = now;
      return;
    }
    acc += now - lastNow;
    lastNow = now;
    if (acc > 120) acc = 120;
    const steps = Math.floor(acc / step);
    if (steps <= 0) return;
    acc -= steps * step;

    for (let i = 0; i < steps; i++) {
      renderAnyFrame(previewBg || previewBackend, state.previewFrame);
      state.previewFrame++;
    }
    /* Surface clips are a fixed loop: keep the playhead inside one cycle so the
       scrubber, the time readout and a paused export all describe the same
       moment instead of drifting into thousands of frames. */
    if (previewBackend) {
      const secs = loopPeriodOf();
      const loopFrames = Math.round(secs * PREVIEW_FPS);
      if (state.previewFrame >= loopFrames) state.previewFrame %= loopFrames;
    }
    updateTimeUI();
  };

  previewRaf = requestAnimationFrame(tick);
}

function updateTimeUI() {
  const seconds = state.previewFrame / PREVIEW_FPS;
  els.time.textContent = t('seconds', { s: seconds.toFixed(2) });
  els.scrub.value = String(Math.min(state.previewFrame, Number(els.scrub.max)));
}

/* ------------------------------------------------------------------ *
 * generator / params / colors
 * ------------------------------------------------------------------ */

let generatorScope = 'all';

function renderGeneratorList(revealSelection = true) {
  const { generatorList } = els;
  const filter = $('generator-search');
  const query = filter?.value.trim().toLowerCase() || '';
  const scope = GENERATOR_CATEGORIES.find(category => category.id === generatorScope);
  const visible = GENERATORS.filter(g => {
    if (scope && !scope.effects.includes(g.id)) return false;
    return [g.name, genName(g), genSub(g), g.type, g.id, g.zh, g.id === 'gradflow' ? '日蚀' : '']
      .some(term => term?.toLowerCase().includes(query));
  });
  const scrollLeft = generatorList.scrollLeft;
  const focusedEffect = generatorList.contains(document.activeElement) ? document.activeElement.dataset.generator : '';
  generatorList.replaceChildren();
  for (const g of visible) {
    const btn = document.createElement('button');
    const selected = g.id === state.generator;
    btn.type = 'button';
    btn.dataset.generator = g.id;
    btn.className = 'gen-item' + (selected ? ' active' : '');
    btn.setAttribute('aria-pressed', String(selected));
    btn.title = genName(g) + ' · ' + genSub(g);
    btn.innerHTML = `
      <span class="gen-thumb" style="background:${g.colors[2]};">
        <img src="./thumbs/${g.id}.webp" alt="" loading="lazy" decoding="async" draggable="false" width="576" height="324" />
      </span>
      <span class="gen-meta"><span class="gen-name">${genName(g)}</span><br><span class="gen-sub">${genSub(g)}</span></span>
    `;
    btn.addEventListener('click', () => setGenerator(g.id));
    generatorList.appendChild(btn);
    if (g.id === focusedEffect) btn.focus({ preventScroll: true });
  }
  if (!filter) return;
  filter.placeholder = state.lang === 'zh' ? '搜索生成器' : 'Search generators';
  filter.setAttribute('aria-label', filter.placeholder);
  $('generator-count').textContent = query || scope ? visible.length + ' / ' + GENERATORS.length : String(GENERATORS.length);
  $('generator-empty').hidden = visible.length > 0;
  generatorList.hidden = visible.length === 0;
  $('generator-scopes').replaceChildren();
  for (const category of [{ id: 'all', zh: '全部', en: 'All' }, ...GENERATOR_CATEGORIES]) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = category[state.lang];
    btn.setAttribute('aria-pressed', String(generatorScope === category.id));
    btn.addEventListener('click', () => {
      generatorScope = category.id;
      renderGeneratorList(false);
      $('generator-scopes').querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
    });
    $('generator-scopes').appendChild(btn);
  }
  generatorList.scrollLeft = revealSelection ? scrollLeft : 0;
  if (revealSelection) {
    const active = generatorList.querySelector('.active');
    if (active) {
      const item = active.getBoundingClientRect();
      const rail = generatorList.getBoundingClientRect();
      if (item.left < rail.left || item.right > rail.right) {
        active.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    }
  }
  for (const id of ['prev', 'next']) $(id).disabled = visible.length === 0;
}


/* ------------------------------------------------------------------ *
 * palette adjustment (lightness / saturation in HSL space)
 * ------------------------------------------------------------------ */

function hexToHsl(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim());
  if (!m) return null;
  const int = parseInt(m[1], 16);
  const r = ((int >> 16) & 255) / 255;
  const g = ((int >> 8) & 255) / 255;
  const b = (int & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
  }
  return { h, s, l };
}

function hslToHex(h, s, l) {
  const hue = ((h % 1) + 1) % 1;
  const sat = Math.min(1, Math.max(0, s));
  const lig = Math.min(1, Math.max(0, l));
  const q = lig < 0.5 ? lig * (1 + sat) : lig + sat - lig * sat;
  const p = 2 * lig - q;
  const conv = (t) => {
    let v = t;
    if (v < 0) v += 1;
    if (v > 1) v -= 1;
    if (v < 1 / 6) return p + (q - p) * 6 * v;
    if (v < 1 / 2) return q;
    if (v < 2 / 3) return p + (q - p) * (2 / 3 - v) * 6;
    return p;
  };
  const r = Math.round(conv(hue + 1 / 3) * 255);
  const g = Math.round(conv(hue) * 255);
  const b = Math.round(conv(hue - 1 / 3) * 255);
  return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
}

// Every chip is derived from the same base palette so the offsets stay
// reversible: nudging lightness back to 0 restores the original colours.
const LIGHT_STEP = 0.04;
const SAT_STEP = 0.06;
const OFFSET_LIMIT = 8;

function applyColorOffsets(bases) {
  return bases.map((hex) => {
    const hsl = hexToHsl(hex);
    if (!hsl) return hex;

    // Lightness moves in absolute steps.
    const l = Math.min(1, Math.max(0, hsl.l + state.lightnessOffset * LIGHT_STEP));

    // Saturation is a chroma control, not just the HSL S number. Colours like
    // #801300 already sit at S=1.0 where adding saturation does nothing, so
    // boosting instead deepens the colour (slightly darker + fully saturated)
    // which reads as "richer" at any starting point. Reducing pulls toward grey.
    let sat = hsl.s;
    let lig = l;
    if (state.saturationOffset > 0) {
      const t = Math.min(1, state.saturationOffset * SAT_STEP * 1.6);
      sat = Math.min(1, sat + (1 - sat) * t);
      lig = Math.max(0, lig - t * 0.05);
    } else if (state.saturationOffset < 0) {
      const t = Math.min(1, Math.abs(state.saturationOffset) * SAT_STEP * 2.2);
      sat = Math.max(0, sat * (1 - t));
    }

    return hslToHex(hsl.h, sat, lig);
  });
}

function setColorOffsets(lightness, saturation) {
  state.lightnessOffset = Math.max(-OFFSET_LIMIT, Math.min(OFFSET_LIMIT, lightness));
  state.saturationOffset = Math.max(-OFFSET_LIMIT, Math.min(OFFSET_LIMIT, saturation));
  state.colors = applyColorOffsets(state.colorBases.slice());
  syncColorControls();
  renderColors();
  applyPreviewPalette();
}

function syncColorControls() {
  if (els.lightVal) els.lightVal.textContent = signedInt(state.lightnessOffset);
  if (els.satVal) els.satVal.textContent = signedInt(state.saturationOffset);
  if ($('light-range')) $('light-range').value = state.lightnessOffset;
  if ($('sat-range')) $('sat-range').value = state.saturationOffset;
}

function signedInt(n) {
  const v = Math.round(n);
  return v > 0 ? `+${v}` : String(v);
}

// A palette change through any other path becomes the new base.
function commitColorBase(colors) {
  state.colorBases = colors.slice();
  state.lightnessOffset = 0;
  state.saturationOffset = 0;
  state.colors = colors.slice();
  syncColorControls();
}

function renderColors() {
  const previousGenerator = els.colorRow.dataset.generator;
  if (previousGenerator !== state.generator) clearColorSelection();
  else {
    hoveredColor = focusedColor = undefined;
  }
  els.colorRow.dataset.generator = state.generator;

  const gen = currentGen();
  const slots = colorInfluence
    ? paletteSlots(gen, state.lang)
    : state.colors.flatMap((_, index) => gen.backend !== 'gradflow' || (index >= 1 && index <= 3) ? [{ index }] : []);
  els.colorRow.replaceChildren();
  if (colorInfluence) {
    $('palette-unavailable').hidden = slots.length !== 0;
    for (const control of [els.random, els.paletteBtn, els.savePaletteBtn, $('light-range'), $('sat-range')]) {
      control.disabled = slots.length === 0;
    }
    els.colorRow.style.setProperty('--palette-columns', String(Math.max(1, slots.length)));
  }

  for (const [position, { index, label }] of slots.entries()) {
    const color = state.colors[index];
    if (!color) continue;
    const chip = document.createElement('label');
    chip.className = 'color-chip';
    chip.style.background = color;
    const input = document.createElement('input');
    input.type = 'color';
    input.value = color;
    input.addEventListener('pointerdown', () => pushHistory());
    input.addEventListener('input', () => {
      state.colorBases[index] = input.value;
      state.colors = applyColorOffsets(state.colorBases.slice());
      chip.style.background = state.colors[index];
      applyPreviewPalette();
      updateSummary();
    });
    chip.appendChild(input);
    if (!colorInfluence) {
      els.colorRow.appendChild(chip);
      continue;
    }

    const cell = document.createElement('div');
    cell.className = 'color-slot';
    const controlName = label || (state.lang === 'en' ? 'Color ' : '颜色 ') + (position + 1);
    input.setAttribute('aria-label', controlName);
    const locate = document.createElement('button');
    locate.type = 'button';
    locate.className = 'color-locate';
    locate.dataset.slot = index;
    locate.textContent = '⌖';
    const pinLabel = state.lang === 'en' ? 'Pin influence' : '固定影响范围';
    locate.title = label ? pinLabel + ' · ' + label : pinLabel;
    locate.setAttribute('aria-label', pinLabel + ' · ' + controlName);
    locate.addEventListener('click', () => {
      pinnedColor = pinnedColor === index ? undefined : index;
      selectColorInfluence();
    });
    cell.addEventListener('pointerenter', () => {
      hoveredColor = index;
      selectColorInfluence();
    });
    cell.addEventListener('pointerleave', () => {
      hoveredColor = undefined;
      selectColorInfluence();
    });
    input.addEventListener('focus', () => {
      if (!input.matches(':focus-visible')) return;
      focusedColor = index;
      selectColorInfluence();
    });
    input.addEventListener('blur', () => {
      focusedColor = undefined;
      selectColorInfluence();
    });
    cell.append(chip, locate);
    if (label) {
      const caption = document.createElement('span');
      caption.className = 'color-slot-name';
      caption.textContent = label;
      caption.title = label;
      cell.appendChild(caption);
    }
    els.colorRow.appendChild(cell);
  }
  selectColorInfluence();
}

function renderParams() {
  const region = $('generator-params-section');
  const gen = currentGen();
  if (region) {
    region.hidden = gen.params.length === 0;
    if (els.params.dataset.generator !== state.generator) {
      region.closest('.inspector').scrollTop = 0;
      els.params.dataset.generator = state.generator;
    }
  }
  els.params.replaceChildren();

  // Generators may declare `groups` to fold long parameter lists. Every
  // color4bg generator has 1-9 params and no groups, so this renders exactly
  // as before for them; only the surface uses it.
  const groups = gen.groups || null;
  const openState = state.groupOpen;

  const makeParam = (p, host) => {
    const wrap = document.createElement('div');
    wrap.className = 'param';
    const id = 'param-' + p.name.replace(/\s+/g, '-');

    /* a param may be a select instead of a slider */
    if (p.kind === 'select') {
      wrap.innerHTML = `
        <label for="${id}">${paramLabel(p)}</label>
        <select id="${id}"></select>
      `;
      const sel = wrap.querySelector('select');
      for (const opt of p.options) {
        const o = document.createElement('option');
        o.value = String(opt.value);
        o.textContent = opt.label;
        sel.appendChild(o);
      }
      sel.value = String(state.params[p.name]);
      sel.addEventListener('change', () => {
        pushHistory();
        state.params[p.name] = Number(sel.value);
        if (previewBackend) previewBackend.setParam(p.name, Number(sel.value));
        updateSummary();
      });
      host.appendChild(wrap);
      return;
    }

    wrap.innerHTML = `
      <label for="${id}">${paramLabel(p)}</label>
      <output>${formatParam(state.params[p.name], p.step)}</output>
      <input id="${id}" type="range" min="${p.min}" max="${p.max}" step="${p.step}" value="${state.params[p.name]}" />
    `;
    const input = wrap.querySelector('input');
    const out = wrap.querySelector('output');
    /* One undo entry per drag, captured BEFORE the value moves. Without this
       the inspector sliders were invisible to undo/redo. */
    input.addEventListener('pointerdown', () => pushHistory());
    input.addEventListener('keydown', (e) => {
      if (e.key.startsWith('Arrow') || e.key === 'Home' || e.key === 'End') pushHistory();
    });
    input.addEventListener('input', () => {
      const v = Number(input.value);
      state.params[p.name] = v;
      out.textContent = formatParam(v, p.step);
      if (previewBackend) {
        previewBackend.setParam(p.name, v);
      } else if (previewBg) {
        try { previewBg.update(p.name, v); } catch (_) {}
      }
      updateSummary();
    });
    host.appendChild(wrap);
  };

  if (!groups) {
    for (const p of gen.params) makeParam(p, els.params);
    return;
  }

  for (const group of groups) {
    const items = gen.params.filter((p) => p.group === group.id);
    if (!items.length) continue;

    const isOpen = openState[group.id] !== undefined ? openState[group.id] : group.open;

    const head = document.createElement('button');
    head.type = 'button';
    head.className = 'param-group-head' + (isOpen ? ' open' : '');
    head.innerHTML = `<span>${groupLabel(group.label)}</span><span class="param-group-chevron">${isOpen ? '−' : '+'}</span>`;

    const body = document.createElement('div');
    body.className = 'param-group-body';
    body.style.display = isOpen ? '' : 'none';
    for (const p of items) makeParam(p, body);

    head.addEventListener('click', () => {
      const next = body.style.display === 'none';
      body.style.display = next ? '' : 'none';
      openState[group.id] = next;
      head.classList.toggle('open', next);
      head.querySelector('.param-group-chevron').textContent = next ? '−' : '+';
    });

    els.params.appendChild(head);
    els.params.appendChild(body);
  }
}

function formatParam(v, step) {
  const decimals = String(step).includes('.') ? Math.min(2, String(step).split('.')[1].length) : 0;
  return Number(v).toFixed(decimals);
}

function setGenerator(id) {
  const gen = GENERATORS.find((g) => g.id === id);
  if (!gen) return;
  pushHistory();
  state.generator = id;
  commitColorBase(gen.colors.slice());
  state.params = {};
  for (const p of gen.params) state.params[p.name] = p.value;
  state.previewFrame = 0;
  syncScrubRange(gen);
  renderGeneratorList();
  renderColors();
  renderParams();
  applyAspect();
  /* switching generator changes whether the in/out window applies */
  syncWindowFields(gen);
  updateSummary();
  makePreviewBg();
}

/** Scrub length follows the generator's natural cycle. */
function syncScrubRange(gen) {
  const g = gen || currentGen();
  const period = loopPeriodOf(g);
  els.scrub.max = String(Math.round((period || MAX_SECONDS) * PREVIEW_FPS));
  els.scrub.value = String(state.previewFrame);
}

/* ------------------------------------------------------------------ *
 * export settings
 * ------------------------------------------------------------------ */

function readSettings() {
  let width = Math.round(Number(els.width.value) || 3840);
  let height = Math.round(Number(els.height.value) || 2160);
  width = Math.max(64, Math.min(3840, width));
  height = Math.max(64, Math.min(2160, height));
  const fps = Number(els.fps.value) || 30;
  const bitrate = Number(els.bitrate.value) || 16;
  let inPoint = Math.max(0, Number(els.inPoint.value) || 0);
  let outPoint = Number(els.outPoint.value) || 0;
  if (outPoint <= inPoint) outPoint = inPoint + 1;
  outPoint = Math.min(inPoint + MAX_SECONDS, outPoint);
  const duration = outPoint - inPoint;
  const loopMode = els.loop.value;
  const fadeRaw = Number(els.fade.value);
  const fade = Number.isFinite(fadeRaw) ? Math.max(1, Math.min(3, fadeRaw)) : 2;
  return { width, height, fps, bitrate, inPoint, outPoint, duration, loopMode, fade };
}

/**
 * The loop period of a generator, in seconds, or 0 for the color4bg family.
 *
 * Those generators are driven by an accumulating frame counter and have no
 * inherent period, which is why the app has always offered a crossfade to
 * fake one. The surface and GradFlow renderers DO have an exact period, so
 * their clips can be cut on the beat and loop with no blending at all.
 */
function loopPeriodOf(gen) {
  const g = gen || currentGen();
  if (g.backend === 'surface') return SURFACE_LOOP_SECONDS * cycleStretch();
  if (g.backend === 'gradflow') {
    const sp = state.params.speed;
    const period = g.type === 'eclipse' ? gradflowPeriodForSpeed(sp) : g.period;
    return period * cycleStretch();
  }
  return 0;
}

/** True when the generator's first and last frames are the same picture. */
function hasExactLoop(gen) {
  const g = gen || currentGen();
  return !!g.exactLoop || g.backend === 'surface';
}

/**
 * Settings for the actual export, with the timeline snapped to whole loops.
 *
 * Cutting an 8-second cycle at 10 seconds guarantees a visible seam, because
 * frame 300 is half a cycle past frame 0. Rounding the duration down (or up)
 * to a whole number of periods makes the last frame flow straight back into
 * the first, and starting the render at the period's own origin means frame 0
 * really is the start of the cycle.
 */
function planLoopExport(s, period) {
  if (!period) return s;

  /* ---- respect the user's window ----
     The export used to force inPoint to 0 and recompute duration, which made
     the in/out fields do nothing at all. The window the user typed is now
     kept, and only its LENGTH is snapped to whole cycles so the join stays
     seamless. The in-point is then aligned to the cycle grid so frame 0 of
     the file is the start of a cycle rather than an arbitrary phase. */
  const fps = s.fps;
  const gen = currentGen();

  /* A fixed-window generator always renders exactly one cycle; its in/out
     fields are disabled, so ignore whatever they hold. */
  const cycles = gen.fixedWindow
    ? 1
    : Math.max(1, Math.round(s.duration / period));
  const frames = Math.max(1, Math.round(cycles * period * fps));
  const duration = frames / fps;

  /* snap the in-point onto the cycle grid (it may be any multiple of the
     period, so different clips can start at genuinely different phases) */
  const inPoint = gen.fixedWindow
    ? 0
    : Math.max(0, Math.round(s.inPoint / period) * period);

  return Object.assign({}, s, {
    looped: true,
    period,
    cycles,
    backendKind: currentGen().backend,
    exactLoop: hasExactLoop(),
    inPoint,
    duration,
    totalFrames: frames
  });
}

function even(n) {
  return n % 2 === 0 ? n : n - 1;
}


/**
 * Generators that always export exactly one cycle (eclipse) have no use for an
 * in/out window: the cycle IS the clip. Disable the two fields rather than
 * leaving controls that silently do nothing.
 */
function syncWindowFields(gen) {
  const fixed = !!(gen || currentGen()).fixedWindow;
  for (const el of [els.inPoint, els.outPoint]) {
    if (!el) continue;
    el.disabled = fixed;
    el.title = fixed ? '此生成器固定导出一个完整循环' : '';
  }
  /* the visible control is the slider now, so that is what must dim */
  const field = document.querySelector('.range-field');
  if (field) {
    field.classList.toggle('is-disabled', fixed);
    field.title = fixed ? '此生成器固定导出一个完整循环' : '';
  }
  if (typeof window.__paintRange === 'function') window.__paintRange();
}

function applyAspect() {
  const s = readSettings();
  els.frame.style.aspectRatio = `${s.width} / ${s.height}`;
  els.badge.textContent = `${s.width} × ${s.height}`;
}

function refreshWorkspace(s) {
  if (!$('gen-title')) return;
  const rate = 1 / cycleStretch();
  $('cycle-stretch').value = String(Math.round(rate * 300));
  const speedText = rate === 1 / 3 ? '⅓×' : rate === 0.5 ? '½×' : Number(rate.toFixed(3)) + '×';
  $('rate-val').textContent = speedText;
  $('cycle-stretch').setAttribute('aria-valuetext', speedText);
  $('gen-title').textContent = genName(currentGen());
  const cycle = state.lang === 'en' ? 'Full cycle' : '完整周期';
  const period = loopPeriodOf();
  $('cycle').textContent = currentGen().fixedWindow ? cycle + ' · ' + formatCycleSeconds(period) + ' s' : '';
  $('out-info').textContent = s.width + ' × ' + s.height + ' · ' + s.fps + ' fps';
  document.documentElement.style.setProperty('--picture-ratio', s.width / s.height);
}

function formatCycleSeconds(period) {
  return Number(period.toFixed(2)).toLocaleString(state.lang);
}

function updateSummary() {
  syncWindowFields();
  let s = readSettings();
  refreshWorkspace(s);
  const period = loopPeriodOf();

  /* For periodic generators the summary must describe what will actually be
     written: a whole number of cycles, not the raw in/out window. Otherwise
     the panel promises 10s while the file comes out 8s, which is exactly the
     confusion that made the clips look like they did not loop. */
  if (period > 0) s = planLoopExport(s, period);

  const pingpong = !s.looped && s.loopMode === 'pingpong';
  const outSeconds = pingpong ? s.duration * 2 : s.duration;
  const frames = Math.round(s.duration * s.fps);
  const outFrames = pingpong ? frames * 2 - 1 : frames;
  const mb = (s.bitrate * outSeconds) / 8;

  let loopLine;
  if (s.looped) {
    const summary = s.cycles + ' × ' + formatCycleSeconds(s.duration / s.cycles) + ' s';
    loopLine = state.lang === 'en' ? summary + ' · Exact loop' : summary + ' · 精确循环';
  } else {
    const loopKey = s.loopMode === 'crossfade' ? 'loopCrossfade'
      : s.loopMode === 'pingpong' ? 'loopPingpong' : 'loopCut';
    loopLine = t('summaryLoop', { loop: t(loopKey) });
    if (s.loopMode === 'crossfade') loopLine += t('summaryFade', { fade: s.fade.toFixed(1) });
  }

  els.summary.innerHTML = [
    t('summaryOutput', { seconds: outSeconds.toFixed(2), frames: outFrames }),
    loopLine,
    t('summarySize', { mb: mb.toFixed(1), bitrate: s.bitrate })
  ].join('<br>');

  /* loop-mode controls are meaningless on the periodic path */
  els.fadeRow.style.display = (!s.looped && s.loopMode === 'crossfade') ? 'grid' : 'none';
  if (els.loop) els.loop.disabled = s.looped;
}

function applyPreset() {
  const v = els.preset.value;
  if (v === 'custom') {
    if ($('gen-title')) els.width.focus();
    return;
  }
  const [w, h] = v.split('x').map(Number);
  els.width.value = w;
  els.height.value = h;
  applyAspect();
  updateSummary();
  // re-create preview at the new aspect
  makePreviewBg();
}

/* ------------------------------------------------------------------ *
 * encoder
 * ------------------------------------------------------------------ */


function coverScale(width, height, degrees) {
  const r = (degrees * Math.PI) / 180;
  const c = Math.abs(Math.cos(r));
  const s = Math.abs(Math.sin(r));
  return Math.max((width * c + height * s) / width, (width * s + height * c) / height);
}

function applyPreviewTransform() {
  const canvas = els.stage.querySelector('canvas');
  if (!canvas) return;
  const s = readSettings();
  const factor = coverScale(s.width, s.height, state.transform.rotation) * state.transform.scale;
  canvas.style.transformOrigin = '50% 50%';
  const transform = `rotate(${state.transform.rotation}deg) scale(${factor})`;
  canvas.style.transform = transform;
  if (colorInfluence) $('color-influence').style.transform = transform;
}

function setTransform(rotation, scale) {
  state.transform.rotation = ((Number(rotation) || 0) % 360 + 360) % 360;
  /* keep an explicit scale when restoring from history; default to 1 for a
     fresh transform so the button-driven reset still behaves */
  state.transform.scale = (scale === undefined || scale === null) ? 1 : Number(scale);
  els.rot.value = String(state.transform.rotation);
  els.rotOut.textContent = `${state.transform.rotation}°`;
  applyPreviewTransform();
}

function makeTransformCanvas(source, width, height, rotation, scale, reuse) {
  if (rotation === 0 && scale === 1 && source.width === width && source.height === height) return source;
  const out = reuse || document.createElement('canvas');
  out.width = width;
  out.height = height;
  const ctx = out.getContext('2d', { alpha: false });
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, width, height);
  ctx.translate(width / 2, height / 2);
  ctx.rotate((rotation * Math.PI) / 180);
  const factor = coverScale(width, height, rotation) * scale;
  ctx.scale(factor, factor);
  ctx.drawImage(source, -width / 2, -height / 2, width, height);
  return out;
}


function previewPixelSize() {
  const surfaceCanvas = previewBackend && previewBackend.captureCanvas();
  if (surfaceCanvas && surfaceCanvas.width > 0) {
    return { width: surfaceCanvas.width, height: surfaceCanvas.height };
  }
  const live = previewBg && previewBg.gl && previewBg.gl.canvas;
  if (live && live.width > 0) return { width: live.width, height: live.height };
  return getPreviewSize() || { width: 1080, height: 608 };
}

async function pickCodec(width, height, fps, bitrate) {
  if (typeof VideoEncoder === 'undefined') {
    throw new Error('Hardware video encoding is unavailable in this build.');
  }
  const pixels = width * height;
  // Level 5.1 covers 4K; fall back through lower levels and the Main profile so
  // machines whose Media Foundation encoder is more limited still work.
  const candidates = pixels > 1920 * 1080
    ? ['avc1.640034', 'avc1.640033', 'avc1.640032', 'avc1.640028', 'avc1.4D4033']
    : ['avc1.640028', 'avc1.4D4028', 'avc1.640033', 'avc1.42E01E'];

  for (const codec of candidates) {
    try {
      const support = await VideoEncoder.isConfigSupported({
        codec, width, height, bitrate: bitrate * 1_000_000, framerate: fps
      });
      if (support.supported) return codec;
    } catch (_) {}
  }
  throw new Error('No H.264 encoder configuration supported on this machine.');
}


function createBgPreserved(Cls, params) {
  const orig = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, attrs) {
    if (type === 'webgl' || type === 'webgl2' || type === 'experimental-webgl') {
      attrs = Object.assign({}, attrs, { preserveDrawingBuffer: true });
    }
    return orig.call(this, type, attrs);
  };
  try {
    return new Cls(params);
  } finally {
    HTMLCanvasElement.prototype.getContext = orig;
  }
}

async function exportMP4(options = {}) {
  if (state.exporting) throw new Error('An export is already running.');
  let s = readSettings();

  /* Surface / GradFlow clips are periodic, so snap the timeline to whole
     cycles. Everything downstream then renders from period time 0, which is
     what makes the last frame flow back into the first with no blending. */
  const stretch = cycleStretch();
  const period = loopPeriodOf();
  if (period > 0) s = planLoopExport(s, period);

  const width = even(s.width);
  const height = even(s.height);
  if (width < 64 || height < 64) throw new Error('Width and height must be at least 64.');
  if (width * height > MAX_PIXELS) throw new Error('Resolution exceeds the 3840 × 2160 pixel budget.');
  if (!s.looped && (s.duration <= 0 || s.duration > MAX_SECONDS)) {
    throw new Error('Duration must be between 1 and 60 seconds.');
  }

  state.exporting = true;
  els.exportBtn.disabled = true;
  els.progressBar.style.width = '0%';
  setStatusKey('preparing');

  const gen = currentGen();
  const reference = previewPixelSize();
  const buildWidth = Math.max(2, Math.round(reference.width));
  const buildHeight = Math.max(2, Math.round((buildWidth * height) / width));
  const stage = document.createElement('div');
  stage.id = 'export-stage';
  stage.style.cssText = `position:fixed;left:-20000px;top:0;width:${buildWidth}px;height:${buildHeight}px;`;
  document.body.appendChild(stage);

  let bg = null;
  let exportBackend = null;
  let encoder = null;
  let muxer = null;
  const tail = [];
  const transformCanvas = document.createElement('canvas');
  const rotation = state.transform.rotation;
  const zoom = state.transform.scale;

  const cleanup = () => {
    for (const b of tail) { try { b.close(); } catch (_) {} }
    tail.length = 0;
    if (encoder && encoder.state !== 'closed') { try { encoder.close(); } catch (_) {} }
    if (bg) { try { destroyColorBackground(bg); } catch (_) {} }
    if (exportBackend) { try { exportBackend.destroy(); } catch (_) {} }
    stage.remove();
    state.exporting = false;
    els.exportBtn.disabled = false;
  };

  try {
    if (isBackendGen(gen)) {
      /* The surface shader is resolution independent: framing comes from the
         uniforms, not from the pixel size. Building it directly at the output
         size therefore reproduces the preview picture at higher resolution,
         with no need for growToOutput's scene-graph rescaling. */
      exportBackend = createBackendFor(gen, stage);
      exportBackend.mount();
      exportBackend.setSurface(width, height);
      exportBackend.setColors(state.colors.slice());
      const values = {};
      for (const p of gen.params) values[p.name] = state.params[p.name];
      exportBackend.setParams(values);
      exportBackend.setDuration(s.duration / s.cycles);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
    } else {
      bg = createBgPreserved(gen.cls, {
        dom: 'export-stage',
        colors: state.colors.slice(),
        seed: state.seed,
        loop: true
      });
      stopLibraryLoop(bg);
      bg.loop = true;
      for (const p of gen.params) {
        try { bg.update(p.name, state.params[p.name]); } catch (_) {}
      }
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      growToOutput(bg, width, height);
    }

    const bitrate = s.bitrate;
    const codec = await pickCodec(width, height, s.fps, bitrate);
    muxer = new Muxer({
      target: new ArrayBufferTarget(),
      video: { codec: 'avc', width, height, frameRate: s.fps },
      fastStart: 'in-memory'
    });
    encoder = new VideoEncoder({
      output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
      error: (e) => { throw e; }
    });
    encoder.configure({
      codec,
      width,
      height,
      bitrate: bitrate * 1_000_000,
      framerate: s.fps,
      latencyMode: 'quality',
      avc: { format: 'avc' }
    });

    /* Render one export frame on whichever path is live, and hand back the
     canvas the encoder should read. */
  const renderExportFrame = (frameIndex, freeRun) => {
    if (exportBackend) {
      /* Periodic backends own their own time axis: wrap the requested frame
         into one period so export frame 0 is the cycle's origin, not whatever
         absolute time the timeline asked for. This is what removes the seam. */
      /* An exact-loop backend maps the requested time onto its own period, so
         frame N is by construction frame 0. No wrapping is applied here: the
         backend already guarantees it, and wrapping would break the free-run
         frames the crossfade path needs for the non-periodic generators. */
      exportBackend.freeRun = !!freeRun;
      exportBackend.renderFromFrame(frameIndex, PREVIEW_FPS);
      exportBackend.freeRun = false;
      return exportBackend.captureCanvas();
    }
    renderBgFrame(bg, frameIndex, stretch);
    return bg.gl.canvas;
  };

  const totalFrames = s.totalFrames
    ? s.totalFrames
    : Math.max(1, Math.round(s.duration * s.fps));

  // Periodic shaders are sampled over whole cycles. The frame-counter
  // generators instead dissolve from the continued tail into the head.
  const periodic = s.looped && s.exactLoop;
  const fadeFrames = (!periodic && s.loopMode === 'crossfade')
    ? Math.max(1, Math.min(totalFrames - 1, Math.round(s.fade * s.fps)))
    : 0;

    // Pre-render the tail used by the crossfade. The first output frame
    // becomes the tail's first frame, so output[last] -> output[0] is seamless.
    for (let k = 0; k < fadeFrames; k++) {
      const animTime = s.inPoint + s.duration + k / s.fps;
      const tailCanvas = renderExportFrame(animTime * PREVIEW_FPS, true);
      const tailSource = makeTransformCanvas(tailCanvas, width, height, rotation, zoom, transformCanvas);
      tail.push(await createImageBitmap(tailSource));
      setProgress(0, totalFrames, 'prerenderTail');
    }

    const blend = document.createElement('canvas');
    blend.width = width;
    blend.height = height;
    const blendCtx = blend.getContext('2d', { alpha: false });

    const pingpong = !s.looped && s.loopMode === 'pingpong';
    const outputFrames = pingpong ? totalFrames * 2 - 1 : totalFrames;

    for (let i = 0; i < outputFrames; i++) {
      const srcIndex = pingpong
        ? (i < totalFrames ? i : totalFrames * 2 - 2 - i)
        : i;
      const t = srcIndex / s.fps;
      const frameCanvas = renderExportFrame((s.inPoint + t) * PREVIEW_FPS);

      let source = makeTransformCanvas(frameCanvas, width, height, rotation, zoom, transformCanvas);

      /* ---- close the loop with a head crossfade ----
         Frame 0 is replaced by the pre-rolled continuation T(0) — content at
         t = duration — and the fade dissolves T back into the clip across the
         first F frames. Because T(0) sits immediately after the clip's last
         frame C(N-1) on the time axis, O(N-1) -> O(0) is a normal frame step,
         not a jump. That is what makes the file loop.

         The dissolve at the head is the price of looping footage that has no
         period of its own (GradFlow's 20 types each advance by a different
         non-integer multiple). It is the same trade the color4bg generators
         have always made. */
      if (fadeFrames > 0 && i < fadeFrames) {
        blendCtx.globalAlpha = 1;
        blendCtx.drawImage(tail[i], 0, 0, width, height);
        blendCtx.globalAlpha = i / fadeFrames;
        blendCtx.drawImage(source, 0, 0, width, height);
        blendCtx.globalAlpha = 1;
        source = blend;
      }

      const frame = new VideoFrame(source, {
        timestamp: Math.round((i * 1_000_000) / s.fps),
        duration: Math.round(1_000_000 / s.fps)
      });
      encoder.encode(frame, { keyFrame: i % (s.fps * 2) === 0 });
      frame.close();

      if (encoder.encodeQueueSize > 6) {
        await new Promise((r) => setTimeout(r, 0));
      }
      if (i % 3 === 0) {
        setProgress(i + 1, outputFrames, 'encodingFrame', { i: i + 1, total: outputFrames });
        await new Promise((r) => setTimeout(r, 0));
      }
    }

    setStatusKey('finalizing');
    await encoder.flush();
    encoder.close();
    encoder = null;
    muxer.finalize();
    const buffer = muxer.target.buffer;

    const name = `color4bg-${gen.id}-${width}x${height}-${s.fps}fps-${s.duration.toFixed(1)}s.mp4`;
    let saved = null;
    if (options.autoSavePath) {
      if (!window.desktop?.saveBufferDirect) throw new Error('Direct save is unavailable.');
      await window.desktop.saveBufferDirect(buffer, options.autoSavePath);
      saved = options.autoSavePath;
    } else if (window.desktop?.saveFile) {
      saved = await window.desktop.saveFile(buffer, name);
    }

    setProgress(outputFrames, outputFrames, 'done');
    if (saved) {
      setStatusKey('saved', { path: saved }, 'ok');
    } else {
      setStatusKey('cancelled');
    }
    return saved;
  } catch (err) {
    console.error(err);
    setStatusKey('exportFailed', { msg: translateError(err) }, 'err');
    throw err;
  } finally {
    cleanup();
  }
}

async function exportPng() {
  /* Freeze the frame the user is looking at *now*. Reading previewFrame later,
     after the awaits below, would pick up whatever the preview clock has
     advanced to (PNG export while playing used to drift ~10 frames, and the
     very first frame was what often landed in the file). */
  const exportFrame = state.previewFrame;
  const stretch = cycleStretch();

  const s = readSettings();
  const width = even(s.width);
  const height = even(s.height);
  const reference = previewPixelSize();
  /* Use the preview's EXACT pixel size, not a value re-derived from the
     output aspect ratio. Generators such as BlurDotBg and CurveGradientBg
     build their camera from canvasW/2 and pick a layout branch from
     canvasW/canvasH, so a stage even slightly off from the preview renders a
     different composition. */
  /* Keep the preview's fractional height: grid generators compute their cell
     counts from canvasH, and rounding 150.75 to 151 changes the mosaic. */
  const liveH = previewBg && previewBg.canvasH ? previewBg.canvasH : reference.height;
  const buildWidth = Math.max(2, Math.round(reference.width));
  const buildHeight = Math.max(2, liveH);
  const stage = document.createElement('div');
  stage.id = 'png-stage';
  stage.style.cssText = `position:fixed;left:-20000px;top:0;width:${buildWidth}px;height:${buildHeight}px;`;
  document.body.appendChild(stage);
  let bg = null;
  let pngBackend = null;
  try {
    const gen = currentGen();
    let pngCanvas = null;

    if (isBackendGen(gen)) {
      pngBackend = createBackendFor(gen, stage);
      pngBackend.mount();
      pngBackend.setSurface(width, height);
      pngBackend.setColors(state.colors.slice());
      const values = {};
      for (const p of gen.params) values[p.name] = state.params[p.name];
      pngBackend.setParams(values);
      pngBackend.setDuration(loopPeriodOf(gen));
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      pngBackend.renderFromFrame(exportFrame, PREVIEW_FPS);
      pngCanvas = pngBackend.captureCanvas();
    } else {
      bg = createBgPreserved(gen.cls, {
        dom: 'png-stage',
        colors: state.colors.slice(),
        seed: state.seed,
        loop: true
      });
      stopLibraryLoop(bg);
      bg.loop = true;
      for (const p of gen.params) {
        try { bg.update(p.name, state.params[p.name]); } catch (_) {}
      }
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

      /* ---- render at the PREVIEW size, then upscale the bitmap ----
         Several generators derive geometry from canvasW in _size():
             BigBlobBg._size(): this.radius = this.canvasW / 4
         Radius is baked into every blob anchor the moment the seed is
         applied, so growing the canvas before rendering draws a completely
         different picture — that is why exports of those generators did not
         match the paused frame.

         Rendering at exactly the preview canvas size keeps radius, RTT and
         every uniform identical to what the user approved; only the final
         bitmap is scaled up. */
      /* ---- match the preview surface exactly ----
         The preview instance reports canvasH = 150.75 while its GL canvas is
         150 px tall. Grid-derived generators (TrianglesMosaicBg) pick their
         density from canvasW/canvasH, so a 1 px difference redraws a
         different mosaic. Copy the preview's exact canvasW/canvasH onto the
         export instance before rendering so every derived value matches. */
      const liveBg = previewBg;
      if (liveBg && liveBg.canvasW && liveBg.canvasH) {
        bg.canvasW = liveBg.canvasW;
        bg.canvasH = liveBg.canvasH;
        bg.canvasRatio = bg.canvasW / bg.canvasH;
        bg.originRatio = liveBg.originRatio || bg.originRatio;
        if (bg.camera && typeof bg.camera.orthographic === 'function') {
          bg.camera.orthographic({
            near: 0.1, far: 10001,
            left: -bg.canvasW / 2, right: bg.canvasW / 2,
            bottom: -bg.canvasH / 2, top: bg.canvasH / 2,
            zoom: (liveBg.camera && liveBg.camera.zoom) || 1
          });
        }
      }

      renderBgFrame(bg, exportFrame, stretch);
      pngCanvas = bg.gl.canvas;
    }

    /* pngCanvas is the preview-sized render; makeTransformCanvas already
       draws it into a width x height surface, which is the upscale. */
    const pngSource = makeTransformCanvas(pngCanvas, width, height, state.transform.rotation, state.transform.scale);
    const blob = await new Promise((resolve) => pngSource.toBlob(resolve, 'image/png'));
    const buffer = await blob.arrayBuffer();
    const name = `color4bg-${currentGen().id}-${width}x${height}.png`;
    const saved = window.desktop?.saveFile ? await window.desktop.saveFile(buffer, name) : null;
    if (saved) setStatusKey('pngSaved', { path: saved }, 'ok'); else setStatusKey('pngCancelled');
  } catch (e) {
    setStatusKey('exportFailed', { msg: translateError(e) }, 'err');
  } finally {
    if (bg) { try { destroyColorBackground(bg); } catch (_) {} }
    if (pngBackend) { try { pngBackend.destroy(); } catch (_) {} }
    stage.remove();
  }
}

let lastProgress = { done: 0, total: 0, key: '', params: {} };

function setProgress(done, total, key = '', params = {}) {
  lastProgress = { done, total, key, params };
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  els.progressBar.style.width = pct + '%';
  els.progressText.textContent = key ? t(key, params) : '';
}


function updateLangButtons() {
  document.querySelectorAll('.lang-switch button').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.lang === state.lang);
  });
}

function applyLanguage() {
  for (const label of document.querySelectorAll('[data-zh][data-en]')) {
    label.textContent = label.dataset[state.lang];
  }
  document.documentElement.lang = state.lang === 'zh' ? 'zh-CN' : 'en';
  const side = document.querySelector('.sidebar');
  const insp = document.querySelector('.inspector');
  const sideScroll = side ? side.scrollTop : 0;
  const inspScroll = insp ? insp.scrollTop : 0;

  for (const el of document.querySelectorAll('[data-i18n]')) {
    const key = el.getAttribute('data-i18n');
    if (key) el.textContent = t(key);
  }

  els.play.textContent = state.playing ? t('pause') : t('play');
  els.play.title = `${t('pause')} / ${t('play')}`;

  renderGeneratorList();
  renderColors();
  renderParams();
  updateSummary();
  updateTimeUI();

  if (lastStatus.raw) {
    els.status.textContent = lastStatus.raw;
    els.status.className = 'status' + (lastStatus.kind ? ' ' + lastStatus.kind : '');
  } else {
    els.status.textContent = t(lastStatus.key, lastStatus.params);
    els.status.className = 'status' + (lastStatus.kind ? ' ' + lastStatus.kind : '');
  }

  if (lastProgress.key) els.progressText.textContent = t(lastProgress.key, lastProgress.params);
  els.paletteClose.setAttribute('aria-label', t('close'));
  els.sceneClose.setAttribute('aria-label', t('close'));
  if (els.paletteModal.classList.contains('open')) {
    renderPaletteCats();
    renderPaletteGrid();
  }
  if (els.sceneModal.classList.contains('open')) {
    renderSceneGrid();
  }
  updateLangButtons();
  if (window.__syncLangSlider) window.__syncLangSlider();
  if (side) side.scrollTop = sideScroll;
  if (insp) insp.scrollTop = inspScroll;
}

function setLanguage(lang) {
  state.lang = lang === 'en' ? 'en' : 'zh';
  try { localStorage.setItem('studio.lang', state.lang); } catch (_) {}
  applyLanguage();
}


function loadStored(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (_) {
    return fallback;
  }
}

function saveStored(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) {}
}

function findPalette(category, name) {
  const cat = PALETTE_CATEGORIES.find((c) => c.name === category);
  return cat?.palettes.find((p) => p.name === name) || null;
}

function allPaletteCategories() {
  const favorites = state.favorites.map((f) => {
    const p = findPalette(f.category, f.name);
    return p ? { name: p.name, colors: p.colors, category: f.category } : null;
  }).filter(Boolean);
  const recent = state.recent;
  const custom = state.customPalettes.map(p => ({ ...p, category: '__custom', customId: p.id }));
  return [
    { name: '__custom', zh: '我的配色', en: 'My palettes', special: true, dot: custom[0]?.colors[0] || '#0071e3', palettes: custom },
    { name: '__favorites', zh: '收藏', en: 'Favorites', special: true, dot: '#0071e3', palettes: favorites },
    { name: '__recent', zh: '最近使用', en: 'Recent', special: true, dot: '#6f6a62', palettes: recent },
    ...PALETTE_CATEGORIES
  ];
}

function paletteCatLabel(cat) {
  return state.lang === 'zh' ? (cat.zh || cat.name) : (cat.en || cat.name);
}

function paletteCatDot(cat) {
  return cat.dot || cat.palettes[0]?.colors[0] || '#888';
}

function isFavorite(category, name) {
  return state.favorites.some((f) => f.category === category && f.name === name);
}

function openPaletteModal() {
  const cats = allPaletteCategories();
  if (!cats.some((c) => c.name === state.paletteCategory)) {
    state.paletteCategory = cats.find((c) => c.name === 'Pastel')?.name || cats[0]?.name || '';
  }
  renderPaletteCats();
  renderPaletteGrid();
  els.paletteModal.classList.add('open');
  els.paletteModal.setAttribute('aria-hidden', 'false');
  els.paletteClose.setAttribute('aria-label', t('close'));
  els.paletteClose.focus();
}

function closePaletteModal() {
  els.paletteModal.classList.remove('open');
  els.paletteModal.setAttribute('aria-hidden', 'true');
}

function renderPaletteCats() {
  els.paletteCats.innerHTML = '';
  for (const cat of allPaletteCategories()) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'palette-cat' + (cat.special ? ' special' : '') + (cat.name === state.paletteCategory ? ' active' : '');
    btn.innerHTML = `<span class="dot" style="background:${paletteCatDot(cat)}"></span><span>${paletteCatLabel(cat)}</span>`;
    btn.addEventListener('click', () => {
      state.paletteCategory = cat.name;
      renderPaletteCats();
      renderPaletteGrid();
    });
    els.paletteCats.appendChild(btn);
  }
}

function renderPaletteGrid() {
  els.paletteGrid.innerHTML = '';
  const cat = allPaletteCategories().find((c) => c.name === state.paletteCategory);
  if (!cat) return;

  if (!cat.palettes.length) {
    const empty = document.createElement('div');
    empty.className = 'palette-empty';
    empty.textContent = t(cat.name === '__custom' ? 'noCustomPalette' : cat.name === '__favorites' ? 'noFavorites' : 'noRecent');
    els.paletteGrid.appendChild(empty);
    return;
  }

  for (const p of cat.palettes) {
    const category = p.category || cat.name;
    const card = document.createElement('div');
    card.className = 'palette-card';
    card.setAttribute('role', 'button');
    card.tabIndex = 0;

    const strip = document.createElement('div');
    strip.className = 'palette-strip';
    const { id } = currentGen();
    const slots = paletteSlots(currentGen(), state.lang);
    const projected = projectPalette(p, slots, id);
    const swatches = colorInfluence && slots.length ? slots.map(slot => projected[slot.index]) : p.colors;
    for (const color of swatches) {
      const sw = document.createElement('span');
      sw.style.background = color;
      strip.appendChild(sw);
    }

    const name = document.createElement('div');
    name.className = 'palette-name';
    name.textContent = p.name;
    name.title = p.name;

    if (p.customId) {
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'preset-remove';
      del.textContent = '×';
      del.title = t('deletePreset');
      del.setAttribute('aria-label', t('deletePreset'));
      del.addEventListener('click', (e) => {
        e.stopPropagation();
        removeCustomPalette(p.customId);
        renderPaletteCats();
        renderPaletteGrid();
      });
      const wrap = document.createElement('div');
      wrap.className = 'preset-card-wrap';
      wrap.appendChild(card);
      wrap.appendChild(del);
      card.appendChild(strip);
      card.appendChild(name);
      const applyCustom = () => applyPalette(p, '__custom');
      card.addEventListener('click', applyCustom);
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); applyCustom(); }
      });
      els.paletteGrid.appendChild(wrap);
      continue;
    }

    const fav = isFavorite(category, p.name);
    const star = document.createElement('button');
    star.type = 'button';
    star.className = 'palette-star' + (fav ? ' fav' : '');
    star.textContent = fav ? '★' : '☆';
    star.title = t(fav ? 'unfavorite' : 'favorite');
    star.setAttribute('aria-label', star.title);
    star.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleFavorite(category, p.name);
    });

    card.appendChild(strip);
    card.appendChild(name);
    card.appendChild(star);
    const apply = () => applyPalette(p, category);
    card.addEventListener('click', apply);
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        apply();
      }
    });
    els.paletteGrid.appendChild(card);
  }
}

function toggleFavorite(category, name) {
  const idx = state.favorites.findIndex((f) => f.category === category && f.name === name);
  if (idx >= 0) state.favorites.splice(idx, 1);
  else state.favorites.push({ category, name });
  saveStored('lumina.favorites.v1', state.favorites);
  renderPaletteCats();
  renderPaletteGrid();
}

function recordRecent(category, { name, colors, slots, generator }) {
  state.recent = [
    { category, name, colors: colors.slice(), slots, generator },
    ...state.recent.filter(r => !(r.category === category && r.name === name))
  ].slice(0, 12);
  saveStored('lumina.recent.v1', state.recent);
}

function applyPalette(preset, category) {
  const gen = currentGen();
  const colors = projectPalette(preset, paletteSlots(gen, state.lang), gen.id);
  if (!colors.length) return;
  pushHistory();
  commitColorBase(colors);
  renderColors();
  applyPreviewPalette();
  recordRecent(category || state.paletteCategory, preset);
  closePaletteModal();
  setStatusKey('paletteApplied', { name: preset.name }, 'ok');
}


function sceneTitle(scene) {
  return state.lang === 'zh' ? scene.zh : scene.en;
}

function sceneTheme(scene) {
  return state.lang === 'zh' ? scene.themeZh : scene.themeEn;
}


function sceneSwatch(colors) {
  const wrap = document.createElement('div');
  wrap.className = 'scene-thumb scene-swatch';
  for (const c of colors.slice(0, 6)) {
    const seg = document.createElement('span');
    seg.style.background = c;
    wrap.appendChild(seg);
  }
  return wrap;
}

function renderCustomSceneGrid() {
  if (!els.sceneCustomGrid) return;
  els.sceneCustomGrid.innerHTML = '';
  if (!state.customScenes.length) {
    const empty = document.createElement('div');
    empty.className = 'scene-empty';
    empty.textContent = t('noCustomScene');
    els.sceneCustomGrid.appendChild(empty);
    return;
  }
  for (const scene of state.customScenes) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'scene-card';

    const thumb = sceneSwatch(scene.colors);
    const meta = document.createElement('div');
    meta.className = 'scene-meta';
    const name = document.createElement('div');
    name.className = 'scene-name';
    name.textContent = scene.name;
    const sub = document.createElement('div');
    sub.className = 'scene-theme';
    const gen = GENERATORS.find((g) => g.id === scene.generator);
    sub.textContent = `${gen ? genName(gen) : scene.generator} · ${t('seed')} ${scene.seed}`;
    meta.appendChild(name);
    meta.appendChild(sub);

    card.appendChild(thumb);
    card.appendChild(meta);
    card.addEventListener('click', () => applyScene({
      generator: scene.generator,
      seed: scene.seed,
      colors: scene.colors,
      params: scene.params || {},
      zh: scene.name,
      en: scene.name,
      themeZh: '',
      themeEn: ''
    }));

    const del = document.createElement('button');
    del.type = 'button';
    del.className = 'preset-remove';
    del.textContent = '×';
    del.title = t('deletePreset');
    del.addEventListener('click', (e) => {
      e.stopPropagation();
      removeCustomScene(scene.id);
      renderCustomSceneGrid();
    });

    const wrap = document.createElement('div');
    wrap.className = 'preset-card-wrap';
    wrap.appendChild(card);
    wrap.appendChild(del);
    els.sceneCustomGrid.appendChild(wrap);
  }
}

function renderSceneGrid() {
  renderCustomSceneGrid();
  els.sceneGrid.innerHTML = '';
  for (const scene of SCENE_PRESETS) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'scene-card';

    const img = document.createElement('img');
    img.className = 'scene-thumb';
    img.src = scene.image;
    img.alt = sceneTitle(scene);
    img.draggable = false;

    const meta = document.createElement('div');
    meta.className = 'scene-meta';
    const name = document.createElement('div');
    name.className = 'scene-name';
    name.textContent = sceneTitle(scene);
    const theme = document.createElement('div');
    theme.className = 'scene-theme';
    theme.textContent = `${t('theme')} · ${sceneTheme(scene)}`;
    meta.appendChild(name);
    meta.appendChild(theme);

    card.appendChild(img);
    card.appendChild(meta);
    card.addEventListener('click', () => applyScene(scene));
    els.sceneGrid.appendChild(card);
  }
}

function openSceneModal() {
  renderSceneGrid();
  els.sceneModal.classList.add('open');
  els.sceneModal.setAttribute('aria-hidden', 'false');
  els.sceneClose.setAttribute('aria-label', t('close'));
  els.sceneClose.focus();
}

function closeSceneModal() {
  els.sceneModal.classList.remove('open');
  els.sceneModal.setAttribute('aria-hidden', 'true');
}

function applyScene(scene) {
  const gen = GENERATORS.find((g) => g.id === scene.generator);
  if (!gen) return;
  pushHistory();
  state.generator = scene.generator;
  state.seed = scene.seed;
  state.params = {};
  for (const p of gen.params) state.params[p.name] = p.value;
  Object.assign(state.params, scene.params);
  commitColorBase(fillPalette(scene.colors));
  state.previewFrame = 0;
  els.seed.value = String(state.seed);
  renderGeneratorList();
  renderColors();
  renderParams();
  applyAspect();
  makePreviewBg();
  setTransform(0);
  updateSummary();
  closeSceneModal();
  setStatusKey('sceneApplied', { name: sceneTitle(scene) }, 'ok');
}


/* ------------------------------------------------------------------ *
 * custom palettes & scenes (user named, persisted locally)
 * ------------------------------------------------------------------ */

const CUSTOM_PALETTES_KEY = 'lumina.customPalettes.v1';
const CUSTOM_SCENES_KEY = 'lumina.customScenes.v1';

function loadCustomPresets() {
  const pals = loadStored(CUSTOM_PALETTES_KEY, []);
  const scenes = loadStored(CUSTOM_SCENES_KEY, []);
  state.customPalettes = Array.isArray(pals) ? pals : [];
  state.customScenes = Array.isArray(scenes) ? scenes : [];
}

function persistCustomPalettes() {
  saveStored(CUSTOM_PALETTES_KEY, state.customPalettes);
}

function persistCustomScenes() {
  saveStored(CUSTOM_SCENES_KEY, state.customScenes);
}

let nameModalResolve = null;

function askName(titleKey, initial) {
  return new Promise((resolve) => {
    nameModalResolve = resolve;
    els.nameTitle.textContent = t(titleKey);
    els.nameInput.value = initial || '';
    els.nameModal.classList.add('open');
    els.nameModal.setAttribute('aria-hidden', 'false');
    els.nameInput.placeholder = t('namePlaceholder');
    setTimeout(() => { els.nameInput.focus(); els.nameInput.select(); }, 30);
  });
}

function closeNameModal(value) {
  els.nameModal.classList.remove('open');
  els.nameModal.setAttribute('aria-hidden', 'true');
  const resolve = nameModalResolve;
  nameModalResolve = null;
  if (resolve) resolve(value);
}

async function saveCurrentPalette() {
  const name = await askName('nameIt', defaultPresetName());
  if (!name) return;
  const entry = {
    id: 'p' + Date.now(),
    name: name.trim().slice(0, 40),
    colors: state.colors.slice(),
    generator: state.generator,
    slots: paletteSlots(currentGen(), state.lang).map(({ index, role }) => ({ index, role }))
  };
  state.customPalettes.unshift(entry);
  persistCustomPalettes();
  setStatusKey('paletteSaved', { name: entry.name }, 'ok');
}

async function saveCurrentScene() {
  const name = await askName('nameIt', defaultPresetName());
  if (!name) return;
  const entry = {
    id: 's' + Date.now(),
    name: name.trim().slice(0, 40),
    generator: state.generator,
    seed: state.seed,
    colors: state.colors.slice(),
    params: { ...state.params }
  };
  state.customScenes.unshift(entry);
  persistCustomScenes();
  setStatusKey('sceneSaved', { name: entry.name }, 'ok');
}

function defaultPresetName() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getMonth() + 1}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function removeCustomPalette(id) {
  state.customPalettes = state.customPalettes.filter((p) => p.id !== id);
  persistCustomPalettes();
}

function removeCustomScene(id) {
  state.customScenes = state.customScenes.filter((p) => p.id !== id);
  persistCustomScenes();
}


/* ------------------------------------------------------------------ *
 * undo / redo (state-level history)
 * ------------------------------------------------------------------ */

const HISTORY_LIMIT = 60;
const undoStack = [];
const redoStack = [];
let historySuspended = false;

function snapshotState() {
  return JSON.stringify({
    generator: state.generator,
    seed: state.seed,
    colorBases: state.colorBases,
    params: state.params,
    lightnessOffset: state.lightnessOffset,
    saturationOffset: state.saturationOffset,
    rotation: state.transform.rotation,
    inPoint: els.inPoint ? els.inPoint.value : '0',
    outPoint: els.outPoint ? els.outPoint.value : '10',
    loopMode: els.loop ? els.loop.value : 'crossfade',
    fade: els.fade ? els.fade.value : '2',
    zoom: state.transform.scale,
    exportW: els.width ? els.width.value : '',
    exportH: els.height ? els.height.value : '',
    fps: els.fps ? els.fps.value : '',
    bitrate: els.bitrate ? els.bitrate.value : '',
    preset: els.preset ? els.preset.value : ''
  });
}

function restoreState(json) {
  const snap = JSON.parse(json);
  state.generator = snap.generator;
  state.seed = snap.seed;
  state.colorBases = snap.colorBases || [];
  state.params = snap.params || {};
  state.lightnessOffset = snap.lightnessOffset || 0;
  state.saturationOffset = snap.saturationOffset || 0;
  state.colors = state.colorBases.length
    ? applyColorOffsets(state.colorBases.slice())
    : state.colors;

  const gen = currentGen();
  for (const p of gen.params) {
    if (state.params[p.name] === undefined) state.params[p.name] = p.value;
  }

  /* export window is part of the document, so undo must restore it */
  if (els.inPoint && snap.inPoint !== undefined) els.inPoint.value = snap.inPoint;
  if (els.outPoint && snap.outPoint !== undefined) els.outPoint.value = snap.outPoint;
  if (els.loop && snap.loopMode) els.loop.value = snap.loopMode;
  if (els.fade && snap.fade !== undefined) els.fade.value = snap.fade;
  if (els.width && snap.exportW) els.width.value = snap.exportW;
  if (els.height && snap.exportH) els.height.value = snap.exportH;
  if (els.fps && snap.fps) els.fps.value = snap.fps;
  if (els.bitrate && snap.bitrate) els.bitrate.value = snap.bitrate;
  if (els.preset && snap.preset) els.preset.value = snap.preset;
  if (typeof window.__paintRange === 'function') window.__paintRange();

  els.seed.value = String(state.seed);
  syncColorControls();

  historySuspended = true;
  try {
    renderGeneratorList();
    renderColors();
    renderParams();
    applyAspect();
    makePreviewBg();
    setTransform(snap.rotation || 0, snap.zoom);
    updateSummary();
  } finally {
    historySuspended = false;
  }
}

/**
 * Record the pre-change state.
 *
 * HISTORY IS AUTOMATIC.
 * This used to be called by hand from a dozen places, which guaranteed that
 * every new control shipped without undo. Instead, a capture-phase listener
 * (see installHistoryHooks) snapshots the document on the FIRST interaction of
 * any gesture — mousedown, keydown, or the first `input` of a drag — so every
 * control in the app is covered, including ones added later.
 *
 * Callers may still call it explicitly; the dedupe below makes that harmless.
 */
/* The document as it was before the control currently being edited. Captured
   on pointerdown/focus, consumed by the `change` handler when a <select> or a
   number input reports its value only AFTER it has moved. */
let preEditSnapshot = null;

function rememberPreEdit() {
  if (historySuspended) return;
  /* Only remember the FIRST pre-edit state of a gesture. pointerdown, focus
     and the change handler can all fire for one edit; refreshing the snapshot
     mid-gesture would record an already-changed document and undo would land
     on the wrong value. */
  if (preEditSnapshot) return;
  preEditSnapshot = snapshotState();
}

/** Drop the remembered snapshot once the gesture is clearly over. */
function clearPreEdit() { preEditSnapshot = null; }

function commitPreEdit() {
  if (historySuspended) return;
  if (!preEditSnapshot) return;
  const snap = preEditSnapshot;
  preEditSnapshot = null;                     // always consume
  if (snap === snapshotState()) return;       // nothing actually changed
  const top = undoStack.length ? undoStack[undoStack.length - 1] : null;
  if (top === snap) return;                   // already recorded by pointerdown
  undoStack.push(snap);
  if (undoStack.length > HISTORY_LIMIT) undoStack.shift();
  redoStack.length = 0;
}

function pushHistory() {
  if (historySuspended) return;
  const snap = snapshotState();
  if (undoStack.length && undoStack[undoStack.length - 1] === snap) return;
  undoStack.push(snap);
  if (undoStack.length > HISTORY_LIMIT) undoStack.shift();
  redoStack.length = 0;
}

/**
 * Install global history capture.
 *
 * One entry per gesture: we snapshot on pointerdown / keydown, not on every
 * `input` event (a slider drag fires hundreds). Gestures are cheap to detect
 * because the browser tells us when a pointer is down.
 */
function installHistoryHooks() {
  const root = document;
  const INTERACTIVE = 'input, select, textarea, button, [role="slider"]';

  const snapshotFor = (el) => {
    if (!el) return;
    if (historySuspended) return;
    // ignore controls that do not change the document
    if (el.closest && el.closest('.modal:not(.open)')) return;
    pushHistory();
  };

  /* pointer: begin of every gesture (covers drags, colour pickers, clicks) */
  root.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const el = e.target.closest ? e.target.closest(INTERACTIVE) : null;
    if (!el || el.closest('#undo, #redo, #prev, #next, #output-open, #output-close, #generator-scopes, #generator-search, .color-locate')) return;
    if (el.matches('select')) {
      /* a <select> has not changed yet; stash the pre-edit doc for `change` */
      rememberPreEdit();
    } else {
      /* drags/typing change immediately: record straight away */
      snapshotFor(el);
      rememberPreEdit();
    }
  }, true);

  /* keyboard: arrows/enter/space on a focused control mutate it */
  root.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;      // shortcuts are not edits
    const el = document.activeElement;
    if (!el || !el.matches) return;
    if (!el.matches('input, select, textarea')) return;
    if (e.key === 'Tab') return;
    snapshotFor(el);
  }, true);

  /* remember the pre-edit document as soon as a field takes focus */
  root.addEventListener('focusin', (e) => {
    const el = e.target;
    if (el && el.matches && el.matches('input, select, textarea')) rememberPreEdit();
  }, true);

  /* ---- selects and number inputs ----
     A <select>'s value has ALREADY moved by the time `change` fires, so a
     snapshot taken then would record the new value and undo would do nothing.
     The reliable moment is just before the edit begins:
       - pointerdown on the control (mouse / trackpad), or
       - keydown on a focused control (keyboard).
     Both are already captured above, but `change` alone also has to work for
     programmatic edits and for <select> popups that never fire pointerdown on
     the closed box — so it records the previous value it remembers from the
     last snapshot, which is exactly what undo restores. */
  root.addEventListener('change', (e) => {
    if (historySuspended) return;
    const el = e.target;
    if (!el || !el.matches) return;
    // prefer the true pre-edit document captured before the value moved
    if (preEditSnapshot) { commitPreEdit(); return; }
    // if the top of the stack already equals the pre-edit document, the
    // pointerdown path recorded it; otherwise record now (it will hold the
    // PREVIOUS values because we compare against the live document).
    pushHistory();
  }, true);
}

function undo() {
  if (!undoStack.length) {
    setStatusKey('nothingToUndo');
    return false;
  }
  const current = snapshotState();
  const prev = undoStack.pop();
  redoStack.push(current);
  restoreState(prev);
  setStatusKey('undoDone');
  return true;
}

function redo() {
  if (!redoStack.length) {
    setStatusKey('nothingToRedo');
    return false;
  }
  const current = snapshotState();
  const next = redoStack.pop();
  undoStack.push(current);
  restoreState(next);
  setStatusKey('redoDone');
  return true;
}

/* ------------------------------------------------------------------ *
 * events
 * ------------------------------------------------------------------ */


/* ------------------------------------------------------------------ *
 * Time range slider (in / out)
 *
 * Two handles on one track. They write into the hidden #in-point / #out-point
 * inputs, so readSettings() and every export path keep working untouched.
 *
 * Rules enforced while dragging:
 *   - in  <= out - MIN_SPAN
 *   - both live within [0, MAX_SECONDS]
 *   - the visible span never collapses to nothing
 * ------------------------------------------------------------------ */
function initRangeSlider() {
  const track = document.getElementById('range-track');
  const fill = document.getElementById('range-fill');
  const hIn = document.getElementById('range-in');
  const hOut = document.getElementById('range-out');
  const readout = document.getElementById('range-readout');
  const maxLabel = document.getElementById('range-max');
  if (!track || !hIn || !hOut) return;

  const MIN_SPAN = 0.5;          // seconds; prevents a zero-length clip
  const MAX = MAX_SECONDS;
  /* The track spans the full allowed range so dragging has a stable frame of
     reference; the initial window is 0..10s, which is a normal clip length. */

  const get = () => ({
    a: Math.max(0, Math.min(MAX, Number(els.inPoint.value) || 0)),
    b: Math.max(0, Math.min(MAX, Number(els.outPoint.value) || MAX))
  });

  /* ---- scale of the track ----
     The rail always represents 0..MAX so the handles keep a stable frame of
     reference while you drag. To stop a short clip from bunching both handles
     at the far left, the populated part of the rail is drawn faintly and the
     selected span is the only saturated element, with its length shown
     numerically. That reads as "this is the interval" rather than as a
     control stuck at zero. */
  const paint = () => {
    const { a, b } = get();
    const pa = (a / MAX) * 100;
    const pb = (b / MAX) * 100;
    fill.style.left = pa + '%';
    fill.style.width = (pb - pa) + '%';
    hIn.style.left = pa + '%';
    hOut.style.left = pb + '%';
    hIn.setAttribute('aria-valuenow', Math.round(a));
    hOut.setAttribute('aria-valuenow', Math.round(b));
    hIn.setAttribute('aria-valuetext', Math.round(a) + 's');
    hOut.setAttribute('aria-valuetext', Math.round(b) + 's');
    if (readout) readout.textContent = Math.round(a) + ' – ' + Math.round(b) + 's';
    if (maxLabel) maxLabel.textContent = MAX + 's';
  };

  const commit = (a, b) => {
    a = Math.round(a);
    b = Math.round(b);
    a = Math.max(0, Math.min(a, b - MIN_SPAN));
    b = Math.min(MAX, Math.max(b, a + MIN_SPAN));
    els.inPoint.value = String(a);
    els.outPoint.value = String(b);
    paint();
    updateSummary();          // the export summary must track the span live
  };

  /* drag: pointer events so it works with a trackpad, a mouse and a pen */
  const startDrag = (handle, which) => (ev) => {
    ev.preventDefault();
    handle.classList.add('dragging');
    handle.setPointerCapture?.(ev.pointerId);

    const rect = track.getBoundingClientRect();
    /* Snap to whole seconds: the clip window is a duration, not a scrub
       position, so 12.37s is noise rather than precision. */
    const at = (clientX) => {
      const t = (clientX - rect.left) / Math.max(1, rect.width);
      return Math.round(Math.max(0, Math.min(1, t)) * MAX);
    };

    const move = (e) => {
      const v = at(e.clientX);
      const { a, b } = get();
      if (which === 'in') commit(v, b);
      else commit(a, v);
    };
    pushHistory();          // one undo entry per drag
    const up = () => {
      handle.classList.remove('dragging');
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  hIn.addEventListener('pointerdown', startDrag(hIn, 'in'));
  hOut.addEventListener('pointerdown', startDrag(hOut, 'out'));

  /* keyboard: arrows nudge by 0.5s, shifts by 5s */
  const key = (handle, which) => (e) => {
    const step = e.shiftKey ? 5 : 1;
    let d = 0;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') d = -step;
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') d = step;
    else return;
    e.preventDefault();
    const { a, b } = get();
    if (which === 'in') commit(a + d, b);
    else commit(a, b + d);
  };
  hIn.addEventListener('keydown', key(hIn, 'in'));
  hOut.addEventListener('keydown', key(hOut, 'out'));

  /* clicking the bare track moves the nearer handle there */
  track.addEventListener('pointerdown', (e) => {
    if (e.target !== track && e.target !== fill) return;
    const rect = track.getBoundingClientRect();
    const v = ((e.clientX - rect.left) / Math.max(1, rect.width)) * MAX;
    const { a, b } = get();
    if (Math.abs(v - a) <= Math.abs(v - b)) commit(v, b);
    else commit(a, v);
  });

  paint();
  window.__paintRange = paint;   // repaint when a generator resets the window
  window.__rangeCommit = commit;
}


function bind() {
  const speedControl = $('cycle-stretch');
  if (speedControl) speedControl.addEventListener('input', () => {
    const previous = cycleStretch();
    state.params.cycleStretch = 300 / Number(speedControl.value);
    const period = loopPeriodOf();
    const nextFrame = state.previewFrame * cycleStretch() / previous;
    state.previewFrame = period ? nextFrame % Math.round(period * PREVIEW_FPS) : Math.min(nextFrame, MAX_SECONDS * PREVIEW_FPS);
    if (previewBackend) previewBackend.setDuration(period);
    syncScrubRange(currentGen());
    renderAnyFrame(previewBackend || previewBg, state.previewFrame);
    updateTimeUI();
    updateSummary();
  });
  $('generator-search')?.addEventListener('input', () => renderGeneratorList(false));
  const outputDialog = $('output');
  if (outputDialog) {
    $('output-open').addEventListener('click', () => outputDialog.showModal());
    $('output-close').addEventListener('click', () => outputDialog.close());
    $('undo').addEventListener('click', undo);
    $('redo').addEventListener('click', redo);
    for (const [id, direction] of [['prev', -1], ['next', 1]]) {
      $(id).addEventListener('click', () => els.generatorList.scrollBy({
        left: direction * els.generatorList.clientWidth * 0.9,
        behavior: 'smooth'
      }));
    }
  }
  els.seed.addEventListener('change', () => {
    pushHistory();
    state.seed = Math.max(1, Math.round(Number(els.seed.value) || 1000));
    els.seed.value = state.seed;
    if (previewBackend) {
      state.previewFrame = 0;
      requestAnimationFrame(() => renderAnyFrame(previewBackend, 0));
    } else if (previewBg) {
      previewBg.reset(state.seed);
      state.previewFrame = 0;
      
requestAnimationFrame(() => renderBgFrame(previewBg, 0));
    }
  });

  els.random.addEventListener('click', () => {
    pushHistory();
    commitColorBase(state.colors.map(() => '#' + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6, '0')));
    renderColors();
    applyPreviewPalette();
  });

  els.paletteBtn.addEventListener('click', openPaletteModal);
  els.paletteClose.addEventListener('click', closePaletteModal);
  els.paletteModal.addEventListener('click', (e) => {
    if (e.target === els.paletteModal) closePaletteModal();
  });
  els.sceneBtn.addEventListener('click', openSceneModal);
  els.sceneClose.addEventListener('click', closeSceneModal);
  els.sceneModal.addEventListener('click', (e) => {
    if (e.target === els.sceneModal) closeSceneModal();
  });

  els.play.addEventListener('click', () => {
    state.playing = !state.playing;
    colorInfluence?.setPlaying(state.playing);
    els.play.textContent = state.playing ? t('pause') : t('play');
  });

  els.rot.addEventListener('pointerdown', () => pushHistory());
  els.rot.addEventListener('input', () => {
    state.transform.rotation = Number(els.rot.value);
    els.rotOut.textContent = `${state.transform.rotation}°`;
    applyPreviewTransform();
  });


  els.scrub.addEventListener('input', () => {
    state.previewFrame = Number(els.scrub.value);
    renderAnyFrame(previewBg || previewBackend, state.previewFrame);
    updateTimeUI();
  });

  for (const el of [els.width, els.height]) {
    el.addEventListener('change', () => {
      els.preset.value = 'custom';
      applyAspect();
      updateSummary();
      makePreviewBg();
    });
  }

  els.preset.addEventListener('change', applyPreset);
  for (const el of [els.fps, els.bitrate, els.inPoint, els.outPoint, els.loop, els.fade]) {
    el.addEventListener('input', updateSummary);
    el.addEventListener('change', updateSummary);
  }

  els.exportBtn.addEventListener('click', () => {
    exportMP4().catch(() => {});
  });
  els.pngBtn.addEventListener('click', () => { exportPng().catch(() => {}); });

  initRangeSlider();
  installHistoryHooks();

  const syncLangSlider = () => {
    const isEn = state.lang === 'en';
    els.langSlider.setAttribute('aria-checked', isEn ? 'true' : 'false');
    els.langSlider.title = isEn ? 'English' : '中文';
  };
  els.langSlider.addEventListener('click', () => {
    setLanguage(state.lang === 'en' ? 'zh' : 'en');
    syncLangSlider();
  });
  syncLangSlider();
  window.__syncLangSlider = syncLangSlider;

  // ---- theme ----
  // Three states: system -> light -> dark -> system. 'system' is the default
  // and keeps tracking the OS, so a user who never touches this control gets
  // the platform appearance and it follows sunset automatically.
  const themeBtn = document.getElementById('theme-toggle');
  if (themeBtn) {
    const root = document.documentElement;
    const mq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
    const resolve = (pref) =>
      (pref === 'day' || pref === 'night') ? pref : (mq && mq.matches ? 'night' : 'day');

    const apply = (pref) => {
      root.setAttribute('data-theme-pref', pref);
      root.setAttribute('data-theme', resolve(pref));
      try { localStorage.setItem('studio.theme', pref); } catch (_) {}
      const label = pref === 'system'
        ? '跟随系统 / Follow system'
        : (pref === 'night' ? '夜间 / Dark' : '日间 / Light');
      themeBtn.title = label;
      themeBtn.setAttribute('aria-label', label);
    };

    themeBtn.addEventListener('click', () => {
      const cur = root.getAttribute('data-theme-pref') || 'system';
      const next = cur === 'system' ? 'day' : cur === 'day' ? 'night' : 'system';
      apply(next);
    });

    // keep the icon honest while following the OS
    if (mq) {
      const sync = () => {
        if ((root.getAttribute('data-theme-pref') || 'system') === 'system') {
          root.setAttribute('data-theme', resolve('system'));
        }
      };
      if (mq.addEventListener) mq.addEventListener('change', sync);
      else if (mq.addListener) mq.addListener(sync);
    }
  }

  // lightness / saturation steppers
  const nudge = (dLight, dSat) => {
    pushHistory();
    setColorOffsets(state.lightnessOffset + dLight, state.saturationOffset + dSat);
  };
  $('light-range')?.addEventListener('input', e => setColorOffsets(Number(e.target.value), state.saturationOffset));
  $('sat-range')?.addEventListener('input', e => setColorOffsets(state.lightnessOffset, Number(e.target.value)));
  els.lightUp?.addEventListener('click', () => nudge(1, 0));
  els.lightDown?.addEventListener('click', () => nudge(-1, 0));
  els.satUp?.addEventListener('click', () => nudge(0, 1));
  els.satDown?.addEventListener('click', () => nudge(0, -1));

  // custom presets
  els.savePaletteBtn.addEventListener('click', () => { saveCurrentPalette().catch(() => {}); });
  els.saveSceneBtn.addEventListener('click', () => { saveCurrentScene().catch(() => {}); });
  els.nameOk.addEventListener('click', () => closeNameModal(els.nameInput.value));
  els.nameCancel.addEventListener('click', () => closeNameModal(null));
  els.nameModal.addEventListener('click', (e) => {
    if (e.target === els.nameModal) closeNameModal(null);
  });
  els.nameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); closeNameModal(els.nameInput.value); }
    if (e.key === 'Escape') { e.preventDefault(); closeNameModal(null); }
  });

  // undo / redo: native menu events, plus a keyboard fallback so the shortcuts
  // also work in a plain browser context (dev preview).
  if (window.desktop && typeof window.desktop.onMenu === 'function') {
    window.desktop.onMenu((action) => {
      if (action === 'undo') undo();
      else if (action === 'redo') redo();
    });
  }
  window.addEventListener('keydown', (e) => {
    const mod = e.metaKey || e.ctrlKey;
    if (!mod) return;
    const key = e.key.toLowerCase();
    if (key === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
    else if ((key === 'z' && e.shiftKey) || key === 'y') { e.preventDefault(); redo(); }
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && els.nameModal.classList.contains('open')) {
      closeNameModal(null);
      return;
    }
    if (e.key === 'Escape' && els.paletteModal.classList.contains('open')) {
      closePaletteModal();
      return;
    }
    if (e.key === 'Escape' && els.sceneModal.classList.contains('open')) {
      closeSceneModal();
      return;
    }
    if (e.key === 'Escape' && colorInfluence?.slot !== undefined) {
      clearColorSelection();
      return;
    }
    if (e.code !== 'Space' || e.target.closest?.('.shelf button, .color-slot button, .color-slot input')) return;
    /* Space toggles playback from anywhere EXCEPT while typing into a text
       field or when a menu is open. Using e.target === document.body meant
       that merely touching a slider stole the shortcut. */
    const t = e.target;
    const tag = (t && t.tagName) ? t.tagName.toLowerCase() : '';
    const typing = tag === 'input' && ['text','number','search','email','password','url'].includes(t.type);
    const isTextarea = tag === 'textarea';
    const isContentEditable = t && t.isContentEditable;
    /* range sliders and <select> keep their own key behaviour for arrows, but
       Space on them should still toggle playback */
    if (typing || isTextarea || isContentEditable) return;
    if (els.paletteModal.classList.contains('open')) return;
    if (els.sceneModal.classList.contains('open')) return;
    if (els.nameModal.classList.contains('open')) return;
    e.preventDefault();
    els.play.click();
  });
}

/* ------------------------------------------------------------------ *
 * boot
 * ------------------------------------------------------------------ */

function init() {
  try {
    const saved = localStorage.getItem('studio.lang');
    if (saved === 'en' || saved === 'zh') state.lang = saved;
  } catch (_) {}

  state.favorites = loadStored('lumina.favorites.v1', []);
  state.recent = loadStored('lumina.recent.v1', []);
  if (!Array.isArray(state.favorites)) state.favorites = [];
  if (!Array.isArray(state.recent)) state.recent = [];

  loadCustomPresets();

  const gen = currentGen();
  commitColorBase(gen.colors.slice());
  state.params = {};
  for (const p of gen.params) state.params[p.name] = p.value;

  syncScrubRange(gen);
  renderColors();
  applyLanguage();
  bind();
  applyAspect();
  makePreviewBg();

  const params = new URLSearchParams(location.search);
  if (params.get('lang') === 'en' || params.get('lang') === 'zh') {
    setLanguage(params.get('lang'));
  }
  if (params.get('gen') && params.get('gen') !== state.generator) {
    setGenerator(params.get('gen'));
  }
  if (params.has('rot')) {
    setTransform(params.get('rot') || 0);
  }

  // automation / debugging hook
  window.__studio = {
    state,
    exportMP4,
    /* live preview handles, for diagnostics and automated checks */
    getBackend: () => previewBackend,
    getPreviewBg: () => previewBg,
    currentGen,
    renderBgFrame,
    renderAnyFrame,
    setGenerator,
    makePreviewBg,
    readSettings,
    setTransform,
    applyPreviewTransform,
    openPaletteModal,
    openSceneModal,
    loopPeriodOf,
    planLoopExport,
    debugHistory: () => ({ undo: undoStack.length, redo: redoStack.length,
                           top: undoStack.length ? JSON.parse(undoStack[undoStack.length-1]).fps : null }),
    undo, redo,
    updateSummary
  };
}

init();

/* ------------------------------------------------------------------ *
 * build stamp
 *
 * The corner shows the version so it is obvious at a glance whether the app on
 * screen is the build just made. Without it, a stale copy looks identical to a
 * fresh one and every bug report becomes a guess.
 * ------------------------------------------------------------------ */
async function stampVersion() {
  const el = document.getElementById('signature');
  if (!el) return;
  let ver = '';
  try {
    ver = (window.desktop && window.desktop.appVersion) ? await window.desktop.appVersion() : '';
  } catch (_) {}
  if (!ver) ver = 'dev';
  el.innerHTML = 'ZION DESIGN <span class="ver">v' + ver + '</span>';
}

stampVersion();
