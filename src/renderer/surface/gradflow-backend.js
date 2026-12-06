/* ------------------------------------------------------------------ *
 * GradFlow backend — 20 gradient types behind the same contract as
 * SurfaceBackend, so the editor cannot tell them apart.
 *
 * The shader is the upstream one (github.com/meerbahadin/gradflow, MIT),
 * untouched apart from the WebGL2 preamble. Two things are adapted:
 *
 *   - clocks: upstream integrates time/time2 on the CPU and can therefore
 *     never loop; here both are derived from a phase so frame N == frame 0.
 *   - palette: the four editor chips drive colour1/2/3 and the backdrop.
 * ------------------------------------------------------------------ */

import { GRADIENT_SHADER, GRADIENT_TYPES, GRADIENT_PRESETS } from './gradflow-presets.js';

/* type name -> shader branch index, matching the upstream enum order */
const TYPE_INDEX = Object.fromEntries(GRADIENT_TYPES.map((t, i) => [t, i]));

const VERT = `#version 300 es
precision highp float;
in vec2 position;
out vec2 vUv;
void main() {
  vUv = position * 0.5 + 0.5;
  gl_Position = vec4(position, 0.0, 1.0);
}
`;

export class GradFlowBackend {
  constructor(opts) {
    opts = opts || {};
    /* Same marker SurfaceBackend uses: app.js dispatches on `target.backend`. */
    this.backend = this;
    this.kind = 'gradflow';
    this.container = opts.container;
    this.renderer = null;
    this.canvas = null;
    this.params = {};
    this.colors = null;
    /* set by the exporter while it pre-rolls the frames that follow the clip */
    this.freeRun = false;
  }

