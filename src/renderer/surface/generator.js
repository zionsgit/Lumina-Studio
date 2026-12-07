/* ------------------------------------------------------------------ *
 * Surface generator descriptor.
 *
 * Shaped to match every other entry in app.js's GENERATORS table:
 *   { id, name, sub, backend, colors, params: [{name,label,min,max,step,value}] }
 *
 * The surface has a different render path (`backend`), so it does not use
 * `cls`. app.js dispatches on that.
 * ------------------------------------------------------------------ */

/**
 * Defaults are the values the user signed off on. Everything else is tuned
 * around them; changing `amp` or `freq` alone will change the whole picture,
 * so treat this block as a unit.
 */
export const SURFACE_DEFAULTS = {
  amp: 0.30,
  freq: 0.90,
  warp: 1.20,
  pitch: 9,
  dist: 3.20,
  layers: 4,
  bright: 0.80,
  sheen: 45,
  soft: 0.55,
  milk: 0.15,
  roll: 0,
  width: 20,
  depth: 5.0,
  yaw: -14,
  bandW: 1.30,
  bandH: 0.30,
  bandY: -0.10
};

/**
 * Parameters, ordered the way the panel shows them.
 *
 * `group` drives the collapsible sections in the inspector. The first two
 * (shape) stay open because they are what people actually reach for; the
 * camera and look groups fold away so the panel keeps the same rhythm as the
 * color4bg generators.
 */
export const SURFACE_PARAMS = [
  { name: 'amp', label: 'Amplitude', min: 0.05, max: 1.60, step: 0.01, value: SURFACE_DEFAULTS.amp, group: 'shape' },
  { name: 'freq', label: 'Frequency', min: 0.40, max: 4.00, step: 0.01, value: SURFACE_DEFAULTS.freq, group: 'shape' },
  { name: 'warp', label: 'Warp', min: 0.00, max: 3.00, step: 0.01, value: SURFACE_DEFAULTS.warp, group: 'shape' },

  { name: 'pitch', label: 'Camera pitch', min: 2, max: 40, step: 0.5, value: SURFACE_DEFAULTS.pitch, group: 'camera' },
  { name: 'dist', label: 'Distance', min: 1.00, max: 9.00, step: 0.01, value: SURFACE_DEFAULTS.dist, group: 'camera' },
  { name: 'yaw', label: 'Yaw', min: -70, max: 70, step: 0.5, value: SURFACE_DEFAULTS.yaw, group: 'camera' },
  { name: 'roll', label: 'Rotation', min: -30, max: 30, step: 0.5, value: SURFACE_DEFAULTS.roll, group: 'camera' },
  { name: 'width', label: 'Sheet width', min: 6, max: 30, step: 0.5, value: SURFACE_DEFAULTS.width, group: 'camera' },
  { name: 'depth', label: 'Depth', min: 1.5, max: 12, step: 0.1, value: SURFACE_DEFAULTS.depth, group: 'camera' },

  { name: 'layers', label: 'Layers', min: 1, max: 5, step: 1, value: SURFACE_DEFAULTS.layers, group: 'look' },
  { name: 'bright', label: 'Brightness', min: 0.20, max: 2.60, step: 0.01, value: SURFACE_DEFAULTS.bright, group: 'look' },
  { name: 'sheen', label: 'Sheen', min: 4, max: 160, step: 1, value: SURFACE_DEFAULTS.sheen, group: 'look' },
  { name: 'soft', label: 'Softness', min: 0.05, max: 1.20, step: 0.01, value: SURFACE_DEFAULTS.soft, group: 'look' },
  { name: 'milk', label: 'Milkiness', min: 0.00, max: 1.00, step: 0.01, value: SURFACE_DEFAULTS.milk, group: 'look' },

  { name: 'bandW', label: 'Band width', min: 0.50, max: 3.00, step: 0.01, value: SURFACE_DEFAULTS.bandW, group: 'frame' },
  { name: 'bandH', label: 'Band height', min: 0.15, max: 0.90, step: 0.01, value: SURFACE_DEFAULTS.bandH, group: 'frame' },
  { name: 'bandY', label: 'Band offset', min: -0.60, max: 0.60, step: 0.01, value: SURFACE_DEFAULTS.bandY, group: 'frame' }
];

