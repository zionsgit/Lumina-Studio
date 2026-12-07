import { GRADIENT_SHADER, GRADIENT_TYPES } from './gradflow-presets.js';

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
  constructor({ container, type }) {
    /* Same marker SurfaceBackend uses: app.js dispatches on `target.backend`. */
    this.backend = this;
    this.kind = 'gradflow';
    this.container = container;
    this.type = type;
    this.canvas = null;
    this.params = {};
    /* set by the exporter while it pre-rolls the frames that follow the clip */
    this.freeRun = false;
  }

  mount() {
    if (this.gl) return this;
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
    return this;
  }

  setColors(list) {
    // Eclipse scenes store the shader's three colors in slots 2–4.
    this.colors = list.slice(1, 4).map(color => {
      const rgb = Number.parseInt(color.slice(1), 16);
      return [(rgb >> 16 & 255) / 255, (rgb >> 8 & 255) / 255, (rgb & 255) / 255];
    });
  }

  setParams(values) {
    this.params = { ...values };
  }

  setParam(key, value) {
    this.params[key] = value;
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
    if (!gl || !this.colors) return;
    const dur = this.loopSeconds;
    const phase = this.freeRun ? seconds / dur : (((seconds % dur) + dur) % dur) / dur;
    const { scale, noise } = this.params;

    gl.viewport(0, 0, this.w, this.h);
    gl.useProgram(this.prog.program);
    const u = this.prog.u;

    gl.uniform1f(u.u_loopPhase, phase);
    gl.uniform3fv(u.u_color1, this.colors[0]);
    gl.uniform3fv(u.u_color2, this.colors[1]);
    gl.uniform3fv(u.u_color3, this.colors[2]);
    gl.uniform1f(u.u_scale, scale);
    gl.uniform1i(u.u_type, TYPE_INDEX[this.type]);
    gl.uniform1i(u.u_prevType, TYPE_INDEX[this.type]);
    gl.uniform1f(u.u_mix, 1.0);
    gl.uniform1f(u.u_noise, noise);
    gl.uniform2f(u.u_resolution, this.w, this.h);
    gl.uniform3f(u.u_pointer, 0.5, 0.5, 0.0);

    gl.bindVertexArray(this.vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }

  destroy() {
    this.gl?.getExtension('WEBGL_lose_context')?.loseContext();
    if (this.canvas && this.canvas.parentNode) {
      this.canvas.parentNode.removeChild(this.canvas);
    }
    this.canvas = null;
    this.gl = null;
  }
}