  mount() {
    if (this.renderer) return this;
    const canvas = document.createElement('canvas');
    canvas.className = 'surface-canvas';
    this.container.appendChild(canvas);
    this.canvas = canvas;

    const gl = canvas.getContext('webgl2', {
      alpha: false, antialias: false, depth: false,
      powerPreference: 'high-performance', preserveDrawingBuffer: true
    });
    if (!gl) throw new Error('WebGL2 required');

    const compile = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        throw new Error('GradFlow shader: ' + gl.getShaderInfoLog(sh));
      }
      return sh;
    };

    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, GRADIENT_SHADER));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error('GradFlow link: ' + gl.getProgramInfoLog(prog));
    }

    const u = {};
    const n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const info = gl.getActiveUniform(prog, i);
      u[info.name] = gl.getUniformLocation(prog, info.name);
    }

    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const attr = gl.getAttribLocation(prog, 'position');
    gl.enableVertexAttribArray(attr);
    gl.vertexAttribPointer(attr, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    this.gl = gl;
    this.prog = { program: prog, u };
    this.vao = vao;
    this.w = 0;
    this.h = 0;
    this.loopSeconds = 8;
    this.presetName = 'magma';
    this.cfg = this._fromPreset('magma');
    return this;
  }

  _fromPreset(name) {
    const pr = GRADIENT_PRESETS[name];
    if (!pr) return null;
    return {
      colors: pr.colors.map((c) => c.slice()),
      speed: pr.speed,
      scale: pr.scale,
      noise: pr.noise,
      type: pr.type
    };
  }

  /**
   * @param {string[]} list six editor chips
   * @param {boolean} fromPreset true when the caller is only syncing the chips
   *        to a freshly chosen preset; then the preset palette must survive.
   */
  setColors(list, fromPreset) {
    if (!list || !list.length) return;
    this.colors = list.slice();
    if (!this.cfg || fromPreset) return;
    const hex = (h) => {
      const s = String(h).replace('#', '');
      const v = parseInt(s.length === 3 ? s.split('').map((c) => c + c).join('') : s, 16);
      return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
    };
    const c = list.map(hex);
    while (c.length < 4) c.push(c[c.length - 1]);
    this.cfg.colors = [c[1], c[2], c[3]];
  }

  setParams(values) {
    this.params = Object.assign({}, values);
    if (!this.cfg) this.cfg = this._fromPreset('magma');
    if (this.params.speed !== undefined) this.cfg.speed = this.params.speed;
    if (this.params.scale !== undefined) this.cfg.scale = this.params.scale;
    if (this.params.noise !== undefined) this.cfg.noise = this.params.noise;
  }

  setParam(key, value) {
    this.params[key] = value;
    this.setParams(this.params);
  }

  setSurface(width, height) {
    if (!this.gl) return;
    width = Math.max(2, Math.round(width));
    height = Math.max(2, Math.round(height));
    if (this.w === width && this.h === height) return;
    this.w = width;
    this.h = height;
    this.canvas.width = width;
    this.canvas.height = height;
    this.gl.viewport(0, 0, width, height);
  }

  fitToBox(box) {
    if (!this.gl || !box) return null;
    const rect = box.getBoundingClientRect();
    const availW = Math.max(2, rect.width);
    const availH = Math.max(2, rect.height);
    if (availW < 2 || availH < 2) return null;
    const aspect = availW / availH;
    let w = Math.min(availW * (window.devicePixelRatio || 1), 1600);
    let h = w / aspect;
    w = Math.round(w);
    h = Math.round(h);
    this.setSurface(w, h);
    return { width: w, height: h };
  }

  setDuration(seconds) {
    const s = Number(seconds);
    if (Number.isFinite(s) && s > 0) this.loopSeconds = s;
  }

  growTo(width, height) {
    this.setSurface(width, height);
  }

  captureCanvas() {
    return this.canvas;
  }

  renderFromFrame(frame, fps) {
    this.render(frame / (fps || 60));
  }

  render(seconds) {
    const gl = this.gl;
    if (!gl || !this.cfg) return;
    const dur = this.loopSeconds || 8;
    /* `freeRun` renders without wrapping, so the exporter can pre-roll the
       frames that come AFTER the clip. A crossfade needs that continuation;
       wrapping here would hand it the start of the clip again and the blend
       would have nothing to fade into. */
    const t = this.freeRun ? Math.max(0, seconds) : (((seconds % dur) + dur) % dur);
    const phase = t / dur;

    const c = this.cfg;

    /* ---- motion speed: one turn per cycle, always ----
     *
     * FRAMED AS A FORMULA:
     *     motion = turns / period
     *
     * turns must be a whole number >= 1, so it can never drop below 1 and can
     * never slow the animation down. The previous version mapped the slider
     * onto turn counts 1..4, which meant every value below 0.8 produced
     * exactly 1 turn — i.e. the slider did nothing across most of its range,
     * which is exactly what "速度调整没用" was reporting.
     *
     * Speed is therefore expressed through the PERIOD (see
     * gradflowPeriodForSpeed in app.js), and the turn count is pinned at 1
     * here. A longer cycle = slower motion, and the loop stays exact.
     */
    const turns = 1;
    const time = phase * Math.PI * 2;
    const time2 = time;

    gl.viewport(0, 0, this.w, this.h);
    gl.useProgram(this.prog.program);
    const u = this.prog.u;

    gl.uniform1f(u.u_time, time);
    /* exact clip phase, used by the types that were rewritten to loop */
    gl.uniform1f(u.u_loopPhase, phase);
    gl.uniform1f(u.u_time2, time2);
    gl.uniform3fv(u.u_color1, c.colors[0].map((v) => v / 255));
    gl.uniform3fv(u.u_color2, c.colors[1].map((v) => v / 255));
    gl.uniform3fv(u.u_color3, c.colors[2].map((v) => v / 255));
    gl.uniform1f(u.u_scale, c.scale);
    gl.uniform1i(u.u_type, TYPE_INDEX[c.type] ?? 2);
    gl.uniform1i(u.u_prevType, TYPE_INDEX[c.type] ?? 2);
    gl.uniform1f(u.u_mix, 1.0);
    gl.uniform1f(u.u_noise, c.noise);
    gl.uniform2f(u.u_resolution, this.w, this.h);
    gl.uniform3f(u.u_pointer, 0.5, 0.5, 0.0);

    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }

  destroy() {
    if (this.canvas && this.canvas.parentNode) {
      this.canvas.parentNode.removeChild(this.canvas);
    }
    this.canvas = null;
    this.gl = null;
    this.renderer = null;
  }
}

export { GRADIENT_TYPES, GRADIENT_PRESETS };