/** Groups for the inspector, in display order. */
export const SURFACE_GROUPS = [
  { id: 'shape', label: 'Shape', open: true },
  { id: 'camera', label: 'Camera', open: false },
  { id: 'look', label: 'Look', open: false },
  { id: 'frame', label: 'Framing', open: false }
];

/**
 * Six swatches, matching every other generator so the palette row, presets,
 * lightness and saturation all behave identically. The renderer collapses the
 * six into its own four-stop ramp (shadow / body / crest / specular) by
 * `setColors`, which takes the first four; the last two exist so that scene
 * presets and saved palettes round-trip without losing a stop.
 */
export const SURFACE_COLORS = [
  '#07030d', // shadow
  '#2a1050', // deep body
  '#7b46d6', // crest
  '#f6ebff', // specular
  '#0a0612', // extra dark, keeps six-slot palettes intact
  '#c9a8ff'  // extra light
];

export const surfaceGenerator = {
  id: 'surface-satin',
  name: 'Satin Sheet',
  sub: 'Surface field · grazed light',
  backend: 'surface',
  colors: SURFACE_COLORS.slice(),
  params: SURFACE_PARAMS,
  groups: SURFACE_GROUPS
};

/* ------------------------------------------------------------------ *
 * Ring / eclipse generator.
 *
 * Shares the surface backend and the whole post chain, but draws a glowing
 * annulus instead of a sheet. Colours cycle cyan -> white -> violet by angle,
 * matching the reference.
 * ------------------------------------------------------------------ */

export const RING_DEFAULTS = {
  /* radius as a fraction of frame height. Measured from the reference: the
     lit rim sits at ~102 px of a 600 px frame = 0.17. The shader's p.y spans
     exactly 1.0 over the full height, so the radius in shader units is that
     same fraction. */
  radius: 0.163,
  /* measured core half-width: ~5 px of 600 = 0.0083 of height -> 0.017 of the
     half-height unit. Kept slightly wider so it survives at small previews. */
  thickness: 0.0050,
  glow: 2.60,        // outward halo width, in core half-widths
  innerGlow: 0.42,  // inward halo, deliberately tighter than the outside
  bright: 0.80,
  spin: 1.0,
  pulse: 0.10,
  tilt: 1.0,
  bgLevel: 0.30,
  /* organic deformation: values fitted from the reference still */
  wobble: 0.00,
  wobbleSpin: 1.0
};

export const RING_PARAMS = [
  { name: 'radius', label: 'Radius', min: 0.06, max: 0.55, step: 0.005, value: RING_DEFAULTS.radius, group: 'ring' },
  { name: 'thickness', label: 'Thickness', min: 0.002, max: 0.060, step: 0.0005, value: RING_DEFAULTS.thickness, group: 'ring' },
  { name: 'glow', label: 'Glow', min: 1.0, max: 40.0, step: 0.5, value: RING_DEFAULTS.glow, group: 'ring' },
  { name: 'tilt', label: 'Tilt', min: 0.55, max: 1.00, step: 0.01, value: RING_DEFAULTS.tilt, group: 'ring' },
  { name: 'innerGlow', label: 'Inner glow', min: 0.10, max: 1.00, step: 0.01, value: RING_DEFAULTS.innerGlow, group: 'ring' },
  { name: 'wobble', label: 'Wobble', min: 0.00, max: 1.60, step: 0.01, value: RING_DEFAULTS.wobble, group: 'ring' },
  { name: 'wobbleSpin', label: 'Wobble drift', min: -2, max: 2, step: 1, value: RING_DEFAULTS.wobbleSpin, group: 'ring' },

  { name: 'bright', label: 'Brightness', min: 0.10, max: 4.00, step: 0.01, value: RING_DEFAULTS.bright, group: 'ringLight' },
  { name: 'pulse', label: 'Pulse', min: 0.00, max: 0.60, step: 0.01, value: RING_DEFAULTS.pulse, group: 'ringLight' },
  { name: 'spin', label: 'Spin', min: -2, max: 2, step: 1, value: RING_DEFAULTS.spin, group: 'ringLight' },

  { name: 'bgLevel', label: 'Backdrop', min: 0.00, max: 2.00, step: 0.01, value: RING_DEFAULTS.bgLevel, group: 'ringBg' }
];

