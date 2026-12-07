/* ------------------------------------------------------------------ *
 * Chinese labels for the surface parameters.
 *
 * The inspector renders `PARAM_I18N[p.label] || p.label`, so a missing entry
 * simply falls back to the English label. Keeping these in their own module
 * means adding a surface parameter never touches the color4bg tables.
 * ------------------------------------------------------------------ */

export const PARAM_I18N_EXTRA = {
  Grain: '颗粒',
  Amplitude: '起伏',
  Frequency: '波长',
  Warp: '扭转',
  'Camera pitch': '机位俯角',
  Distance: '距离',
  Yaw: '横摆',
  Rotation: '旋转',
  'Sheet width': '面宽',
  Depth: '景深',
  Layers: '层数',
  Brightness: '亮度',
  Sheen: '光泽',
  Softness: '柔和',
  Milkiness: '奶感',
  'Band width': '内容宽度',
  'Band height': '内容高度',
  'Band offset': '内容位置',
  /* ring / eclipse */
  Radius: '半径',
  Thickness: '粗细',
  Glow: '光晕',
  Tilt: '椭圆度',
  Pulse: '脉动',
  Spin: '流转',
  Backdrop: '背景亮度',
  'Inner glow': '内晕',
  Wobble: '形变',
  'Wobble drift': '形变漂移'
};

/* Generator name / subtitle for the sidebar list. */
export const SURFACE_GEN_I18N = {
  /* same 「宾语 + 动作」 subtitle voice as the rest of the catalogue */
  'surface-satin': { name: '缎面掠光', sub: '绸面明暗掠过' },
  'surface-ring':  { name: '光环流转', sub: '环上光色旋动' }
};

/* Inspector group titles. */
export const SURFACE_GROUP_I18N = {
  Shape: '形态',
  Camera: '机位',
  Look: '质感',
  Framing: '构图',
  Geometry: '几何',
  Light: '光',
  Backdrop: '背景'
};
