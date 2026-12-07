// Color slots are renderer inputs. Keep their indices stable for saved scenes.
const roles = {
  backdrop: ['背景', 'Background'],
  disc: ['背景与暗盘', 'Sky & disc'],
  glow: ['外晕', 'Corona'],
  rim: ['亮边', 'Rim'],
  highlight: ['高光', 'Highlight'],
  shadow: ['暗部', 'Shadow'],
  body: ['中间调', 'Midtone'],
  crest: ['波峰', 'Crest'],
  cool: ['冷光', 'Cool light'],
  warm: ['暖光', 'Warm light'],
  sky: ['天空', 'Sky'],
  beam: ['光束', 'Light rays'],
  accent: ['强调色', 'Accent'],
  ink: ['墨色', 'Ink'],
  paper: ['底纸', 'Paper'],
  dune: ['沙丘', 'Dunes']
};

const layouts = {
  'step-gradient': [],
  'blur-dot': [null, null, null, null],
  'blur-gradient': [null, null, null, null],
  'random-cubes': ['backdrop', null, null, null],
  'surface-satin': ['shadow', 'body', 'crest', 'highlight'],
  'surface-ring': ['backdrop', 'cool', 'highlight', 'warm'],
  gradflow: ['glow', 'disc', 'rim'],
  'gradflow-aurora': ['cool', 'sky', 'warm'],
  'gradflow-caustics': ['body', 'backdrop', 'highlight'],
  'gradflow-nebula': ['glow', 'backdrop', 'highlight'],
  'gradflow-rays': ['beam', 'backdrop', 'highlight'],
  'gradflow-topo': ['body', 'backdrop', 'rim'],
  'gradflow-glass': [null, null, null],
  'gradflow-fold': ['body', 'backdrop', 'rim'],
  'gradflow-halftone': ['ink', 'paper', 'accent'],
  'gradflow-dunes': ['dune', 'shadow', 'sky'],
  'gradflow-horizon': ['glow', 'sky', 'highlight']
};

export function paletteSlots(generator, lang) {
  const gradflow = generator.backend === 'gradflow';
  const layout = layouts[generator.id] ?? Array(gradflow ? 3 : 6).fill(null);
  return layout.map((role, order) => ({
    index: order + (gradflow ? 1 : 0),
    role,
    label: role ? roles[role][lang === 'en' ? 1 : 0] : null
  }));
}

export function fillPalette(colors) {
  const available = colors.filter(Boolean).slice(0, 6);
  if (!available.length) return [];
  return Array.from({ length: 6 }, (_, index) => available[index % available.length]);
}

export function projectPalette(preset, slots, generatorId) {
  const palette = fillPalette(preset.colors);
  // Built-in palettes and old saved entries retain their original slot order.
  if (!palette.length || !preset.slots?.length || preset.generator === generatorId) return palette;
  const source = preset.slots.filter(slot => Number.isInteger(slot.index) && preset.colors[slot.index]);
  if (!source.length) return palette;
  const unmatched = [];
  const assigned = new Set();
  for (const slot of slots) {
    const match = slot.role && source.find(candidate => candidate.role === slot.role);
    if (!match) {
      unmatched.push(slot);
      continue;
    }
    palette[slot.index] = preset.colors[match.index];
    assigned.add(match.index);
  }
  const available = source.filter(slot => !assigned.has(slot.index));
  const ramp = available.length ? available : source;
  for (const [order, slot] of unmatched.entries()) {
    const position = unmatched.length === 1 ? 0 : Math.round(order * (ramp.length - 1) / (unmatched.length - 1));
    palette[slot.index] = preset.colors[ramp[position].index];
  }
  return palette;
}