export const RING_GROUPS = [
  { id: 'ring', label: 'Geometry', open: true },
  { id: 'ringLight', label: 'Light', open: true },
  { id: 'ringBg', label: 'Backdrop', open: false }
];

/** Cool -> white -> warm. The renderer uses exactly these three stops. */
export const RING_COLORS = [
  '#0c0724', // backdrop indigo, matched to the reference
  '#3fc4ff', // cool stop (cyan)
  '#eaf4ff', // hot core white
  '#8a3cff', // warm stop (violet)
  '#0a0620',
  '#e0d4ff'
];

export const ringGenerator = {
  id: 'surface-ring',
  name: 'Glow Ring',
  sub: 'Eclipse ring · angular tint',
  backend: 'surface',
  surfaceMode: 'ring',
  /* The ring is one closed cycle by construction, so the export is always
     exactly one loop; an in/out window has no meaning and the control is
     disabled in the UI. */
  exactLoop: true,
  fixedWindow: true,
  colors: RING_COLORS.slice(),
  params: RING_PARAMS,
  groups: RING_GROUPS
};

/* ------------------------------------------------------------------ *
 * GradFlow generators.
 *
 * One descriptor per gradient type would flood the sidebar with 20 entries,
 * so the 20 types live behind a single generator whose `preset` select
 * switches between them. Each preset carries its upstream palette, which is
 * the look people recognise from the original library.
 * ------------------------------------------------------------------ */

import { GRADIENT_TYPES, GRADIENT_PRESETS } from './gradflow-presets.js';

// Select one upstream palette per effect. Linear, conic, and stripe are
// upstream shader types without a namesake preset, so they reuse a palette.
const GRADFLOW_EFFECTS = {
  linear:    ['Linear', '线性渐变', 'dream', 16],
  conic:     ['Conic', '旋转渐变', 'spectrum', 18],
  animated:  ['Flow', '流动渐变', 'electric', 14],
  wave:      ['Wave', '叠浪', 'inferno', 18],
  silk:      ['Silk', '流光丝绸', 'cosmic', 16],
  smoke:     ['Smoke', '流烟', 'mystic', 16],
  stripe:    ['Stripe', '流动条纹', 'cyber', 14],
  mesh:      ['Mesh', '网格渐变', 'dream', 18],
  aurora:    ['Aurora', '极光', 'borealis', 20],
  eclipse:   ['Eclipse', '日食', 'magma', 40],
  caustics:  ['Caustics', '水光焦散', 'lagoon', 20],
  nebula:    ['Nebula', '星云', 'andromeda', 22],
  rays:      ['Light Rays', '光束', 'cathedral', 20],
  topo:      ['Topography', '等高线', 'atlas', 20],
  glass:     ['Fluted Glass', '长虹玻璃', 'reeded', 20],
  fold:      ['Fold', '折光', 'maelstrom', 18],
  halftone:  ['Halftone', '半调网点', 'newsprint', 18],
  prism:     ['Prism', '棱镜', 'spectrum', 18],
  dunes:     ['Dunes', '沙丘', 'sahara', 22],
  horizon:   ['Horizon', '地平线', 'twilight', 20]
};

export const GRADFLOW_GENERATORS = GRADIENT_TYPES.map(type => {
  const [name, zh, presetName, period] = GRADFLOW_EFFECTS[type];
  const preset = GRADIENT_PRESETS[presetName];
  const colors = preset.colors.map(rgb => '#' + rgb.map(channel => channel.toString(16).padStart(2, '0')).join(''));
  const eclipse = type === 'eclipse';
  // Preserve the ID and color slot ordering used by saved Eclipse scenes.
  return {
    id: eclipse ? 'gradflow' : 'gradflow-' + type,
    name, zh, sub: 'GradFlow',
    backend: 'gradflow',
    type, period,
    exactLoop: true,
    fixedWindow: true,
    colors: [colors[2], ...colors, colors[0], colors[1]],
    params: [
      { name: 'scale', label: 'Scale', min: 0.4, max: 3, step: 0.01, value: preset.scale },
      { name: 'noise', label: 'Grain', min: 0, max: 0.5, step: 0.01, value: eclipse ? 0.06 : preset.noise }
    ]
  };
});
