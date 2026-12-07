(() => {
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __require = /* @__PURE__ */ ((x) => typeof require !== "undefined" ? require : typeof Proxy !== "undefined" ? new Proxy(x, {
    get: (a, b) => (typeof require !== "undefined" ? require : a)[b]
  }) : x)(function(x) {
    if (typeof require !== "undefined") return require.apply(this, arguments);
    throw Error('Dynamic require of "' + x + '" is not supported');
  });
  var __esm = (fn, res, err) => function __init() {
    if (err) throw err[0];
    try {
      return fn && (res = (0, fn[__getOwnPropNames(fn)[0]])(fn = 0)), res;
    } catch (e) {
      throw err = [e], e;
    }
  };
  var __commonJS = (cb, mod) => function __require2() {
    try {
      return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
    } catch (e) {
      throw mod = 0, e;
    }
  };

  // src/renderer/color-influence.js
  function offsetColor(color, delta) {
    const channels = color.slice(1).match(/../g);
    return "#" + channels.map((channel) => Math.max(0, Math.min(255, parseInt(channel, 16) + delta)).toString(16).padStart(2, "0")).join("");
  }
  var SAMPLE_INTERVAL, ANALYSIS_WIDTH, ColorInfluence;
  var init_color_influence = __esm({
    "src/renderer/color-influence.js"() {
      SAMPLE_INTERVAL = 125;
      ANALYSIS_WIDTH = 224;
      ColorInfluence = class {
        constructor(overlay, note, playbackNote, getState, createProbe) {
          this.overlay = overlay;
          this.note = note;
          this.playbackNote = playbackNote;
          this.playing = true;
          this.getState = getState;
          this.createProbe = createProbe;
          this.sample = document.createElement("canvas");
          this.mask = document.createElement("canvas");
          this.readback = this.sample.getContext("2d", { willReadFrequently: true });
          this.maskContext = this.mask.getContext("2d");
          this.overlayContext = overlay.getContext("2d");
          this.revision = 0;
        }
        show(slot) {
          if (this.slot === slot) return;
          this.slot = slot;
          this.syncPlaybackNote();
          this.invalidate();
          if (slot !== void 0) this.schedule(45);
        }
        setPlaying(playing) {
          if (this.playing === playing) return;
          this.playing = playing;
          this.syncPlaybackNote();
          if (playing) this.resetProbe();
          else this.schedule(0);
        }
        syncPlaybackNote() {
          this.playbackNote.hidden = !this.playing || this.slot === void 0;
        }
        resetProbe() {
          this.invalidate();
          this.probe?.dispose();
          this.probe = void 0;
          if (this.slot !== void 0) this.schedule(50);
        }
        invalidate() {
          this.revision++;
          clearTimeout(this.timer);
          this.timer = void 0;
          this.previousSample = void 0;
          this.overlay.hidden = true;
          this.note.hidden = true;
        }
        schedule(delay = SAMPLE_INTERVAL) {
          if (this.playing || this.timer !== void 0 || this.slot === void 0) return;
          this.timer = setTimeout(() => {
            this.timer = void 0;
            if (!this.running) this.refresh();
          }, delay);
        }
        pixels(source) {
          this.readback.drawImage(source, 0, 0, this.sample.width, this.sample.height);
          return this.readback.getImageData(0, 0, this.sample.width, this.sample.height).data;
        }
        async refresh() {
          if (this.playing) return;
          const preview = this.getState();
          if (!preview) {
            this.overlay.hidden = true;
            this.note.hidden = true;
            this.previousSample = void 0;
            this.schedule();
            return;
          }
          const revision = this.revision;
          const key = [
            this.slot,
            preview.frame,
            preview.seed,
            preview.duration,
            preview.stretch,
            ...preview.colors,
            ...Object.values(preview.params),
            this.overlay.parentElement.clientWidth,
            this.overlay.parentElement.clientHeight
          ].join("|");
          if (key === this.previousSample) {
            this.schedule();
            return;
          }
          this.running = true;
          try {
            if (!this.probe) this.probe = this.createProbe(preview);
            const { colors } = preview;
            const original = colors[this.slot];
            const lowColors = colors.slice();
            const highColors = colors.slice();
            lowColors[this.slot] = offsetColor(original, -42);
            highColors[this.slot] = offsetColor(original, 42);
            const lowFrame = await this.probe.render(preview, lowColors);
            if (revision !== this.revision || !lowFrame) return;
            this.sample.width = ANALYSIS_WIDTH;
            this.sample.height = Math.max(1, Math.min(512, Math.round(ANALYSIS_WIDTH * lowFrame.height / lowFrame.width)));
            const low = this.pixels(lowFrame);
            const highFrame = await this.probe.render(preview, highColors);
            if (revision !== this.revision || !highFrame) return;
            const high = this.pixels(highFrame);
            this.paint(low, high);
            this.previousSample = key;
          } catch (error) {
            if (revision === this.revision) {
              this.overlay.hidden = true;
              this.probe?.dispose();
              this.probe = void 0;
              this.previousSample = key;
              console.warn("Color influence preview:", error);
            }
          } finally {
            this.running = false;
            this.schedule();
          }
        }
        paint(low, high) {
          this.mask.width = this.sample.width;
          this.mask.height = this.sample.height;
          const mask = this.maskContext.createImageData(this.mask.width, this.mask.height);
          let strongest = 0;
          for (let i = 0; i < low.length; i += 4) {
            const delta = Math.round((Math.abs(low[i] - high[i]) + Math.abs(low[i + 1] - high[i + 1]) + Math.abs(low[i + 2] - high[i + 2])) / 3);
            mask.data[i + 3] = delta;
            strongest = Math.max(strongest, delta);
          }
          this.note.hidden = strongest >= 2;
          if (strongest < 2) {
            this.overlay.hidden = true;
            return;
          }
          const threshold = Math.max(2, strongest * 0.08);
          const full = Math.max(threshold + 3, strongest * 0.55);
          for (let i = 3; i < mask.data.length; i += 4) {
            const weight = Math.max(0, Math.min(1, (mask.data[i] - threshold) / (full - threshold)));
            mask.data[i] = Math.round(255 * weight * weight * (3 - 2 * weight));
          }
          this.maskContext.putImageData(mask, 0, 0);
          this.overlay.hidden = false;
          const width = this.overlay.clientWidth;
          const height = this.overlay.clientHeight;
          const ratio = window.devicePixelRatio || 1;
          this.overlay.width = Math.max(1, Math.round(width * ratio));
          this.overlay.height = Math.max(1, Math.round(height * ratio));
          const ctx = this.overlayContext;
          ctx.scale(ratio, ratio);
          ctx.beginPath();
          for (let x = 0; x <= width + height; x += 15) {
            ctx.moveTo(x, 0);
            ctx.lineTo(x - height, height);
          }
          ctx.strokeStyle = "rgba(255, 255, 252, .82)";
          ctx.lineWidth = 3.4;
          ctx.stroke();
          ctx.strokeStyle = "rgba(10, 10, 10, .94)";
          ctx.lineWidth = 1.65;
          ctx.stroke();
          ctx.globalCompositeOperation = "destination-in";
          ctx.imageSmoothingQuality = "high";
          ctx.drawImage(this.mask, 0, 0, width, height);
        }
      };
    }
  });

  // src/renderer/palette-slots.js
  function paletteSlots(generator, lang) {
    const gradflow = generator.backend === "gradflow";
    const layout = layouts[generator.id] ?? Array(gradflow ? 3 : 6).fill(null);
    return layout.map((role, order) => ({
      index: order + (gradflow ? 1 : 0),
      role,
      label: role ? roles[role][lang === "en" ? 1 : 0] : null
    }));
  }
  function fillPalette(colors) {
    const available = colors.filter(Boolean).slice(0, 6);
    if (!available.length) return [];
    return Array.from({ length: 6 }, (_, index) => available[index % available.length]);
  }
  function projectPalette(preset, slots, generatorId) {
    const palette = fillPalette(preset.colors);
    if (!palette.length || !preset.slots?.length || preset.generator === generatorId) return palette;
    const source = preset.slots.filter((slot) => Number.isInteger(slot.index) && preset.colors[slot.index]);
    if (!source.length) return palette;
    const unmatched = [];
    const assigned = /* @__PURE__ */ new Set();
    for (const slot of slots) {
      const match = slot.role && source.find((candidate) => candidate.role === slot.role);
      if (!match) {
        unmatched.push(slot);
        continue;
      }
      palette[slot.index] = preset.colors[match.index];
      assigned.add(match.index);
    }
    const available = source.filter((slot) => !assigned.has(slot.index));
    const ramp = available.length ? available : source;
    for (const [order, slot] of unmatched.entries()) {
      const position = unmatched.length === 1 ? 0 : Math.round(order * (ramp.length - 1) / (unmatched.length - 1));
      palette[slot.index] = preset.colors[ramp[position].index];
    }
    return palette;
  }
  var roles, layouts;
  var init_palette_slots = __esm({
    "src/renderer/palette-slots.js"() {
      roles = {
        backdrop: ["\u80CC\u666F", "Background"],
        disc: ["\u80CC\u666F\u4E0E\u6697\u76D8", "Sky & disc"],
        glow: ["\u5916\u6655", "Corona"],
        rim: ["\u4EAE\u8FB9", "Rim"],
        highlight: ["\u9AD8\u5149", "Highlight"],
        shadow: ["\u6697\u90E8", "Shadow"],
        body: ["\u4E2D\u95F4\u8C03", "Midtone"],
        crest: ["\u6CE2\u5CF0", "Crest"],
        cool: ["\u51B7\u5149", "Cool light"],
        warm: ["\u6696\u5149", "Warm light"],
        sky: ["\u5929\u7A7A", "Sky"],
        beam: ["\u5149\u675F", "Light rays"],
        accent: ["\u5F3A\u8C03\u8272", "Accent"],
        ink: ["\u58A8\u8272", "Ink"],
        paper: ["\u5E95\u7EB8", "Paper"],
        dune: ["\u6C99\u4E18", "Dunes"]
      };
      layouts = {
        "step-gradient": [],
        "blur-dot": [null, null, null, null],
        "blur-gradient": [null, null, null, null],
        "random-cubes": ["backdrop", null, null, null],
        "surface-satin": ["shadow", "body", "crest", "highlight"],
        "surface-ring": ["backdrop", "cool", "highlight", "warm"],
        gradflow: ["glow", "disc", "rim"],
        "gradflow-aurora": ["cool", "sky", "warm"],
        "gradflow-caustics": ["body", "backdrop", "highlight"],
        "gradflow-nebula": ["glow", "backdrop", "highlight"],
        "gradflow-rays": ["beam", "backdrop", "highlight"],
        "gradflow-topo": ["body", "backdrop", "rim"],
        "gradflow-glass": [null, null, null],
        "gradflow-fold": ["body", "backdrop", "rim"],
        "gradflow-halftone": ["ink", "paper", "accent"],
        "gradflow-dunes": ["dune", "shadow", "sky"],
        "gradflow-horizon": ["glow", "sky", "highlight"]
      };
    }
  });

  // src/renderer/generator-categories.js
  var GENERATOR_CATEGORIES;
  var init_generator_categories = __esm({
    "src/renderer/generator-categories.js"() {
      GENERATOR_CATEGORIES = [
        {
          id: "soft",
          zh: "\u67D4\u548C\u6E10\u53D8",
          en: "Gradients",
          effects: ["ambient-light", "big-blob", "blur-dot", "blur-gradient", "gradflow-linear", "gradflow-mesh"]
        },
        {
          id: "fluid",
          zh: "\u6D41\u4F53\u4E0E\u7EC7\u7269",
          en: "Fluid & fabric",
          effects: [
            "aesthetic-fluid",
            "chaos-waves",
            "curve-gradient",
            "wavy-waves",
            "surface-satin",
            "gradflow-animated",
            "gradflow-wave",
            "gradflow-silk",
            "gradflow-smoke"
          ]
        },
        {
          id: "light",
          zh: "\u5149\u4E0E\u7A7A\u95F4",
          en: "Light & space",
          effects: ["gradflow", "surface-ring", "gradflow-aurora", "gradflow-nebula", "gradflow-rays"]
        },
        {
          id: "optics",
          zh: "\u5149\u5B66\u6750\u8D28",
          en: "Optics",
          effects: ["gradflow-caustics", "gradflow-glass", "gradflow-fold", "gradflow-prism"]
        },
        {
          id: "geometric",
          zh: "\u51E0\u4F55\u7EB9\u6837",
          en: "Geometry",
          effects: [
            "abstract-shape",
            "grid-array",
            "random-cubes",
            "triangles-mosaic",
            "gradflow-conic",
            "gradflow-stripe",
            "gradflow-halftone"
          ]
        },
        {
          id: "terrain",
          zh: "\u5730\u5F62\u4E0E\u5C42\u6B21",
          en: "Terrain & layers",
          effects: ["step-gradient", "swirling-curves", "gradflow-topo", "gradflow-dunes", "gradflow-horizon"]
        }
      ];
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/math/functions/Vec3Func.js
  function length(a) {
    let x = a[0];
    let y = a[1];
    let z = a[2];
    return Math.sqrt(x * x + y * y + z * z);
  }
  function copy(out, a) {
    out[0] = a[0];
    out[1] = a[1];
    out[2] = a[2];
    return out;
  }
  function set(out, x, y, z) {
    out[0] = x;
    out[1] = y;
    out[2] = z;
    return out;
  }
  function add(out, a, b) {
    out[0] = a[0] + b[0];
    out[1] = a[1] + b[1];
    out[2] = a[2] + b[2];
    return out;
  }
  function subtract(out, a, b) {
    out[0] = a[0] - b[0];
    out[1] = a[1] - b[1];
    out[2] = a[2] - b[2];
    return out;
  }
  function multiply(out, a, b) {
    out[0] = a[0] * b[0];
    out[1] = a[1] * b[1];
    out[2] = a[2] * b[2];
    return out;
  }
  function divide(out, a, b) {
    out[0] = a[0] / b[0];
    out[1] = a[1] / b[1];
    out[2] = a[2] / b[2];
    return out;
  }
  function scale(out, a, b) {
    out[0] = a[0] * b;
    out[1] = a[1] * b;
    out[2] = a[2] * b;
    return out;
  }
  function distance(a, b) {
    let x = b[0] - a[0];
    let y = b[1] - a[1];
    let z = b[2] - a[2];
    return Math.sqrt(x * x + y * y + z * z);
  }
  function squaredDistance(a, b) {
    let x = b[0] - a[0];
    let y = b[1] - a[1];
    let z = b[2] - a[2];
    return x * x + y * y + z * z;
  }
  function squaredLength(a) {
    let x = a[0];
    let y = a[1];
    let z = a[2];
    return x * x + y * y + z * z;
  }
  function negate(out, a) {
    out[0] = -a[0];
    out[1] = -a[1];
    out[2] = -a[2];
    return out;
  }
  function inverse(out, a) {
    out[0] = 1 / a[0];
    out[1] = 1 / a[1];
    out[2] = 1 / a[2];
    return out;
  }
  function normalize(out, a) {
    let x = a[0];
    let y = a[1];
    let z = a[2];
    let len = x * x + y * y + z * z;
    if (len > 0) {
      len = 1 / Math.sqrt(len);
    }
    out[0] = a[0] * len;
    out[1] = a[1] * len;
    out[2] = a[2] * len;
    return out;
  }
  function dot(a, b) {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  }
  function cross(out, a, b) {
    let ax = a[0], ay = a[1], az = a[2];
    let bx = b[0], by = b[1], bz = b[2];
    out[0] = ay * bz - az * by;
    out[1] = az * bx - ax * bz;
    out[2] = ax * by - ay * bx;
    return out;
  }
  function lerp(out, a, b, t) {
    let ax = a[0];
    let ay = a[1];
    let az = a[2];
    out[0] = ax + t * (b[0] - ax);
    out[1] = ay + t * (b[1] - ay);
    out[2] = az + t * (b[2] - az);
    return out;
  }
  function transformMat4(out, a, m) {
    let x = a[0], y = a[1], z = a[2];
    let w = m[3] * x + m[7] * y + m[11] * z + m[15];
    w = w || 1;
    out[0] = (m[0] * x + m[4] * y + m[8] * z + m[12]) / w;
    out[1] = (m[1] * x + m[5] * y + m[9] * z + m[13]) / w;
    out[2] = (m[2] * x + m[6] * y + m[10] * z + m[14]) / w;
    return out;
  }
  function scaleRotateMat4(out, a, m) {
    let x = a[0], y = a[1], z = a[2];
    let w = m[3] * x + m[7] * y + m[11] * z + m[15];
    w = w || 1;
    out[0] = (m[0] * x + m[4] * y + m[8] * z) / w;
    out[1] = (m[1] * x + m[5] * y + m[9] * z) / w;
    out[2] = (m[2] * x + m[6] * y + m[10] * z) / w;
    return out;
  }
  function transformMat3(out, a, m) {
    let x = a[0], y = a[1], z = a[2];
    out[0] = x * m[0] + y * m[3] + z * m[6];
    out[1] = x * m[1] + y * m[4] + z * m[7];
    out[2] = x * m[2] + y * m[5] + z * m[8];
    return out;
  }
  function transformQuat(out, a, q) {
    let x = a[0], y = a[1], z = a[2];
    let qx = q[0], qy = q[1], qz = q[2], qw = q[3];
    let uvx = qy * z - qz * y;
    let uvy = qz * x - qx * z;
    let uvz = qx * y - qy * x;
    let uuvx = qy * uvz - qz * uvy;
    let uuvy = qz * uvx - qx * uvz;
    let uuvz = qx * uvy - qy * uvx;
    let w2 = qw * 2;
    uvx *= w2;
    uvy *= w2;
    uvz *= w2;
    uuvx *= 2;
    uuvy *= 2;
    uuvz *= 2;
    out[0] = x + uvx + uuvx;
    out[1] = y + uvy + uuvy;
    out[2] = z + uvz + uuvz;
    return out;
  }
  function exactEquals(a, b) {
    return a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
  }
  var angle;
  var init_Vec3Func = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/math/functions/Vec3Func.js"() {
      angle = /* @__PURE__ */ (function() {
        const tempA = [0, 0, 0];
        const tempB = [0, 0, 0];
        return function(a, b) {
          copy(tempA, a);
          copy(tempB, b);
          normalize(tempA, tempA);
          normalize(tempB, tempB);
          let cosine = dot(tempA, tempB);
          if (cosine > 1) {
            return 0;
          } else if (cosine < -1) {
            return Math.PI;
          } else {
            return Math.acos(cosine);
          }
        };
      })();
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/math/Vec3.js
  var Vec3;
  var init_Vec3 = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/math/Vec3.js"() {
      init_Vec3Func();
      Vec3 = class _Vec3 extends Array {
        constructor(x = 0, y = x, z = x) {
          super(x, y, z);
          return this;
        }
        get x() {
          return this[0];
        }
        get y() {
          return this[1];
        }
        get z() {
          return this[2];
        }
        set x(v) {
          this[0] = v;
        }
        set y(v) {
          this[1] = v;
        }
        set z(v) {
          this[2] = v;
        }
        set(x, y = x, z = x) {
          if (x.length) return this.copy(x);
          set(this, x, y, z);
          return this;
        }
        copy(v) {
          copy(this, v);
          return this;
        }
        add(va, vb) {
          if (vb) add(this, va, vb);
          else add(this, this, va);
          return this;
        }
        sub(va, vb) {
          if (vb) subtract(this, va, vb);
          else subtract(this, this, va);
          return this;
        }
        multiply(v) {
          if (v.length) multiply(this, this, v);
          else scale(this, this, v);
          return this;
        }
        divide(v) {
          if (v.length) divide(this, this, v);
          else scale(this, this, 1 / v);
          return this;
        }
        inverse(v = this) {
          inverse(this, v);
          return this;
        }
        // Can't use 'length' as Array.prototype uses it
        len() {
          return length(this);
        }
        distance(v) {
          if (v) return distance(this, v);
          else return length(this);
        }
        squaredLen() {
          return squaredLength(this);
        }
        squaredDistance(v) {
          if (v) return squaredDistance(this, v);
          else return squaredLength(this);
        }
        negate(v = this) {
          negate(this, v);
          return this;
        }
        cross(va, vb) {
          if (vb) cross(this, va, vb);
          else cross(this, this, va);
          return this;
        }
        scale(v) {
          scale(this, this, v);
          return this;
        }
        normalize() {
          normalize(this, this);
          return this;
        }
        dot(v) {
          return dot(this, v);
        }
        equals(v) {
          return exactEquals(this, v);
        }
        applyMatrix3(mat3) {
          transformMat3(this, this, mat3);
          return this;
        }
        applyMatrix4(mat4) {
          transformMat4(this, this, mat4);
          return this;
        }
        scaleRotateMatrix4(mat4) {
          scaleRotateMat4(this, this, mat4);
          return this;
        }
        applyQuaternion(q) {
          transformQuat(this, this, q);
          return this;
        }
        angle(v) {
          return angle(this, v);
        }
        lerp(v, t) {
          lerp(this, this, v, t);
          return this;
        }
        clone() {
          return new _Vec3(this[0], this[1], this[2]);
        }
        fromArray(a, o = 0) {
          this[0] = a[o];
          this[1] = a[o + 1];
          this[2] = a[o + 2];
          return this;
        }
        toArray(a = [], o = 0) {
          a[o] = this[0];
          a[o + 1] = this[1];
          a[o + 2] = this[2];
          return a;
        }
        transformDirection(mat4) {
          const x = this[0];
          const y = this[1];
          const z = this[2];
          this[0] = mat4[0] * x + mat4[4] * y + mat4[8] * z;
          this[1] = mat4[1] * x + mat4[5] * y + mat4[9] * z;
          this[2] = mat4[2] * x + mat4[6] * y + mat4[10] * z;
          return this.normalize();
        }
      };
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/core/Geometry.js
  var tempVec3, ID, ATTR_ID, isBoundsWarned, Geometry;
  var init_Geometry = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/core/Geometry.js"() {
      init_Vec3();
      tempVec3 = /* @__PURE__ */ new Vec3();
      ID = 1;
      ATTR_ID = 1;
      isBoundsWarned = false;
      Geometry = class {
        constructor(gl, attributes = {}) {
          if (!gl.canvas) console.error("gl not passed as first argument to Geometry");
          this.gl = gl;
          this.attributes = attributes;
          this.id = ID++;
          this.VAOs = {};
          this.drawRange = { start: 0, count: 0 };
          this.instancedCount = 0;
          this.gl.renderer.bindVertexArray(null);
          this.gl.renderer.currentGeometry = null;
          this.glState = this.gl.renderer.state;
          for (let key in attributes) {
            this.addAttribute(key, attributes[key]);
          }
        }
        addAttribute(key, attr) {
          this.attributes[key] = attr;
          const self2 = this;
          attr.id = ATTR_ID++;
          attr.size = attr.size || 1;
          attr.type = attr.type || (attr.data.constructor === Float32Array ? this.gl.FLOAT : attr.data.constructor === Uint16Array ? this.gl.UNSIGNED_SHORT : this.gl.UNSIGNED_INT);
          attr.target = key === "index" ? this.gl.ELEMENT_ARRAY_BUFFER : this.gl.ARRAY_BUFFER;
          attr.normalized = attr.normalized || false;
          attr.stride = attr.stride || 0;
          attr.offset = attr.offset || 0;
          attr.count = attr.count || (attr.stride ? attr.data.byteLength / attr.stride : attr.data.length / attr.size);
          attr.divisor = attr.instanced || 0;
          attr.needsUpdate = false;
          attr.usage = attr.usage || this.gl.STATIC_DRAW;
          attr.getX = function(index) {
            let x = this.data[index * this.size];
            return x;
          };
          attr.getY = function(index) {
            let y = this.data[index * this.size + 1];
            return y;
          };
          attr.getZ = function(index) {
            let z = this.data[index * this.size + 2];
            return z;
          };
          attr.setXYZ = function(index, x, y, z) {
            index *= this.size;
            this.data[index + 0] = x;
            this.data[index + 1] = y;
            this.data[index + 2] = z;
            self2.updateAttribute(attr);
          };
          if (!attr.buffer) {
            this.updateAttribute(attr);
          }
          if (attr.divisor) {
            this.isInstanced = true;
            if (this.instancedCount && this.instancedCount !== attr.count * attr.divisor) {
              console.warn("geometry has multiple instanced buffers of different length");
              return this.instancedCount = Math.min(this.instancedCount, attr.count * attr.divisor);
            }
            this.instancedCount = attr.count * attr.divisor;
          } else if (key === "index") {
            this.drawRange.count = attr.count;
          } else if (!this.attributes.index) {
            this.drawRange.count = Math.max(this.drawRange.count, attr.count);
          }
        }
        updateAttribute(attr) {
          const isNewBuffer = !attr.buffer;
          if (isNewBuffer) attr.buffer = this.gl.createBuffer();
          if (this.glState.boundBuffer !== attr.buffer) {
            this.gl.bindBuffer(attr.target, attr.buffer);
            this.glState.boundBuffer = attr.buffer;
          }
          if (isNewBuffer) {
            this.gl.bufferData(attr.target, attr.data, attr.usage);
          } else {
            this.gl.bufferSubData(attr.target, 0, attr.data);
          }
          attr.needsUpdate = false;
        }
        setIndex(value) {
          this.addAttribute("index", value);
        }
        setDrawRange(start, count) {
          this.drawRange.start = start;
          this.drawRange.count = count;
        }
        setInstancedCount(value) {
          this.instancedCount = value;
        }
        createVAO(program) {
          this.VAOs[program.attributeOrder] = this.gl.renderer.createVertexArray();
          this.gl.renderer.bindVertexArray(this.VAOs[program.attributeOrder]);
          this.bindAttributes(program);
        }
        bindAttributes(program) {
          program.attributeLocations.forEach((location2, { name, type: type2 }) => {
            if (!this.attributes[name]) {
              console.warn(`active attribute ${name} not being supplied`);
              return;
            }
            const attr = this.attributes[name];
            this.gl.bindBuffer(attr.target, attr.buffer);
            this.glState.boundBuffer = attr.buffer;
            let numLoc = 1;
            if (type2 === 35674) numLoc = 2;
            if (type2 === 35675) numLoc = 3;
            if (type2 === 35676) numLoc = 4;
            const size = attr.size / numLoc;
            const stride = numLoc === 1 ? 0 : numLoc * numLoc * 4;
            const offset = numLoc === 1 ? 0 : numLoc * 4;
            for (let i = 0; i < numLoc; i++) {
              this.gl.vertexAttribPointer(location2 + i, size, attr.type, attr.normalized, attr.stride + stride, attr.offset + i * offset);
              this.gl.enableVertexAttribArray(location2 + i);
              this.gl.renderer.vertexAttribDivisor(location2 + i, attr.divisor);
            }
          });
          if (this.attributes.index) this.gl.bindBuffer(this.gl.ELEMENT_ARRAY_BUFFER, this.attributes.index.buffer);
        }
        draw({ program, mode = this.gl.TRIANGLES }) {
          if (this.gl.renderer.currentGeometry !== `${this.id}_${program.attributeOrder}`) {
            if (!this.VAOs[program.attributeOrder]) this.createVAO(program);
            this.gl.renderer.bindVertexArray(this.VAOs[program.attributeOrder]);
            this.gl.renderer.currentGeometry = `${this.id}_${program.attributeOrder}`;
          }
          program.attributeLocations.forEach((location2, { name }) => {
            const attr = this.attributes[name];
            if (attr.needsUpdate) this.updateAttribute(attr);
          });
          let indexBytesPerElement = 2;
          if (this.attributes.index?.type === this.gl.UNSIGNED_INT) indexBytesPerElement = 4;
          if (this.isInstanced) {
            if (this.attributes.index) {
              this.gl.renderer.drawElementsInstanced(
                mode,
                this.drawRange.count,
                this.attributes.index.type,
                this.attributes.index.offset + this.drawRange.start * indexBytesPerElement,
                this.instancedCount
              );
            } else {
              this.gl.renderer.drawArraysInstanced(mode, this.drawRange.start, this.drawRange.count, this.instancedCount);
            }
          } else {
            if (this.attributes.index) {
              this.gl.drawElements(
                mode,
                this.drawRange.count,
                this.attributes.index.type,
                this.attributes.index.offset + this.drawRange.start * indexBytesPerElement
              );
            } else {
              this.gl.drawArrays(mode, this.drawRange.start, this.drawRange.count);
            }
          }
        }
        getPosition() {
          const attr = this.attributes.position;
          if (attr.data) return attr;
          if (isBoundsWarned) return;
          console.warn("No position buffer data found to compute bounds");
          return isBoundsWarned = true;
        }
        computeBoundingBox(attr) {
          if (!attr) attr = this.getPosition();
          const array = attr.data;
          const stride = attr.size;
          if (!this.bounds) {
            this.bounds = {
              min: new Vec3(),
              max: new Vec3(),
              center: new Vec3(),
              scale: new Vec3(),
              radius: Infinity
            };
          }
          const min = this.bounds.min;
          const max = this.bounds.max;
          const center = this.bounds.center;
          const scale6 = this.bounds.scale;
          min.set(Infinity);
          max.set(-Infinity);
          for (let i = 0, l = array.length; i < l; i += stride) {
            const x = array[i];
            const y = array[i + 1];
            const z = array[i + 2];
            min.x = Math.min(x, min.x);
            min.y = Math.min(y, min.y);
            min.z = Math.min(z, min.z);
            max.x = Math.max(x, max.x);
            max.y = Math.max(y, max.y);
            max.z = Math.max(z, max.z);
          }
          scale6.sub(max, min);
          center.add(min, max).divide(2);
        }
        computeBoundingSphere(attr) {
          if (!attr) attr = this.getPosition();
          const array = attr.data;
          const stride = attr.size;
          if (!this.bounds) this.computeBoundingBox(attr);
          let maxRadiusSq = 0;
          for (let i = 0, l = array.length; i < l; i += stride) {
            tempVec3.fromArray(array, i);
            maxRadiusSq = Math.max(maxRadiusSq, this.bounds.center.squaredDistance(tempVec3));
          }
          this.bounds.radius = Math.sqrt(maxRadiusSq);
        }
        remove() {
          for (let key in this.VAOs) {
            this.gl.renderer.deleteVertexArray(this.VAOs[key]);
            delete this.VAOs[key];
          }
          for (let key in this.attributes) {
            this.gl.deleteBuffer(this.attributes[key].buffer);
            delete this.attributes[key];
          }
        }
      };
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/core/Program.js
  function setUniform(gl, type2, location2, value) {
    value = value.length ? flatten(value) : value;
    const setValue = gl.renderer.state.uniformLocations.get(location2);
    if (value.length) {
      if (setValue === void 0 || setValue.length !== value.length) {
        gl.renderer.state.uniformLocations.set(location2, value.slice(0));
      } else {
        if (arraysEqual(setValue, value)) return;
        setValue.set ? setValue.set(value) : setArray(setValue, value);
        gl.renderer.state.uniformLocations.set(location2, setValue);
      }
    } else {
      if (setValue === value) return;
      gl.renderer.state.uniformLocations.set(location2, value);
    }
    switch (type2) {
      case 5126:
        return value.length ? gl.uniform1fv(location2, value) : gl.uniform1f(location2, value);
      // FLOAT
      case 35664:
        return gl.uniform2fv(location2, value);
      // FLOAT_VEC2
      case 35665:
        return gl.uniform3fv(location2, value);
      // FLOAT_VEC3
      case 35666:
        return gl.uniform4fv(location2, value);
      // FLOAT_VEC4
      case 35670:
      // BOOL
      case 5124:
      // INT
      case 35678:
      // SAMPLER_2D
      case 35680:
        return value.length ? gl.uniform1iv(location2, value) : gl.uniform1i(location2, value);
      // SAMPLER_CUBE
      case 35671:
      // BOOL_VEC2
      case 35667:
        return gl.uniform2iv(location2, value);
      // INT_VEC2
      case 35672:
      // BOOL_VEC3
      case 35668:
        return gl.uniform3iv(location2, value);
      // INT_VEC3
      case 35673:
      // BOOL_VEC4
      case 35669:
        return gl.uniform4iv(location2, value);
      // INT_VEC4
      case 35674:
        return gl.uniformMatrix2fv(location2, false, value);
      // FLOAT_MAT2
      case 35675:
        return gl.uniformMatrix3fv(location2, false, value);
      // FLOAT_MAT3
      case 35676:
        return gl.uniformMatrix4fv(location2, false, value);
    }
  }
  function addLineNumbers(string) {
    let lines = string.split("\n");
    for (let i = 0; i < lines.length; i++) {
      lines[i] = i + 1 + ": " + lines[i];
    }
    return lines.join("\n");
  }
  function flatten(a) {
    const arrayLen = a.length;
    const valueLen = a[0].length;
    if (valueLen === void 0) return a;
    const length4 = arrayLen * valueLen;
    let value = arrayCacheF32[length4];
    if (!value) arrayCacheF32[length4] = value = new Float32Array(length4);
    for (let i = 0; i < arrayLen; i++) value.set(a[i], i * valueLen);
    return value;
  }
  function arraysEqual(a, b) {
    if (a.length !== b.length) return false;
    for (let i = 0, l = a.length; i < l; i++) {
      if (a[i] !== b[i]) return false;
    }
    return true;
  }
  function setArray(a, b) {
    for (let i = 0, l = a.length; i < l; i++) {
      a[i] = b[i];
    }
  }
  function warn(message) {
    if (warnCount > 100) return;
    console.warn(message);
    warnCount++;
    if (warnCount > 100) console.warn("More than 100 program warnings - stopping logs.");
  }
  var ID2, arrayCacheF32, Program, warnCount;
  var init_Program = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/core/Program.js"() {
      ID2 = 1;
      arrayCacheF32 = {};
      Program = class {
        constructor(gl, {
          vertex,
          fragment,
          uniforms = {},
          transparent = false,
          cullFace = gl.BACK,
          frontFace = gl.CCW,
          depthTest = true,
          depthWrite = true,
          depthFunc = gl.LEQUAL
        } = {}) {
          if (!gl.canvas) console.error("gl not passed as first argument to Program");
          this.gl = gl;
          this.uniforms = uniforms;
          this.id = ID2++;
          if (!vertex) console.warn("vertex shader not supplied");
          if (!fragment) console.warn("fragment shader not supplied");
          this.transparent = transparent;
          this.cullFace = cullFace;
          this.frontFace = frontFace;
          this.depthTest = depthTest;
          this.depthWrite = depthWrite;
          this.depthFunc = depthFunc;
          this.blendFunc = {};
          this.blendEquation = {};
          if (this.transparent && !this.blendFunc.src) {
            if (this.gl.renderer.premultipliedAlpha) this.setBlendFunc(this.gl.ONE, this.gl.ONE_MINUS_SRC_ALPHA);
            else this.setBlendFunc(this.gl.SRC_ALPHA, this.gl.ONE_MINUS_SRC_ALPHA);
          }
          this.vertexShader = gl.createShader(gl.VERTEX_SHADER);
          this.fragmentShader = gl.createShader(gl.FRAGMENT_SHADER);
          this.program = gl.createProgram();
          gl.attachShader(this.program, this.vertexShader);
          gl.attachShader(this.program, this.fragmentShader);
          this.setShaders({ vertex, fragment });
        }
        setShaders({ vertex, fragment }) {
          if (vertex) {
            this.gl.shaderSource(this.vertexShader, vertex);
            this.gl.compileShader(this.vertexShader);
            if (this.gl.getShaderInfoLog(this.vertexShader) !== "") {
              console.warn(`${this.gl.getShaderInfoLog(this.vertexShader)}
Vertex Shader
${addLineNumbers(vertex)}`);
            }
          }
          if (fragment) {
            this.gl.shaderSource(this.fragmentShader, fragment);
            this.gl.compileShader(this.fragmentShader);
            if (this.gl.getShaderInfoLog(this.fragmentShader) !== "") {
              console.warn(`${this.gl.getShaderInfoLog(this.fragmentShader)}
Fragment Shader
${addLineNumbers(fragment)}`);
            }
          }
          this.gl.linkProgram(this.program);
          if (!this.gl.getProgramParameter(this.program, this.gl.LINK_STATUS)) {
            return console.warn(this.gl.getProgramInfoLog(this.program));
          }
          this.uniformLocations = /* @__PURE__ */ new Map();
          let numUniforms = this.gl.getProgramParameter(this.program, this.gl.ACTIVE_UNIFORMS);
          for (let uIndex = 0; uIndex < numUniforms; uIndex++) {
            let uniform = this.gl.getActiveUniform(this.program, uIndex);
            this.uniformLocations.set(uniform, this.gl.getUniformLocation(this.program, uniform.name));
            const split = uniform.name.match(/(\w+)/g);
            uniform.uniformName = split[0];
            uniform.nameComponents = split.slice(1);
          }
          this.attributeLocations = /* @__PURE__ */ new Map();
          const locations = [];
          const numAttribs = this.gl.getProgramParameter(this.program, this.gl.ACTIVE_ATTRIBUTES);
          for (let aIndex = 0; aIndex < numAttribs; aIndex++) {
            const attribute = this.gl.getActiveAttrib(this.program, aIndex);
            const location2 = this.gl.getAttribLocation(this.program, attribute.name);
            if (location2 === -1) continue;
            locations[location2] = attribute.name;
            this.attributeLocations.set(attribute, location2);
          }
          this.attributeOrder = locations.join("");
        }
        setBlendFunc(src, dst, srcAlpha, dstAlpha) {
          this.blendFunc.src = src;
          this.blendFunc.dst = dst;
          this.blendFunc.srcAlpha = srcAlpha;
          this.blendFunc.dstAlpha = dstAlpha;
          if (src) this.transparent = true;
        }
        setBlendEquation(modeRGB, modeAlpha) {
          this.blendEquation.modeRGB = modeRGB;
          this.blendEquation.modeAlpha = modeAlpha;
        }
        applyState() {
          if (this.depthTest) this.gl.renderer.enable(this.gl.DEPTH_TEST);
          else this.gl.renderer.disable(this.gl.DEPTH_TEST);
          if (this.cullFace) this.gl.renderer.enable(this.gl.CULL_FACE);
          else this.gl.renderer.disable(this.gl.CULL_FACE);
          if (this.blendFunc.src) this.gl.renderer.enable(this.gl.BLEND);
          else this.gl.renderer.disable(this.gl.BLEND);
          if (this.cullFace) this.gl.renderer.setCullFace(this.cullFace);
          this.gl.renderer.setFrontFace(this.frontFace);
          this.gl.renderer.setDepthMask(this.depthWrite);
          this.gl.renderer.setDepthFunc(this.depthFunc);
          if (this.blendFunc.src)
            this.gl.renderer.setBlendFunc(this.blendFunc.src, this.blendFunc.dst, this.blendFunc.srcAlpha, this.blendFunc.dstAlpha);
          this.gl.renderer.setBlendEquation(this.blendEquation.modeRGB, this.blendEquation.modeAlpha);
        }
        use({ flipFaces = false } = {}) {
          let textureUnit = -1;
          const programActive = this.gl.renderer.state.currentProgram === this.id;
          if (!programActive) {
            this.gl.useProgram(this.program);
            this.gl.renderer.state.currentProgram = this.id;
          }
          this.uniformLocations.forEach((location2, activeUniform) => {
            let uniform = this.uniforms[activeUniform.uniformName];
            for (const component of activeUniform.nameComponents) {
              if (!uniform) break;
              if (component in uniform) {
                uniform = uniform[component];
              } else if (Array.isArray(uniform.value)) {
                break;
              } else {
                uniform = void 0;
                break;
              }
            }
            if (!uniform) {
              return warn(`Active uniform ${activeUniform.name} has not been supplied`);
            }
            if (uniform && uniform.value === void 0) {
              return warn(`${activeUniform.name} uniform is missing a value parameter`);
            }
            if (uniform.value.texture) {
              textureUnit = textureUnit + 1;
              uniform.value.update(textureUnit);
              return setUniform(this.gl, activeUniform.type, location2, textureUnit);
            }
            if (uniform.value.length && uniform.value[0].texture) {
              const textureUnits = [];
              uniform.value.forEach((value) => {
                textureUnit = textureUnit + 1;
                value.update(textureUnit);
                textureUnits.push(textureUnit);
              });
              return setUniform(this.gl, activeUniform.type, location2, textureUnits);
            }
            setUniform(this.gl, activeUniform.type, location2, uniform.value);
          });
          this.applyState();
          if (flipFaces) this.gl.renderer.setFrontFace(this.frontFace === this.gl.CCW ? this.gl.CW : this.gl.CCW);
        }
        remove() {
          this.gl.deleteProgram(this.program);
        }
      };
      warnCount = 0;
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/core/Renderer.js
  var tempVec32, ID3, Renderer;
  var init_Renderer = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/core/Renderer.js"() {
      init_Vec3();
      tempVec32 = /* @__PURE__ */ new Vec3();
      ID3 = 1;
      Renderer = class {
        constructor({
          canvas = document.createElement("canvas"),
          width = 300,
          height = 150,
          dpr = 1,
          alpha = false,
          depth = true,
          stencil = false,
          antialias = true,
          premultipliedAlpha = false,
          preserveDrawingBuffer = true,
          powerPreference = "default",
          autoClear = true,
          webgl = 2
        } = {}) {
          const attributes = { alpha, depth, stencil, antialias, premultipliedAlpha, preserveDrawingBuffer, powerPreference };
          this.dpr = dpr;
          this.alpha = alpha;
          this.color = true;
          this.depth = depth;
          this.stencil = stencil;
          this.premultipliedAlpha = premultipliedAlpha;
          this.autoClear = autoClear;
          this.id = ID3++;
          if (webgl === 2) this.gl = canvas.getContext("webgl2", attributes);
          this.isWebgl2 = !!this.gl;
          if (!this.gl) this.gl = canvas.getContext("webgl", attributes);
          if (!this.gl) console.error("unable to create webgl context");
          this.gl.renderer = this;
          this.setSize(width, height);
          this.state = {};
          this.state.blendFunc = { src: this.gl.ONE, dst: this.gl.ZERO };
          this.state.blendEquation = { modeRGB: this.gl.FUNC_ADD };
          this.state.cullFace = false;
          this.state.frontFace = this.gl.CCW;
          this.state.depthMask = true;
          this.state.depthFunc = this.gl.LEQUAL;
          this.state.premultiplyAlpha = false;
          this.state.flipY = false;
          this.state.unpackAlignment = 4;
          this.state.framebuffer = null;
          this.state.viewport = { x: 0, y: 0, width: null, height: null };
          this.state.textureUnits = [];
          this.state.activeTextureUnit = 0;
          this.state.boundBuffer = null;
          this.state.uniformLocations = /* @__PURE__ */ new Map();
          this.state.currentProgram = null;
          this.extensions = {};
          if (this.isWebgl2) {
            this.getExtension("EXT_color_buffer_float");
            this.getExtension("OES_texture_float_linear");
          } else {
            this.getExtension("OES_texture_float");
            this.getExtension("OES_texture_float_linear");
            this.getExtension("OES_texture_half_float");
            this.getExtension("OES_texture_half_float_linear");
            this.getExtension("OES_element_index_uint");
            this.getExtension("OES_standard_derivatives");
            this.getExtension("EXT_sRGB");
            this.getExtension("WEBGL_depth_texture");
            this.getExtension("WEBGL_draw_buffers");
          }
          this.getExtension("WEBGL_compressed_texture_astc");
          this.getExtension("EXT_texture_compression_bptc");
          this.getExtension("WEBGL_compressed_texture_s3tc");
          this.getExtension("WEBGL_compressed_texture_etc1");
          this.getExtension("WEBGL_compressed_texture_pvrtc");
          this.getExtension("WEBKIT_WEBGL_compressed_texture_pvrtc");
          this.vertexAttribDivisor = this.getExtension("ANGLE_instanced_arrays", "vertexAttribDivisor", "vertexAttribDivisorANGLE");
          this.drawArraysInstanced = this.getExtension("ANGLE_instanced_arrays", "drawArraysInstanced", "drawArraysInstancedANGLE");
          this.drawElementsInstanced = this.getExtension("ANGLE_instanced_arrays", "drawElementsInstanced", "drawElementsInstancedANGLE");
          this.createVertexArray = this.getExtension("OES_vertex_array_object", "createVertexArray", "createVertexArrayOES");
          this.bindVertexArray = this.getExtension("OES_vertex_array_object", "bindVertexArray", "bindVertexArrayOES");
          this.deleteVertexArray = this.getExtension("OES_vertex_array_object", "deleteVertexArray", "deleteVertexArrayOES");
          this.drawBuffers = this.getExtension("WEBGL_draw_buffers", "drawBuffers", "drawBuffersWEBGL");
          this.parameters = {};
          this.parameters.maxTextureUnits = this.gl.getParameter(this.gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS);
          this.parameters.maxAnisotropy = this.getExtension("EXT_texture_filter_anisotropic") ? this.gl.getParameter(this.getExtension("EXT_texture_filter_anisotropic").MAX_TEXTURE_MAX_ANISOTROPY_EXT) : 0;
        }
        setSize(width, height) {
          this.width = width;
          this.height = height;
          this.gl.canvas.width = width * this.dpr;
          this.gl.canvas.height = height * this.dpr;
          if (!this.gl.canvas.style) return;
          Object.assign(this.gl.canvas.style, {
            width: width + "px",
            height: height + "px"
          });
        }
        setViewport(width, height, x = 0, y = 0) {
          if (this.state.viewport.width === width && this.state.viewport.height === height) return;
          this.state.viewport.width = width;
          this.state.viewport.height = height;
          this.state.viewport.x = x;
          this.state.viewport.y = y;
          this.gl.viewport(x, y, width, height);
        }
        setScissor(width, height, x = 0, y = 0) {
          this.gl.scissor(x, y, width, height);
        }
        enable(id) {
          if (this.state[id] === true) return;
          this.gl.enable(id);
          this.state[id] = true;
        }
        disable(id) {
          if (this.state[id] === false) return;
          this.gl.disable(id);
          this.state[id] = false;
        }
        setBlendFunc(src, dst, srcAlpha, dstAlpha) {
          if (this.state.blendFunc.src === src && this.state.blendFunc.dst === dst && this.state.blendFunc.srcAlpha === srcAlpha && this.state.blendFunc.dstAlpha === dstAlpha)
            return;
          this.state.blendFunc.src = src;
          this.state.blendFunc.dst = dst;
          this.state.blendFunc.srcAlpha = srcAlpha;
          this.state.blendFunc.dstAlpha = dstAlpha;
          if (srcAlpha !== void 0) this.gl.blendFuncSeparate(src, dst, srcAlpha, dstAlpha);
          else this.gl.blendFunc(src, dst);
        }
        setBlendEquation(modeRGB, modeAlpha) {
          modeRGB = modeRGB || this.gl.FUNC_ADD;
          if (this.state.blendEquation.modeRGB === modeRGB && this.state.blendEquation.modeAlpha === modeAlpha) return;
          this.state.blendEquation.modeRGB = modeRGB;
          this.state.blendEquation.modeAlpha = modeAlpha;
          if (modeAlpha !== void 0) this.gl.blendEquationSeparate(modeRGB, modeAlpha);
          else this.gl.blendEquation(modeRGB);
        }
        setCullFace(value) {
          if (this.state.cullFace === value) return;
          this.state.cullFace = value;
          this.gl.cullFace(value);
        }
        setFrontFace(value) {
          if (this.state.frontFace === value) return;
          this.state.frontFace = value;
          this.gl.frontFace(value);
        }
        setDepthMask(value) {
          if (this.state.depthMask === value) return;
          this.state.depthMask = value;
          this.gl.depthMask(value);
        }
        setDepthFunc(value) {
          if (this.state.depthFunc === value) return;
          this.state.depthFunc = value;
          this.gl.depthFunc(value);
        }
        activeTexture(value) {
          if (this.state.activeTextureUnit === value) return;
          this.state.activeTextureUnit = value;
          this.gl.activeTexture(this.gl.TEXTURE0 + value);
        }
        bindFramebuffer({ target = this.gl.FRAMEBUFFER, buffer = null } = {}) {
          if (this.state.framebuffer === buffer) return;
          this.state.framebuffer = buffer;
          this.gl.bindFramebuffer(target, buffer);
        }
        getExtension(extension, webgl2Func, extFunc) {
          if (webgl2Func && this.gl[webgl2Func]) return this.gl[webgl2Func].bind(this.gl);
          if (!this.extensions[extension]) {
            this.extensions[extension] = this.gl.getExtension(extension);
          }
          if (!webgl2Func) return this.extensions[extension];
          if (!this.extensions[extension]) return null;
          return this.extensions[extension][extFunc].bind(this.extensions[extension]);
        }
        sortOpaque(a, b) {
          if (a.renderOrder !== b.renderOrder) {
            return a.renderOrder - b.renderOrder;
          } else if (a.program.id !== b.program.id) {
            return a.program.id - b.program.id;
          } else if (a.zDepth !== b.zDepth) {
            return a.zDepth - b.zDepth;
          } else {
            return b.id - a.id;
          }
        }
        sortTransparent(a, b) {
          if (a.renderOrder !== b.renderOrder) {
            return a.renderOrder - b.renderOrder;
          }
          if (a.zDepth !== b.zDepth) {
            return b.zDepth - a.zDepth;
          } else {
            return b.id - a.id;
          }
        }
        sortUI(a, b) {
          if (a.renderOrder !== b.renderOrder) {
            return a.renderOrder - b.renderOrder;
          } else if (a.program.id !== b.program.id) {
            return a.program.id - b.program.id;
          } else {
            return b.id - a.id;
          }
        }
        getRenderList({ scene, camera, frustumCull, sort }) {
          let renderList = [];
          if (camera && frustumCull) camera.updateFrustum();
          scene.traverse((node) => {
            if (!node.visible) return true;
            if (!node.draw) return;
            if (frustumCull && node.frustumCulled && camera) {
              if (!camera.frustumIntersectsMesh(node)) return;
            }
            renderList.push(node);
          });
          if (sort) {
            const opaque = [];
            const transparent = [];
            const ui = [];
            renderList.forEach((node) => {
              if (!node.program.transparent) {
                opaque.push(node);
              } else if (node.program.depthTest) {
                transparent.push(node);
              } else {
                ui.push(node);
              }
              node.zDepth = 0;
              if (node.renderOrder !== 0 || !node.program.depthTest || !camera) return;
              node.worldMatrix.getTranslation(tempVec32);
              tempVec32.applyMatrix4(camera.projectionViewMatrix);
              node.zDepth = tempVec32.z;
            });
            opaque.sort(this.sortOpaque);
            transparent.sort(this.sortTransparent);
            ui.sort(this.sortUI);
            renderList = opaque.concat(transparent, ui);
          }
          return renderList;
        }
        render({ scene, camera, target = null, update = true, sort = true, frustumCull = true, clear }) {
          if (target === null) {
            this.bindFramebuffer();
            this.setViewport(this.width * this.dpr, this.height * this.dpr);
          } else {
            this.bindFramebuffer(target);
            this.setViewport(target.width, target.height);
          }
          if (clear || this.autoClear && clear !== false) {
            if (this.depth && (!target || target.depth)) {
              this.enable(this.gl.DEPTH_TEST);
              this.setDepthMask(true);
            }
            this.gl.clear(
              (this.color ? this.gl.COLOR_BUFFER_BIT : 0) | (this.depth ? this.gl.DEPTH_BUFFER_BIT : 0) | (this.stencil ? this.gl.STENCIL_BUFFER_BIT : 0)
            );
          }
          if (update) scene.updateMatrixWorld();
          if (camera) camera.updateMatrixWorld();
          const renderList = this.getRenderList({ scene, camera, frustumCull, sort });
          renderList.forEach((node) => {
            node.draw({ camera });
          });
        }
      };
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/math/functions/Vec4Func.js
  function copy2(out, a) {
    out[0] = a[0];
    out[1] = a[1];
    out[2] = a[2];
    out[3] = a[3];
    return out;
  }
  function set2(out, x, y, z, w) {
    out[0] = x;
    out[1] = y;
    out[2] = z;
    out[3] = w;
    return out;
  }
  function scale2(out, a, b) {
    out[0] = a[0] * b;
    out[1] = a[1] * b;
    out[2] = a[2] * b;
    out[3] = a[3] * b;
    return out;
  }
  function normalize2(out, a) {
    let x = a[0];
    let y = a[1];
    let z = a[2];
    let w = a[3];
    let len = x * x + y * y + z * z + w * w;
    if (len > 0) {
      len = 1 / Math.sqrt(len);
    }
    out[0] = x * len;
    out[1] = y * len;
    out[2] = z * len;
    out[3] = w * len;
    return out;
  }
  function dot2(a, b) {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  }
  var init_Vec4Func = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/math/functions/Vec4Func.js"() {
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/math/functions/QuatFunc.js
  function identity(out) {
    out[0] = 0;
    out[1] = 0;
    out[2] = 0;
    out[3] = 1;
    return out;
  }
  function setAxisAngle(out, axis, rad) {
    rad = rad * 0.5;
    let s = Math.sin(rad);
    out[0] = s * axis[0];
    out[1] = s * axis[1];
    out[2] = s * axis[2];
    out[3] = Math.cos(rad);
    return out;
  }
  function multiply2(out, a, b) {
    let ax = a[0], ay = a[1], az = a[2], aw = a[3];
    let bx = b[0], by = b[1], bz = b[2], bw = b[3];
    out[0] = ax * bw + aw * bx + ay * bz - az * by;
    out[1] = ay * bw + aw * by + az * bx - ax * bz;
    out[2] = az * bw + aw * bz + ax * by - ay * bx;
    out[3] = aw * bw - ax * bx - ay * by - az * bz;
    return out;
  }
  function rotateX(out, a, rad) {
    rad *= 0.5;
    let ax = a[0], ay = a[1], az = a[2], aw = a[3];
    let bx = Math.sin(rad), bw = Math.cos(rad);
    out[0] = ax * bw + aw * bx;
    out[1] = ay * bw + az * bx;
    out[2] = az * bw - ay * bx;
    out[3] = aw * bw - ax * bx;
    return out;
  }
  function rotateY(out, a, rad) {
    rad *= 0.5;
    let ax = a[0], ay = a[1], az = a[2], aw = a[3];
    let by = Math.sin(rad), bw = Math.cos(rad);
    out[0] = ax * bw - az * by;
    out[1] = ay * bw + aw * by;
    out[2] = az * bw + ax * by;
    out[3] = aw * bw - ay * by;
    return out;
  }
  function rotateZ(out, a, rad) {
    rad *= 0.5;
    let ax = a[0], ay = a[1], az = a[2], aw = a[3];
    let bz = Math.sin(rad), bw = Math.cos(rad);
    out[0] = ax * bw + ay * bz;
    out[1] = ay * bw - ax * bz;
    out[2] = az * bw + aw * bz;
    out[3] = aw * bw - az * bz;
    return out;
  }
  function slerp(out, a, b, t) {
    let ax = a[0], ay = a[1], az = a[2], aw = a[3];
    let bx = b[0], by = b[1], bz = b[2], bw = b[3];
    let omega, cosom, sinom, scale0, scale1;
    cosom = ax * bx + ay * by + az * bz + aw * bw;
    if (cosom < 0) {
      cosom = -cosom;
      bx = -bx;
      by = -by;
      bz = -bz;
      bw = -bw;
    }
    if (1 - cosom > 1e-6) {
      omega = Math.acos(cosom);
      sinom = Math.sin(omega);
      scale0 = Math.sin((1 - t) * omega) / sinom;
      scale1 = Math.sin(t * omega) / sinom;
    } else {
      scale0 = 1 - t;
      scale1 = t;
    }
    out[0] = scale0 * ax + scale1 * bx;
    out[1] = scale0 * ay + scale1 * by;
    out[2] = scale0 * az + scale1 * bz;
    out[3] = scale0 * aw + scale1 * bw;
    return out;
  }
  function invert(out, a) {
    let a0 = a[0], a1 = a[1], a2 = a[2], a3 = a[3];
    let dot5 = a0 * a0 + a1 * a1 + a2 * a2 + a3 * a3;
    let invDot = dot5 ? 1 / dot5 : 0;
    out[0] = -a0 * invDot;
    out[1] = -a1 * invDot;
    out[2] = -a2 * invDot;
    out[3] = a3 * invDot;
    return out;
  }
  function conjugate(out, a) {
    out[0] = -a[0];
    out[1] = -a[1];
    out[2] = -a[2];
    out[3] = a[3];
    return out;
  }
  function fromMat3(out, m) {
    let fTrace = m[0] + m[4] + m[8];
    let fRoot;
    if (fTrace > 0) {
      fRoot = Math.sqrt(fTrace + 1);
      out[3] = 0.5 * fRoot;
      fRoot = 0.5 / fRoot;
      out[0] = (m[5] - m[7]) * fRoot;
      out[1] = (m[6] - m[2]) * fRoot;
      out[2] = (m[1] - m[3]) * fRoot;
    } else {
      let i = 0;
      if (m[4] > m[0]) i = 1;
      if (m[8] > m[i * 3 + i]) i = 2;
      let j = (i + 1) % 3;
      let k = (i + 2) % 3;
      fRoot = Math.sqrt(m[i * 3 + i] - m[j * 3 + j] - m[k * 3 + k] + 1);
      out[i] = 0.5 * fRoot;
      fRoot = 0.5 / fRoot;
      out[3] = (m[j * 3 + k] - m[k * 3 + j]) * fRoot;
      out[j] = (m[j * 3 + i] + m[i * 3 + j]) * fRoot;
      out[k] = (m[k * 3 + i] + m[i * 3 + k]) * fRoot;
    }
    return out;
  }
  function fromEuler(out, euler, order = "YXZ") {
    let sx = Math.sin(euler[0] * 0.5);
    let cx = Math.cos(euler[0] * 0.5);
    let sy = Math.sin(euler[1] * 0.5);
    let cy = Math.cos(euler[1] * 0.5);
    let sz = Math.sin(euler[2] * 0.5);
    let cz = Math.cos(euler[2] * 0.5);
    if (order === "XYZ") {
      out[0] = sx * cy * cz + cx * sy * sz;
      out[1] = cx * sy * cz - sx * cy * sz;
      out[2] = cx * cy * sz + sx * sy * cz;
      out[3] = cx * cy * cz - sx * sy * sz;
    } else if (order === "YXZ") {
      out[0] = sx * cy * cz + cx * sy * sz;
      out[1] = cx * sy * cz - sx * cy * sz;
      out[2] = cx * cy * sz - sx * sy * cz;
      out[3] = cx * cy * cz + sx * sy * sz;
    } else if (order === "ZXY") {
      out[0] = sx * cy * cz - cx * sy * sz;
      out[1] = cx * sy * cz + sx * cy * sz;
      out[2] = cx * cy * sz + sx * sy * cz;
      out[3] = cx * cy * cz - sx * sy * sz;
    } else if (order === "ZYX") {
      out[0] = sx * cy * cz - cx * sy * sz;
      out[1] = cx * sy * cz + sx * cy * sz;
      out[2] = cx * cy * sz - sx * sy * cz;
      out[3] = cx * cy * cz + sx * sy * sz;
    } else if (order === "YZX") {
      out[0] = sx * cy * cz + cx * sy * sz;
      out[1] = cx * sy * cz + sx * cy * sz;
      out[2] = cx * cy * sz - sx * sy * cz;
      out[3] = cx * cy * cz - sx * sy * sz;
    } else if (order === "XZY") {
      out[0] = sx * cy * cz - cx * sy * sz;
      out[1] = cx * sy * cz - sx * cy * sz;
      out[2] = cx * cy * sz + sx * sy * cz;
      out[3] = cx * cy * cz + sx * sy * sz;
    }
    return out;
  }
  var copy3, set3, dot3, normalize3;
  var init_QuatFunc = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/math/functions/QuatFunc.js"() {
      init_Vec4Func();
      copy3 = copy2;
      set3 = set2;
      dot3 = dot2;
      normalize3 = normalize2;
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/math/Quat.js
  var Quat;
  var init_Quat = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/math/Quat.js"() {
      init_QuatFunc();
      Quat = class extends Array {
        constructor(x = 0, y = 0, z = 0, w = 1) {
          super(x, y, z, w);
          this.onChange = () => {
          };
          this._target = this;
          const triggerProps = ["0", "1", "2", "3"];
          return new Proxy(this, {
            set(target, property) {
              const success = Reflect.set(...arguments);
              if (success && triggerProps.includes(property)) target.onChange();
              return success;
            }
          });
        }
        get x() {
          return this[0];
        }
        get y() {
          return this[1];
        }
        get z() {
          return this[2];
        }
        get w() {
          return this[3];
        }
        set x(v) {
          this._target[0] = v;
          this.onChange();
        }
        set y(v) {
          this._target[1] = v;
          this.onChange();
        }
        set z(v) {
          this._target[2] = v;
          this.onChange();
        }
        set w(v) {
          this._target[3] = v;
          this.onChange();
        }
        identity() {
          identity(this._target);
          this.onChange();
          return this;
        }
        set(x, y, z, w) {
          if (x.length) return this.copy(x);
          set3(this._target, x, y, z, w);
          this.onChange();
          return this;
        }
        rotateX(a) {
          rotateX(this._target, this._target, a);
          this.onChange();
          return this;
        }
        rotateY(a) {
          rotateY(this._target, this._target, a);
          this.onChange();
          return this;
        }
        rotateZ(a) {
          rotateZ(this._target, this._target, a);
          this.onChange();
          return this;
        }
        inverse(q = this._target) {
          invert(this._target, q);
          this.onChange();
          return this;
        }
        conjugate(q = this._target) {
          conjugate(this._target, q);
          this.onChange();
          return this;
        }
        copy(q) {
          copy3(this._target, q);
          this.onChange();
          return this;
        }
        normalize(q = this._target) {
          normalize3(this._target, q);
          this.onChange();
          return this;
        }
        multiply(qA, qB) {
          if (qB) {
            multiply2(this._target, qA, qB);
          } else {
            multiply2(this._target, this._target, qA);
          }
          this.onChange();
          return this;
        }
        dot(v) {
          return dot3(this._target, v);
        }
        fromMatrix3(matrix3) {
          fromMat3(this._target, matrix3);
          this.onChange();
          return this;
        }
        fromEuler(euler, isInternal) {
          fromEuler(this._target, euler, euler.order);
          if (!isInternal) this.onChange();
          return this;
        }
        fromAxisAngle(axis, a) {
          setAxisAngle(this._target, axis, a);
          this.onChange();
          return this;
        }
        slerp(q, t) {
          slerp(this._target, this._target, q, t);
          this.onChange();
          return this;
        }
        fromArray(a, o = 0) {
          this._target[0] = a[o];
          this._target[1] = a[o + 1];
          this._target[2] = a[o + 2];
          this._target[3] = a[o + 3];
          this.onChange();
          return this;
        }
        toArray(a = [], o = 0) {
          a[o] = this[0];
          a[o + 1] = this[1];
          a[o + 2] = this[2];
          a[o + 3] = this[3];
          return a;
        }
      };
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/math/functions/Mat4Func.js
  function copy4(out, a) {
    out[0] = a[0];
    out[1] = a[1];
    out[2] = a[2];
    out[3] = a[3];
    out[4] = a[4];
    out[5] = a[5];
    out[6] = a[6];
    out[7] = a[7];
    out[8] = a[8];
    out[9] = a[9];
    out[10] = a[10];
    out[11] = a[11];
    out[12] = a[12];
    out[13] = a[13];
    out[14] = a[14];
    out[15] = a[15];
    return out;
  }
  function set4(out, m00, m01, m02, m03, m10, m11, m12, m13, m20, m21, m22, m23, m30, m31, m32, m33) {
    out[0] = m00;
    out[1] = m01;
    out[2] = m02;
    out[3] = m03;
    out[4] = m10;
    out[5] = m11;
    out[6] = m12;
    out[7] = m13;
    out[8] = m20;
    out[9] = m21;
    out[10] = m22;
    out[11] = m23;
    out[12] = m30;
    out[13] = m31;
    out[14] = m32;
    out[15] = m33;
    return out;
  }
  function identity2(out) {
    out[0] = 1;
    out[1] = 0;
    out[2] = 0;
    out[3] = 0;
    out[4] = 0;
    out[5] = 1;
    out[6] = 0;
    out[7] = 0;
    out[8] = 0;
    out[9] = 0;
    out[10] = 1;
    out[11] = 0;
    out[12] = 0;
    out[13] = 0;
    out[14] = 0;
    out[15] = 1;
    return out;
  }
  function invert2(out, a) {
    let a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
    let a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
    let a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
    let a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];
    let b00 = a00 * a11 - a01 * a10;
    let b01 = a00 * a12 - a02 * a10;
    let b02 = a00 * a13 - a03 * a10;
    let b03 = a01 * a12 - a02 * a11;
    let b04 = a01 * a13 - a03 * a11;
    let b05 = a02 * a13 - a03 * a12;
    let b06 = a20 * a31 - a21 * a30;
    let b07 = a20 * a32 - a22 * a30;
    let b08 = a20 * a33 - a23 * a30;
    let b09 = a21 * a32 - a22 * a31;
    let b10 = a21 * a33 - a23 * a31;
    let b11 = a22 * a33 - a23 * a32;
    let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
    if (!det) {
      return null;
    }
    det = 1 / det;
    out[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det;
    out[1] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
    out[2] = (a31 * b05 - a32 * b04 + a33 * b03) * det;
    out[3] = (a22 * b04 - a21 * b05 - a23 * b03) * det;
    out[4] = (a12 * b08 - a10 * b11 - a13 * b07) * det;
    out[5] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
    out[6] = (a32 * b02 - a30 * b05 - a33 * b01) * det;
    out[7] = (a20 * b05 - a22 * b02 + a23 * b01) * det;
    out[8] = (a10 * b10 - a11 * b08 + a13 * b06) * det;
    out[9] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
    out[10] = (a30 * b04 - a31 * b02 + a33 * b00) * det;
    out[11] = (a21 * b02 - a20 * b04 - a23 * b00) * det;
    out[12] = (a11 * b07 - a10 * b09 - a12 * b06) * det;
    out[13] = (a00 * b09 - a01 * b07 + a02 * b06) * det;
    out[14] = (a31 * b01 - a30 * b03 - a32 * b00) * det;
    out[15] = (a20 * b03 - a21 * b01 + a22 * b00) * det;
    return out;
  }
  function determinant(a) {
    let a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
    let a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
    let a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
    let a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];
    let b00 = a00 * a11 - a01 * a10;
    let b01 = a00 * a12 - a02 * a10;
    let b02 = a00 * a13 - a03 * a10;
    let b03 = a01 * a12 - a02 * a11;
    let b04 = a01 * a13 - a03 * a11;
    let b05 = a02 * a13 - a03 * a12;
    let b06 = a20 * a31 - a21 * a30;
    let b07 = a20 * a32 - a22 * a30;
    let b08 = a20 * a33 - a23 * a30;
    let b09 = a21 * a32 - a22 * a31;
    let b10 = a21 * a33 - a23 * a31;
    let b11 = a22 * a33 - a23 * a32;
    return b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  }
  function multiply3(out, a, b) {
    let a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
    let a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
    let a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
    let a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];
    let b0 = b[0], b1 = b[1], b2 = b[2], b3 = b[3];
    out[0] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
    out[1] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
    out[2] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
    out[3] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;
    b0 = b[4];
    b1 = b[5];
    b2 = b[6];
    b3 = b[7];
    out[4] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
    out[5] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
    out[6] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
    out[7] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;
    b0 = b[8];
    b1 = b[9];
    b2 = b[10];
    b3 = b[11];
    out[8] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
    out[9] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
    out[10] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
    out[11] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;
    b0 = b[12];
    b1 = b[13];
    b2 = b[14];
    b3 = b[15];
    out[12] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
    out[13] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
    out[14] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
    out[15] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;
    return out;
  }
  function translate(out, a, v) {
    let x = v[0], y = v[1], z = v[2];
    let a00, a01, a02, a03;
    let a10, a11, a12, a13;
    let a20, a21, a22, a23;
    if (a === out) {
      out[12] = a[0] * x + a[4] * y + a[8] * z + a[12];
      out[13] = a[1] * x + a[5] * y + a[9] * z + a[13];
      out[14] = a[2] * x + a[6] * y + a[10] * z + a[14];
      out[15] = a[3] * x + a[7] * y + a[11] * z + a[15];
    } else {
      a00 = a[0];
      a01 = a[1];
      a02 = a[2];
      a03 = a[3];
      a10 = a[4];
      a11 = a[5];
      a12 = a[6];
      a13 = a[7];
      a20 = a[8];
      a21 = a[9];
      a22 = a[10];
      a23 = a[11];
      out[0] = a00;
      out[1] = a01;
      out[2] = a02;
      out[3] = a03;
      out[4] = a10;
      out[5] = a11;
      out[6] = a12;
      out[7] = a13;
      out[8] = a20;
      out[9] = a21;
      out[10] = a22;
      out[11] = a23;
      out[12] = a00 * x + a10 * y + a20 * z + a[12];
      out[13] = a01 * x + a11 * y + a21 * z + a[13];
      out[14] = a02 * x + a12 * y + a22 * z + a[14];
      out[15] = a03 * x + a13 * y + a23 * z + a[15];
    }
    return out;
  }
  function scale3(out, a, v) {
    let x = v[0], y = v[1], z = v[2];
    out[0] = a[0] * x;
    out[1] = a[1] * x;
    out[2] = a[2] * x;
    out[3] = a[3] * x;
    out[4] = a[4] * y;
    out[5] = a[5] * y;
    out[6] = a[6] * y;
    out[7] = a[7] * y;
    out[8] = a[8] * z;
    out[9] = a[9] * z;
    out[10] = a[10] * z;
    out[11] = a[11] * z;
    out[12] = a[12];
    out[13] = a[13];
    out[14] = a[14];
    out[15] = a[15];
    return out;
  }
  function rotate(out, a, rad, axis) {
    let x = axis[0], y = axis[1], z = axis[2];
    let len = Math.hypot(x, y, z);
    let s, c, t;
    let a00, a01, a02, a03;
    let a10, a11, a12, a13;
    let a20, a21, a22, a23;
    let b00, b01, b02;
    let b10, b11, b12;
    let b20, b21, b22;
    if (Math.abs(len) < EPSILON) {
      return null;
    }
    len = 1 / len;
    x *= len;
    y *= len;
    z *= len;
    s = Math.sin(rad);
    c = Math.cos(rad);
    t = 1 - c;
    a00 = a[0];
    a01 = a[1];
    a02 = a[2];
    a03 = a[3];
    a10 = a[4];
    a11 = a[5];
    a12 = a[6];
    a13 = a[7];
    a20 = a[8];
    a21 = a[9];
    a22 = a[10];
    a23 = a[11];
    b00 = x * x * t + c;
    b01 = y * x * t + z * s;
    b02 = z * x * t - y * s;
    b10 = x * y * t - z * s;
    b11 = y * y * t + c;
    b12 = z * y * t + x * s;
    b20 = x * z * t + y * s;
    b21 = y * z * t - x * s;
    b22 = z * z * t + c;
    out[0] = a00 * b00 + a10 * b01 + a20 * b02;
    out[1] = a01 * b00 + a11 * b01 + a21 * b02;
    out[2] = a02 * b00 + a12 * b01 + a22 * b02;
    out[3] = a03 * b00 + a13 * b01 + a23 * b02;
    out[4] = a00 * b10 + a10 * b11 + a20 * b12;
    out[5] = a01 * b10 + a11 * b11 + a21 * b12;
    out[6] = a02 * b10 + a12 * b11 + a22 * b12;
    out[7] = a03 * b10 + a13 * b11 + a23 * b12;
    out[8] = a00 * b20 + a10 * b21 + a20 * b22;
    out[9] = a01 * b20 + a11 * b21 + a21 * b22;
    out[10] = a02 * b20 + a12 * b21 + a22 * b22;
    out[11] = a03 * b20 + a13 * b21 + a23 * b22;
    if (a !== out) {
      out[12] = a[12];
      out[13] = a[13];
      out[14] = a[14];
      out[15] = a[15];
    }
    return out;
  }
  function getTranslation(out, mat) {
    out[0] = mat[12];
    out[1] = mat[13];
    out[2] = mat[14];
    return out;
  }
  function getScaling(out, mat) {
    let m11 = mat[0];
    let m12 = mat[1];
    let m13 = mat[2];
    let m21 = mat[4];
    let m22 = mat[5];
    let m23 = mat[6];
    let m31 = mat[8];
    let m32 = mat[9];
    let m33 = mat[10];
    out[0] = Math.hypot(m11, m12, m13);
    out[1] = Math.hypot(m21, m22, m23);
    out[2] = Math.hypot(m31, m32, m33);
    return out;
  }
  function getMaxScaleOnAxis(mat) {
    let m11 = mat[0];
    let m12 = mat[1];
    let m13 = mat[2];
    let m21 = mat[4];
    let m22 = mat[5];
    let m23 = mat[6];
    let m31 = mat[8];
    let m32 = mat[9];
    let m33 = mat[10];
    const x = m11 * m11 + m12 * m12 + m13 * m13;
    const y = m21 * m21 + m22 * m22 + m23 * m23;
    const z = m31 * m31 + m32 * m32 + m33 * m33;
    return Math.sqrt(Math.max(x, y, z));
  }
  function decompose(srcMat, dstRotation, dstTranslation, dstScale) {
    let sx = length([srcMat[0], srcMat[1], srcMat[2]]);
    const sy = length([srcMat[4], srcMat[5], srcMat[6]]);
    const sz = length([srcMat[8], srcMat[9], srcMat[10]]);
    const det = determinant(srcMat);
    if (det < 0) sx = -sx;
    dstTranslation[0] = srcMat[12];
    dstTranslation[1] = srcMat[13];
    dstTranslation[2] = srcMat[14];
    const _m1 = srcMat.slice();
    const invSX = 1 / sx;
    const invSY = 1 / sy;
    const invSZ = 1 / sz;
    _m1[0] *= invSX;
    _m1[1] *= invSX;
    _m1[2] *= invSX;
    _m1[4] *= invSY;
    _m1[5] *= invSY;
    _m1[6] *= invSY;
    _m1[8] *= invSZ;
    _m1[9] *= invSZ;
    _m1[10] *= invSZ;
    getRotation(dstRotation, _m1);
    dstScale[0] = sx;
    dstScale[1] = sy;
    dstScale[2] = sz;
  }
  function compose(dstMat, srcRotation, srcTranslation, srcScale) {
    const te = dstMat;
    const x = srcRotation[0], y = srcRotation[1], z = srcRotation[2], w = srcRotation[3];
    const x2 = x + x, y2 = y + y, z2 = z + z;
    const xx = x * x2, xy = x * y2, xz = x * z2;
    const yy = y * y2, yz = y * z2, zz = z * z2;
    const wx = w * x2, wy = w * y2, wz = w * z2;
    const sx = srcScale[0], sy = srcScale[1], sz = srcScale[2];
    te[0] = (1 - (yy + zz)) * sx;
    te[1] = (xy + wz) * sx;
    te[2] = (xz - wy) * sx;
    te[3] = 0;
    te[4] = (xy - wz) * sy;
    te[5] = (1 - (xx + zz)) * sy;
    te[6] = (yz + wx) * sy;
    te[7] = 0;
    te[8] = (xz + wy) * sz;
    te[9] = (yz - wx) * sz;
    te[10] = (1 - (xx + yy)) * sz;
    te[11] = 0;
    te[12] = srcTranslation[0];
    te[13] = srcTranslation[1];
    te[14] = srcTranslation[2];
    te[15] = 1;
    return te;
  }
  function fromQuat(out, q) {
    let x = q[0], y = q[1], z = q[2], w = q[3];
    let x2 = x + x;
    let y2 = y + y;
    let z2 = z + z;
    let xx = x * x2;
    let yx = y * x2;
    let yy = y * y2;
    let zx = z * x2;
    let zy = z * y2;
    let zz = z * z2;
    let wx = w * x2;
    let wy = w * y2;
    let wz = w * z2;
    out[0] = 1 - yy - zz;
    out[1] = yx + wz;
    out[2] = zx - wy;
    out[3] = 0;
    out[4] = yx - wz;
    out[5] = 1 - xx - zz;
    out[6] = zy + wx;
    out[7] = 0;
    out[8] = zx + wy;
    out[9] = zy - wx;
    out[10] = 1 - xx - yy;
    out[11] = 0;
    out[12] = 0;
    out[13] = 0;
    out[14] = 0;
    out[15] = 1;
    return out;
  }
  function perspective(out, fovy, aspect, near, far) {
    let f = 1 / Math.tan(fovy / 2);
    let nf = 1 / (near - far);
    out[0] = f / aspect;
    out[1] = 0;
    out[2] = 0;
    out[3] = 0;
    out[4] = 0;
    out[5] = f;
    out[6] = 0;
    out[7] = 0;
    out[8] = 0;
    out[9] = 0;
    out[10] = (far + near) * nf;
    out[11] = -1;
    out[12] = 0;
    out[13] = 0;
    out[14] = 2 * far * near * nf;
    out[15] = 0;
    return out;
  }
  function ortho(out, left, right, bottom, top, near, far) {
    let lr = 1 / (left - right);
    let bt = 1 / (bottom - top);
    let nf = 1 / (near - far);
    out[0] = -2 * lr;
    out[1] = 0;
    out[2] = 0;
    out[3] = 0;
    out[4] = 0;
    out[5] = -2 * bt;
    out[6] = 0;
    out[7] = 0;
    out[8] = 0;
    out[9] = 0;
    out[10] = 2 * nf;
    out[11] = 0;
    out[12] = (left + right) * lr;
    out[13] = (top + bottom) * bt;
    out[14] = (far + near) * nf;
    out[15] = 1;
    return out;
  }
  function targetTo(out, eye, target, up) {
    let eyex = eye[0], eyey = eye[1], eyez = eye[2], upx = up[0], upy = up[1], upz = up[2];
    let z0 = eyex - target[0], z1 = eyey - target[1], z2 = eyez - target[2];
    let len = z0 * z0 + z1 * z1 + z2 * z2;
    if (len === 0) {
      z2 = 1;
    } else {
      len = 1 / Math.sqrt(len);
      z0 *= len;
      z1 *= len;
      z2 *= len;
    }
    let x0 = upy * z2 - upz * z1, x1 = upz * z0 - upx * z2, x2 = upx * z1 - upy * z0;
    len = x0 * x0 + x1 * x1 + x2 * x2;
    if (len === 0) {
      if (upz) {
        upx += 1e-6;
      } else if (upy) {
        upz += 1e-6;
      } else {
        upy += 1e-6;
      }
      x0 = upy * z2 - upz * z1, x1 = upz * z0 - upx * z2, x2 = upx * z1 - upy * z0;
      len = x0 * x0 + x1 * x1 + x2 * x2;
    }
    len = 1 / Math.sqrt(len);
    x0 *= len;
    x1 *= len;
    x2 *= len;
    out[0] = x0;
    out[1] = x1;
    out[2] = x2;
    out[3] = 0;
    out[4] = z1 * x2 - z2 * x1;
    out[5] = z2 * x0 - z0 * x2;
    out[6] = z0 * x1 - z1 * x0;
    out[7] = 0;
    out[8] = z0;
    out[9] = z1;
    out[10] = z2;
    out[11] = 0;
    out[12] = eyex;
    out[13] = eyey;
    out[14] = eyez;
    out[15] = 1;
    return out;
  }
  function add3(out, a, b) {
    out[0] = a[0] + b[0];
    out[1] = a[1] + b[1];
    out[2] = a[2] + b[2];
    out[3] = a[3] + b[3];
    out[4] = a[4] + b[4];
    out[5] = a[5] + b[5];
    out[6] = a[6] + b[6];
    out[7] = a[7] + b[7];
    out[8] = a[8] + b[8];
    out[9] = a[9] + b[9];
    out[10] = a[10] + b[10];
    out[11] = a[11] + b[11];
    out[12] = a[12] + b[12];
    out[13] = a[13] + b[13];
    out[14] = a[14] + b[14];
    out[15] = a[15] + b[15];
    return out;
  }
  function subtract2(out, a, b) {
    out[0] = a[0] - b[0];
    out[1] = a[1] - b[1];
    out[2] = a[2] - b[2];
    out[3] = a[3] - b[3];
    out[4] = a[4] - b[4];
    out[5] = a[5] - b[5];
    out[6] = a[6] - b[6];
    out[7] = a[7] - b[7];
    out[8] = a[8] - b[8];
    out[9] = a[9] - b[9];
    out[10] = a[10] - b[10];
    out[11] = a[11] - b[11];
    out[12] = a[12] - b[12];
    out[13] = a[13] - b[13];
    out[14] = a[14] - b[14];
    out[15] = a[15] - b[15];
    return out;
  }
  function multiplyScalar(out, a, b) {
    out[0] = a[0] * b;
    out[1] = a[1] * b;
    out[2] = a[2] * b;
    out[3] = a[3] * b;
    out[4] = a[4] * b;
    out[5] = a[5] * b;
    out[6] = a[6] * b;
    out[7] = a[7] * b;
    out[8] = a[8] * b;
    out[9] = a[9] * b;
    out[10] = a[10] * b;
    out[11] = a[11] * b;
    out[12] = a[12] * b;
    out[13] = a[13] * b;
    out[14] = a[14] * b;
    out[15] = a[15] * b;
    return out;
  }
  var EPSILON, getRotation;
  var init_Mat4Func = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/math/functions/Mat4Func.js"() {
      init_Vec3Func();
      EPSILON = 1e-6;
      getRotation = /* @__PURE__ */ (function() {
        const temp = [1, 1, 1];
        return function(out, mat) {
          let scaling = temp;
          getScaling(scaling, mat);
          let is1 = 1 / scaling[0];
          let is2 = 1 / scaling[1];
          let is3 = 1 / scaling[2];
          let sm11 = mat[0] * is1;
          let sm12 = mat[1] * is2;
          let sm13 = mat[2] * is3;
          let sm21 = mat[4] * is1;
          let sm22 = mat[5] * is2;
          let sm23 = mat[6] * is3;
          let sm31 = mat[8] * is1;
          let sm32 = mat[9] * is2;
          let sm33 = mat[10] * is3;
          let trace = sm11 + sm22 + sm33;
          let S = 0;
          if (trace > 0) {
            S = Math.sqrt(trace + 1) * 2;
            out[3] = 0.25 * S;
            out[0] = (sm23 - sm32) / S;
            out[1] = (sm31 - sm13) / S;
            out[2] = (sm12 - sm21) / S;
          } else if (sm11 > sm22 && sm11 > sm33) {
            S = Math.sqrt(1 + sm11 - sm22 - sm33) * 2;
            out[3] = (sm23 - sm32) / S;
            out[0] = 0.25 * S;
            out[1] = (sm12 + sm21) / S;
            out[2] = (sm31 + sm13) / S;
          } else if (sm22 > sm33) {
            S = Math.sqrt(1 + sm22 - sm11 - sm33) * 2;
            out[3] = (sm31 - sm13) / S;
            out[0] = (sm12 + sm21) / S;
            out[1] = 0.25 * S;
            out[2] = (sm23 + sm32) / S;
          } else {
            S = Math.sqrt(1 + sm33 - sm11 - sm22) * 2;
            out[3] = (sm12 - sm21) / S;
            out[0] = (sm31 + sm13) / S;
            out[1] = (sm23 + sm32) / S;
            out[2] = 0.25 * S;
          }
          return out;
        };
      })();
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/math/Mat4.js
  var Mat4;
  var init_Mat4 = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/math/Mat4.js"() {
      init_Mat4Func();
      Mat4 = class extends Array {
        constructor(m00 = 1, m01 = 0, m02 = 0, m03 = 0, m10 = 0, m11 = 1, m12 = 0, m13 = 0, m20 = 0, m21 = 0, m22 = 1, m23 = 0, m30 = 0, m31 = 0, m32 = 0, m33 = 1) {
          super(m00, m01, m02, m03, m10, m11, m12, m13, m20, m21, m22, m23, m30, m31, m32, m33);
          return this;
        }
        get x() {
          return this[12];
        }
        get y() {
          return this[13];
        }
        get z() {
          return this[14];
        }
        get w() {
          return this[15];
        }
        set x(v) {
          this[12] = v;
        }
        set y(v) {
          this[13] = v;
        }
        set z(v) {
          this[14] = v;
        }
        set w(v) {
          this[15] = v;
        }
        set(m00, m01, m02, m03, m10, m11, m12, m13, m20, m21, m22, m23, m30, m31, m32, m33) {
          if (m00.length) return this.copy(m00);
          set4(this, m00, m01, m02, m03, m10, m11, m12, m13, m20, m21, m22, m23, m30, m31, m32, m33);
          return this;
        }
        translate(v, m = this) {
          translate(this, m, v);
          return this;
        }
        rotate(v, axis, m = this) {
          rotate(this, m, v, axis);
          return this;
        }
        scale(v, m = this) {
          scale3(this, m, typeof v === "number" ? [v, v, v] : v);
          return this;
        }
        add(ma, mb) {
          if (mb) add3(this, ma, mb);
          else add3(this, this, ma);
          return this;
        }
        sub(ma, mb) {
          if (mb) subtract2(this, ma, mb);
          else subtract2(this, this, ma);
          return this;
        }
        multiply(ma, mb) {
          if (!ma.length) {
            multiplyScalar(this, this, ma);
          } else if (mb) {
            multiply3(this, ma, mb);
          } else {
            multiply3(this, this, ma);
          }
          return this;
        }
        identity() {
          identity2(this);
          return this;
        }
        copy(m) {
          copy4(this, m);
          return this;
        }
        fromPerspective({ fov, aspect, near, far } = {}) {
          perspective(this, fov, aspect, near, far);
          return this;
        }
        fromOrthogonal({ left, right, bottom, top, near, far }) {
          ortho(this, left, right, bottom, top, near, far);
          return this;
        }
        fromQuaternion(q) {
          fromQuat(this, q);
          return this;
        }
        setPosition(v) {
          this.x = v[0];
          this.y = v[1];
          this.z = v[2];
          return this;
        }
        inverse(m = this) {
          invert2(this, m);
          return this;
        }
        compose(q, pos, scale6) {
          compose(this, q, pos, scale6);
          return this;
        }
        decompose(q, pos, scale6) {
          decompose(this, q, pos, scale6);
          return this;
        }
        getRotation(q) {
          getRotation(q, this);
          return this;
        }
        getTranslation(pos) {
          getTranslation(pos, this);
          return this;
        }
        getScaling(scale6) {
          getScaling(scale6, this);
          return this;
        }
        getMaxScaleOnAxis() {
          return getMaxScaleOnAxis(this);
        }
        lookAt(eye, target, up) {
          targetTo(this, eye, target, up);
          return this;
        }
        determinant() {
          return determinant(this);
        }
        fromArray(a, o = 0) {
          this[0] = a[o];
          this[1] = a[o + 1];
          this[2] = a[o + 2];
          this[3] = a[o + 3];
          this[4] = a[o + 4];
          this[5] = a[o + 5];
          this[6] = a[o + 6];
          this[7] = a[o + 7];
          this[8] = a[o + 8];
          this[9] = a[o + 9];
          this[10] = a[o + 10];
          this[11] = a[o + 11];
          this[12] = a[o + 12];
          this[13] = a[o + 13];
          this[14] = a[o + 14];
          this[15] = a[o + 15];
          return this;
        }
        toArray(a = [], o = 0) {
          a[o] = this[0];
          a[o + 1] = this[1];
          a[o + 2] = this[2];
          a[o + 3] = this[3];
          a[o + 4] = this[4];
          a[o + 5] = this[5];
          a[o + 6] = this[6];
          a[o + 7] = this[7];
          a[o + 8] = this[8];
          a[o + 9] = this[9];
          a[o + 10] = this[10];
          a[o + 11] = this[11];
          a[o + 12] = this[12];
          a[o + 13] = this[13];
          a[o + 14] = this[14];
          a[o + 15] = this[15];
          return a;
        }
      };
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/math/functions/EulerFunc.js
  function fromRotationMatrix(out, m, order = "YXZ") {
    if (order === "XYZ") {
      out[1] = Math.asin(Math.min(Math.max(m[8], -1), 1));
      if (Math.abs(m[8]) < 0.99999) {
        out[0] = Math.atan2(-m[9], m[10]);
        out[2] = Math.atan2(-m[4], m[0]);
      } else {
        out[0] = Math.atan2(m[6], m[5]);
        out[2] = 0;
      }
    } else if (order === "YXZ") {
      out[0] = Math.asin(-Math.min(Math.max(m[9], -1), 1));
      if (Math.abs(m[9]) < 0.99999) {
        out[1] = Math.atan2(m[8], m[10]);
        out[2] = Math.atan2(m[1], m[5]);
      } else {
        out[1] = Math.atan2(-m[2], m[0]);
        out[2] = 0;
      }
    } else if (order === "ZXY") {
      out[0] = Math.asin(Math.min(Math.max(m[6], -1), 1));
      if (Math.abs(m[6]) < 0.99999) {
        out[1] = Math.atan2(-m[2], m[10]);
        out[2] = Math.atan2(-m[4], m[5]);
      } else {
        out[1] = 0;
        out[2] = Math.atan2(m[1], m[0]);
      }
    } else if (order === "ZYX") {
      out[1] = Math.asin(-Math.min(Math.max(m[2], -1), 1));
      if (Math.abs(m[2]) < 0.99999) {
        out[0] = Math.atan2(m[6], m[10]);
        out[2] = Math.atan2(m[1], m[0]);
      } else {
        out[0] = 0;
        out[2] = Math.atan2(-m[4], m[5]);
      }
    } else if (order === "YZX") {
      out[2] = Math.asin(Math.min(Math.max(m[1], -1), 1));
      if (Math.abs(m[1]) < 0.99999) {
        out[0] = Math.atan2(-m[9], m[5]);
        out[1] = Math.atan2(-m[2], m[0]);
      } else {
        out[0] = 0;
        out[1] = Math.atan2(m[8], m[10]);
      }
    } else if (order === "XZY") {
      out[2] = Math.asin(-Math.min(Math.max(m[4], -1), 1));
      if (Math.abs(m[4]) < 0.99999) {
        out[0] = Math.atan2(m[6], m[5]);
        out[1] = Math.atan2(m[8], m[0]);
      } else {
        out[0] = Math.atan2(-m[9], m[10]);
        out[1] = 0;
      }
    }
    return out;
  }
  var init_EulerFunc = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/math/functions/EulerFunc.js"() {
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/math/Euler.js
  var tmpMat4, Euler;
  var init_Euler = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/math/Euler.js"() {
      init_EulerFunc();
      init_Mat4();
      tmpMat4 = /* @__PURE__ */ new Mat4();
      Euler = class extends Array {
        constructor(x = 0, y = x, z = x, order = "YXZ") {
          super(x, y, z);
          this.order = order;
          this.onChange = () => {
          };
          this._target = this;
          const triggerProps = ["0", "1", "2"];
          return new Proxy(this, {
            set(target, property) {
              const success = Reflect.set(...arguments);
              if (success && triggerProps.includes(property)) target.onChange();
              return success;
            }
          });
        }
        get x() {
          return this[0];
        }
        get y() {
          return this[1];
        }
        get z() {
          return this[2];
        }
        set x(v) {
          this._target[0] = v;
          this.onChange();
        }
        set y(v) {
          this._target[1] = v;
          this.onChange();
        }
        set z(v) {
          this._target[2] = v;
          this.onChange();
        }
        set(x, y = x, z = x) {
          if (x.length) return this.copy(x);
          this._target[0] = x;
          this._target[1] = y;
          this._target[2] = z;
          this.onChange();
          return this;
        }
        copy(v) {
          this._target[0] = v[0];
          this._target[1] = v[1];
          this._target[2] = v[2];
          this.onChange();
          return this;
        }
        reorder(order) {
          this._target.order = order;
          this.onChange();
          return this;
        }
        fromRotationMatrix(m, order = this.order) {
          fromRotationMatrix(this._target, m, order);
          this.onChange();
          return this;
        }
        fromQuaternion(q, order = this.order, isInternal) {
          tmpMat4.fromQuaternion(q);
          this._target.fromRotationMatrix(tmpMat4, order);
          if (!isInternal) this.onChange();
          return this;
        }
        fromArray(a, o = 0) {
          this._target[0] = a[o];
          this._target[1] = a[o + 1];
          this._target[2] = a[o + 2];
          return this;
        }
        toArray(a = [], o = 0) {
          a[o] = this[0];
          a[o + 1] = this[1];
          a[o + 2] = this[2];
          return a;
        }
      };
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/core/Transform.js
  var Transform;
  var init_Transform = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/core/Transform.js"() {
      init_Vec3();
      init_Quat();
      init_Mat4();
      init_Euler();
      Transform = class {
        constructor() {
          this.parent = null;
          this.children = [];
          this.visible = true;
          this.matrix = new Mat4();
          this.worldMatrix = new Mat4();
          this.matrixAutoUpdate = true;
          this.worldMatrixNeedsUpdate = false;
          this.position = new Vec3();
          this.quaternion = new Quat();
          this.scale = new Vec3(1);
          this.rotation = new Euler();
          this.up = new Vec3(0, 1, 0);
          this.rotation._target.onChange = () => this.quaternion.fromEuler(this.rotation, true);
          this.quaternion._target.onChange = () => this.rotation.fromQuaternion(this.quaternion, void 0, true);
        }
        setParent(parent, notifyParent = true) {
          if (this.parent && parent !== this.parent) this.parent.removeChild(this, false);
          this.parent = parent;
          if (notifyParent && parent) parent.addChild(this, false);
        }
        addChild(child, notifyChild = true) {
          if (!~this.children.indexOf(child)) this.children.push(child);
          if (notifyChild) child.setParent(this, false);
        }
        removeChild(child, notifyChild = true) {
          if (!!~this.children.indexOf(child)) this.children.splice(this.children.indexOf(child), 1);
          if (notifyChild) child.setParent(null, false);
        }
        updateMatrixWorld(force) {
          if (this.matrixAutoUpdate) this.updateMatrix();
          if (this.worldMatrixNeedsUpdate || force) {
            if (this.parent === null) this.worldMatrix.copy(this.matrix);
            else this.worldMatrix.multiply(this.parent.worldMatrix, this.matrix);
            this.worldMatrixNeedsUpdate = false;
            force = true;
          }
          for (let i = 0, l = this.children.length; i < l; i++) {
            this.children[i].updateMatrixWorld(force);
          }
        }
        updateMatrix() {
          this.matrix.compose(this.quaternion, this.position, this.scale);
          this.worldMatrixNeedsUpdate = true;
        }
        traverse(callback) {
          if (callback(this)) return;
          for (let i = 0, l = this.children.length; i < l; i++) {
            this.children[i].traverse(callback);
          }
        }
        decompose() {
          this.matrix.decompose(this.quaternion._target, this.position, this.scale);
          this.rotation.fromQuaternion(this.quaternion);
        }
        lookAt(target, invert4 = false) {
          if (invert4) this.matrix.lookAt(this.position, target, this.up);
          else this.matrix.lookAt(target, this.position, this.up);
          this.matrix.getRotation(this.quaternion._target);
          this.rotation.fromQuaternion(this.quaternion);
        }
      };
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/core/Camera.js
  var tempMat4, tempVec3a, tempVec3b, Camera;
  var init_Camera = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/core/Camera.js"() {
      init_Transform();
      init_Mat4();
      init_Vec3();
      tempMat4 = /* @__PURE__ */ new Mat4();
      tempVec3a = /* @__PURE__ */ new Vec3();
      tempVec3b = /* @__PURE__ */ new Vec3();
      Camera = class extends Transform {
        constructor(gl, { near = 0.1, far = 100, fov = 45, aspect = 1, left, right, bottom, top, zoom = 1 } = {}) {
          super();
          Object.assign(this, { near, far, fov, aspect, left, right, bottom, top, zoom });
          this.projectionMatrix = new Mat4();
          this.viewMatrix = new Mat4();
          this.projectionViewMatrix = new Mat4();
          this.worldPosition = new Vec3();
          this.type = left || right ? "orthographic" : "perspective";
          if (this.type === "orthographic") this.orthographic();
          else this.perspective();
        }
        perspective({ near = this.near, far = this.far, fov = this.fov, aspect = this.aspect } = {}) {
          Object.assign(this, { near, far, fov, aspect });
          this.projectionMatrix.fromPerspective({ fov: fov * (Math.PI / 180), aspect, near, far });
          this.type = "perspective";
          return this;
        }
        orthographic({
          near = this.near,
          far = this.far,
          left = this.left || -1,
          right = this.right || 1,
          bottom = this.bottom || -1,
          top = this.top || 1,
          zoom = this.zoom
        } = {}) {
          Object.assign(this, { near, far, left, right, bottom, top, zoom });
          left /= zoom;
          right /= zoom;
          bottom /= zoom;
          top /= zoom;
          this.projectionMatrix.fromOrthogonal({ left, right, bottom, top, near, far });
          this.type = "orthographic";
          return this;
        }
        updateMatrixWorld() {
          super.updateMatrixWorld();
          this.viewMatrix.inverse(this.worldMatrix);
          this.worldMatrix.getTranslation(this.worldPosition);
          this.projectionViewMatrix.multiply(this.projectionMatrix, this.viewMatrix);
          return this;
        }
        lookAt(target) {
          super.lookAt(target, true);
          return this;
        }
        // Project 3D coordinate to 2D point
        project(v) {
          v.applyMatrix4(this.viewMatrix);
          v.applyMatrix4(this.projectionMatrix);
          return this;
        }
        // Unproject 2D point to 3D coordinate
        unproject(v) {
          v.applyMatrix4(tempMat4.inverse(this.projectionMatrix));
          v.applyMatrix4(this.worldMatrix);
          return this;
        }
        updateFrustum() {
          if (!this.frustum) {
            this.frustum = [new Vec3(), new Vec3(), new Vec3(), new Vec3(), new Vec3(), new Vec3()];
          }
          const m = this.projectionViewMatrix;
          this.frustum[0].set(m[3] - m[0], m[7] - m[4], m[11] - m[8]).constant = m[15] - m[12];
          this.frustum[1].set(m[3] + m[0], m[7] + m[4], m[11] + m[8]).constant = m[15] + m[12];
          this.frustum[2].set(m[3] + m[1], m[7] + m[5], m[11] + m[9]).constant = m[15] + m[13];
          this.frustum[3].set(m[3] - m[1], m[7] - m[5], m[11] - m[9]).constant = m[15] - m[13];
          this.frustum[4].set(m[3] - m[2], m[7] - m[6], m[11] - m[10]).constant = m[15] - m[14];
          this.frustum[5].set(m[3] + m[2], m[7] + m[6], m[11] + m[10]).constant = m[15] + m[14];
          for (let i = 0; i < 6; i++) {
            const invLen = 1 / this.frustum[i].distance();
            this.frustum[i].multiply(invLen);
            this.frustum[i].constant *= invLen;
          }
        }
        frustumIntersectsMesh(node, worldMatrix = node.worldMatrix) {
          if (!node.geometry.attributes.position) return true;
          if (!node.geometry.bounds || node.geometry.bounds.radius === Infinity) node.geometry.computeBoundingSphere();
          if (!node.geometry.bounds) return true;
          const center = tempVec3a;
          center.copy(node.geometry.bounds.center);
          center.applyMatrix4(worldMatrix);
          const radius = node.geometry.bounds.radius * worldMatrix.getMaxScaleOnAxis();
          return this.frustumIntersectsSphere(center, radius);
        }
        frustumIntersectsSphere(center, radius) {
          const normal = tempVec3b;
          for (let i = 0; i < 6; i++) {
            const plane = this.frustum[i];
            const distance3 = normal.copy(plane).dot(center) + plane.constant;
            if (distance3 < -radius) return false;
          }
          return true;
        }
      };
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/math/functions/Mat3Func.js
  function fromMat4(out, a) {
    out[0] = a[0];
    out[1] = a[1];
    out[2] = a[2];
    out[3] = a[4];
    out[4] = a[5];
    out[5] = a[6];
    out[6] = a[8];
    out[7] = a[9];
    out[8] = a[10];
    return out;
  }
  function fromQuat2(out, q) {
    let x = q[0], y = q[1], z = q[2], w = q[3];
    let x2 = x + x;
    let y2 = y + y;
    let z2 = z + z;
    let xx = x * x2;
    let yx = y * x2;
    let yy = y * y2;
    let zx = z * x2;
    let zy = z * y2;
    let zz = z * z2;
    let wx = w * x2;
    let wy = w * y2;
    let wz = w * z2;
    out[0] = 1 - yy - zz;
    out[3] = yx - wz;
    out[6] = zx + wy;
    out[1] = yx + wz;
    out[4] = 1 - xx - zz;
    out[7] = zy - wx;
    out[2] = zx - wy;
    out[5] = zy + wx;
    out[8] = 1 - xx - yy;
    return out;
  }
  function copy5(out, a) {
    out[0] = a[0];
    out[1] = a[1];
    out[2] = a[2];
    out[3] = a[3];
    out[4] = a[4];
    out[5] = a[5];
    out[6] = a[6];
    out[7] = a[7];
    out[8] = a[8];
    return out;
  }
  function set5(out, m00, m01, m02, m10, m11, m12, m20, m21, m22) {
    out[0] = m00;
    out[1] = m01;
    out[2] = m02;
    out[3] = m10;
    out[4] = m11;
    out[5] = m12;
    out[6] = m20;
    out[7] = m21;
    out[8] = m22;
    return out;
  }
  function identity3(out) {
    out[0] = 1;
    out[1] = 0;
    out[2] = 0;
    out[3] = 0;
    out[4] = 1;
    out[5] = 0;
    out[6] = 0;
    out[7] = 0;
    out[8] = 1;
    return out;
  }
  function invert3(out, a) {
    let a00 = a[0], a01 = a[1], a02 = a[2];
    let a10 = a[3], a11 = a[4], a12 = a[5];
    let a20 = a[6], a21 = a[7], a22 = a[8];
    let b01 = a22 * a11 - a12 * a21;
    let b11 = -a22 * a10 + a12 * a20;
    let b21 = a21 * a10 - a11 * a20;
    let det = a00 * b01 + a01 * b11 + a02 * b21;
    if (!det) {
      return null;
    }
    det = 1 / det;
    out[0] = b01 * det;
    out[1] = (-a22 * a01 + a02 * a21) * det;
    out[2] = (a12 * a01 - a02 * a11) * det;
    out[3] = b11 * det;
    out[4] = (a22 * a00 - a02 * a20) * det;
    out[5] = (-a12 * a00 + a02 * a10) * det;
    out[6] = b21 * det;
    out[7] = (-a21 * a00 + a01 * a20) * det;
    out[8] = (a11 * a00 - a01 * a10) * det;
    return out;
  }
  function multiply4(out, a, b) {
    let a00 = a[0], a01 = a[1], a02 = a[2];
    let a10 = a[3], a11 = a[4], a12 = a[5];
    let a20 = a[6], a21 = a[7], a22 = a[8];
    let b00 = b[0], b01 = b[1], b02 = b[2];
    let b10 = b[3], b11 = b[4], b12 = b[5];
    let b20 = b[6], b21 = b[7], b22 = b[8];
    out[0] = b00 * a00 + b01 * a10 + b02 * a20;
    out[1] = b00 * a01 + b01 * a11 + b02 * a21;
    out[2] = b00 * a02 + b01 * a12 + b02 * a22;
    out[3] = b10 * a00 + b11 * a10 + b12 * a20;
    out[4] = b10 * a01 + b11 * a11 + b12 * a21;
    out[5] = b10 * a02 + b11 * a12 + b12 * a22;
    out[6] = b20 * a00 + b21 * a10 + b22 * a20;
    out[7] = b20 * a01 + b21 * a11 + b22 * a21;
    out[8] = b20 * a02 + b21 * a12 + b22 * a22;
    return out;
  }
  function translate2(out, a, v) {
    let a00 = a[0], a01 = a[1], a02 = a[2], a10 = a[3], a11 = a[4], a12 = a[5], a20 = a[6], a21 = a[7], a22 = a[8], x = v[0], y = v[1];
    out[0] = a00;
    out[1] = a01;
    out[2] = a02;
    out[3] = a10;
    out[4] = a11;
    out[5] = a12;
    out[6] = x * a00 + y * a10 + a20;
    out[7] = x * a01 + y * a11 + a21;
    out[8] = x * a02 + y * a12 + a22;
    return out;
  }
  function rotate2(out, a, rad) {
    let a00 = a[0], a01 = a[1], a02 = a[2], a10 = a[3], a11 = a[4], a12 = a[5], a20 = a[6], a21 = a[7], a22 = a[8], s = Math.sin(rad), c = Math.cos(rad);
    out[0] = c * a00 + s * a10;
    out[1] = c * a01 + s * a11;
    out[2] = c * a02 + s * a12;
    out[3] = c * a10 - s * a00;
    out[4] = c * a11 - s * a01;
    out[5] = c * a12 - s * a02;
    out[6] = a20;
    out[7] = a21;
    out[8] = a22;
    return out;
  }
  function scale4(out, a, v) {
    let x = v[0], y = v[1];
    out[0] = x * a[0];
    out[1] = x * a[1];
    out[2] = x * a[2];
    out[3] = y * a[3];
    out[4] = y * a[4];
    out[5] = y * a[5];
    out[6] = a[6];
    out[7] = a[7];
    out[8] = a[8];
    return out;
  }
  function normalFromMat4(out, a) {
    let a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
    let a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
    let a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
    let a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];
    let b00 = a00 * a11 - a01 * a10;
    let b01 = a00 * a12 - a02 * a10;
    let b02 = a00 * a13 - a03 * a10;
    let b03 = a01 * a12 - a02 * a11;
    let b04 = a01 * a13 - a03 * a11;
    let b05 = a02 * a13 - a03 * a12;
    let b06 = a20 * a31 - a21 * a30;
    let b07 = a20 * a32 - a22 * a30;
    let b08 = a20 * a33 - a23 * a30;
    let b09 = a21 * a32 - a22 * a31;
    let b10 = a21 * a33 - a23 * a31;
    let b11 = a22 * a33 - a23 * a32;
    let det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
    if (!det) {
      return null;
    }
    det = 1 / det;
    out[0] = (a11 * b11 - a12 * b10 + a13 * b09) * det;
    out[1] = (a12 * b08 - a10 * b11 - a13 * b07) * det;
    out[2] = (a10 * b10 - a11 * b08 + a13 * b06) * det;
    out[3] = (a02 * b10 - a01 * b11 - a03 * b09) * det;
    out[4] = (a00 * b11 - a02 * b08 + a03 * b07) * det;
    out[5] = (a01 * b08 - a00 * b10 - a03 * b06) * det;
    out[6] = (a31 * b05 - a32 * b04 + a33 * b03) * det;
    out[7] = (a32 * b02 - a30 * b05 - a33 * b01) * det;
    out[8] = (a30 * b04 - a31 * b02 + a33 * b00) * det;
    return out;
  }
  var init_Mat3Func = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/math/functions/Mat3Func.js"() {
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/math/Mat3.js
  var Mat3;
  var init_Mat3 = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/math/Mat3.js"() {
      init_Mat3Func();
      Mat3 = class extends Array {
        constructor(m00 = 1, m01 = 0, m02 = 0, m10 = 0, m11 = 1, m12 = 0, m20 = 0, m21 = 0, m22 = 1) {
          super(m00, m01, m02, m10, m11, m12, m20, m21, m22);
          return this;
        }
        set(m00, m01, m02, m10, m11, m12, m20, m21, m22) {
          if (m00.length) return this.copy(m00);
          set5(this, m00, m01, m02, m10, m11, m12, m20, m21, m22);
          return this;
        }
        translate(v, m = this) {
          translate2(this, m, v);
          return this;
        }
        rotate(v, m = this) {
          rotate2(this, m, v);
          return this;
        }
        scale(v, m = this) {
          scale4(this, m, v);
          return this;
        }
        multiply(ma, mb) {
          if (mb) {
            multiply4(this, ma, mb);
          } else {
            multiply4(this, this, ma);
          }
          return this;
        }
        identity() {
          identity3(this);
          return this;
        }
        copy(m) {
          copy5(this, m);
          return this;
        }
        fromMatrix4(m) {
          fromMat4(this, m);
          return this;
        }
        fromQuaternion(q) {
          fromQuat2(this, q);
          return this;
        }
        fromBasis(vec3a, vec3b, vec3c) {
          this.set(vec3a[0], vec3a[1], vec3a[2], vec3b[0], vec3b[1], vec3b[2], vec3c[0], vec3c[1], vec3c[2]);
          return this;
        }
        inverse(m = this) {
          invert3(this, m);
          return this;
        }
        getNormalMatrix(m) {
          normalFromMat4(this, m);
          return this;
        }
      };
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/core/Mesh.js
  var ID4, Mesh;
  var init_Mesh = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/core/Mesh.js"() {
      init_Transform();
      init_Mat3();
      init_Mat4();
      ID4 = 0;
      Mesh = class extends Transform {
        constructor(gl, { geometry, program, mode = gl.TRIANGLES, frustumCulled = true, renderOrder = 0 } = {}) {
          super();
          if (!gl.canvas) console.error("gl not passed as first argument to Mesh");
          this.gl = gl;
          this.id = ID4++;
          this.geometry = geometry;
          this.program = program;
          this.mode = mode;
          this.frustumCulled = frustumCulled;
          this.renderOrder = renderOrder;
          this.modelViewMatrix = new Mat4();
          this.normalMatrix = new Mat3();
          this.beforeRenderCallbacks = [];
          this.afterRenderCallbacks = [];
        }
        onBeforeRender(f) {
          this.beforeRenderCallbacks.push(f);
          return this;
        }
        onAfterRender(f) {
          this.afterRenderCallbacks.push(f);
          return this;
        }
        draw({ camera } = {}) {
          if (camera) {
            if (!this.program.uniforms.modelMatrix) {
              Object.assign(this.program.uniforms, {
                modelMatrix: { value: null },
                viewMatrix: { value: null },
                modelViewMatrix: { value: null },
                normalMatrix: { value: null },
                projectionMatrix: { value: null },
                cameraPosition: { value: null }
              });
            }
            this.program.uniforms.projectionMatrix.value = camera.projectionMatrix;
            this.program.uniforms.cameraPosition.value = camera.worldPosition;
            this.program.uniforms.viewMatrix.value = camera.viewMatrix;
            this.modelViewMatrix.multiply(camera.viewMatrix, this.worldMatrix);
            this.normalMatrix.getNormalMatrix(this.modelViewMatrix);
            this.program.uniforms.modelMatrix.value = this.worldMatrix;
            this.program.uniforms.modelViewMatrix.value = this.modelViewMatrix;
            this.program.uniforms.normalMatrix.value = this.normalMatrix;
          }
          this.beforeRenderCallbacks.forEach((f) => f && f({ mesh: this, camera }));
          let flipFaces = this.program.cullFace && this.worldMatrix.determinant() < 0;
          this.program.use({ flipFaces });
          this.geometry.draw({ mode: this.mode, program: this.program });
          this.afterRenderCallbacks.forEach((f) => f && f({ mesh: this, camera }));
        }
      };
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/core/Texture.js
  function isPowerOf2(value) {
    return (value & value - 1) === 0;
  }
  var emptyPixel, ID5, Texture;
  var init_Texture = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/core/Texture.js"() {
      emptyPixel = new Uint8Array(4);
      ID5 = 1;
      Texture = class {
        constructor(gl, {
          image,
          target = gl.TEXTURE_2D,
          type: type2 = gl.UNSIGNED_BYTE,
          format = gl.RGBA,
          internalFormat = format,
          wrapS = gl.CLAMP_TO_EDGE,
          wrapT = gl.CLAMP_TO_EDGE,
          generateMipmaps = true,
          minFilter = generateMipmaps ? gl.NEAREST_MIPMAP_LINEAR : gl.LINEAR,
          magFilter = gl.LINEAR,
          premultiplyAlpha = false,
          unpackAlignment = 4,
          flipY = target == gl.TEXTURE_2D ? true : false,
          anisotropy = 0,
          level = 0,
          width,
          // used for RenderTargets or Data Textures
          height = width
        } = {}) {
          this.gl = gl;
          this.id = ID5++;
          this.image = image;
          this.target = target;
          this.type = type2;
          this.format = format;
          this.internalFormat = internalFormat;
          this.minFilter = minFilter;
          this.magFilter = magFilter;
          this.wrapS = wrapS;
          this.wrapT = wrapT;
          this.generateMipmaps = generateMipmaps;
          this.premultiplyAlpha = premultiplyAlpha;
          this.unpackAlignment = unpackAlignment;
          this.flipY = flipY;
          this.anisotropy = Math.min(anisotropy, this.gl.renderer.parameters.maxAnisotropy);
          this.level = level;
          this.width = width;
          this.height = height;
          this.texture = this.gl.createTexture();
          this.store = {
            image: null
          };
          this.glState = this.gl.renderer.state;
          this.state = {};
          this.state.minFilter = this.gl.NEAREST_MIPMAP_LINEAR;
          this.state.magFilter = this.gl.LINEAR;
          this.state.wrapS = this.gl.REPEAT;
          this.state.wrapT = this.gl.REPEAT;
          this.state.anisotropy = 0;
        }
        bind() {
          if (this.glState.textureUnits[this.glState.activeTextureUnit] === this.id) return;
          this.gl.bindTexture(this.target, this.texture);
          this.glState.textureUnits[this.glState.activeTextureUnit] = this.id;
        }
        update(textureUnit = 0) {
          const needsUpdate = !(this.image === this.store.image && !this.needsUpdate);
          if (needsUpdate || this.glState.textureUnits[textureUnit] !== this.id) {
            this.gl.renderer.activeTexture(textureUnit);
            this.bind();
          }
          if (!needsUpdate) return;
          this.needsUpdate = false;
          if (this.flipY !== this.glState.flipY) {
            this.gl.pixelStorei(this.gl.UNPACK_FLIP_Y_WEBGL, this.flipY);
            this.glState.flipY = this.flipY;
          }
          if (this.premultiplyAlpha !== this.glState.premultiplyAlpha) {
            this.gl.pixelStorei(this.gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, this.premultiplyAlpha);
            this.glState.premultiplyAlpha = this.premultiplyAlpha;
          }
          if (this.unpackAlignment !== this.glState.unpackAlignment) {
            this.gl.pixelStorei(this.gl.UNPACK_ALIGNMENT, this.unpackAlignment);
            this.glState.unpackAlignment = this.unpackAlignment;
          }
          if (this.minFilter !== this.state.minFilter) {
            this.gl.texParameteri(this.target, this.gl.TEXTURE_MIN_FILTER, this.minFilter);
            this.state.minFilter = this.minFilter;
          }
          if (this.magFilter !== this.state.magFilter) {
            this.gl.texParameteri(this.target, this.gl.TEXTURE_MAG_FILTER, this.magFilter);
            this.state.magFilter = this.magFilter;
          }
          if (this.wrapS !== this.state.wrapS) {
            this.gl.texParameteri(this.target, this.gl.TEXTURE_WRAP_S, this.wrapS);
            this.state.wrapS = this.wrapS;
          }
          if (this.wrapT !== this.state.wrapT) {
            this.gl.texParameteri(this.target, this.gl.TEXTURE_WRAP_T, this.wrapT);
            this.state.wrapT = this.wrapT;
          }
          if (this.anisotropy && this.anisotropy !== this.state.anisotropy) {
            this.gl.texParameterf(
              this.target,
              this.gl.renderer.getExtension("EXT_texture_filter_anisotropic").TEXTURE_MAX_ANISOTROPY_EXT,
              this.anisotropy
            );
            this.state.anisotropy = this.anisotropy;
          }
          if (this.image) {
            if (this.image.width) {
              this.width = this.image.width;
              this.height = this.image.height;
            }
            if (this.target === this.gl.TEXTURE_CUBE_MAP) {
              for (let i = 0; i < 6; i++) {
                this.gl.texImage2D(
                  this.gl.TEXTURE_CUBE_MAP_POSITIVE_X + i,
                  this.level,
                  this.internalFormat,
                  this.format,
                  this.type,
                  this.image[i]
                );
              }
            } else if (ArrayBuffer.isView(this.image)) {
              this.gl.texImage2D(this.target, this.level, this.internalFormat, this.width, this.height, 0, this.format, this.type, this.image);
            } else if (this.image.isCompressedTexture) {
              for (let level = 0; level < this.image.length; level++) {
                this.gl.compressedTexImage2D(
                  this.target,
                  level,
                  this.internalFormat,
                  this.image[level].width,
                  this.image[level].height,
                  0,
                  this.image[level].data
                );
              }
            } else {
              this.gl.texImage2D(this.target, this.level, this.internalFormat, this.format, this.type, this.image);
            }
            if (this.generateMipmaps) {
              if (!this.gl.renderer.isWebgl2 && (!isPowerOf2(this.image.width) || !isPowerOf2(this.image.height))) {
                this.generateMipmaps = false;
                this.wrapS = this.wrapT = this.gl.CLAMP_TO_EDGE;
                this.minFilter = this.gl.LINEAR;
              } else {
                this.gl.generateMipmap(this.target);
              }
            }
            this.onUpdate && this.onUpdate();
          } else {
            if (this.target === this.gl.TEXTURE_CUBE_MAP) {
              for (let i = 0; i < 6; i++) {
                this.gl.texImage2D(
                  this.gl.TEXTURE_CUBE_MAP_POSITIVE_X + i,
                  0,
                  this.gl.RGBA,
                  1,
                  1,
                  0,
                  this.gl.RGBA,
                  this.gl.UNSIGNED_BYTE,
                  emptyPixel
                );
              }
            } else if (this.width) {
              this.gl.texImage2D(this.target, this.level, this.internalFormat, this.width, this.height, 0, this.format, this.type, null);
            } else {
              this.gl.texImage2D(this.target, 0, this.gl.RGBA, 1, 1, 0, this.gl.RGBA, this.gl.UNSIGNED_BYTE, emptyPixel);
            }
          }
          this.store.image = this.image;
        }
      };
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/core/RenderTarget.js
  var RenderTarget;
  var init_RenderTarget = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/core/RenderTarget.js"() {
      init_Texture();
      RenderTarget = class {
        constructor(gl, {
          width = gl.canvas.width,
          height = gl.canvas.height,
          target = gl.FRAMEBUFFER,
          color = 1,
          // number of color attachments
          depth = true,
          stencil = false,
          depthTexture = false,
          // note - stencil breaks
          wrapS = gl.CLAMP_TO_EDGE,
          wrapT = gl.CLAMP_TO_EDGE,
          minFilter = gl.LINEAR,
          magFilter = minFilter,
          type: type2 = gl.UNSIGNED_BYTE,
          format = gl.RGBA,
          internalFormat = format,
          unpackAlignment,
          premultiplyAlpha
        } = {}) {
          this.gl = gl;
          this.width = width;
          this.height = height;
          this.depth = depth;
          this.buffer = this.gl.createFramebuffer();
          this.target = target;
          this.gl.renderer.bindFramebuffer(this);
          this.textures = [];
          const drawBuffers = [];
          for (let i = 0; i < color; i++) {
            this.textures.push(
              new Texture(gl, {
                width,
                height,
                wrapS,
                wrapT,
                minFilter,
                magFilter,
                type: type2,
                format,
                internalFormat,
                unpackAlignment,
                premultiplyAlpha,
                flipY: false,
                generateMipmaps: false
              })
            );
            this.textures[i].update();
            this.gl.framebufferTexture2D(
              this.target,
              this.gl.COLOR_ATTACHMENT0 + i,
              this.gl.TEXTURE_2D,
              this.textures[i].texture,
              0
              /* level */
            );
            drawBuffers.push(this.gl.COLOR_ATTACHMENT0 + i);
          }
          if (drawBuffers.length > 1) this.gl.renderer.drawBuffers(drawBuffers);
          this.texture = this.textures[0];
          if (depthTexture && (this.gl.renderer.isWebgl2 || this.gl.renderer.getExtension("WEBGL_depth_texture"))) {
            this.depthTexture = new Texture(gl, {
              width,
              height,
              minFilter: this.gl.NEAREST,
              magFilter: this.gl.NEAREST,
              format: this.gl.DEPTH_COMPONENT,
              internalFormat: gl.renderer.isWebgl2 ? this.gl.DEPTH_COMPONENT16 : this.gl.DEPTH_COMPONENT,
              type: this.gl.UNSIGNED_INT
            });
            this.depthTexture.update();
            this.gl.framebufferTexture2D(
              this.target,
              this.gl.DEPTH_ATTACHMENT,
              this.gl.TEXTURE_2D,
              this.depthTexture.texture,
              0
              /* level */
            );
          } else {
            if (depth && !stencil) {
              this.depthBuffer = this.gl.createRenderbuffer();
              this.gl.bindRenderbuffer(this.gl.RENDERBUFFER, this.depthBuffer);
              this.gl.renderbufferStorage(this.gl.RENDERBUFFER, this.gl.DEPTH_COMPONENT16, width, height);
              this.gl.framebufferRenderbuffer(this.target, this.gl.DEPTH_ATTACHMENT, this.gl.RENDERBUFFER, this.depthBuffer);
            }
            if (stencil && !depth) {
              this.stencilBuffer = this.gl.createRenderbuffer();
              this.gl.bindRenderbuffer(this.gl.RENDERBUFFER, this.stencilBuffer);
              this.gl.renderbufferStorage(this.gl.RENDERBUFFER, this.gl.STENCIL_INDEX8, width, height);
              this.gl.framebufferRenderbuffer(this.target, this.gl.STENCIL_ATTACHMENT, this.gl.RENDERBUFFER, this.stencilBuffer);
            }
            if (depth && stencil) {
              this.depthStencilBuffer = this.gl.createRenderbuffer();
              this.gl.bindRenderbuffer(this.gl.RENDERBUFFER, this.depthStencilBuffer);
              this.gl.renderbufferStorage(this.gl.RENDERBUFFER, this.gl.DEPTH_STENCIL, width, height);
              this.gl.framebufferRenderbuffer(this.target, this.gl.DEPTH_STENCIL_ATTACHMENT, this.gl.RENDERBUFFER, this.depthStencilBuffer);
            }
          }
          this.gl.renderer.bindFramebuffer({ target: this.target });
        }
        setSize(width, height) {
          if (this.width === width && this.height === height) return;
          this.width = width;
          this.height = height;
          this.gl.renderer.bindFramebuffer(this);
          for (let i = 0; i < this.textures.length; i++) {
            this.textures[i].width = width;
            this.textures[i].height = height;
            this.textures[i].needsUpdate = true;
            this.textures[i].update();
            this.gl.framebufferTexture2D(
              this.target,
              this.gl.COLOR_ATTACHMENT0 + i,
              this.gl.TEXTURE_2D,
              this.textures[i].texture,
              0
              /* level */
            );
          }
          if (this.depthTexture) {
            this.depthTexture.width = width;
            this.depthTexture.height = height;
            this.depthTexture.needsUpdate = true;
            this.depthTexture.update();
            this.gl.framebufferTexture2D(
              this.target,
              this.gl.DEPTH_ATTACHMENT,
              this.gl.TEXTURE_2D,
              this.depthTexture.texture,
              0
              /* level */
            );
          } else {
            if (this.depthBuffer) {
              this.gl.bindRenderbuffer(this.gl.RENDERBUFFER, this.depthBuffer);
              this.gl.renderbufferStorage(this.gl.RENDERBUFFER, this.gl.DEPTH_COMPONENT16, width, height);
            }
            if (this.stencilBuffer) {
              this.gl.bindRenderbuffer(this.gl.RENDERBUFFER, this.stencilBuffer);
              this.gl.renderbufferStorage(this.gl.RENDERBUFFER, this.gl.STENCIL_INDEX8, width, height);
            }
            if (this.depthStencilBuffer) {
              this.gl.bindRenderbuffer(this.gl.RENDERBUFFER, this.depthStencilBuffer);
              this.gl.renderbufferStorage(this.gl.RENDERBUFFER, this.gl.DEPTH_STENCIL, width, height);
            }
          }
          this.gl.renderer.bindFramebuffer({ target: this.target });
        }
      };
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/math/functions/ColorFunc.js
  function hexToRGB(hex) {
    if (hex.length === 4) hex = hex[0] + hex[1] + hex[1] + hex[2] + hex[2] + hex[3] + hex[3];
    const rgb = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    if (!rgb) console.warn(`Unable to convert hex string ${hex} to rgb values`);
    return [parseInt(rgb[1], 16) / 255, parseInt(rgb[2], 16) / 255, parseInt(rgb[3], 16) / 255];
  }
  function numberToRGB(num) {
    num = parseInt(num);
    return [(num >> 16 & 255) / 255, (num >> 8 & 255) / 255, (num & 255) / 255];
  }
  function parseColor(color) {
    if (color === void 0) return [0, 0, 0];
    if (arguments.length === 3) return arguments;
    if (!isNaN(color)) return numberToRGB(color);
    if (color[0] === "#") return hexToRGB(color);
    if (NAMES[color.toLowerCase()]) return hexToRGB(NAMES[color.toLowerCase()]);
    console.warn("Color format not recognised");
    return [0, 0, 0];
  }
  var NAMES;
  var init_ColorFunc = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/math/functions/ColorFunc.js"() {
      NAMES = {
        black: "#000000",
        white: "#ffffff",
        red: "#ff0000",
        green: "#00ff00",
        blue: "#0000ff",
        fuchsia: "#ff00ff",
        cyan: "#00ffff",
        yellow: "#ffff00",
        orange: "#ff8000"
      };
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/math/Color.js
  var Color;
  var init_Color = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/math/Color.js"() {
      init_ColorFunc();
      Color = class extends Array {
        constructor(color) {
          if (Array.isArray(color)) return super(...color);
          return super(...parseColor(...arguments));
        }
        get r() {
          return this[0];
        }
        get g() {
          return this[1];
        }
        get b() {
          return this[2];
        }
        set r(v) {
          this[0] = v;
        }
        set g(v) {
          this[1] = v;
        }
        set b(v) {
          this[2] = v;
        }
        set(color) {
          if (Array.isArray(color)) return this.copy(color);
          return this.copy(parseColor(...arguments));
        }
        copy(v) {
          this[0] = v[0];
          this[1] = v[1];
          this[2] = v[2];
          return this;
        }
      };
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/math/functions/Vec2Func.js
  function copy6(out, a) {
    out[0] = a[0];
    out[1] = a[1];
    return out;
  }
  function set6(out, x, y) {
    out[0] = x;
    out[1] = y;
    return out;
  }
  function add4(out, a, b) {
    out[0] = a[0] + b[0];
    out[1] = a[1] + b[1];
    return out;
  }
  function subtract3(out, a, b) {
    out[0] = a[0] - b[0];
    out[1] = a[1] - b[1];
    return out;
  }
  function multiply5(out, a, b) {
    out[0] = a[0] * b[0];
    out[1] = a[1] * b[1];
    return out;
  }
  function divide2(out, a, b) {
    out[0] = a[0] / b[0];
    out[1] = a[1] / b[1];
    return out;
  }
  function scale5(out, a, b) {
    out[0] = a[0] * b;
    out[1] = a[1] * b;
    return out;
  }
  function distance2(a, b) {
    var x = b[0] - a[0], y = b[1] - a[1];
    return Math.sqrt(x * x + y * y);
  }
  function squaredDistance2(a, b) {
    var x = b[0] - a[0], y = b[1] - a[1];
    return x * x + y * y;
  }
  function length3(a) {
    var x = a[0], y = a[1];
    return Math.sqrt(x * x + y * y);
  }
  function squaredLength2(a) {
    var x = a[0], y = a[1];
    return x * x + y * y;
  }
  function negate2(out, a) {
    out[0] = -a[0];
    out[1] = -a[1];
    return out;
  }
  function inverse2(out, a) {
    out[0] = 1 / a[0];
    out[1] = 1 / a[1];
    return out;
  }
  function normalize4(out, a) {
    var x = a[0], y = a[1];
    var len = x * x + y * y;
    if (len > 0) {
      len = 1 / Math.sqrt(len);
    }
    out[0] = a[0] * len;
    out[1] = a[1] * len;
    return out;
  }
  function dot4(a, b) {
    return a[0] * b[0] + a[1] * b[1];
  }
  function cross2(a, b) {
    return a[0] * b[1] - a[1] * b[0];
  }
  function lerp3(out, a, b, t) {
    var ax = a[0], ay = a[1];
    out[0] = ax + t * (b[0] - ax);
    out[1] = ay + t * (b[1] - ay);
    return out;
  }
  function transformMat32(out, a, m) {
    var x = a[0], y = a[1];
    out[0] = m[0] * x + m[3] * y + m[6];
    out[1] = m[1] * x + m[4] * y + m[7];
    return out;
  }
  function transformMat42(out, a, m) {
    let x = a[0];
    let y = a[1];
    out[0] = m[0] * x + m[4] * y + m[12];
    out[1] = m[1] * x + m[5] * y + m[13];
    return out;
  }
  function exactEquals2(a, b) {
    return a[0] === b[0] && a[1] === b[1];
  }
  var init_Vec2Func = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/math/functions/Vec2Func.js"() {
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/math/Vec2.js
  var Vec2;
  var init_Vec2 = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/math/Vec2.js"() {
      init_Vec2Func();
      Vec2 = class _Vec2 extends Array {
        constructor(x = 0, y = x) {
          super(x, y);
          return this;
        }
        get x() {
          return this[0];
        }
        get y() {
          return this[1];
        }
        set x(v) {
          this[0] = v;
        }
        set y(v) {
          this[1] = v;
        }
        set(x, y = x) {
          if (x.length) return this.copy(x);
          set6(this, x, y);
          return this;
        }
        copy(v) {
          copy6(this, v);
          return this;
        }
        add(va, vb) {
          if (vb) add4(this, va, vb);
          else add4(this, this, va);
          return this;
        }
        sub(va, vb) {
          if (vb) subtract3(this, va, vb);
          else subtract3(this, this, va);
          return this;
        }
        multiply(v) {
          if (v.length) multiply5(this, this, v);
          else scale5(this, this, v);
          return this;
        }
        divide(v) {
          if (v.length) divide2(this, this, v);
          else scale5(this, this, 1 / v);
          return this;
        }
        inverse(v = this) {
          inverse2(this, v);
          return this;
        }
        // Can't use 'length' as Array.prototype uses it
        len() {
          return length3(this);
        }
        distance(v) {
          if (v) return distance2(this, v);
          else return length3(this);
        }
        squaredLen() {
          return this.squaredDistance();
        }
        squaredDistance(v) {
          if (v) return squaredDistance2(this, v);
          else return squaredLength2(this);
        }
        negate(v = this) {
          negate2(this, v);
          return this;
        }
        cross(va, vb) {
          if (vb) return cross2(va, vb);
          return cross2(this, va);
        }
        scale(v) {
          scale5(this, this, v);
          return this;
        }
        normalize() {
          normalize4(this, this);
          return this;
        }
        dot(v) {
          return dot4(this, v);
        }
        equals(v) {
          return exactEquals2(this, v);
        }
        applyMatrix3(mat3) {
          transformMat32(this, this, mat3);
          return this;
        }
        applyMatrix4(mat4) {
          transformMat42(this, this, mat4);
          return this;
        }
        lerp(v, a) {
          lerp3(this, this, v, a);
          return this;
        }
        clone() {
          return new _Vec2(this[0], this[1]);
        }
        fromArray(a, o = 0) {
          this[0] = a[o];
          this[1] = a[o + 1];
          return this;
        }
        toArray(a = [], o = 0) {
          a[o] = this[0];
          a[o + 1] = this[1];
          return a;
        }
      };
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/math/Vec4.js
  var Vec4;
  var init_Vec4 = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/math/Vec4.js"() {
      init_Vec4Func();
      Vec4 = class extends Array {
        constructor(x = 0, y = x, z = x, w = x) {
          super(x, y, z, w);
          return this;
        }
        get x() {
          return this[0];
        }
        get y() {
          return this[1];
        }
        get z() {
          return this[2];
        }
        get w() {
          return this[3];
        }
        set x(v) {
          this[0] = v;
        }
        set y(v) {
          this[1] = v;
        }
        set z(v) {
          this[2] = v;
        }
        set w(v) {
          this[3] = v;
        }
        set(x, y = x, z = x, w = x) {
          if (x.length) return this.copy(x);
          set2(this, x, y, z, w);
          return this;
        }
        copy(v) {
          copy2(this, v);
          return this;
        }
        normalize() {
          normalize2(this, this);
          return this;
        }
        multiply(v) {
          scale2(this, this, v);
          return this;
        }
        dot(v) {
          return dot2(this, v);
        }
        fromArray(a, o = 0) {
          this[0] = a[o];
          this[1] = a[o + 1];
          this[2] = a[o + 2];
          this[3] = a[o + 3];
          return this;
        }
        toArray(a = [], o = 0) {
          a[o] = this[0];
          a[o + 1] = this[1];
          a[o + 2] = this[2];
          a[o + 3] = this[3];
          return a;
        }
      };
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/extras/Plane.js
  var Plane;
  var init_Plane = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/extras/Plane.js"() {
      init_Geometry();
      Plane = class _Plane extends Geometry {
        constructor(gl, { width = 1, height = 1, widthSegments = 1, heightSegments = 1, attributes = {} } = {}) {
          const wSegs = widthSegments;
          const hSegs = heightSegments;
          const num = (wSegs + 1) * (hSegs + 1);
          const numIndices = wSegs * hSegs * 6;
          const position = new Float32Array(num * 3);
          const normal = new Float32Array(num * 3);
          const uv = new Float32Array(num * 2);
          const index = numIndices > 65536 ? new Uint32Array(numIndices) : new Uint16Array(numIndices);
          _Plane.buildPlane(position, normal, uv, index, width, height, 0, wSegs, hSegs);
          Object.assign(attributes, {
            position: { size: 3, data: position },
            normal: { size: 3, data: normal },
            uv: { size: 2, data: uv },
            index: { data: index }
          });
          super(gl, attributes);
        }
        static buildPlane(position, normal, uv, index, width, height, depth, wSegs, hSegs, u = 0, v = 1, w = 2, uDir = 1, vDir = -1, i = 0, ii = 0) {
          const io = i;
          const segW = width / wSegs;
          const segH = height / hSegs;
          for (let iy = 0; iy <= hSegs; iy++) {
            let y = iy * segH - height / 2;
            for (let ix = 0; ix <= wSegs; ix++, i++) {
              let x = ix * segW - width / 2;
              position[i * 3 + u] = x * uDir;
              position[i * 3 + v] = y * vDir;
              position[i * 3 + w] = depth / 2;
              normal[i * 3 + u] = 0;
              normal[i * 3 + v] = 0;
              normal[i * 3 + w] = depth >= 0 ? 1 : -1;
              uv[i * 2] = ix / wSegs;
              uv[i * 2 + 1] = 1 - iy / hSegs;
              if (iy === hSegs || ix === wSegs) continue;
              let a = io + ix + iy * (wSegs + 1);
              let b = io + ix + (iy + 1) * (wSegs + 1);
              let c = io + ix + (iy + 1) * (wSegs + 1) + 1;
              let d = io + ix + iy * (wSegs + 1) + 1;
              index[ii * 6] = a;
              index[ii * 6 + 1] = b;
              index[ii * 6 + 2] = d;
              index[ii * 6 + 3] = b;
              index[ii * 6 + 4] = c;
              index[ii * 6 + 5] = d;
              ii++;
            }
          }
        }
      };
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/extras/Box.js
  var Box;
  var init_Box = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/extras/Box.js"() {
      init_Geometry();
      init_Plane();
      Box = class extends Geometry {
        constructor(gl, { width = 1, height = 1, depth = 1, widthSegments = 1, heightSegments = 1, depthSegments = 1, attributes = {} } = {}) {
          const wSegs = widthSegments;
          const hSegs = heightSegments;
          const dSegs = depthSegments;
          const num = (wSegs + 1) * (hSegs + 1) * 2 + (wSegs + 1) * (dSegs + 1) * 2 + (hSegs + 1) * (dSegs + 1) * 2;
          const numIndices = (wSegs * hSegs * 2 + wSegs * dSegs * 2 + hSegs * dSegs * 2) * 6;
          const position = new Float32Array(num * 3);
          const normal = new Float32Array(num * 3);
          const uv = new Float32Array(num * 2);
          const index = num > 65536 ? new Uint32Array(numIndices) : new Uint16Array(numIndices);
          let i = 0;
          let ii = 0;
          Plane.buildPlane(position, normal, uv, index, depth, height, width, dSegs, hSegs, 2, 1, 0, -1, -1, i, ii);
          i += (dSegs + 1) * (hSegs + 1);
          ii += dSegs * hSegs;
          Plane.buildPlane(position, normal, uv, index, depth, height, -width, dSegs, hSegs, 2, 1, 0, 1, -1, i, ii);
          i += (dSegs + 1) * (hSegs + 1);
          ii += dSegs * hSegs;
          Plane.buildPlane(position, normal, uv, index, width, depth, height, dSegs, wSegs, 0, 2, 1, 1, 1, i, ii);
          i += (wSegs + 1) * (dSegs + 1);
          ii += wSegs * dSegs;
          Plane.buildPlane(position, normal, uv, index, width, depth, -height, dSegs, wSegs, 0, 2, 1, 1, -1, i, ii);
          i += (wSegs + 1) * (dSegs + 1);
          ii += wSegs * dSegs;
          Plane.buildPlane(position, normal, uv, index, width, height, -depth, wSegs, hSegs, 0, 1, 2, -1, -1, i, ii);
          i += (wSegs + 1) * (hSegs + 1);
          ii += wSegs * hSegs;
          Plane.buildPlane(position, normal, uv, index, width, height, depth, wSegs, hSegs, 0, 1, 2, 1, -1, i, ii);
          Object.assign(attributes, {
            position: { size: 3, data: position },
            normal: { size: 3, data: normal },
            uv: { size: 2, data: uv },
            index: { data: index }
          });
          super(gl, attributes);
        }
      };
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/index.js
  var init_src = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/index.js"() {
      init_Geometry();
      init_Program();
      init_Renderer();
      init_Camera();
      init_Transform();
      init_Mesh();
      init_Texture();
      init_RenderTarget();
      init_Color();
      init_Vec2();
      init_Vec3();
      init_Vec4();
      init_Plane();
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/utils/SeedRandom.js
  function seed() {
    ;
    (function(global, pool, math) {
      var width = 256, chunks = 6, digits = 52, rngname = "random", startdenom = math.pow(width, chunks), significance = math.pow(2, digits), overflow = significance * 2, mask = width - 1, nodecrypto;
      function seedrandom(seed2, options, callback) {
        var key = [];
        options = options == true ? { entropy: true } : options || {};
        var shortseed = mixkey(flatten2(options.entropy ? [seed2, tostring(pool)] : seed2 == null ? autoseed() : seed2, 3), key);
        var arc4 = new ARC4(key);
        var prng = function() {
          var n = arc4.g(chunks), d = startdenom, x = 0;
          while (n < significance) {
            n = (n + x) * width;
            d *= width;
            x = arc4.g(1);
          }
          while (n >= overflow) {
            n /= 2;
            d /= 2;
            x >>>= 1;
          }
          return (n + x) / d;
        };
        prng.int32 = function() {
          return arc4.g(4) | 0;
        };
        prng.quick = function() {
          return arc4.g(4) / 4294967296;
        };
        prng.double = prng;
        mixkey(tostring(arc4.S), pool);
        return (options.pass || callback || function(prng2, seed3, is_math_call, state) {
          if (state) {
            if (state.S) {
              copy7(state, arc4);
            }
            prng2.state = function() {
              return copy7(arc4, {});
            };
          }
          if (is_math_call) {
            math[rngname] = prng2;
            return seed3;
          } else return prng2;
        })(prng, shortseed, "global" in options ? options.global : this == math, options.state);
      }
      function ARC4(key) {
        var t, keylen = key.length, me = this, i = 0, j = me.i = me.j = 0, s = me.S = [];
        if (!keylen) {
          key = [keylen++];
        }
        while (i < width) {
          s[i] = i++;
        }
        for (i = 0; i < width; i++) {
          s[i] = s[j = mask & j + key[i % keylen] + (t = s[i])];
          s[j] = t;
        }
        ;
        (me.g = function(count) {
          var t2, r = 0, i2 = me.i, j2 = me.j, s2 = me.S;
          while (count--) {
            t2 = s2[i2 = mask & i2 + 1];
            r = r * width + s2[mask & (s2[i2] = s2[j2 = mask & j2 + t2]) + (s2[j2] = t2)];
          }
          me.i = i2;
          me.j = j2;
          return r;
        })(width);
      }
      function copy7(f, t) {
        t.i = f.i;
        t.j = f.j;
        t.S = f.S.slice();
        return t;
      }
      function flatten2(obj, depth) {
        var result = [], typ = typeof obj, prop;
        if (depth && typ == "object") {
          for (prop in obj) {
            try {
              result.push(flatten2(obj[prop], depth - 1));
            } catch (e) {
            }
          }
        }
        return result.length ? result : typ == "string" ? obj : obj + "\0";
      }
      function mixkey(seed2, key) {
        var stringseed = seed2 + "", smear, j = 0;
        while (j < stringseed.length) {
          key[mask & j] = mask & (smear ^= key[mask & j] * 19) + stringseed.charCodeAt(j++);
        }
        return tostring(key);
      }
      function autoseed() {
        try {
          var out;
          if (nodecrypto && (out = nodecrypto.randomBytes)) {
            out = out(width);
          } else {
            out = new Uint8Array(width);
            (global.crypto || global.msCrypto).getRandomValues(out);
          }
          return tostring(out);
        } catch (e) {
          var browser = global.navigator, plugins = browser && browser.plugins;
          return [+/* @__PURE__ */ new Date(), global, plugins, global.screen, tostring(pool)];
        }
      }
      function tostring(a) {
        return String.fromCharCode.apply(0, a);
      }
      mixkey(math.random(), pool);
      if (typeof module == "object" && module.exports) {
        module.exports = seedrandom;
        try {
          nodecrypto = __require("crypto");
        } catch (ex) {
        }
      } else if (typeof define == "function" && define.amd) {
        define(function() {
          return seedrandom;
        });
      } else {
        math["seed" + rngname] = seedrandom;
      }
    })(
      // global: `self` in browsers (including strict mode and web workers),
      // otherwise `this` in Node and other environments
      typeof self !== "undefined" ? self : this,
      [],
      // pool: entropy pool starts empty
      Math
      // math: package containing random, pow, and seedrandom
    );
  }
  var SeedRandom_default;
  var init_SeedRandom = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/utils/SeedRandom.js"() {
      SeedRandom_default = seed;
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/color4bg/ColorBg.js
  var ColorBg;
  var init_ColorBg = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/color4bg/ColorBg.js"() {
      init_src();
      init_SeedRandom();
      SeedRandom_default();
      ColorBg = class {
        constructor(params = {}, num) {
          this.params = params;
          this.options = {};
          this.loop = params.loop || false;
          this.colors_num = num;
          this.colors_init = params.colors || [];
          this.palette = [];
          this.colors(this.colors_init);
          this.seed = params.seed || 1e3;
          this.rng = new Math.seedrandom(this.seed);
          this.frame = 0;
          this.parentDom = params.dom ? document.getElementById(params.dom) : document.body;
          const parentDomStyle = window.getComputedStyle(this.parentDom);
          if (parentDomStyle.position === "static") {
            this.parentDom.style.position = "relative";
          }
          const wh = this._getParentRect(this.parentDom);
          this.canvasW = this.originW = wh.w;
          this.canvasH = this.originH = wh.h;
          this.originRatio = this.originW / this.originH;
          this.resize_mode = params.resize_mode;
          this.renderer = new Renderer();
          this.renderer.setSize(this.canvasW, this.canvasH);
          this.gl = this.renderer.gl;
          this.gl.canvas.id = "colorbgcanvas";
          this.gl.canvas.style.position = "absolute";
          this.gl.canvas.style.top = 0;
          this.gl.canvas.style.left = 0;
          this.gl.canvas.style.zIndex = 0;
          this.parentDom.appendChild(this.gl.canvas);
          this.camera = new Camera(this.gl, { near: 0.1, far: 10001, left: -this.canvasW / 2, right: this.canvasW / 2, bottom: -this.canvasH / 2, top: this.canvasH / 2, zoom: 1 });
          this.camera.position.z = 8e3;
          this.isRenderTarget = false;
          this.scene = new Transform();
          window.addEventListener("resize", () => {
            this.resize();
          });
        }
        _getParentRect(dom) {
          const parent = dom;
          const w = parent.getBoundingClientRect().width;
          const h = parent.getBoundingClientRect().height;
          return { w, h };
        }
        colors(colors_list) {
          let isUpdate = this.palette.length ? true : false;
          this.palette = [];
          if (colors_list.length == 0) {
            this.palette = ["#F00911", "#F3AA00", "#F6EE0B", "#39E90D", "#195ED2", "#F00911"];
          } else {
            if (colors_list.length < this.colors_num) {
              let temp_palette = [...colors_list];
              for (let last2 = temp_palette.length; last2 < 6; last2++) {
                let pointer = last2 % temp_palette.length;
                colors_list.push(temp_palette[pointer]);
              }
              this.palette = colors_list;
            } else {
              for (let i = 0; i < this.colors_num; i++) {
                this.palette.push(colors_list[i]);
              }
            }
          }
          if (isUpdate) {
            this._resetColors();
          }
        }
        start() {
          this._size();
          this._initRtt();
          this._resetSeed();
          this._makeMaterial();
          this._make();
          requestAnimationFrame(this._update);
        }
        resize() {
          const wh = this._getParentRect(this.parentDom);
          this.canvasW = wh.w;
          this.canvasH = wh.h;
          this.canvasRatio = this.canvasW / this.canvasH;
          this.renderer.setSize(this.canvasW, this.canvasH);
          let zoom = 1;
          const newRatio = this.canvasW / this.canvasH;
          if (newRatio > this.originRatio) {
            if (this.canvasW > this.originW) {
              zoom = this.canvasW / this.originW;
            }
          } else if (newRatio < this.originRatio) {
            if (this.canvasH > this.originH) {
              zoom = this.canvasH / this.originH;
            }
          }
          this.camera.orthographic({
            near: 0.1,
            far: 10001,
            left: -this.canvasW / 2,
            right: this.canvasW / 2,
            bottom: -this.canvasH / 2,
            top: this.canvasH / 2,
            zoom
          });
        }
        reset(seed2) {
          this.seed = seed2 ? seed2 : this.seed;
          this.rng = new Math.seedrandom(this.seed);
          this._delete();
          this._resetSeed();
          this._make();
        }
        _update = () => {
          requestAnimationFrame(this._update);
          if (this.loop) {
            this.frame++;
            this._animate();
          }
          this.gl.clearColor(0, 0, 0, 1);
          this.renderer.render({ scene: this.scene, camera: this.camera });
          if (this.isRenderTarget) {
            this.gl.clearColor(0, 0, 0, 1);
            this.renderer.render({ scene: this.rttPlane, camera: this.rttCamera, target: this.rtt });
          }
        };
        _delete() {
          for (let i = this.scene.children.length - 1; i >= 0; i--) {
            this.scene.removeChild(this.scene.children[i]);
          }
        }
        _size() {
        }
        _initRtt() {
        }
        _resetSeed() {
        }
        _animate() {
        }
        destroy() {
          this._delete();
          this.parentDom.removeChild(this.gl.canvas);
        }
      };
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/utils/CanvasAbstract.js
  function CanvasAbstractShapes(w, h, palette) {
    this.W = w || 100;
    this.H = h || 100;
    this.size = this.W > this.H ? this.H : this.W;
    this.shapes = [];
    this.palette = palette;
    this.canvas2d = document.createElement("CANVAS");
    this.canvas2d.width = this.W;
    this.canvas2d.height = this.H;
    this.canvas2d.style.display = "none";
    document.body.appendChild(this.canvas2d);
    this.ctx = this.canvas2d.getContext("2d");
  }
  function Shape(context, x, y, w, h, num, radius, colors, rng) {
    this.x = x;
    this.y = y;
    this.W = w;
    this.H = h;
    this.colors = colors;
    this.rng = rng;
    this.num = num || 3;
    this.radius = radius || 100;
    this.basePoints = [];
    this.anchors = [];
    this.makeBaseShape(num, radius);
    this.makeAllAnchors();
    this.makeAllBezierCurves(0.5);
  }
  function calculateNormalVector(start, end) {
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    return [
      { x: dy, y: -dx },
      { x: -dy, y: dx }
    ];
  }
  function normalizeVector(vector) {
    return { x: vector.x, y: vector.y };
  }
  function isNormalFacingOutwards(edgeStart, normal, centroid) {
    const vectorToCentroid = { x: centroid.x - edgeStart.x, y: centroid.y - edgeStart.y };
    const dotProduct = normal.x * vectorToCentroid.x + normal.y * vectorToCentroid.y;
    return dotProduct > 0;
  }
  function determineNormalDirections(points) {
    const centroid = points.reduce(
      (acc, point) => ({
        x: acc.x + point.x / points.length,
        y: acc.y + point.y / points.length
      }),
      { x: 0, y: 0 }
    );
    const normals = points.map((start, i) => {
      const end = points[(i + 1) % points.length];
      const [normal1, normal2] = calculateNormalVector(start, end);
      const isNormal1Outwards = isNormalFacingOutwards(start, normal1, centroid);
      const chosenNormal = isNormal1Outwards ? normal1 : normal2;
      return normalizeVector(chosenNormal);
    });
    return normals;
  }
  var Anchor;
  var init_CanvasAbstract = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/utils/CanvasAbstract.js"() {
      init_Vec2();
      Anchor = function(x, y) {
        this.x = x || 0;
        this.y = y || 0;
        this.h0;
        this.h1;
      };
      CanvasAbstractShapes.prototype.colors = function(palette) {
        this.palette = palette;
        for (let i = 0; i < this.shapes.length; i++) {
          this.shapes[i].colors = [palette[i + 1], palette[i + 2]];
        }
      };
      CanvasAbstractShapes.prototype.reset = function(rng) {
        this.shapes = [];
        for (let i = 0; i < 4; i++) {
          let ix = i % 2;
          let iy = Math.floor(i / 2);
          let offset = Math.floor((ix + iy) % 2) == 0 ? 0.5 : 1;
          let x = (ix - 1 / 2) * this.W * offset;
          let y = (iy - 1 / 2) * this.H * offset;
          let num = Math.floor(rng() * (6 - 3) + 3);
          let index_0 = i % 6 + 0;
          let index_1 = i % 6 + 1 > 5 ? 0 : i % 6 + 1;
          let colors = [this.palette[index_0], this.palette[index_1]];
          let abshape = new Shape(this.ctx, x, y, this.W, this.H, num, this.size / 3, colors, rng);
          this.shapes.push(abshape);
        }
        this.draw();
      };
      CanvasAbstractShapes.prototype.draw = function() {
        this.ctx.clearRect(0, 0, this.W, this.H);
        const gradient = this.ctx.createLinearGradient(0, 0, 0, this.H);
        gradient.addColorStop(0, this.palette[0]);
        gradient.addColorStop(1, this.palette[1]);
        this.ctx.fillStyle = gradient;
        this.ctx.globalAlpha = 0.4;
        this.ctx.fillRect(0, 0, this.W, this.H);
        this.shapes.forEach((shape) => {
          shape.draw(this.ctx);
        });
      };
      CanvasAbstractShapes.prototype.destroy = function() {
        document.body.removeChild(this.canvas2d);
      };
      CanvasAbstractShapes.prototype.getCanvasData = function() {
        this.canvasdata = this.canvas2d.toDataURL("image/png");
        return this.canvasdata;
      };
      Shape.prototype.makeBaseShape = function(num, radius) {
        let dAngle = Math.PI * 2 / num;
        for (let i = 0; i < num; i++) {
          let start = (i + 0.2) * dAngle;
          let end = (i + 1 - 0.2) * dAngle;
          let ran_A = this.rng() * (end - start) + start;
          let a = new Anchor(radius * Math.cos(ran_A), radius * Math.sin(ran_A));
          this.basePoints.push(a);
        }
      };
      Shape.prototype.makeAllAnchors = function() {
        let normals = determineNormalDirections(this.basePoints);
        for (let i = 0; i < this.basePoints.length; i++) {
          let p_this = i;
          let p_next = i == this.basePoints.length - 1 ? 0 : i + 1;
          let ex = -normals[i].x * 1;
          let ey = -normals[i].y * 1;
          let p_1 = new Anchor(this.basePoints[p_this].x + ex, this.basePoints[p_this].y + ey);
          let p_2 = new Anchor(this.basePoints[p_next].x + ex, this.basePoints[p_next].y + ey);
          this.anchors.push(this.basePoints[p_this], p_1, p_2);
        }
      };
      Shape.prototype.makeAllBezierCurves = function(ratio) {
        for (let i = 0, l = this.anchors.length; i < l; i++) {
          let anchor = this.anchors[i];
          let last2 = i === 0 ? this.anchors[l - 1] : this.anchors[i - 1];
          let next = i === l - 1 ? this.anchors[0] : this.anchors[i + 1];
          let dx = (last2.x - next.x) * ratio / 2;
          let dy = (last2.y - next.y) * ratio / 2;
          let hand_0 = new Vec2(anchor.x + dx, anchor.y + dy);
          let hand_1 = new Vec2(anchor.x - dx, anchor.y - dy);
          anchor.h0 = hand_0;
          anchor.h1 = hand_1;
        }
      };
      Shape.prototype.draw = function(context) {
        const ctx = context;
        ctx.save();
        ctx.translate(this.W / 2 + this.x, this.H / 2 + this.y);
        ctx.beginPath();
        ctx.moveTo(this.anchors[0].x, this.anchors[0].y);
        for (let i = 0; i < this.anchors.length; i++) {
          if (i == this.anchors.length - 1) {
            ctx.bezierCurveTo(
              this.anchors[i].h1.x,
              this.anchors[i].h1.y,
              this.anchors[0].h0.x,
              this.anchors[0].h0.y,
              this.anchors[0].x,
              this.anchors[0].y
            );
          } else {
            ctx.bezierCurveTo(
              this.anchors[i].h1.x,
              this.anchors[i].h1.y,
              this.anchors[i + 1].h0.x,
              this.anchors[i + 1].h0.y,
              this.anchors[i + 1].x,
              this.anchors[i + 1].y
            );
          }
        }
        ctx.closePath();
        const gradient = ctx.createLinearGradient(0, 0, this.H / 2, 0);
        gradient.addColorStop(0, this.colors[0]);
        gradient.addColorStop(1, this.colors[1]);
        ctx.globalAlpha = 0.6;
        ctx.fillStyle = gradient;
        ctx.fill();
        ctx.restore();
      };
      Shape.prototype.drawHelpers = function(context, obj) {
        const ctx = context;
        if (obj.anchors) {
          for (let i = 0; i < this.anchors.length; i++) {
            let a = this.anchors[i];
            ctx.fillStyle = "#f00";
            ctx.fillText("0", a.h0.x, a.h0.y);
            ctx.fillText("1", a.h1.x, a.h1.y);
          }
        }
        if (obj.baseShape) {
          ctx.beginPath();
          ctx.moveTo(this.anchors[0].x, this.anchors[0].y);
          for (let i = 0; i < this.anchors.length; i++) {
            if (i == this.anchors.length - 1) {
              ctx.lineTo(this.anchors[0].x, this.anchors[0].y);
            } else {
              ctx.lineTo(this.anchors[i + 1].x, this.anchors[i + 1].y);
            }
          }
          ctx.closePath();
          ctx.fillStyle = "rgba(255, 0, 0, 0.7)";
          ctx.fill();
        }
        if (obj.basePoints) {
          console.log(this);
          for (let i = 0; i < this.basePoints.length; i++) {
            ctx.save();
            ctx.fillStyle = "#000";
            ctx.translate(this.W / 2 + this.x, this.H / 2 + this.y);
            ctx.fillRect(this.basePoints[i].x - 5, this.basePoints[i].y - 5, 5, 5);
            ctx.fillText(i, this.basePoints[i].x + 5, this.basePoints[i].y + 5);
            ctx.restore();
          }
        }
      };
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/color4bg/AbstractBackground/AbstractShapeBg.js
  var AbstractShapeBg;
  var init_AbstractShapeBg = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/color4bg/AbstractBackground/AbstractShapeBg.js"() {
      init_src();
      init_ColorBg();
      init_CanvasAbstract();
      AbstractShapeBg = class extends ColorBg {
        constructor(params = {}) {
          super(params, 6);
          this.name = "abstract-shape";
          this.options = this.params.options || {
            noise: 0.05
          };
          this.canvasManager = new CanvasAbstractShapes(this.canvasW, this.canvasH, this.palette);
          this.texture = new Texture(this.gl);
          this.img = new Image();
          this.start();
        }
        _resetSeed() {
          this.canvasManager.reset(this.rng);
          this._loadCanvas();
        }
        _loadCanvas() {
          this.img.src = this.canvasManager.getCanvasData();
          this.img.onload = () => {
            this.texture.image = this.img;
            this.texture.needsUpdate = true;
          };
        }
        _makeMaterial() {
          this._planeShader = new Program(this.gl, {
            vertex: (
              /* glsl */
              `
                #ifdef GL_ES
                precision mediump float;
                #endif

                attribute vec3 position;
                attribute vec2 uv;

                uniform mat4 modelViewMatrix;
                uniform mat4 projectionMatrix;
				uniform float uTime;
				uniform float uWavy;
                varying vec2 vUv;

                void main() {
                    vUv = uv;

					vec2 wavyCoord;
					wavyCoord.s = sin( uTime + vUv.t * 15.0 );
					wavyCoord.t = cos( uTime + vUv.s * 15.0 );

					vec3 pos = position;
					pos.x += wavyCoord.s * uWavy;
					pos.y += wavyCoord.t * uWavy;

                    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
                }
            `
            ),
            fragment: (
              /* glsl */
              `
                #ifdef GL_ES
                precision mediump float;
                #endif

				uniform sampler2D tMap;
				uniform float uNoiseAmount;
				uniform float uTime;
				uniform bool uAdd;
				uniform vec3 u_color_0;

                varying vec2 vUv;

				float random(vec2 co) {
					return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
				}

				float blendScreen(float base, float blend) {
					return 1.0-((1.0-base)*(1.0-blend));
				}
				
				vec3 blendScreen(vec3 base, vec3 blend) {
					return vec3(blendScreen(base.r,blend.r),blendScreen(base.g,blend.g),blendScreen(base.b,blend.b));
				}

                void main() {
					vec4 color = texture2D(tMap, vUv);

					// if(uAdd) {
					// 	vec3 colorAdd = u_color_0 * sin(uTime + vUv.x / 0.2) / 2.;
					// 	color.rgb = blendScreen( color.rgb, colorAdd );
					// }

					float noise = (random(vUv) - 0.5) * uNoiseAmount;
					color.rgb = color.rgb + color.rgb * noise;

                    gl_FragColor = vec4(color.rgb, 1.0);
                }
            `
            ),
            uniforms: {
              tMap: { value: this.texture },
              uNoiseAmount: { value: this.options.noise },
              uWavy: { value: 10 },
              uTime: { value: 0 },
              uAdd: { value: false },
              u_color_0: { value: new Color(this.palette[0]) }
            }
          });
        }
        _make() {
          const planeGeo = new Plane(this.gl, {
            width: this.canvasW * 1.06,
            height: this.canvasH * 1.06,
            widthSegments: 99,
            heightSegments: 99
          });
          this._plane = new Mesh(this.gl, {
            geometry: planeGeo,
            program: this._planeShader
          });
          this._plane.setParent(this.scene);
        }
        _resetColors() {
          this.canvasManager.colors(this.palette);
          this.canvasManager.draw();
          this._loadCanvas();
        }
        _animate() {
          this._planeShader.uniforms.uTime.value = this.frame / 50;
        }
        update(option, val) {
          switch (option) {
            case "noise":
              this._planeShader.uniforms.uNoiseAmount.value = parseFloat(val);
              break;
            case "wavy":
              this._planeShader.uniforms.uWavy.value = parseFloat(val);
              break;
          }
        }
      };
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/utils/GeometryMorph.js
  function MorphSurfaceConvex(x, y, z, radius) {
    this.anchor = new Vec3(x, y, z);
    this.effectradius = radius;
    this.map = /* @__PURE__ */ new Map();
    this.posAttribute = null;
    this.surround = function(geometry) {
      this.posAttribute = geometry.getPosition();
      let distance3;
      for (let i = 0, length4 = this.posAttribute.count; i < length4; i++) {
        const index = i % 100;
        if (index == 0 || index == 99 || i < 100 || i > 9900 && i < 1e4) {
          continue;
        }
        let vertex = new Vec3(this.posAttribute.getX(i), this.posAttribute.getY(i), this.posAttribute.getZ(i));
        distance3 = vertex.distance(this.anchor);
        if (distance3 < this.effectradius) {
          const pT = new Vec3(this.posAttribute.getX(index), this.posAttribute.getY(index), this.posAttribute.getZ(index));
          const pB = new Vec3(this.posAttribute.getX(index + 9900), this.posAttribute.getY(index + 9900), this.posAttribute.getZ(index + 9900));
          const distanceToTop = vertex.distance(pT);
          const distanceToBottom = vertex.distance(pB);
          const distanceToEdge = Math.min(distanceToTop, distanceToBottom);
          const edgeLoss = 5 / distanceToEdge;
          let factor = distance3 / this.effectradius;
          let weight = 1 / (Math.sqrt(2 * 3.14) * 0.25) * Math.exp(-factor * factor / (2 * 0.25 * 0.25)) / 1.6;
          weight -= edgeLoss;
          this.map.set(i, weight);
        }
      }
    };
    this.moveTo = function(target_x, target_y, target_z) {
      let position = this.posAttribute;
      if (this.anchor.x === target_x && this.anchor.y === target_y && this.anchor.z === target_z) {
        return;
      }
      let dx = target_x - this.anchor.x;
      let dy = target_y - this.anchor.y;
      let dz = target_z - this.anchor.z;
      this.map.forEach(function(value, index, mapObj) {
        let currentx = position.getX(index);
        let currenty = position.getY(index);
        let currentz = position.getZ(index);
        if (value > 1e-3) {
          position.setXYZ(index, currentx + dx * value, currenty + dy * value, currentz + dz * value);
        }
      });
      this.anchor.set(target_x, target_y, target_z);
    };
  }
  var init_GeometryMorph = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/utils/GeometryMorph.js"() {
      init_Vec3();
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/color4bg/AbstractBackground/AestheticFluidBg.js
  var AestheticFluidBg;
  var init_AestheticFluidBg = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/color4bg/AbstractBackground/AestheticFluidBg.js"() {
      init_src();
      init_ColorBg();
      init_GeometryMorph();
      AestheticFluidBg = class extends ColorBg {
        constructor(params = {}) {
          super(params, 6);
          this.name = "aesthetic-fluid";
          this.options.radius_inner = params.radius_inner || 0.1;
          this.options.radius_outer = params.radius_outer || 0.3;
          console.log(this.options);
          this.morphdata = {
            1: {
              anchorX: 240,
              anchorY: -200,
              anchorZ: 0,
              anchorRadius: 900,
              moveToX: 260,
              moveToY: 160,
              moveToZ: 400
            },
            2: {
              anchorX: -240,
              anchorY: 200,
              anchorZ: 0,
              anchorRadius: 900,
              moveToX: -260,
              moveToY: -160,
              moveToZ: 400
            }
          };
          this.start();
        }
        _size() {
          this.size = this.canvasW > this.canvasH ? this.canvasW : this.canvasH;
        }
        _initRtt() {
          this.rtt = new RenderTarget(this.gl, {
            width: 512,
            height: 512
          });
          this.rttCamera = new Camera(this.gl, { left: -0.5, right: 0.5, bottom: -0.5, top: 0.5, zoom: 1 });
          this.rttCamera.position.z = 1;
          this.rttPlaneGeo = new Plane(this.gl, {});
          this.rttProgram = new Program(this.gl, {
            vertex: (
              /* glsl */
              `
				attribute vec3 position;
				attribute vec2 uv;
				uniform mat4 modelViewMatrix;
				uniform mat4 projectionMatrix;
				varying vec2 vUv;
				void main() {
					vUv = uv;
					gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
				}
			`
            ),
            fragment: (
              /* glsl */
              `
				#ifdef GL_ES
				precision mediump float;
				#endif

				#define TWO_PI 6.28318530718

				uniform vec2 u_resolution;
				uniform float u_time;

				uniform vec3 u_color_0;
				uniform vec3 u_color_1;
				uniform vec3 u_color_2;
				uniform vec3 u_color_3;
				uniform vec3 u_color_4;
				uniform vec3 u_color_5;
				uniform vec4 u_dye_0;
				uniform vec4 u_dye_1;
				uniform vec4 u_dye_2;
				uniform vec4 u_dye_3;
				uniform vec4 u_dye_4;
				uniform vec4 u_dye_5;

				vec4 blurDot ( vec3 color, vec2 st, vec2 pos, float inner, float outer ) {
					float pct = distance( st, pos );   
					vec2 dist = st - pos;
					float alpha = 1. - smoothstep( inner, outer, pct );
						
					return vec4( color.rgb, alpha );
				}

				void main(){
					vec2 st = gl_FragCoord.xy/u_resolution;
					vec3 color = vec3(1.0);        

					vec4 dot_0 = blurDot( u_color_0, st, u_dye_0.xy, u_dye_0[2], u_dye_0[3] );
					vec4 dot_1 = blurDot( u_color_1, st, u_dye_1.xy, u_dye_1[2], u_dye_1[3] );
					vec4 dot_2 = blurDot( u_color_2, st, u_dye_2.xy, u_dye_2[2], u_dye_2[3] );
					vec4 dot_3 = blurDot( u_color_3, st, u_dye_3.xy, u_dye_3[2], u_dye_3[3] );
					vec4 dot_4 = blurDot( u_color_4, st, u_dye_4.xy, u_dye_4[2], u_dye_4[3] );
					vec4 dot_5 = blurDot( u_color_5, st, u_dye_5.xy, u_dye_5[2], u_dye_5[3] );
					

					color = mix( u_color_0, u_color_1, st.x );    
					color = mix( color, u_color_2, st.x*st.x + -0.040 );

					color = mix( color, dot_0.rgb, dot_0.a );
					color = mix( color, dot_1.rgb, dot_1.a );
					color = mix( color, dot_2.rgb, dot_2.a );
					color = mix( color, dot_3.rgb, dot_3.a );
					color = mix( color, dot_4.rgb, dot_4.a );
					color = mix( color, dot_5.rgb, dot_5.a );

					gl_FragColor = vec4(color,1.0);
				}
			`
            ),
            uniforms: {
              u_time: { value: 0 },
              u_resolution: { value: new Vec2(512, 512) },
              u_color_0: { value: new Color(this.palette[0]) },
              u_color_1: { value: new Color(this.palette[1]) },
              u_color_2: { value: new Color(this.palette[2]) },
              u_color_3: { value: new Color(this.palette[3]) },
              u_color_4: { value: new Color(this.palette[4]) },
              u_color_5: { value: new Color(this.palette[5]) },
              u_dye_0: { value: new Vec4(0.3, 0.8, 0.1, 0.7) },
              u_dye_1: { value: new Vec4(0.7, 0.8, 0.1, 0.7) },
              u_dye_2: { value: new Vec4(0.7, 0.2, 0.1, 0.7) },
              u_dye_3: { value: new Vec4(0.3, 0.2, 0.1, 0.7) },
              u_dye_4: { value: new Vec4(0.1, 0.5, 0.1, 0.45) },
              u_dye_5: { value: new Vec4(0.9, 0.5, 0.1, 0.45) }
            }
          });
          this.rttPlane = new Mesh(this.gl, { geometry: this.rttPlaneGeo, program: this.rttProgram });
          this.isRenderTarget = true;
        }
        _resetSeed() {
          for (let i = 0, l = 6; i < l; i++) {
            let x = this.rng();
            let y = this.rng();
            let inner = this.rng() * this.options.radius_inner + this.options.radius_inner;
            let outer = this.rng() * this.options.radius_outer + this.options.radius_outer;
            let dye = new Vec4(x, y, inner, outer);
            this.rttProgram.uniforms["u_dye_" + i] = { value: dye };
          }
        }
        _makeMaterial() {
          this.planeShader = new Program(this.gl, {
            vertex: (
              /* glsl */
              `
                attribute vec3 position;
                attribute vec2 uv;

                uniform mat4 modelViewMatrix;
                uniform mat4 projectionMatrix;
                varying vec2 vUv;

                void main() {
                    vUv = uv;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `
            ),
            fragment: (
              /* glsl */
              `
				precision highp float;
				uniform sampler2D tMap;
				uniform float uTime;
				uniform float uMagnitude;

				varying vec2 vUv;
				
				const float speed = 15.0;
				
				void main() {
					vec2 wavyCoord;
					wavyCoord.s = vUv.s + (sin(uTime+vUv.t*speed) * uMagnitude);
					wavyCoord.t = vUv.t + (cos(uTime+vUv.s*speed) * uMagnitude);
					vec4 frameColor = texture2D(tMap, wavyCoord);
					gl_FragColor = frameColor;
				}
            `
            ),
            uniforms: {
              tMap: { value: this.rtt.texture },
              uTime: { value: 0 },
              uMagnitude: { value: 0.15 }
            }
          });
        }
        _make() {
          const planeGeo = new Plane(this.gl, {
            width: this.size,
            height: this.size,
            widthSegments: 99,
            heightSegments: 99
          });
          const plane = new Mesh(this.gl, {
            // mode: this.gl.LINES,
            geometry: planeGeo,
            program: this.planeShader
          });
          plane.setParent(this.scene);
          const morphdata = this.morphdata;
          for (let index in morphdata) {
            let data = morphdata[index];
            let aX = data.anchorX;
            let aY = data.anchorY;
            let ra = data.anchorRadius;
            let mX = data.moveToX;
            let mY = data.moveToY;
            const convex = new MorphSurfaceConvex(aX, aY, 0, ra);
            convex.surround(planeGeo);
            convex.moveTo(mX, mY, 400);
          }
        }
        _resetColors() {
          this.rttProgram.uniforms.u_color_0.value = new Color(this.palette[0]);
          this.rttProgram.uniforms.u_color_1.value = new Color(this.palette[1]);
          this.rttProgram.uniforms.u_color_2.value = new Color(this.palette[2]);
          this.rttProgram.uniforms.u_color_3.value = new Color(this.palette[3]);
          this.rttProgram.uniforms.u_color_4.value = new Color(this.palette[4]);
          this.rttProgram.uniforms.u_color_5.value = new Color(this.palette[5]);
        }
        _animate() {
          this.planeShader.uniforms.uTime.value = this.frame / 50;
        }
        update(option, val) {
          switch (option) {
            case "scale":
              this.planeShader.uniforms.uMagnitude.value = parseFloat(val);
              break;
          }
        }
      };
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/color4bg/AbstractBackground/AmbientLightBg.js
  var types, type, AmbientLightBg;
  var init_AmbientLightBg = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/color4bg/AbstractBackground/AmbientLightBg.js"() {
      init_src();
      init_ColorBg();
      types = {
        "ambient-light": {
          st_scale: 1,
          curl_scale: 5,
          brightness: 0.2,
          darkness: 0
        },
        "abstract-floating-colors": {
          st_scale: 5,
          curl_scale: 0.5,
          brightness: 1.2,
          darkness: 0
        },
        "test": {
          st_scale: 1.2,
          curl_scale: 0.5,
          brightness: 1.2,
          darkness: 0
        }
      };
      type = "ambient-light";
      AmbientLightBg = class extends ColorBg {
        constructor(params = {}) {
          super(params, 6);
          this.name = "ambient-light";
          this.typedata = types[type];
          this.speed = 500;
          this.start();
        }
        _initRtt() {
          this.rtt = new RenderTarget(this.gl, {
            width: 512,
            height: 512
          });
          this.rttCamera = new Camera(this.gl, { left: -0.5, right: 0.5, bottom: -0.5, top: 0.5, zoom: 1 });
          this.rttCamera.position.z = 1;
          this.rttPlaneGeo = new Plane(this.gl, {});
          this.rttProgram = new Program(this.gl, {
            vertex: (
              /* glsl */
              `
                attribute vec3 position;
                attribute vec2 uv;
                uniform mat4 modelViewMatrix;
                uniform mat4 projectionMatrix;
                varying vec2 vUv;
                void main() {
                    vUv = uv;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `
            ),
            fragment: (
              /* glsl */
              `
                #ifdef GL_ES
                precision mediump float;
                #endif
        
                uniform float u_time;
                uniform vec2 u_resolution;
                uniform float u_expand;

                uniform vec3 u_color_0;
                uniform vec3 u_color_1;
                uniform vec3 u_color_2;
                uniform vec3 u_color_3;
                uniform vec3 u_color_4;
                uniform vec3 u_color_5;

                varying vec2 vUv;

                const float x1 = 0.0;
                const float x2 = 0.167;
                const float x3 = 0.334;
                const float x4 = 0.500;
                const float x5 = 0.667;
                const float x6 = 0.833;
                const float x7 = 1.0;

                float taylorInvSqrt(in float r) { return 1.79284291400159 - 0.85373472095314 * r; }
                vec2 taylorInvSqrt(in vec2 r) { return 1.79284291400159 - 0.85373472095314 * r; }
                vec3 taylorInvSqrt(in vec3 r) { return 1.79284291400159 - 0.85373472095314 * r; }
                vec4 taylorInvSqrt(in vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }
                

                float mod289(const in float x) { return x - floor(x * (1. / 289.)) * 289.; }
                vec2 mod289(const in vec2 x) { return x - floor(x * (1. / 289.)) * 289.; }
                vec3 mod289(const in vec3 x) { return x - floor(x * (1. / 289.)) * 289.; }
                vec4 mod289(const in vec4 x) { return x - floor(x * (1. / 289.)) * 289.; }

                float permute(const in float v) { return mod289(((v * 34.0) + 1.0) * v); }
                vec2 permute(const in vec2 v) { return mod289(((v * 34.0) + 1.0) * v); }
                vec3 permute(const in vec3 v) { return mod289(((v * 34.0) + 1.0) * v); }
                vec4 permute(const in vec4 v) { return mod289(((v * 34.0) + 1.0) * v); }

                vec4 grad4(float j, vec4 ip) {
                    const vec4 ones = vec4(1.0, 1.0, 1.0, -1.0);
                    vec4 p,s;
                    p.xyz = floor( fract (vec3(j) * ip.xyz) * 7.0) * ip.z - 1.0;
                    p.w = 1.5 - dot(abs(p.xyz), ones.xyz);
                    s = vec4(lessThan(p, vec4(0.0)));
                    p.xyz = p.xyz + (s.xyz*2.0 - 1.0) * s.www;
                    return p;
                }

                
                float snoise(in vec3 v) {
                    const vec2  C = vec2(1.0/6.0, 1.0/3.0) ;
                    const vec4  D = vec4(0.0, 0.5, 1.0, 2.0);

                    // First corner
                    vec3 i  = floor(v + dot(v, C.yyy) );
                    vec3 x0 =   v - i + dot(i, C.xxx) ;

                    // Other corners
                    vec3 g = step(x0.yzx, x0.xyz);
                    vec3 l = 1.0 - g;
                    vec3 i1 = min( g.xyz, l.zxy );
                    vec3 i2 = max( g.xyz, l.zxy );

                    //   x0 = x0 - 0.0 + 0.0 * C.xxx;
                    //   x1 = x0 - i1  + 1.0 * C.xxx;
                    //   x2 = x0 - i2  + 2.0 * C.xxx;
                    //   x3 = x0 - 1.0 + 3.0 * C.xxx;
                    vec3 x1 = x0 - i1 + C.xxx;
                    vec3 x2 = x0 - i2 + C.yyy; // 2.0*C.x = 1/3 = C.y
                    vec3 x3 = x0 - D.yyy;      // -1.0+3.0*C.x = -0.5 = -D.y

                    // Permutations
                    i = mod289(i);
                    vec4 p = permute( permute( permute(
                                i.z + vec4(0.0, i1.z, i2.z, 1.0 ))
                            + i.y + vec4(0.0, i1.y, i2.y, 1.0 ))
                            + i.x + vec4(0.0, i1.x, i2.x, 1.0 ));

                    // Gradients: 7x7 points over a square, mapped onto an octahedron.
                    // The ring size 17*17 = 289 is close to a multiple of 49 (49*6 = 294)
                    float n_ = 0.142857142857; // 1.0/7.0
                    vec3  ns = n_ * D.wyz - D.xzx;

                    vec4 j = p - 49.0 * floor(p * ns.z * ns.z);  //  mod(p,7*7)

                    vec4 x_ = floor(j * ns.z);
                    vec4 y_ = floor(j - 7.0 * x_ );    // mod(j,N)

                    vec4 x = x_ *ns.x + ns.yyyy;
                    vec4 y = y_ *ns.x + ns.yyyy;
                    vec4 h = 1.0 - abs(x) - abs(y);

                    vec4 b0 = vec4( x.xy, y.xy );
                    vec4 b1 = vec4( x.zw, y.zw );

                    //vec4 s0 = vec4(lessThan(b0,0.0))*2.0 - 1.0;
                    //vec4 s1 = vec4(lessThan(b1,0.0))*2.0 - 1.0;
                    vec4 s0 = floor(b0)*2.0 + 1.0;
                    vec4 s1 = floor(b1)*2.0 + 1.0;
                    vec4 sh = -step(h, vec4(0.0));

                    vec4 a0 = b0.xzyw + s0.xzyw*sh.xxyy ;
                    vec4 a1 = b1.xzyw + s1.xzyw*sh.zzww ;

                    vec3 p0 = vec3(a0.xy,h.x);
                    vec3 p1 = vec3(a0.zw,h.y);
                    vec3 p2 = vec3(a1.xy,h.z);
                    vec3 p3 = vec3(a1.zw,h.w);

                    //Normalise gradients
                    vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2, p2), dot(p3,p3)));
                    p0 *= norm.x;
                    p1 *= norm.y;
                    p2 *= norm.z;
                    p3 *= norm.w;

                    // Mix final noise value
                    vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
                    m = m * m;
                    return 42.0 * dot( m*m, vec4( dot(p0,x0), dot(p1,x1),
                                                dot(p2,x2), dot(p3,x3) ) );
                }

                vec3 snoise3( vec3 x ){
                    float s  = snoise(vec3( x ));
                    float s1 = snoise(vec3( x.y - 19.1 , x.z + 33.4 , x.x + 47.2 ));
                    float s2 = snoise(vec3( x.z + 74.2 , x.x - 124.5 , x.y + 99.4 ));
                    return vec3( s , s1 , s2 );
                }

                vec3 curl( vec3 p ){
                    const float e = .1;
                    vec3 dx = vec3( e   , 0.0 , 0.0 );
                    vec3 dy = vec3( 0.0 , e   , 0.0 );
                    vec3 dz = vec3( 0.0 , 0.0 , e   );

                    vec3 p_x0 = snoise3( p - dx );
                    vec3 p_x1 = snoise3( p + dx );
                    vec3 p_y0 = snoise3( p - dy );
                    vec3 p_y1 = snoise3( p + dy );
                    vec3 p_z0 = snoise3( p - dz );
                    vec3 p_z1 = snoise3( p + dz );

                    float x = p_y1.z - p_y0.z - p_z1.y + p_z0.y;
                    float y = p_z1.x - p_z0.x - p_x1.z + p_x0.z;
                    float z = p_x1.y - p_x0.y - p_y1.x + p_y0.x;

                    const float divisor = 1.0 / ( 2.0 * e );
                    #ifndef CURL_UNNORMALIZED
                    return normalize( vec3( x , y , z ) * divisor );
                    #else
                    return vec3( x , y , z ) * divisor;
                    #endif
                }
                    
                vec3 blendColor ( vec3 color_0, vec3 color_1, float alpha ) {
            
                    vec3 color = color_0 * ( 1.05 - alpha ) + color_1 * alpha;
            
                    return color;
            
                }

                uniform float u_st_scale;
                uniform float u_curl_scale;
                uniform float u_brightness;
                uniform float u_darkness;
        
                void main()
                {
                    vec2 pixel = 1.0/u_resolution.xy;
                    vec2 st = gl_FragCoord.xy * pixel;

                    vec3 d3 = curl( vec3( st * u_st_scale, u_time ) ) * u_curl_scale + 0.5;

                    vec4 color_0 = vec4( u_color_0, d3.r * u_brightness );
                    vec4 color_1 = vec4( u_color_1, d3.g * u_brightness );
                    vec4 color_2 = vec4( u_color_2, d3.b * u_brightness );
                    vec4 color_3 = vec4( u_color_3, d3.r * u_brightness );
                    vec4 color_4 = vec4( u_color_4, d3.g * u_brightness );
                    vec4 color_5 = vec4( u_color_5, d3.b * u_brightness );

                    vec3 color = vec3( u_darkness );
                    
                    color = blendColor( color, color_0.rgb, color_0.a );
                    color = blendColor( color, color_1.rgb, color_1.a );
                    color = blendColor( color, color_2.rgb, color_2.a );
                    color = blendColor( color, color_3.rgb, color_3.a );
                    color = blendColor( color, color_4.rgb, color_4.a );
                    color = blendColor( color, color_5.rgb, color_5.a );

                    // vec3 finalColor = color_0 + color_1 + color_2 + color_3 + color_4 + color_5;
                    
                    // color = vec3(d3.r);
                    gl_FragColor = vec4( color, 1.0);
                }
            `
            ),
            uniforms: {
              u_time: { value: 0 },
              u_resolution: { value: new Vec2(this.canvasW * 2, this.canvasH * 2) },
              u_expand: { value: 6 },
              u_color_0: { value: new Color(this.palette[0]) },
              u_color_1: { value: new Color(this.palette[1]) },
              u_color_2: { value: new Color(this.palette[2]) },
              u_color_3: { value: new Color(this.palette[3]) },
              u_color_4: { value: new Color(this.palette[4]) },
              u_color_5: { value: new Color(this.palette[5]) },
              u_st_scale: { value: this.typedata["st_scale"] },
              u_curl_scale: { value: this.typedata["curl_scale"] },
              u_brightness: { value: this.typedata["brightness"] },
              u_darkness: { value: this.typedata["darkness"] }
            }
          });
          this.rttPlane = new Mesh(this.gl, { geometry: this.rttPlaneGeo, program: this.rttProgram });
          this.isRenderTarget = true;
        }
        _resetSeed() {
        }
        _makeMaterial() {
          this._planeShader = new Program(this.gl, {
            vertex: (
              /* glsl */
              `
                attribute vec3 position;
                attribute vec2 uv;
                uniform mat4 modelViewMatrix;
                uniform mat4 projectionMatrix;
                varying vec2 vUv;
                void main() {
                    vUv = uv;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `
            ),
            fragment: (
              /* glsl */
              `
                precision highp float;
                uniform sampler2D tMap;
                uniform float uNoiseFactor;
                uniform float uTime;

                float random(vec2 co) {
                    return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
                }

                varying vec2 vUv;
                
                void main() {
                    vec4 color = texture2D(tMap, vUv);

                    float noise = (random(vUv) - 0.5) * uNoiseFactor;
                    color.rgb = color.rgb + color.rgb * noise;

                    gl_FragColor = color;
                }
            `
            ),
            uniforms: {
              tMap: { value: this.rtt.texture },
              uNoiseFactor: { value: 0.1 },
              uTime: { value: 0 }
            }
          });
        }
        _make() {
          const planeGeo = new Plane(this.gl, {
            width: this.canvasW,
            height: this.canvasH
          });
          const plane = new Mesh(this.gl, {
            geometry: planeGeo,
            program: this._planeShader
          });
          plane.setParent(this.scene);
        }
        _resetColors() {
          this.rttProgram.uniforms.u_color_0.value = new Color(this.palette[0]);
          this.rttProgram.uniforms.u_color_1.value = new Color(this.palette[1]);
          this.rttProgram.uniforms.u_color_2.value = new Color(this.palette[2]);
          this.rttProgram.uniforms.u_color_3.value = new Color(this.palette[3]);
          this.rttProgram.uniforms.u_color_4.value = new Color(this.palette[4]);
          this.rttProgram.uniforms.u_color_5.value = new Color(this.palette[5]);
        }
        _animate() {
          this.rttProgram.uniforms.u_time.value = this.frame / this.speed;
        }
        update(option, val) {
          switch (option) {
            case "noise":
              this._planeShader.uniforms.uNoiseFactor.value = parseFloat(val);
              break;
            case "speed":
              let v = parseInt(val);
              this.speed = v * -400 / 9 + 4900 / 9;
              break;
            case "pattern scale":
              let s = parseFloat(val);
              this.rttProgram.uniforms.u_st_scale.value = -19 * s + 20;
              break;
            case "edge blur":
              let e = parseFloat(val);
              this.rttProgram.uniforms.u_curl_scale.value = -4 * e + 5;
              break;
            case "brightness":
              let b = parseFloat(val);
              this.rttProgram.uniforms.u_brightness.value = b;
              break;
            case "darkness":
              let d = parseFloat(val);
              this.rttProgram.uniforms.u_darkness.value = d;
              break;
          }
        }
      };
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/extras/Sphere.js
  var Sphere;
  var init_Sphere = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/extras/Sphere.js"() {
      init_Geometry();
      init_Vec3();
      Sphere = class extends Geometry {
        constructor(gl, {
          radius = 0.5,
          widthSegments = 16,
          heightSegments = Math.ceil(widthSegments * 0.5),
          phiStart = 0,
          phiLength = Math.PI * 2,
          thetaStart = 0,
          thetaLength = Math.PI,
          attributes = {}
        } = {}) {
          const wSegs = widthSegments;
          const hSegs = heightSegments;
          const pStart = phiStart;
          const pLength = phiLength;
          const tStart = thetaStart;
          const tLength = thetaLength;
          const num = (wSegs + 1) * (hSegs + 1);
          const numIndices = wSegs * hSegs * 6;
          const position = new Float32Array(num * 3);
          const normal = new Float32Array(num * 3);
          const uv = new Float32Array(num * 2);
          const index = num > 65536 ? new Uint32Array(numIndices) : new Uint16Array(numIndices);
          let i = 0;
          let iv = 0;
          let ii = 0;
          let te = tStart + tLength;
          const grid = [];
          let n = new Vec3();
          for (let iy = 0; iy <= hSegs; iy++) {
            let vRow = [];
            let v = iy / hSegs;
            for (let ix = 0; ix <= wSegs; ix++, i++) {
              let u = ix / wSegs;
              let x = -radius * Math.cos(pStart + u * pLength) * Math.sin(tStart + v * tLength);
              let y = radius * Math.cos(tStart + v * tLength);
              let z = radius * Math.sin(pStart + u * pLength) * Math.sin(tStart + v * tLength);
              position[i * 3] = x;
              position[i * 3 + 1] = y;
              position[i * 3 + 2] = z;
              n.set(x, y, z).normalize();
              normal[i * 3] = n.x;
              normal[i * 3 + 1] = n.y;
              normal[i * 3 + 2] = n.z;
              uv[i * 2] = u;
              uv[i * 2 + 1] = 1 - v;
              vRow.push(iv++);
            }
            grid.push(vRow);
          }
          for (let iy = 0; iy < hSegs; iy++) {
            for (let ix = 0; ix < wSegs; ix++) {
              let a = grid[iy][ix + 1];
              let b = grid[iy][ix];
              let c = grid[iy + 1][ix];
              let d = grid[iy + 1][ix + 1];
              if (iy !== 0 || tStart > 0) {
                index[ii * 3] = a;
                index[ii * 3 + 1] = b;
                index[ii * 3 + 2] = d;
                ii++;
              }
              if (iy !== hSegs - 1 || te < Math.PI) {
                index[ii * 3] = b;
                index[ii * 3 + 1] = c;
                index[ii * 3 + 2] = d;
                ii++;
              }
            }
          }
          Object.assign(attributes, {
            position: { size: 3, data: position },
            normal: { size: 3, data: normal },
            uv: { size: 2, data: uv },
            index: { data: index }
          });
          super(gl, attributes);
        }
      };
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/utils/BlobMorph.js
  function BlobMorph(x, y, z, radius) {
    this.anchor = new Vec3(x, y, z);
    this.effectradius = radius;
    this.map = /* @__PURE__ */ new Map();
    this.posAttribute = null;
    this.surround = function(geometry) {
      this.posAttribute = geometry.getPosition();
      let distance3;
      for (let i = 0, length4 = this.posAttribute.count; i < length4; i++) {
        const index = i % 100;
        let vertex = new Vec3(this.posAttribute.getX(i), this.posAttribute.getY(i), this.posAttribute.getZ(i));
        distance3 = vertex.distance(this.anchor);
        if (distance3 < this.effectradius) {
          let factor = distance3 / this.effectradius;
          let weight = 1 / (Math.sqrt(2 * 3.14) * 0.25) * Math.exp(-factor * factor / (2 * 0.25 * 0.25)) / 1.6;
          this.map.set(i, weight);
        }
      }
    };
    this.moveTo = function(target_x, target_y, target_z) {
      let position = this.posAttribute;
      if (this.anchor.x === target_x && this.anchor.y === target_y && this.anchor.z === target_z) {
        return;
      }
      let dx = target_x - this.anchor.x;
      let dy = target_y - this.anchor.y;
      let dz = target_z - this.anchor.z;
      this.map.forEach(function(value, index, mapObj) {
        let currentx = position.getX(index);
        let currenty = position.getY(index);
        let currentz = position.getZ(index);
        if (value > 1e-3) {
          position.setXYZ(index, currentx + dx * value, currenty + dy * value, currentz + dz * value);
        }
      });
      this.anchor.set(target_x, target_y, target_z);
    };
  }
  var init_BlobMorph = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/utils/BlobMorph.js"() {
      init_Vec3();
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/color4bg/AbstractBackground/BigBlobBg.js
  var BigBlobBg;
  var init_BigBlobBg = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/color4bg/AbstractBackground/BigBlobBg.js"() {
      init_src();
      init_ColorBg();
      init_Sphere();
      init_BlobMorph();
      BigBlobBg = class extends ColorBg {
        constructor(params = {}) {
          super(params, 6);
          this.name = "blur-dot";
          this.options = this.params.options || {};
          this.blobs = [];
          this.start();
        }
        _size() {
          this.radius = this.canvasW / 4;
        }
        _resetSeed() {
          this.blobs = [];
          for (let i = 0; i < 4; i++) {
            let angle2 = this.rng() * Math.PI * 2;
            let anchorX = this.radius * Math.cos(angle2);
            let anchorY = this.radius * Math.sin(angle2);
            let moveToX = this.radius * (1 + this.rng() / 4) * Math.cos(angle2);
            let moveToY = this.radius * (1 + this.rng() / 4) * Math.sin(angle2);
            this.blobs.push({
              anchorX,
              anchorY,
              moveToX,
              moveToY
            });
          }
        }
        _initRtt() {
          this.rtt = new RenderTarget(this.gl, {
            width: 512,
            height: 512
          });
          this.rttCamera = new Camera(this.gl, { left: -0.5, right: 0.5, bottom: -0.5, top: 0.5, zoom: 1 });
          this.rttCamera.position.z = 1;
          this.rttPlaneGeo = new Plane(this.gl, {});
          this.rttProgram = new Program(this.gl, {
            vertex: (
              /* glsl */
              `
				attribute vec3 position;
				attribute vec2 uv;
				uniform mat4 modelViewMatrix;
				uniform mat4 projectionMatrix;
				varying vec2 vUv;
				void main() {
					vUv = uv;
					gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
				}
			`
            ),
            fragment: (
              /* glsl */
              `
				#ifdef GL_ES
				precision mediump float;
				#endif

				#define TWO_PI 6.28318530718

				uniform vec2 u_resolution;
				uniform float u_time;

				uniform vec3 u_color_0;
				uniform vec3 u_color_1;
				uniform vec3 u_color_2;
				uniform vec3 u_color_3;
				uniform vec3 u_color_4;
				uniform vec3 u_color_5;
				uniform vec4 u_dye_0;
				uniform vec4 u_dye_1;
				uniform vec4 u_dye_2;
				uniform vec4 u_dye_3;
				uniform vec4 u_dye_4;
				uniform vec4 u_dye_5;

				vec4 blurDot ( vec3 color, vec2 st, vec2 pos, float inner, float outer ) {
					float pct = distance( st, pos );   
					vec2 dist = st - pos;
					float alpha = 1. - smoothstep( inner, outer, pct );
						
					return vec4( color.rgb, alpha );
				}

				void main(){
					vec2 st = gl_FragCoord.xy/u_resolution;
					vec3 color = vec3(1.0);        

					vec4 dot_0 = blurDot( u_color_0, st, u_dye_0.xy, u_dye_0[2], u_dye_0[3] );
					vec4 dot_1 = blurDot( u_color_1, st, u_dye_1.xy, u_dye_1[2], u_dye_1[3] );
					vec4 dot_2 = blurDot( u_color_2, st, u_dye_2.xy, u_dye_2[2], u_dye_2[3] );
					vec4 dot_3 = blurDot( u_color_3, st, u_dye_3.xy, u_dye_3[2], u_dye_3[3] );
					vec4 dot_4 = blurDot( u_color_4, st, u_dye_4.xy, u_dye_4[2], u_dye_4[3] );
					vec4 dot_5 = blurDot( u_color_5, st, u_dye_5.xy, u_dye_5[2], u_dye_5[3] );
					

					color = mix( u_color_0, u_color_1, st.x );    
					color = mix( color, u_color_2, st.x*st.x + -0.040 );

					color = mix( color, dot_0.rgb, dot_0.a );
					color = mix( color, dot_1.rgb, dot_1.a );
					color = mix( color, dot_2.rgb, dot_2.a );
					color = mix( color, dot_3.rgb, dot_3.a );
					color = mix( color, dot_4.rgb, dot_4.a );
					color = mix( color, dot_5.rgb, dot_5.a );

					gl_FragColor = vec4(color,1.0);
				}
			`
            ),
            uniforms: {
              u_time: { value: 0 },
              u_resolution: { value: new Vec2(512, 512) },
              u_color_0: { value: new Color(this.palette[0]) },
              u_color_1: { value: new Color(this.palette[1]) },
              u_color_2: { value: new Color(this.palette[2]) },
              u_color_3: { value: new Color(this.palette[3]) },
              u_color_4: { value: new Color(this.palette[4]) },
              u_color_5: { value: new Color(this.palette[5]) },
              u_dye_0: { value: new Vec4(0.3, 0.8, 0.1, 0.7) },
              u_dye_1: { value: new Vec4(0.7, 0.8, 0.1, 0.7) },
              u_dye_2: { value: new Vec4(0.7, 0.2, 0.1, 0.7) },
              u_dye_3: { value: new Vec4(0.3, 0.2, 0.1, 0.7) },
              u_dye_4: { value: new Vec4(0.1, 0.5, 0.1, 0.45) },
              u_dye_5: { value: new Vec4(0.9, 0.5, 0.1, 0.45) }
            }
          });
          this.rttPlane = new Mesh(this.gl, { geometry: this.rttPlaneGeo, program: this.rttProgram });
          this.isRenderTarget = true;
        }
        _makeMaterial() {
          this._planeShader = new Program(this.gl, {
            vertex: `
				attribute vec2 uv;
				attribute vec3 position;
				uniform mat4 modelViewMatrix;
				uniform mat4 projectionMatrix;
				varying vec2 vUv;
				void main() {
					vUv = uv;
					gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
				}
			`,
            fragment: `
				precision highp float;
                uniform vec3 u_color_0;
				varying vec2 vUv;
				void main() {
					gl_FragColor = vec4(u_color_0, 1.0);
				}
			`,
            uniforms: {
              u_color_0: { value: new Color(this.palette[0]) }
            }
          });
          this._blobShader = new Program(this.gl, {
            vertex: (
              /* glsl */
              `
                attribute vec3 position;
                attribute vec3 normal;
                attribute vec2 uv;
                uniform mat4 modelViewMatrix;
                uniform mat4 projectionMatrix;
                uniform mat3 normalMatrix;
                uniform vec3 uLightDirection;
                uniform vec3 uLightDiffuse;
                varying vec2 vUv;
                varying float lambertTerm;
                void main() {
                    vUv = uv;

                    vec3 N = normalize( vec3( normalMatrix * normal ) );
                    vec3 L = normalize( uLightDirection );
        
                    lambertTerm = dot( N, -L );
        
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `
            ),
            fragment: (
              /* glsl */
              `
				precision highp float;
				uniform sampler2D tMap;
				uniform float uTime;
				uniform float uMagnitude;

                uniform vec3 uLightDirection;
                uniform vec3 uLightDiffuse;

				varying vec2 vUv;
                varying float lambertTerm;
                const float speed = 15.0;
				
				void main() {
					vec2 wavyCoord;
					wavyCoord.s = vUv.s + (sin(uTime+vUv.t*speed) * uMagnitude);
					wavyCoord.t = vUv.t + (cos(uTime+vUv.s*speed) * uMagnitude);
					vec4 frameColor = texture2D(tMap, wavyCoord);
                    float l = lambertTerm * 1.47;
                    vec3 finalColor = frameColor.rgb * (l) + uLightDiffuse * (1.0 - l);
					gl_FragColor = vec4(finalColor.rgb, 1.0);
				}
            `
            ),
            uniforms: {
              tMap: { value: this.rtt.texture },
              uTime: { value: 0 },
              uMagnitude: { value: 0.15 },
              uLightDirection: { value: new Vec3(0, 0, -1) },
              uLightDiffuse: { value: new Color(this.palette[0]) }
            }
          });
        }
        _make() {
          console.log("make");
          const planeGeometry = new Plane(this.gl, {
            width: this.canvasW,
            height: this.canvasH
          });
          const plane = new Mesh(this.gl, { geometry: planeGeometry, program: this._planeShader });
          plane.setParent(this.scene);
          this.blob_geo = new Sphere(this.gl, {
            radius: this.radius,
            widthSegments: 128,
            heightSegments: 128
          });
          for (let i = 0; i < 4; i++) {
            let blob = this.blobs[i];
            let convex2 = new BlobMorph(blob.anchorX, blob.anchorY, 0, this.radius);
            convex2.surround(this.blob_geo);
            convex2.moveTo(blob.moveToX, blob.moveToY, 0);
          }
          this.blob = new Mesh(this.gl, {
            // mode: this.gl.LINES,
            geometry: this.blob_geo,
            program: this._blobShader
          });
          this.blob.setParent(this.scene);
        }
        _resetColors() {
          this._planeShader.uniforms.u_color_0.value = new Color(this.palette[0]);
          this.rttProgram.uniforms.u_color_0.value = new Color(this.palette[0]);
          this.rttProgram.uniforms.u_color_1.value = new Color(this.palette[1]);
          this.rttProgram.uniforms.u_color_2.value = new Color(this.palette[2]);
          this.rttProgram.uniforms.u_color_3.value = new Color(this.palette[3]);
          this.rttProgram.uniforms.u_color_4.value = new Color(this.palette[4]);
          this.rttProgram.uniforms.u_color_5.value = new Color(this.palette[5]);
          this._blobShader.uniforms.uLightDiffuse.value = new Color(this.palette[0]);
        }
        _animate() {
          this._blobShader.uniforms.uTime.value = this.frame / 50;
        }
      };
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/color4bg/AbstractBackground/BlurDotBg.js
  var BlurDotBg;
  var init_BlurDotBg = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/color4bg/AbstractBackground/BlurDotBg.js"() {
      init_src();
      init_ColorBg();
      BlurDotBg = class extends ColorBg {
        constructor(params = {}) {
          super(params, 4);
          this.name = "blur-dot";
          this.options = this.params.options || {};
          this.ratio;
          this.rect;
          this.move = [0, 0, 0, 0];
          this.start();
        }
        _size() {
          this.ratio = this.canvasW / this.canvasH;
          this.rect = new Vec2(this.ratio / 2, 1 / 2);
        }
        _initRtt() {
          this.rtt = new RenderTarget(this.gl, {
            width: 512,
            height: 512
          });
          this.rttCamera = new Camera(this.gl, { left: -0.5, right: 0.5, bottom: -0.5, top: 0.5, zoom: 1 });
          this.rttCamera.position.z = 1;
          this.rttPlaneGeo = new Plane(this.gl, {});
          this.rttProgram = new Program(this.gl, {
            vertex: (
              /* glsl */
              `
				attribute vec3 position;
				attribute vec2 uv;
				uniform mat4 modelViewMatrix;
				uniform mat4 projectionMatrix;
				varying vec2 vUv;
				void main() {
					vUv = uv;
					gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
				}
			`
            ),
            fragment: (
              /* glsl */
              `
                #ifdef GL_ES
                precision mediump float;
                #endif
            
                #define TWO_PI 6.28318530718
            
                uniform float u_time;
                uniform vec2 u_resolution;
                uniform float u_ratio;
            
                uniform vec3 u_color_0;
                uniform vec3 u_color_1;
                uniform vec3 u_color_2;
                uniform vec3 u_color_3;

                uniform float u_p0_s;
                uniform float u_p1_s;
                uniform float u_p2_s;
                uniform float u_p3_s;
            
                uniform float u_p0x;
                uniform float u_p0y;
            
                uniform float u_p1x;
                uniform float u_p1y;
            
                uniform float u_p2x;
                uniform float u_p2y;
            
                uniform float u_p3x;
                uniform float u_p3y;
            
            
                vec4 blurDot ( vec3 color, vec2 st, vec2 pos, float inner, float outer ) {
                        
                    float pct = distance( st, pos );
                    
                    float alpha = 1. - smoothstep( inner, outer, pct );
                        
                    return vec4( color.rgb, alpha );
                }
            
                vec3 blendColor ( vec3 color_0, vec3 color_1, float alpha ) {
            
                    vec3 color = color_0 * ( 1.05 - alpha ) + color_1 * alpha;
            
                    return color;
            
                }
            
                void main(){

                    vec2 st = gl_FragCoord.xy / u_resolution;
                    st.x *= u_ratio;
                    st.x -= u_ratio / 2.;
                    st.y -= 0.5;

                    vec3 color = vec3(1.0);
                    
                    vec4 dot_color_0 = blurDot( u_color_0, st, vec2( u_p0x, u_p0y ), 0.1, u_p0_s );
                    vec4 dot_color_1 = blurDot( u_color_1, st, vec2( u_p1x, u_p1y ), 0.1, u_p1_s );
                    vec4 dot_color_2 = blurDot( u_color_2, st, vec2( u_p2x, u_p2y ), 0.1, u_p2_s );
                    vec4 dot_color_3 = blurDot( u_color_3, st, vec2( u_p3x, u_p3y ), 0.1, u_p3_s );
                    
                    color = blendColor( color, dot_color_3.rgb, dot_color_3.a );
                    color = blendColor( color, dot_color_2.rgb, dot_color_2.a );
                    color = blendColor( color, dot_color_1.rgb, dot_color_1.a );
                    color = blendColor( color, dot_color_0.rgb, dot_color_0.a );
                    
                    gl_FragColor = vec4(color,1.0);
                }
			`
            ),
            uniforms: {
              u_time: { value: 0 },
              u_resolution: { value: new Vec2(512, 512) },
              u_ratio: { value: this.ratio },
              u_p0x: { value: -this.rect.x * 0.6 },
              u_p0y: { value: -this.rect.y * 0.3 },
              u_p1x: { value: -this.rect.x * 0.3 },
              u_p1y: { value: this.rect.y * 0.3 },
              u_p2x: { value: this.rect.x * 0.3 },
              u_p2y: { value: -this.rect.y * 0.3 },
              u_p3x: { value: this.rect.x * 0.6 },
              u_p3y: { value: this.rect.y * 0.3 },
              u_p0_s: { value: this.p0_s },
              u_p1_s: { value: this.p1_s },
              u_p2_s: { value: this.p2_s },
              u_p3_s: { value: this.p3_s },
              u_color_0: { value: new Color(this.palette[0]) },
              u_color_1: { value: new Color(this.palette[1]) },
              u_color_2: { value: new Color(this.palette[2]) },
              u_color_3: { value: new Color(this.palette[3]) }
            }
          });
          this.rttPlane = new Mesh(this.gl, { geometry: this.rttPlaneGeo, program: this.rttProgram });
          this.isRenderTarget = true;
        }
        _resetSeed() {
          this.rttProgram.uniforms.u_p0_s.value = this.rng() + 0.8;
          this.rttProgram.uniforms.u_p1_s.value = this.rng() + 0.8;
          this.rttProgram.uniforms.u_p2_s.value = this.rng() + 0.8;
          this.rttProgram.uniforms.u_p3_s.value = this.rng() + 0.8;
          this.move[0] = Math.floor(this.rng() * 100);
          this.move[1] = Math.floor(this.rng() * 100);
          this.move[2] = Math.floor(this.rng() * 100);
          this.move[3] = Math.floor(this.rng() * 100);
        }
        _makeMaterial() {
          this.planeShader = new Program(this.gl, {
            vertex: (
              /* glsl */
              `
                attribute vec3 position;
                attribute vec2 uv;
                uniform mat4 modelViewMatrix;
                uniform mat4 projectionMatrix;
                varying vec2 vUv;
                void main() {
                    vUv = uv;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `
            ),
            fragment: (
              /* glsl */
              `
				precision highp float;
				uniform sampler2D tMap;
				uniform float uTime;

				float random(vec2 co) {
					return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
				}

				varying vec2 vUv;
				
				void main() {
					vec4 color = texture2D(tMap, vUv);

					float noise = (random(vUv) - 0.5) * 0.1;
					color.rgb = color.rgb + color.rgb * noise;

					gl_FragColor = color;
				}
            `
            ),
            uniforms: {
              tMap: { value: this.rtt.texture },
              uTime: { value: 0 }
            }
          });
        }
        _make() {
          const planeGeo = new Plane(this.gl, {
            width: this.canvasW,
            height: this.canvasH
          });
          const plane = new Mesh(this.gl, {
            // mode: this.gl.LINES,
            geometry: planeGeo,
            program: this.planeShader
          });
          plane.setParent(this.scene);
        }
        _resetColors() {
          this.rttProgram.uniforms.u_color_0.value = new Color(this.palette[0]);
          this.rttProgram.uniforms.u_color_1.value = new Color(this.palette[1]);
          this.rttProgram.uniforms.u_color_2.value = new Color(this.palette[2]);
          this.rttProgram.uniforms.u_color_3.value = new Color(this.palette[3]);
        }
        _animate() {
          this.rttProgram.uniforms["u_p0x"].value = Math.cos((this.frame + this.move[0]) / 150) * this.rect.x;
          this.rttProgram.uniforms["u_p0y"].value = Math.sin((this.frame + this.move[0]) / 300) * this.rect.y;
          this.rttProgram.uniforms["u_p1x"].value = Math.sin((this.frame + this.move[1]) / 300) * this.rect.x;
          this.rttProgram.uniforms["u_p1y"].value = Math.cos((this.frame + this.move[1]) / 200) * this.rect.y;
          this.rttProgram.uniforms["u_p2x"].value = Math.cos((this.frame + this.move[2]) / 200) * this.rect.x;
          this.rttProgram.uniforms["u_p2y"].value = Math.cos((this.frame + this.move[2]) / 300) * this.rect.y;
          this.rttProgram.uniforms["u_p3x"].value = Math.sin((this.frame + this.move[3]) / 150) * this.rect.x;
          this.rttProgram.uniforms["u_p3y"].value = Math.sin((this.frame + this.move[3]) / 200) * this.rect.y;
        }
      };
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/color4bg/AbstractBackground/BlurGradientBg.js
  var BlurGradientBg;
  var init_BlurGradientBg = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/color4bg/AbstractBackground/BlurGradientBg.js"() {
      init_src();
      init_ColorBg();
      BlurGradientBg = class extends ColorBg {
        constructor(params = {}) {
          super(params, 4);
          this.name = "blur-gradient";
          this.start();
        }
        _initRtt() {
          this.rtt = new RenderTarget(this.gl, {
            width: 512,
            height: 512
          });
          this.rttCamera = new Camera(this.gl, { left: -0.5, right: 0.5, bottom: -0.5, top: 0.5, zoom: 1 });
          this.rttCamera.position.z = 1;
          this.rttPlaneGeo = new Plane(this.gl, {});
          this.rttProgram = new Program(this.gl, {
            vertex: (
              /* glsl */
              `
                attribute vec3 position;
                attribute vec2 uv;
                uniform mat4 modelViewMatrix;
                uniform mat4 projectionMatrix;
                varying vec2 vUv;
                void main() {
                    vUv = uv;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `
            ),
            fragment: (
              /* glsl */
              `
                #ifdef GL_ES
                precision mediump float;
                #endif
        
                uniform float u_time;
                uniform vec2 u_resolution;
        
                uniform vec3 u_color_0;
                uniform vec3 u_color_1;
                uniform vec3 u_color_2;
                uniform vec3 u_color_3;
        
                uniform float u_scale;
                uniform float u_rand_1;
                uniform float u_rand_2;
        
                #define S(a,b,t) smoothstep(a,b,t)
        
                varying vec2 vUv;
        
                mat2 Rot(float a)
                {
                    float s = sin(a);
                    float c = cos(a);
                    return mat2(c, -s, s, c);
                }
        
                vec2 hash( vec2 p )
                {
                    p = vec2( dot(p,vec2(2127.1,81.17)), dot(p,vec2(1269.5,283.37)) );
                    return fract(sin(p)*43758.5453);
                }
        
                float noise( in vec2 p )
                {
                    vec2 i = floor( p );
                    vec2 f = fract( p );
                    
                    vec2 u = f*f*(3.0-2.0*f);
            
                    float n = mix( mix( dot( -1.0+2.0*hash( i + vec2(0.0,0.0) ), f - vec2(0.0,0.0) ), 
                                        dot( -1.0+2.0*hash( i + vec2(1.0,0.0) ), f - vec2(1.0,0.0) ), u.x),
                                    mix( dot( -1.0+2.0*hash( i + vec2(0.0,1.0) ), f - vec2(0.0,1.0) ), 
                                        dot( -1.0+2.0*hash( i + vec2(1.0,1.0) ), f - vec2(1.0,1.0) ), u.x), u.y);
                    return 0.5 + 0.5*n;
                }
        
        
                void main()
                {
                    vec2 uv = gl_FragCoord.xy/u_resolution.xy;
                    float ratio = u_resolution.x / u_resolution.y;
        
                    vec2 tuv = vUv;
                    tuv *= u_scale;
                    tuv -= .5;
        
                    // rotate with Noise
                    float degree = noise(vec2(u_time*.1, tuv.x*tuv.y));
        
                    tuv *= Rot( radians( ( degree - 0.5 ) * 720. + 180. ));
        
                    // Wave warp with sin
                    float frequency = 5.;
                    float amplitude = 130.;
                    float speed = 2.;
                    tuv.x += sin( tuv.y * frequency + speed ) / amplitude;
                    tuv.y += sin( tuv.x * frequency * 1.5 + speed ) / ( amplitude * .5 );
        
                    vec3 layer1 = mix( u_color_0, u_color_1, S( -0.3, .2, ( tuv * Rot( radians( u_rand_1 ))).x));
                    vec3 layer2 = mix( u_color_2, u_color_3, S( -0.3, .2, ( tuv * Rot( radians( u_rand_2 ))).x));
                    
                    vec3 finalComp = mix( layer1, layer2, S( 0.5, -0.3, tuv.y ) );
                    
                    gl_FragColor = vec4( finalComp, 1.0 );
                }
            `
            ),
            uniforms: {
              u_time: { value: 0 },
              u_resolution: { value: new Vec2(this.canvasW * 2, this.canvasH * 2) },
              u_color_0: { value: new Color(this.palette[0]) },
              u_color_1: { value: new Color(this.palette[1]) },
              u_color_2: { value: new Color(this.palette[2]) },
              u_color_3: { value: new Color(this.palette[3]) },
              u_scale: { value: 1.3 },
              u_rand_1: { value: 0 },
              u_rand_2: { value: 0 }
            }
          });
          this.rttPlane = new Mesh(this.gl, { geometry: this.rttPlaneGeo, program: this.rttProgram });
          this.isRenderTarget = true;
        }
        _resetSeed() {
          this.rttProgram.uniforms.u_rand_1.value = this.rng() * 200 - 100;
          this.rttProgram.uniforms.u_rand_2.value = this.rng() * 200 - 100;
        }
        _makeMaterial() {
          this._planeShader = new Program(this.gl, {
            vertex: (
              /* glsl */
              `
                attribute vec3 position;
                attribute vec2 uv;
                uniform mat4 modelViewMatrix;
                uniform mat4 projectionMatrix;
                varying vec2 vUv;
                void main() {
                    vUv = uv;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `
            ),
            fragment: (
              /* glsl */
              `
                precision highp float;
                uniform sampler2D tMap;
                uniform float uNoiseFactor;
                uniform float uTime;

                float random(vec2 co) {
                    return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
                }

                varying vec2 vUv;
                
                void main() {
                    vec4 color = texture2D(tMap, vUv);

                    float noise = (random(vUv) - 0.5) * uNoiseFactor;
                    color.rgb = color.rgb + color.rgb * noise;

                    gl_FragColor = color;
                }
            `
            ),
            uniforms: {
              tMap: { value: this.rtt.texture },
              uNoiseFactor: { value: 0.1 },
              uTime: { value: 0 }
            }
          });
        }
        _make() {
          const planeGeo = new Plane(this.gl, {
            width: this.canvasW,
            height: this.canvasH
          });
          const plane = new Mesh(this.gl, {
            geometry: planeGeo,
            program: this._planeShader
          });
          plane.setParent(this.scene);
        }
        _resetColors() {
          this.rttProgram.uniforms.u_color_0.value = new Color(this.palette[0]);
          this.rttProgram.uniforms.u_color_1.value = new Color(this.palette[1]);
          this.rttProgram.uniforms.u_color_2.value = new Color(this.palette[2]);
          this.rttProgram.uniforms.u_color_3.value = new Color(this.palette[3]);
        }
        _animate() {
          this.rttProgram.uniforms.u_time.value = Math.sin(this.frame / 200) * 10;
        }
        update(option, val) {
          switch (option) {
            case "noise":
              this._planeShader.uniforms.uNoiseFactor.value = parseFloat(val);
              break;
          }
        }
      };
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/color4bg/AbstractBackground/shaders/ChaosWaves.js
  var shader, ChaosWaves_default;
  var init_ChaosWaves = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/color4bg/AbstractBackground/shaders/ChaosWaves.js"() {
      shader = `

precision mediump float;

uniform vec2 u_resolution;
uniform float u_time;

uniform vec3 u_color_0;
uniform vec3 u_color_1;
uniform vec3 u_color_2;
uniform vec3 u_color_3;
uniform vec3 u_color_4;
uniform vec3 u_color_5;

uniform float u_expand;
uniform float u_random;


vec3 lut( float x ) {

    if(x<0.0 || x>1.0)
        return u_color_0;

    vec3 color = vec3(1.0);
    
    float P1 = abs(x - 0.0);
    float P2 = abs(x - 0.167);
    float P3 = abs(x - 0.334);
    float P4 = abs(x - 0.500);
    float P5 = abs(x - 0.667);
    float P6 = abs(x - 0.833);
    float P7 = abs(x - 1.0);
    
    float R1 = smoothstep( 1., -0.0, P1 * u_expand) / 1.;
    float R2 = smoothstep( 1., -0.0, P2 * u_expand) / 1.;
    float R3 = smoothstep( 1., -0.0, P3 * u_expand) / 1.;
    float R4 = smoothstep( 1., -0.0, P4 * u_expand) / 1.;
    float R5 = smoothstep( 1., -0.0, P5 * u_expand) / 1.;
    float R6 = smoothstep( 1., -0.0, P6 * u_expand) / 1.;
    float R7 = smoothstep( 1., -0.0, P7 * u_expand) / 1.;
    
    color = u_color_0 * R1 + 
            u_color_1 * R2 +
            u_color_2 * R3 +
            u_color_3 * R4 +
            u_color_4 * R5 + 
            u_color_5 * R6 +
            u_color_0 * R7;
    
    return color;
}

varying vec2 vUv;

float colormap_red(float x) {
    if (x < 0.0) {
        return 54.0 / 255.0;
    } else if (x < 20049.0 / 82979.0) {
        return (829.79 * x + 54.51) / 255.0;
    } else {
        return 1.0;
    }
}

float colormap_green(float x) {
    if (x < 20049.0 / 82979.0) {
        return 0.0;
    } else if (x < 327013.0 / 810990.0) {
        return (8546482679670.0 / 10875673217.0 * x - 2064961390770.0 / 10875673217.0) / 255.0;
    } else if (x <= 1.0) {
        return (103806720.0 / 483977.0 * x + 19607415.0 / 483977.0) / 255.0;
    } else {
        return 1.0;
    }
}

float colormap_blue(float x) {
    if (x < 0.0) {
        return 54.0 / 255.0;
    } else if (x < 7249.0 / 82979.0) {
        return (829.79 * x + 54.51) / 255.0;
    } else if (x < 20049.0 / 82979.0) {
        return 127.0 / 255.0;
    } else if (x < 327013.0 / 810990.0) {
        return (792.02249341361393720147485376583 * x - 64.364790735602331034989206222672) / 255.0;
    } else {
        return 1.0;
    }
}

vec4 colormap(float x) {
    return vec4(colormap_red(x), colormap_green(x), colormap_blue(x), 1.0);
}

float rand(vec2 n) { 
    return fract(sin(dot(n, vec2(12.9898, 4.1414))) * 43758.5453);
}

float noise(vec2 p){
    vec2 ip = floor(p);
    vec2 u = fract(p);
    u = u*u*(3.0-2.0*u);

    float res = mix(
        mix(rand(ip),rand(ip+vec2(1.0,0.0)),u.x),
        mix(rand(ip+vec2(0.0,1.0)),rand(ip+vec2(1.0,1.0)),u.x),u.y);
    return res*res;
}

const mat2 mtx = mat2( 0.80,  0.60, -0.60,  0.80 );

float fbm( vec2 p )
{
    float f = 0.0;

    f += 0.500000*noise( p + 0.  ); p = mtx * p * 2.02;
    f += 0.031250*noise( p + u_time ); p = mtx * p * 2.01;
    f += 0.250000*noise( p + u_time); p = mtx * p * (1.03 + u_random);
    f += 0.125000*noise( p ); p = mtx * p * 2.01;
    f += 0.062500*noise( p + u_time); p = mtx * p * 2.04;
    f += 0.015625*noise( p + sin(u_time) );

    return f/0.96875;
}

float pattern( in vec2 p )
{
    return fbm( p + fbm( p + fbm( p + fbm(p) ) ) );
}

void main()
{
    float shade = pattern(vUv);

    vec3 color = lut(shade);

    gl_FragColor = vec4( color, 1.0);
}
`;
      ChaosWaves_default = shader;
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/color4bg/AbstractBackground/ChaosWavesBg.js
  var ChaosWavesBg;
  var init_ChaosWavesBg = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/color4bg/AbstractBackground/ChaosWavesBg.js"() {
      init_src();
      init_ColorBg();
      init_ChaosWaves();
      ChaosWavesBg = class extends ColorBg {
        constructor(params = {}) {
          super(params, 6);
          this.name = "chaos-waves";
          this.speed = 500;
          this.start();
        }
        _initRtt() {
          this.rtt = new RenderTarget(this.gl, {
            width: 512,
            height: 512
          });
          this.rttCamera = new Camera(this.gl, { left: -0.5, right: 0.5, bottom: -0.5, top: 0.5, zoom: 1 });
          this.rttCamera.position.z = 1;
          this.rttPlaneGeo = new Plane(this.gl, {});
          this.rttProgram = new Program(this.gl, {
            vertex: (
              /* glsl */
              `
                attribute vec3 position;
                attribute vec2 uv;
                uniform mat4 modelViewMatrix;
                uniform mat4 projectionMatrix;
                varying vec2 vUv;
                void main() {
                    vUv = uv;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `
            ),
            fragment: ChaosWaves_default,
            uniforms: {
              u_time: { value: 0 },
              u_resolution: { value: new Vec2(this.canvasW * 2, this.canvasH * 2) },
              u_expand: { value: 6 },
              u_random: { value: this.rng() * 10 + 5 },
              u_color_0: { value: new Color(this.palette[0]) },
              u_color_1: { value: new Color(this.palette[1]) },
              u_color_2: { value: new Color(this.palette[2]) },
              u_color_3: { value: new Color(this.palette[3]) },
              u_color_4: { value: new Color(this.palette[4]) },
              u_color_5: { value: new Color(this.palette[5]) }
            }
          });
          this.rttPlane = new Mesh(this.gl, { geometry: this.rttPlaneGeo, program: this.rttProgram });
          this.isRenderTarget = true;
        }
        _resetSeed() {
          this.rttProgram.uniforms.u_random.value = this.rng();
        }
        _makeMaterial() {
          this._planeShader = new Program(this.gl, {
            vertex: (
              /* glsl */
              `
                attribute vec3 position;
                attribute vec2 uv;
                uniform mat4 modelViewMatrix;
                uniform mat4 projectionMatrix;
                varying vec2 vUv;
                void main() {
                    vUv = uv;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `
            ),
            fragment: (
              /* glsl */
              `
                precision highp float;
                uniform sampler2D tMap;
                uniform float uNoiseFactor;
                uniform float uTime;

                float random(vec2 co) {
                    return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
                }

                varying vec2 vUv;
                
                void main() {
                    vec4 color = texture2D(tMap, vUv);

                    float noise = (random(vUv) - 0.5) * uNoiseFactor;
                    color.rgb = color.rgb + color.rgb * noise;

                    gl_FragColor = color;
                }
            `
            ),
            uniforms: {
              tMap: { value: this.rtt.texture },
              uNoiseFactor: { value: 0.1 },
              uTime: { value: 0 }
            }
          });
        }
        _make() {
          const planeGeo = new Plane(this.gl, {
            width: this.canvasW,
            height: this.canvasH
          });
          const plane = new Mesh(this.gl, {
            geometry: planeGeo,
            program: this._planeShader
          });
          plane.setParent(this.scene);
        }
        _resetColors() {
          this.rttProgram.uniforms.u_color_0.value = new Color(this.palette[0]);
          this.rttProgram.uniforms.u_color_1.value = new Color(this.palette[1]);
          this.rttProgram.uniforms.u_color_2.value = new Color(this.palette[2]);
          this.rttProgram.uniforms.u_color_3.value = new Color(this.palette[3]);
          this.rttProgram.uniforms.u_color_4.value = new Color(this.palette[4]);
          this.rttProgram.uniforms.u_color_5.value = new Color(this.palette[5]);
        }
        _animate() {
          this.rttProgram.uniforms.u_time.value = this.frame / this.speed;
        }
        update(option, val) {
          switch (option) {
            case "noise":
              this._planeShader.uniforms.uNoiseFactor.value = parseFloat(val);
              break;
            case "speed":
              let v = parseInt(val);
              this.speed = v * -480 / 19 + 9980 / 19;
              console.log(this.speed);
              break;
          }
        }
      };
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/color4bg/AbstractBackground/shaders/CurveGradient.js
  var shader2, CurveGradient_default;
  var init_CurveGradient = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/color4bg/AbstractBackground/shaders/CurveGradient.js"() {
      shader2 = `// Author:
// Title:

#ifdef GL_ES
precision mediump float;
#endif



uniform vec2 u_resolution;
uniform float u_time;
uniform float u_expand;
uniform float u_scale;

uniform vec3 u_color_0;
uniform vec3 u_color_1;
uniform vec3 u_color_2;
uniform vec3 u_color_3;
uniform vec3 u_color_4;
uniform vec3 u_color_5;

varying vec2 vUv;


vec3 lut( float x ) {

    if(x<0.0 || x>1.0)
        return u_color_0;

    vec3 color = vec3(1.0);
    
    float P1 = abs(x - 0.0);
    float P2 = abs(x - 0.167);
    float P3 = abs(x - 0.334);
    float P4 = abs(x - 0.500);
    float P5 = abs(x - 0.667);
    float P6 = abs(x - 0.833);
    float P7 = abs(x - 1.0);
    
    float R1 = smoothstep( 1., -0.0, P1 * u_expand) / 1.;
    float R2 = smoothstep( 1., -0.0, P2 * u_expand) / 1.;
    float R3 = smoothstep( 1., -0.0, P3 * u_expand) / 1.;
    float R4 = smoothstep( 1., -0.0, P4 * u_expand) / 1.;
    float R5 = smoothstep( 1., -0.0, P5 * u_expand) / 1.;
    float R6 = smoothstep( 1., -0.0, P6 * u_expand) / 1.;
    float R7 = smoothstep( 1., -0.0, P7 * u_expand) / 1.;
    
    color = u_color_0 * R1 + 
            u_color_1 * R2 +
            u_color_2 * R3 +
            u_color_3 * R4 +
            u_color_4 * R5 + 
            u_color_5 * R6 +
            u_color_0 * R7;
    
    return color;
}

vec3 lut2(float t) {
    if (t < 0.2) {
        // Interpolate between u_color_0 and u_color_1
        return mix(u_color_0, u_color_1, t / 0.2);
    } else if (t < 0.4) {
        // Interpolate between u_color_1 and u_color_2
        return mix(u_color_1, u_color_2, (t - 0.2) / 0.2);
    } else if (t < 0.6) {
        // Interpolate between u_color_2 and u_color_3
        return mix(u_color_2, u_color_3, (t - 0.4) / 0.2);
    } else if (t < 0.8) {
        // Interpolate between u_color_3 and u_color_4
        return mix(u_color_3, u_color_4, (t - 0.6) / 0.2);
    } else {
        // Interpolate between u_color_4 and u_color_5
        return mix(u_color_4, u_color_5, (t - 0.8) / 0.2);
    }
}

void main() {
    float mr = min(u_resolution.x, u_resolution.y);
    vec2 uv = (gl_FragCoord.xy * 2.0 - u_resolution.xy) / mr;

	vec2 sst = uv * u_scale;

    float d = -u_time * 0.5;
    float a = 0.0;
    for (float i = 0.0; i < 8.0; ++i) {
        a -= cos(i + d - a * sst.x);
        d += sin(sst.y * i + a);
    }
    d += u_time * 0.5;
    vec3 col = vec3(cos(sst * vec2(d, a)) * 0.6 + 0.4, cos(a + d) * 0.5 + 0.5);
    col = cos(col * cos(vec3(d, a, 2.5)) * 0.5 + 0.5);
    
    float f = clamp(0.0, 1.0, col.r * col.r * col.b);
    
    vec3 finalCol = lut2(f);
    gl_FragColor = vec4(finalCol, 1);
}
`;
      CurveGradient_default = shader2;
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/color4bg/AbstractBackground/CurveGradientBg.js
  var CurveGradientBg;
  var init_CurveGradientBg = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/color4bg/AbstractBackground/CurveGradientBg.js"() {
      init_src();
      init_ColorBg();
      init_CurveGradient();
      CurveGradientBg = class extends ColorBg {
        constructor(params = {}) {
          super(params, 6);
          this.name = "curve-gradient";
          this.speed = 1;
          this.start();
        }
        _size() {
          this.ratio = this.canvasW / this.canvasH;
        }
        _initRtt() {
          this.rtt = new RenderTarget(this.gl, {
            width: 1024,
            height: 1024
          });
          this.rttCamera = new Camera(this.gl, { left: -0.5, right: 0.5, bottom: -0.5, top: 0.5, zoom: 1 });
          this.rttCamera.position.z = 1;
          this.rttPlaneGeo = new Plane(this.gl, {});
          this.rttProgram = new Program(this.gl, {
            vertex: (
              /* glsl */
              `
                attribute vec3 position;
                attribute vec2 uv;
                uniform mat4 modelViewMatrix;
                uniform mat4 projectionMatrix;
                varying vec2 vUv;
                void main() {
                    vUv = uv;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `
            ),
            fragment: CurveGradient_default,
            uniforms: {
              u_time: { value: 0 },
              u_resolution: { value: new Vec2(1024, 1024) },
              u_expand: { value: 6 },
              u_random: { value: this.rng() },
              u_scale: { value: 1 },
              u_color_0: { value: new Color(this.palette[0]) },
              u_color_1: { value: new Color(this.palette[1]) },
              u_color_2: { value: new Color(this.palette[2]) },
              u_color_3: { value: new Color(this.palette[3]) },
              u_color_4: { value: new Color(this.palette[4]) },
              u_color_5: { value: new Color(this.palette[5]) }
            }
          });
          this.rttPlane = new Mesh(this.gl, { geometry: this.rttPlaneGeo, program: this.rttProgram });
          this.isRenderTarget = true;
        }
        _resetSeed() {
          this.rttProgram.uniforms.u_random.value = this.rng();
        }
        _makeMaterial() {
          this._planeShader = new Program(this.gl, {
            vertex: (
              /* glsl */
              `
                attribute vec3 position;
                attribute vec2 uv;
                uniform mat4 modelViewMatrix;
                uniform mat4 projectionMatrix;
                varying vec2 vUv;
                void main() {
                    vUv = uv;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `
            ),
            fragment: (
              /* glsl */
              `
                precision highp float;
                uniform sampler2D tMap;
                uniform float uNoiseFactor;
                uniform float uTime;

                float random(vec2 co) {
                    return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
                }

                varying vec2 vUv;
                
                void main() {
                    vec4 color = texture2D(tMap, vUv);

                    float noise = (random(vUv) - 0.5) * uNoiseFactor;
                    color.rgb = color.rgb + color.rgb * noise;

                    gl_FragColor = color;
                }
            `
            ),
            uniforms: {
              tMap: { value: this.rtt.texture },
              uNoiseFactor: { value: 0.1 },
              uTime: { value: 0 }
            }
          });
        }
        _make() {
          const planeGeo = new Plane(this.gl, {
            width: this.canvasW,
            height: this.canvasH
          });
          const plane = new Mesh(this.gl, {
            geometry: planeGeo,
            program: this._planeShader
          });
          plane.setParent(this.scene);
        }
        _resetColors() {
          this.rttProgram.uniforms.u_color_0.value = new Color(this.palette[0]);
          this.rttProgram.uniforms.u_color_1.value = new Color(this.palette[1]);
          this.rttProgram.uniforms.u_color_2.value = new Color(this.palette[2]);
          this.rttProgram.uniforms.u_color_3.value = new Color(this.palette[3]);
          this.rttProgram.uniforms.u_color_4.value = new Color(this.palette[4]);
          this.rttProgram.uniforms.u_color_5.value = new Color(this.palette[5]);
        }
        _animate() {
          this.rttProgram.uniforms.u_time.value = this.frame * this.speed / 100;
          console.log(1);
        }
        update(option, val) {
          switch (option) {
            case "noise":
              this._planeShader.uniforms.uNoiseFactor.value = parseFloat(val);
              break;
            case "speed":
              this.speed = parseFloat(val);
              break;
            case "density":
              this.rttProgram.uniforms.u_density.value = parseFloat(val);
              break;
            case "scale":
              this.rttProgram.uniforms.u_scale.value = parseFloat(val);
              break;
          }
        }
      };
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/color4bg/AbstractBackground/shaders/GridArray.js
  var shader3, GridArray_default;
  var init_GridArray = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/color4bg/AbstractBackground/shaders/GridArray.js"() {
      shader3 = `
precision mediump float;

uniform float u_time;
uniform vec2 u_resolution;

uniform float u_scale;
uniform float u_seed;
uniform float u_w;
uniform float u_h;
uniform float u_x;
uniform float u_y;
uniform float u_amplitude;
uniform float u_radius;
uniform float u_borderwidth;
uniform float u_rotateCanvas;
uniform float u_rotateUnit;

uniform vec3 u_color_0;
uniform vec3 u_color_1;
uniform vec3 u_color_2;
uniform vec3 u_color_3;
uniform vec3 u_color_4;
uniform vec3 u_color_5;

varying vec2 vUv;

vec2 rotate(vec2 uv, float angle) {
    float x = uv.x - 0.5;
    float y = uv.y - 0.5;
    float c = cos(radians(angle));
    float s = sin(radians(angle));
    return vec2(
        x * c - y * s + 0.5,
        x * s + y * c + 0.5
    );
}

float box( vec2 st, vec2 pos, vec2 size ) {
    vec2 percent = (st - pos) / size;
	if (all(greaterThanEqual(percent, vec2(0.0))) && all(lessThanEqual(percent, vec2(1.0)))) {
        return 1.0;
    } else {
        return 0.0;
    }
}

float box( vec2 st, vec2 pos, vec2 size, float radius ) {
    vec2 percent = (st - pos) / size;
    
    vec2 distance = abs(percent - 0.5) - 0.5 + vec2(radius) / size;
    float edge = length(max(distance, 0.0));
    if (edge <= radius / size.x) {
        return 1.0;
    } else {
        return 0.0;
    }
}

vec3 box( vec2 st, vec2 pos, vec2 size, float radius, float borderwidth, vec4 color, float threshold ) {
	vec2 percent = (st - pos) / size;
    vec2 distance = abs(percent - 0.5) - 0.5 + radius / size;
    float edge = length(max(distance, 0.0));
    
    vec3 result = vec3(0.0);
    if (edge <= (radius + borderwidth) / size.x && edge >= (radius - borderwidth) / size.x) {
        return result = color.rgb * color.a + u_color_0 * ( 1.0 - color.a );
    } 
    else {
        return result = vec3(u_color_0);
    }
}

vec3 pickColor(float value) {
    if( value > 0.8 ) {
        return u_color_5;
    }else if( value > 0.6 ) {
        return u_color_4;
    }else if( value > 0.4 ) {
        return u_color_3;
    }else if( value > 0.2 ) {
        return u_color_2;
    }else{
        return u_color_1;
    }
}

void main() {

    vec2 st = gl_FragCoord.xy / u_resolution;
    st = rotate( st, u_rotateCanvas );

	vec2 sst = st * u_scale;
    
    float mx = mod( sst.x, 10. ) / 10.;
    float my = mod( sst.y, 10. ) / 10.;

    float rand_base = sin( dot( floor( sst / 10. ), vec2( 113.1, 17.81 ))) * u_seed;
    float rand_2 = 0.5 + 0.5 * cos( rand_base ); // for color pick
    rand_2 = mod( floor(rand_2 * 100.0), 10.0 ) / 10.0;

    float rand_3 = 0.5 + 0.5 * sin( rand_base + rand_base ); // for filter
    float threshold = clamp( floor( rand_3 * 10.0 - 8.7 ), 0.0, 1.0 ); // filter

    float alpha = 0.5 + u_amplitude * cos( u_time + rand_base + 100. );


    vec3 colorpicked = pickColor(rand_2);
    vec3 finalColor = box( rotate(vec2(mx, my), u_rotateUnit ), vec2(u_x, u_y), vec2(u_w, u_h), u_radius, u_borderwidth, vec4( colorpicked, alpha ), 1. );

    gl_FragColor = vec4( finalColor, 1.0 );
    // gl_FragColor = vec4( vec3(rand_2), 1.0 );
    // gl_FragColor = vec4( vec3(threshold * alpha), 1.0 );
}
`;
      GridArray_default = shader3;
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/color4bg/AbstractBackground/GridArrayBg.js
  var GridArrayBg;
  var init_GridArrayBg = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/color4bg/AbstractBackground/GridArrayBg.js"() {
      init_src();
      init_ColorBg();
      init_GridArray();
      GridArrayBg = class extends ColorBg {
        constructor(params = {}) {
          super(params, 6);
          this.name = "grid-array";
          this.speed = 56;
          this.start();
        }
        _initRtt() {
          this.rtt = new RenderTarget(this.gl, {
            width: this.canvasW * 2,
            height: this.canvasH * 2
          });
          this.rttCamera = new Camera(this.gl, { left: -0.5, right: 0.5, bottom: -0.5, top: 0.5, zoom: 1 });
          this.rttCamera.position.z = 1;
          this.rttPlaneGeo = new Plane(this.gl, {});
          this.rttProgram = new Program(this.gl, {
            vertex: (
              /* glsl */
              `
                attribute vec3 position;
                attribute vec2 uv;
                uniform mat4 modelViewMatrix;
                uniform mat4 projectionMatrix;
                varying vec2 vUv;
                void main() {
                    vUv = uv;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `
            ),
            fragment: GridArray_default,
            uniforms: {
              u_time: { value: 0 },
              u_resolution: { value: new Vec2(this.canvasH * 2, this.canvasH * 2) },
              u_seed: { value: this.seed },
              u_scale: { value: 100 },
              u_w: { value: 0.8 },
              u_h: { value: 0.8 },
              u_x: { value: 0.1 },
              u_y: { value: 0.1 },
              u_amplitude: { value: 0.5 },
              u_radius: { value: 0.1 },
              u_borderwidth: { value: 0.01 },
              u_rotateCanvas: { value: 0 },
              u_rotateUnit: { value: 0 },
              u_color_0: { value: new Color(this.palette[0]) },
              u_color_1: { value: new Color(this.palette[1]) },
              u_color_2: { value: new Color(this.palette[2]) },
              u_color_3: { value: new Color(this.palette[3]) },
              u_color_4: { value: new Color(this.palette[4]) },
              u_color_5: { value: new Color(this.palette[5]) }
            }
          });
          this.rttPlane = new Mesh(this.gl, { geometry: this.rttPlaneGeo, program: this.rttProgram });
          this.isRenderTarget = true;
        }
        _resetSeed() {
          this.rttProgram.uniforms.u_seed.value = this.seed;
        }
        _makeMaterial() {
          this._planeShader = new Program(this.gl, {
            vertex: (
              /* glsl */
              `
                attribute vec3 position;
                attribute vec2 uv;
                uniform mat4 modelViewMatrix;
                uniform mat4 projectionMatrix;
                varying vec2 vUv;
                void main() {
                    vUv = uv;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `
            ),
            fragment: (
              /* glsl */
              `
                precision highp float;
                uniform sampler2D tMap;
                uniform float uNoiseFactor;
                uniform float uTime;

                float random(vec2 co) {
                    return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
                }

                varying vec2 vUv;
                
                void main() {
                    vec4 color = texture2D(tMap, vUv);

                    float noise = (random(vUv) - 0.5) * uNoiseFactor;
                    color.rgb = color.rgb + color.rgb * noise;

                    gl_FragColor = color;
                }
            `
            ),
            uniforms: {
              tMap: { value: this.rtt.texture },
              uNoiseFactor: { value: 0 },
              uTime: { value: 0 }
            }
          });
        }
        _make() {
          const planeGeo = new Plane(this.gl, {
            width: this.canvasW,
            height: this.canvasH
          });
          const plane = new Mesh(this.gl, {
            geometry: planeGeo,
            program: this._planeShader
          });
          plane.setParent(this.scene);
        }
        _resetColors() {
          this.rttProgram.uniforms.u_color_0.value = new Color(this.palette[0]);
          this.rttProgram.uniforms.u_color_1.value = new Color(this.palette[1]);
          this.rttProgram.uniforms.u_color_2.value = new Color(this.palette[2]);
          this.rttProgram.uniforms.u_color_3.value = new Color(this.palette[3]);
          this.rttProgram.uniforms.u_color_4.value = new Color(this.palette[4]);
          this.rttProgram.uniforms.u_color_5.value = new Color(this.palette[5]);
        }
        _animate() {
          this.rttProgram.uniforms.u_time.value = this.frame / this.speed;
        }
        update(option, val) {
          switch (option) {
            case "scale":
              this.rttProgram.uniforms.u_scale.value = parseFloat(val);
              break;
            case "size":
              this.rttProgram.uniforms.u_size.value = [parseFloat(val), parseFloat(val)];
              break;
            case "u_w":
              this.rttProgram.uniforms.u_w.value = parseFloat(val);
              this.rttProgram.uniforms.u_x.value = (1 - parseFloat(val)) / 2;
              break;
            case "u_h":
              this.rttProgram.uniforms.u_h.value = parseFloat(val);
              this.rttProgram.uniforms.u_y.value = (1 - parseFloat(val)) / 2;
              break;
            case "amplitude":
              this.rttProgram.uniforms.u_amplitude.value = parseFloat(val);
              break;
            case "radius":
              this.rttProgram.uniforms.u_radius.value = parseFloat(val);
              break;
            case "borderwidth":
              this.rttProgram.uniforms.u_borderwidth.value = parseFloat(val);
              break;
            case "rotateCanvas":
              this.rttProgram.uniforms.u_rotateCanvas.value = parseFloat(val);
              break;
            case "rotateUnit":
              this.rttProgram.uniforms.u_rotateUnit.value = parseFloat(val);
              break;
            case "speed":
              let sp = parseFloat(val);
              this.speed = sp * -11 + 111;
              break;
            case "noise":
              this._planeShader.uniforms.uNoiseFactor.value = parseFloat(val);
              break;
          }
        }
      };
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/utils/Distribution.js
  var Distribution, Rect;
  var init_Distribution = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/ogl/src/utils/Distribution.js"() {
      Distribution = class {
        constructor(W, H, seed2) {
          this.rand = new Math.seedrandom(seed2);
          this.times = 4;
          this.order = 0;
          this.divides = [];
          this.selection = [3, 4, 6, 7, 10, 11, 13, 14];
          this.result = [];
          let rect_0 = new Rect(0, 0, W, H, this.order++);
          this.divide(rect_0, this.times);
          for (let i = 0; i < this.selection.length; i++) {
            let sel = this.selection[i];
            let pair = this.divides[sel];
            pair.forEach((p) => {
              let obj = {
                x: p.x - W / 2,
                y: H / 2 - p.y,
                w: p.w,
                h: p.h
              };
              obj.pos_x = obj.x + obj.w / 2;
              obj.pos_y = obj.y - obj.h / 2;
              this.result.push(obj);
            });
          }
        }
        divide(rect, times) {
          let middle;
          let a, b;
          switch (rect.direction % 4) {
            case 0:
              middle = Math.floor(rect.w * (0.618 + (this.rand() * 0.3 - 0.15)));
              a = new Rect(rect.x, rect.y, middle, rect.h, this.order++);
              b = new Rect(rect.x + middle, rect.y, rect.w - middle, rect.h, this.order++);
              break;
            case 1:
              middle = Math.floor(rect.h * (0.618 + (this.rand() * 0.3 - 0.15)));
              a = new Rect(rect.x, rect.y, rect.w, middle, this.order++);
              b = new Rect(rect.x, rect.y + middle, rect.w, rect.h - middle, this.order++);
              break;
            case 2:
              middle = Math.floor(rect.w * (0.382 + (this.rand() * 0.3 - 0.15)));
              a = new Rect(rect.x, rect.y, middle, rect.h, this.order++);
              b = new Rect(rect.x + middle, rect.y, rect.w - middle, rect.h, this.order++);
              break;
            case 3:
              middle = Math.floor(rect.h * (0.382 + (this.rand() * 0.3 - 0.15)));
              a = new Rect(rect.x, rect.y, rect.w, middle, this.order++);
              b = new Rect(rect.x, rect.y + middle, rect.w, rect.h - middle, this.order++);
              break;
          }
          this.divides.push([a, b]);
          times--;
          let t1 = times - 0;
          let t2 = times - 0;
          if (times > 0) {
            this.divide(a, t1);
            this.divide(b, t2);
          }
        }
      };
      Rect = class {
        constructor(x, y, w, h, d) {
          this.x = x;
          this.y = y;
          this.w = w;
          this.h = h, this.direction = d;
        }
        draw(ctx) {
          ctx.strokeStyle = `rgba(255, 255, 255, 1 )`;
          ctx.lineWidth = 4;
          ctx.strokeRect(this.x, this.y, this.w, this.h);
          ctx.fillRect(this.x, this.y, this.w, this.h);
        }
      };
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/color4bg/AbstractBackground/RandomCubesBg.js
  var RandomCubesBg;
  var init_RandomCubesBg = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/color4bg/AbstractBackground/RandomCubesBg.js"() {
      init_src();
      init_Box();
      init_ColorBg();
      init_Distribution();
      RandomCubesBg = class extends ColorBg {
        constructor(params = {}) {
          super(params, 4);
          this.name = "random-cubes";
          this.options = this.params.options || {};
          this.cubes = [];
          this.cubesRandom = [];
          this.start();
        }
        _size() {
        }
        _makeMaterial() {
          this._planeShader = new Program(this.gl, {
            vertex: `
				attribute vec2 uv;
				attribute vec3 position;
				uniform mat4 modelViewMatrix;
				uniform mat4 projectionMatrix;
				varying vec2 vUv;
				void main() {
					vUv = uv;
					gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
				}
			`,
            fragment: `
				precision highp float;
                uniform vec3 u_color_0;
				varying vec2 vUv;
				void main() {
					gl_FragColor = vec4(u_color_0, 1.0);
				}
			`,
            uniforms: {
              u_color_0: { value: new Color(this.palette[0]) }
            }
          });
          this._cubeShader = new Program(this.gl, {
            vertex: (
              /* glsl */
              `
                attribute vec3 position;
                attribute vec2 uv;
                uniform mat4 modelViewMatrix;
                uniform mat4 projectionMatrix;

                varying vec2 vUv;
				varying float vFogFactor;

				uniform float uFogStart;
				uniform float uFogEnd;

                void main() {
                    vUv = uv;
                    vec4 pos = modelViewMatrix * vec4(position, 1.0);

					float distance = length((modelViewMatrix * vec4(position, 1.0)).xyz);
    				vFogFactor = clamp((uFogEnd - distance) / (uFogEnd - uFogStart), 0.0, 1.0);

                    gl_Position = projectionMatrix * pos;
                }
            `
            ),
            fragment: (
              /* glsl */
              `
				precision highp float;

				uniform float uTime;

                uniform vec3 uFogColor;
                uniform float uFogStart;
                uniform float uFogEnd;

                uniform vec3 u_color_0;
                uniform vec3 u_color_1;
                uniform vec3 u_color_2;
                uniform vec3 u_color_3;

				varying vec2 vUv;
				varying float vFogFactor;
				
				void main() {
                    vec2 uv = vUv;

                    vec3 col = mix(
                        mix(u_color_3, u_color_1, uv.x ),
                        mix(u_color_2, u_color_3, uv.x ),
                        uv.y
                    );

					col = mix( col, u_color_0, uv.y * uv.y );
					col = mix( col, u_color_1, uv.y * uv.y );
					col = mix( col, u_color_2, uv.x * uv.x );
					col = mix( col, u_color_3, uv.x * uv.x );

                    col = mix(col, uFogColor, vFogFactor);

					gl_FragColor = vec4(col, 1.0);
				}
            `
            ),
            uniforms: {
              uTime: { value: 0 },
              uFogColor: { value: new Color(this.palette[0]) },
              uFogStart: { value: 7800 },
              uFogEnd: { value: 7e3 },
              u_color_0: { value: new Color(this.palette[0]) },
              u_color_1: { value: new Color(this.palette[1]) },
              u_color_2: { value: new Color(this.palette[2]) },
              u_color_3: { value: new Color(this.palette[3]) }
            }
          });
        }
        _make() {
          const planeGeometry = new Plane(this.gl, {
            width: this.canvasW,
            height: this.canvasH
          });
          const plane = new Mesh(this.gl, { geometry: planeGeometry, program: this._planeShader });
          plane.setParent(this.scene);
          plane.position.z = -2e3;
          const distribution = new Distribution(this.canvasW, this.canvasH, this.seed);
          let array = distribution.result;
          for (let i = 0; i < array.length; i++) {
            let rect = array[i];
            let ratio = rect.w / rect.h;
            let size = ratio > 1 ? rect.h : rect.w;
            if (ratio > 1) {
              rect.pos_x += (this.rng() * 2 - 1) * rect.w / 2;
            } else {
              rect.pos_y += (this.rng() * 2 - 1) * rect.h / 2;
            }
            size *= 0.8;
            const cubeGeometry = new Box(this.gl, {
              width: size,
              height: size,
              depth: size
            });
            const cube = new Mesh(this.gl, {
              // mode: this.gl.LINES,
              geometry: cubeGeometry,
              program: this._cubeShader
            });
            cube.position.set(rect.pos_x, rect.pos_y, 1e3 * ratio);
            cube.setParent(this.scene);
            let ranRotX = this.rng() * 0.8 - 0.4;
            let ranRotY = this.rng() * 1.2 - 0.6;
            let ranRotZ = this.rng() * 0.4 - 0.2;
            this.cubes.push(cube);
            this.cubesRandom.push({
              ranRotX,
              ranRotY,
              ranRotZ
            });
          }
        }
        _resetColors() {
          this._planeShader.uniforms.u_color_0.value = new Color(this.palette[0]);
          this._cubeShader.uniforms.uFogColor.value = new Color(this.palette[0]);
          this._cubeShader.uniforms.u_color_0.value = new Color(this.palette[0]);
          this._cubeShader.uniforms.u_color_1.value = new Color(this.palette[1]);
          this._cubeShader.uniforms.u_color_2.value = new Color(this.palette[2]);
          this._cubeShader.uniforms.u_color_3.value = new Color(this.palette[3]);
        }
        _animate() {
          for (let i = 0; i < this.cubes.length; i++) {
            this.cubes[i].rotation.x = Math.sin((this.frame + i * 500) / 100) / 4 + this.cubesRandom[i].ranRotX;
            this.cubes[i].rotation.y = Math.sin((this.frame + i * 800) / 100) / 4 + this.cubesRandom[i].ranRotY;
            this.cubes[i].rotation.z = Math.sin((this.frame + i * 1200) / 100) / 4 + this.cubesRandom[i].ranRotZ;
          }
        }
        start_(v) {
          this._cubeShader.uniforms.uFogStart.value = v;
        }
        end_(v) {
          this._cubeShader.uniforms.uFogEnd.value = v;
        }
      };
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/color4bg/AbstractBackground/shaders/StepGradient.js
  var shader4, StepGradient_default;
  var init_StepGradient = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/color4bg/AbstractBackground/shaders/StepGradient.js"() {
      shader4 = `
precision mediump float;

uniform float u_time;
uniform vec2 u_resolution;
uniform vec2 u_pos;
uniform vec2 u_size;
uniform float u_radius;
uniform float u_spacing;
uniform float u_borderwidth;
uniform int u_x_num;
uniform int u_y_num;

uniform vec3 u_color_0;
uniform vec3 u_color_1;
uniform vec3 u_color_2;
uniform vec3 u_color_3;
uniform vec3 u_color_4;
uniform vec3 u_color_5;

varying vec2 vUv;

float box( vec2 st, vec2 pos, vec2 size ) {
    vec2 percent = (st - pos) / size;
	if (all(greaterThanEqual(percent, vec2(0.0))) && all(lessThanEqual(percent, vec2(1.0)))) {
        return 1.0;
    } else {
        return 0.0;
    }
}

float box( vec2 st, vec2 pos, vec2 size, float radius ) {
    vec2 percent = (st - pos) / size;
    
    vec2 distance = abs(percent - 0.5) - 0.5 + vec2(radius) / size;
    float edge = length(max(distance, 0.0));
    if (edge <= radius / size.x) {
        return 1.0;
    } else {
        return 0.0;
    }
}

float box( vec2 st, vec2 pos, vec2 size, float radius, float borderwidth, float alpha ) {
	vec2 percent = (st - pos) / size;
    vec2 distance = abs(percent - 0.5) - 0.5 + radius / size;
    float edge = length(max(distance, 0.0));
    
    float result;
    if (edge <= (radius + borderwidth) / size.x && edge >= (radius - borderwidth) / size.x) {
        return result = 1.0 * alpha;
    } else {
        return result = 0.0;
    }
}

vec3 pickColor(float value) {
    if( value > 0.8 ) {
        return u_color_5;
    }else if( value > 0.6 ) {
        return u_color_4;
    }else if( value > 0.4 ) {
        return u_color_3;
    }else if( value > 0.2 ) {
        return u_color_2;
    }else{
        return u_color_1;
    }
}

void main() {

    vec2 st = gl_FragCoord.xy / u_resolution;

    float d;

    vec4 bgColor = vec4( 0.0, 0.0, 0.0, 0.0 );
    vec4 finalColor = vec4( 0.0, 0.0, 0.0, 0.0 );

	vec2 sst = st * 100.;
    
    float mx = mod( sst.x, 10. ) / 10.;
    float my = mod( sst.y, 10. ) / 10.;

    // fake random
    float alpha;
    alpha  = cos(u_time * 1.000 + distance(vUv, vec2(0.0, 0.0)) * 8.0) * 0.5 + 0.5;
    alpha += cos(u_time * 0.666 + distance(vUv, vec2(1.0, 0.0)) * 8.0) * 0.5 + 0.5;
    alpha += cos(u_time * 0.777 + distance(vUv, vec2(0.5, 1.3)) * 8.0) * 0.5 + 0.5;
    alpha = floor(alpha * 5.0)/10.0;
    
    d = box( vec2(mx, my), u_pos, u_size, u_radius, u_borderwidth, alpha );



    gl_FragColor = vec4( vec3(alpha), 1.0 );
}
`;
      StepGradient_default = shader4;
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/color4bg/AbstractBackground/StepGradientBg.js
  var StepGradientBg;
  var init_StepGradientBg = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/color4bg/AbstractBackground/StepGradientBg.js"() {
      init_src();
      init_ColorBg();
      init_StepGradient();
      StepGradientBg = class extends ColorBg {
        constructor(params = {}) {
          super(params, 6);
          this.speed = 50;
          this.start();
        }
        _initRtt() {
          this.rtt = new RenderTarget(this.gl, {
            width: this.canvasW * 2,
            height: this.canvasH * 2
          });
          this.rttCamera = new Camera(this.gl, { left: -0.5, right: 0.5, bottom: -0.5, top: 0.5, zoom: 1 });
          this.rttCamera.position.z = 1;
          this.rttPlaneGeo = new Plane(this.gl, {});
          this.rttProgram = new Program(this.gl, {
            vertex: (
              /* glsl */
              `
                attribute vec3 position;
                attribute vec2 uv;
                uniform mat4 modelViewMatrix;
                uniform mat4 projectionMatrix;
                varying vec2 vUv;
                void main() {
                    vUv = uv;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `
            ),
            fragment: StepGradient_default,
            uniforms: {
              u_random: { value: [24, 31, 12, 901, 43, 72, 190, 41, 23, 19, 27, 24, 31, 12, 901, 43, 72, 190, 41, 23, 19, 27] },
              u_time: { value: 0 },
              u_resolution: { value: new Vec2(this.canvasH * 2, this.canvasH * 2) },
              u_size: { value: new Vec2(0.8, 0.8) },
              u_pos: { value: new Vec2(0.1, 0.1) },
              u_spacing: { value: 50 },
              u_radius: { value: 0.1 },
              u_borderwidth: { value: 0.01 },
              u_x_num: { value: Math.floor(this.canvasW / 100) },
              u_y_num: { value: Math.floor(this.canvasH / 100) },
              // u_x_num: { value: 7 },
              // u_y_num: { value: 4 },
              u_color_0: { value: new Color(this.palette[0]) },
              u_color_1: { value: new Color(this.palette[1]) },
              u_color_2: { value: new Color(this.palette[2]) },
              u_color_3: { value: new Color(this.palette[3]) },
              u_color_4: { value: new Color(this.palette[4]) },
              u_color_5: { value: new Color(this.palette[5]) }
            }
          });
          console.log(this.rttProgram.uniforms.u_x_num);
          console.log(this.rttProgram.uniforms.u_y_num);
          this.rttPlane = new Mesh(this.gl, { geometry: this.rttPlaneGeo, program: this.rttProgram });
          this.isRenderTarget = true;
        }
        _resetSeed() {
        }
        _makeMaterial() {
          this._planeShader = new Program(this.gl, {
            vertex: (
              /* glsl */
              `
                attribute vec3 position;
                attribute vec2 uv;
                uniform mat4 modelViewMatrix;
                uniform mat4 projectionMatrix;
                varying vec2 vUv;
                void main() {
                    vUv = uv;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `
            ),
            fragment: (
              /* glsl */
              `
                precision highp float;
                uniform sampler2D tMap;
                uniform float uNoiseFactor;
                uniform float uTime;

                float random(vec2 co) {
                    return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
                }

                varying vec2 vUv;
                
                void main() {
                    vec4 color = texture2D(tMap, vUv);

                    float noise = (random(vUv) - 0.5) * uNoiseFactor;
                    color.rgb = color.rgb + color.rgb * noise;

                    gl_FragColor = color;
                }
            `
            ),
            uniforms: {
              tMap: { value: this.rtt.texture },
              uNoiseFactor: { value: 0.1 },
              uTime: { value: 0 }
            }
          });
        }
        _make() {
          const planeGeo = new Plane(this.gl, {
            width: this.canvasW,
            height: this.canvasH
          });
          const plane = new Mesh(this.gl, {
            geometry: planeGeo,
            program: this._planeShader
          });
          plane.setParent(this.scene);
        }
        _resetColors() {
          this.rttProgram.uniforms.u_color_0.value = new Color(this.palette[0]);
          this.rttProgram.uniforms.u_color_1.value = new Color(this.palette[1]);
          this.rttProgram.uniforms.u_color_2.value = new Color(this.palette[2]);
          this.rttProgram.uniforms.u_color_3.value = new Color(this.palette[3]);
          this.rttProgram.uniforms.u_color_4.value = new Color(this.palette[4]);
          this.rttProgram.uniforms.u_color_5.value = new Color(this.palette[5]);
        }
        _animate() {
          this.rttProgram.uniforms.u_time.value = this.frame / this.speed;
        }
        update(option, val) {
          switch (option) {
            case "size":
              this.rttProgram.uniforms.u_size.value = parseFloat(val);
              break;
            case "spacing":
              this.rttProgram.uniforms.u_spacing.value = parseFloat(val);
              break;
            case "noise":
              this._planeShader.uniforms.uNoiseFactor.value = parseFloat(val);
              break;
          }
        }
      };
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/color4bg/AbstractBackground/shaders/SwirlingCurves.js
  var shader5, SwirlingCurves_default;
  var init_SwirlingCurves = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/color4bg/AbstractBackground/shaders/SwirlingCurves.js"() {
      shader5 = `// Author:
// Title:

#ifdef GL_ES
precision mediump float;
#endif



uniform vec2 u_resolution;
uniform float u_time;
uniform float u_expand;
uniform float u_scale;
uniform float u_random;
uniform float u_density;

uniform vec3 u_color_0;
uniform vec3 u_color_1;
uniform vec3 u_color_2;
uniform vec3 u_color_3;
uniform vec3 u_color_4;
uniform vec3 u_color_5;

varying vec2 vUv;


vec3 lut( float x ) {

    if(x<0.0 || x>1.0)
        return u_color_0;

    vec3 color = vec3(1.0);
    
    float P1 = abs(x - 0.0);
    float P2 = abs(x - 0.167);
    float P3 = abs(x - 0.334);
    float P4 = abs(x - 0.500);
    float P5 = abs(x - 0.667);
    float P6 = abs(x - 0.833);
    float P7 = abs(x - 1.0);
    
    float R1 = smoothstep( 1., -0.0, P1 * u_expand) / 1.;
    float R2 = smoothstep( 1., -0.0, P2 * u_expand) / 1.;
    float R3 = smoothstep( 1., -0.0, P3 * u_expand) / 1.;
    float R4 = smoothstep( 1., -0.0, P4 * u_expand) / 1.;
    float R5 = smoothstep( 1., -0.0, P5 * u_expand) / 1.;
    float R6 = smoothstep( 1., -0.0, P6 * u_expand) / 1.;
    float R7 = smoothstep( 1., -0.0, P7 * u_expand) / 1.;
    
    color = u_color_0 * R1 + 
            u_color_1 * R2 +
            u_color_2 * R3 +
            u_color_3 * R4 +
            u_color_4 * R5 + 
            u_color_5 * R6 +
            u_color_0 * R7;
    
    return color;
}



float hash(vec2 p)  // replace this by something better
{
    p  = fract( p*0.6180339887 );
    p *= u_random * 20.;
    return fract( p.x*p.y*(p.x+p.y) );
}

// consider replacing this by a proper noise function
float noise( in vec2 x )
{
    vec2 p = floor(x);
    vec2 f = fract(x);
    f = f*f*(3.0-2.0*f);
    float a = hash(p+vec2(0,0));
	float b = hash(p+vec2(1,0));
	float c = hash(p+vec2(0,1));
	float d = hash(p+vec2(1,1));
    return mix(mix( a, b,f.x), mix( c, d,f.x),f.y);
}

const mat2 mtx = mat2( 0.80,  0.60, -0.60,  0.80 );

float fbm4( vec2 p )
{
    float f = 0.0;
    f += 0.5000*(-1.0+2.0*noise( p )); p = mtx*p*2.02;
    f += 0.2500*(-1.0+2.0*noise( p )); p = mtx*p*2.03;
    f += 0.1250*(-1.0+2.0*noise( p )); p = mtx*p*2.01;
    f += 0.0625*(-1.0+2.0*noise( p ));
    return f/0.9375;
}

float fbm6( vec2 p )
{
    float f = 0.0;
    f += 0.500000*noise( p ); p = mtx*p*2.02;
    f += 0.250000*noise( p ); p = mtx*p*2.03;
    f += 0.125000*noise( p ); p = mtx*p*2.01;
    f += 0.062500*noise( p ); p = mtx*p*2.04;
    f += 0.031250*noise( p ); p = mtx*p*2.01;
    f += 0.015625*noise( p );
    return f/0.96875;
}

vec2 fbm4_2( vec2 p )
{
    return vec2( fbm4(p+vec2(1.0)), fbm4(p+vec2(6.2)) );
}

vec2 fbm6_2( vec2 p )
{
    return vec2( fbm6(p+vec2(9.2)), fbm6(p+vec2(5.7)) );
}

float func( vec2 q, out vec2 o, out vec2 n )
{
    q += 0.0015 * sin( vec2(10.11,0.13) + length( q ) * 11.0);
    
    q *= 0.10;

    o = 0.5 + 0.5*fbm4_2( q );
    
    o += 0.02 * sin(vec2(0.800,0.800) * u_density * length( o ));

    n = fbm6_2( 4.0 * o );

    vec2 p = q + 2.0*n + u_time / 500.;

    float f = 0.5 + 0.5*fbm4( 2.0*p );

    f = mix( f, f*f*f*3.5, f*abs(n.x) );

    f *= 1.0-0.5*pow( 0.5+0.5*sin(8.0*p.x)*sin(8.0*p.y), 8.0 );

    return f;
}

float funcs( in vec2 q )
{
    vec2 t1, t2;
    return func(q,t1,t2);
}

void main()
{
    vec3 col = vec3( 0. );

    vec2 q = u_scale * vUv;


    vec2 o, n;
    float f = func(q, o, n);
    
    // vec3 col = vec3(u_color_1);
    col = mix( col, u_color_1, f * 0.5 );
    col = mix( col, u_color_2, dot(n,n) / 1.4 );
    col = mix( col, u_color_3, 0.75 * o.y * o.y );
    col = mix( col, u_color_5, 0.15 * smoothstep( 1.2, 1.3, abs(n.y) + abs(n.x) ) );
    col *= f * 2.;
    // col = col * col;
    
	vec2 p = vUv;
	col *= 0.5 + 0.5 * sqrt(16.0*p.x*p.y*(1.0-p.x)*(1.0-p.y));
    
    vec3 ff = lut(col.r);
	
	gl_FragColor = vec4( ff, 1.0 );
}
`;
      SwirlingCurves_default = shader5;
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/color4bg/AbstractBackground/SwirlingCurvesBg.js
  var SwirlingCurvesBg;
  var init_SwirlingCurvesBg = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/color4bg/AbstractBackground/SwirlingCurvesBg.js"() {
      init_src();
      init_ColorBg();
      init_SwirlingCurves();
      SwirlingCurvesBg = class extends ColorBg {
        constructor(params = {}) {
          super(params, 6);
          this.name = "swirling-curves";
          this.speed = 1;
          this.start();
        }
        _size() {
          this.ratio = this.canvasW / this.canvasH;
        }
        _initRtt() {
          this.rtt = new RenderTarget(this.gl, {
            width: 1024,
            height: 1024
          });
          this.rttCamera = new Camera(this.gl, { left: -0.5, right: 0.5, bottom: -0.5, top: 0.5, zoom: 1 });
          this.rttCamera.position.z = 1;
          this.rttPlaneGeo = new Plane(this.gl, {});
          this.rttProgram = new Program(this.gl, {
            vertex: (
              /* glsl */
              `
                attribute vec3 position;
                attribute vec2 uv;
                uniform mat4 modelViewMatrix;
                uniform mat4 projectionMatrix;
                varying vec2 vUv;
                void main() {
                    vUv = uv;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `
            ),
            fragment: SwirlingCurves_default,
            uniforms: {
              u_time: { value: 0 },
              u_resolution: { value: new Vec2(1024, 1024) },
              u_expand: { value: 6 },
              u_random: { value: this.rng() },
              u_scale: { value: 8 },
              u_density: { value: 1500 },
              u_color_0: { value: new Color(this.palette[0]) },
              u_color_1: { value: new Color(this.palette[1]) },
              u_color_2: { value: new Color(this.palette[2]) },
              u_color_3: { value: new Color(this.palette[3]) },
              u_color_4: { value: new Color(this.palette[4]) },
              u_color_5: { value: new Color(this.palette[5]) }
            }
          });
          this.rttPlane = new Mesh(this.gl, { geometry: this.rttPlaneGeo, program: this.rttProgram });
          this.isRenderTarget = true;
        }
        _resetSeed() {
          this.rttProgram.uniforms.u_random.value = this.rng();
        }
        _makeMaterial() {
          this._planeShader = new Program(this.gl, {
            vertex: (
              /* glsl */
              `
                attribute vec3 position;
                attribute vec2 uv;
                uniform mat4 modelViewMatrix;
                uniform mat4 projectionMatrix;
                varying vec2 vUv;
                void main() {
                    vUv = uv;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `
            ),
            fragment: (
              /* glsl */
              `
                precision highp float;
                uniform sampler2D tMap;
                uniform float uNoiseFactor;
                uniform float uTime;

                float random(vec2 co) {
                    return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
                }

                varying vec2 vUv;
                
                void main() {
                    vec4 color = texture2D(tMap, vUv);

                    float noise = (random(vUv) - 0.5) * uNoiseFactor;
                    color.rgb = color.rgb + color.rgb * noise;

                    gl_FragColor = color;
                }
            `
            ),
            uniforms: {
              tMap: { value: this.rtt.texture },
              uNoiseFactor: { value: 0.1 },
              uTime: { value: 0 }
            }
          });
        }
        _make() {
          const planeGeo = new Plane(this.gl, {
            width: this.canvasW,
            height: this.canvasH
          });
          const plane = new Mesh(this.gl, {
            geometry: planeGeo,
            program: this._planeShader
          });
          plane.setParent(this.scene);
        }
        _resetColors() {
          this.rttProgram.uniforms.u_color_0.value = new Color(this.palette[0]);
          this.rttProgram.uniforms.u_color_1.value = new Color(this.palette[1]);
          this.rttProgram.uniforms.u_color_2.value = new Color(this.palette[2]);
          this.rttProgram.uniforms.u_color_3.value = new Color(this.palette[3]);
          this.rttProgram.uniforms.u_color_4.value = new Color(this.palette[4]);
          this.rttProgram.uniforms.u_color_5.value = new Color(this.palette[5]);
        }
        _animate() {
          this.rttProgram.uniforms.u_time.value = this.frame * this.speed;
        }
        update(option, val) {
          switch (option) {
            case "noise":
              this._planeShader.uniforms.uNoiseFactor.value = parseFloat(val);
              break;
            case "speed":
              this.speed = parseFloat(val);
              break;
            case "density":
              this.rttProgram.uniforms.u_density.value = parseFloat(val);
              break;
            case "scale":
              this.rttProgram.uniforms.u_scale.value = parseFloat(val);
              break;
          }
        }
      };
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/color4bg/AbstractBackground/TrianglesMosaicBg.js
  var TrianglesMosaicBg;
  var init_TrianglesMosaicBg = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/color4bg/AbstractBackground/TrianglesMosaicBg.js"() {
      init_src();
      init_ColorBg();
      TrianglesMosaicBg = class extends ColorBg {
        constructor(params = {}) {
          super(params, 6);
          this.name = "triangles-mosaic";
          this.options = this.params.options || {};
          this.speed = 100;
          this.scale = 1;
          this.factor = 1;
          this.start();
        }
        _size() {
        }
        _resetSeed() {
          this.factor = this.rng();
        }
        _makeMaterial() {
          this._planeShader = new Program(this.gl, {
            vertex: (
              /* glsl */
              `
                attribute vec3 position;
                attribute vec3 color;
                attribute vec2 uv;
                uniform mat4 modelViewMatrix;
                uniform mat4 projectionMatrix;
				uniform float uTime;
                varying vec2 vUv;
                varying vec3 vColor;
                void main() {
                    vUv = uv;
                    vColor = color;
                    vec3 pos = position;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
                }
            `
            ),
            fragment: (
              /* glsl */
              `
				precision highp float;

				uniform sampler2D tMap;
				uniform float uTime;
                uniform float uNoiseFactor;
				uniform float uScale;

                uniform vec3 u_color_0;
                uniform vec3 u_color_1;
                uniform vec3 u_color_2;
                uniform vec3 u_color_3;
                uniform vec3 u_color_4;
                uniform vec3 u_color_5;
    
                const vec3 C1 = vec3(0.0, 1.0, 1.0 );
                const vec3 C2 = vec3(1.0, 1.0, 0.0 );
                const vec3 C3 = vec3(0.0, 1.0, 0.0 );
                const vec3 C4 = vec3(0.0, 1.0, 1.0 );
                const vec3 C5 = vec3(0.0, 0.0, 1.0 );
                const vec3 C6 = vec3(1.0, 0.0, 1.0 );
    
                const float x1 = 0.0;
                const float x2 = 0.167;
                const float x3 = 0.334;
                const float x4 = 0.500;
                const float x5 = 0.667;
                const float x6 = 0.833;
                const float x7 = 1.0;

				varying vec2 vUv;
                varying vec3 vColor;

                vec3 lut( float x ) {

                    if(x<0.0 || x>1.0)
                        return u_color_0;
    
                    vec3 color = vec3(1.0);

                    float P1 = abs(x - x1);
                    float P2 = abs(x - x2);
                    float P3 = abs(x - x3);
                    float P4 = abs(x - x4);
                    float P5 = abs(x - x5);
                    float P6 = abs(x - x6);
                    float P7 = abs(x - x7);

                    float R1 = smoothstep( 1., -0.0, P1 * uScale) / 1.;
                    float R2 = smoothstep( 1., -0.0, P2 * uScale) / 1.;
                    float R3 = smoothstep( 1., -0.0, P3 * uScale) / 1.;
                    float R4 = smoothstep( 1., -0.0, P4 * uScale) / 1.;
                    float R5 = smoothstep( 1., -0.0, P5 * uScale) / 1.;
                    float R6 = smoothstep( 1., -0.0, P6 * uScale) / 1.;
                    float R7 = smoothstep( 1., -0.0, P7 * uScale) / 1.;

                    color = u_color_0 * R1 + 
                            u_color_1 * R2 +
                            u_color_2 * R3 +
                            u_color_3 * R4 +
                            u_color_4 * R5 + 
                            u_color_5 * R6 +
                            u_color_0 * R7;

                    return color;
                }

				float random(vec2 co) {
					return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
				}
				
				void main() {
                    float f = sin(uTime + vColor.x * 10.) * 0.5 + 0.5;

                    vec3 color = lut(f);

					float noise = (random(vUv) - 0.5) * uNoiseFactor;
					color.rgb = color.rgb + color.rgb * noise;

					gl_FragColor = vec4( color, 1.0 );
				}
            `
            ),
            uniforms: {
              uTime: { value: 0 },
              uScale: { value: 6 },
              uNoiseFactor: { value: 0.1 },
              u_color_0: { value: new Color(this.palette[0]) },
              u_color_1: { value: new Color(this.palette[1]) },
              u_color_2: { value: new Color(this.palette[2]) },
              u_color_3: { value: new Color(this.palette[3]) },
              u_color_4: { value: new Color(this.palette[4]) },
              u_color_5: { value: new Color(this.palette[5]) }
            }
          });
        }
        _make() {
          let points = [];
          let xNum = Math.floor(this.canvasW * 12 / 100) + 2;
          let yNum = Math.floor(this.canvasH * 12 / 100) + 2;
          let total = xNum * yNum;
          for (let y = 0; y < yNum; y++) {
            for (let x = 0; x < xNum; x++) {
              let px = x * 100 - this.canvasW * 12 / 2;
              let py = y * -100 + this.canvasH * 12 / 2;
              if (x > 0 && x < xNum - 1 && y > 0 && y < yNum - 1) {
                px += (this.rng() * 100 - 50) * this.factor;
                py += (this.rng() * 100 - 50) * this.factor;
              }
              let p = new Vec3(px, py, 0);
              points.push(p);
            }
          }
          const positions = [];
          const normals = [];
          const colors = [];
          const uvs = [];
          for (let i = 0; i < total; i++) {
            let p = points[i];
            let jiggerZ = this.rng() * 200 - 100;
            let rightX, rightY;
            if (i == points.length - 1) {
              rightX = points[i].x + 100;
              rightY = points[i].y;
            } else if (i % xNum == xNum - 1) {
              rightX = points[i].x + 100;
              rightY = points[i].y;
            } else {
              rightX = points[i + 1].x;
              rightY = points[i + 1].y;
            }
            let downX, downY;
            if (i == points.length - 1) {
              downX = points[i].x;
              downY = points[i].y - 100;
            } else if (points[i + xNum]) {
              downX = points[i + xNum].x;
              downY = points[i + xNum].y;
            } else {
              downX = points[i].x;
              downY = points[i].y - 100;
            }
            let diagX, diagY;
            if (i == points.length - 1) {
              diagX = points[i].x + 100;
              diagY = points[i].y - 100;
            } else if (points[i + xNum] && i % xNum + 1 < xNum) {
              diagX = points[i + xNum + 1].x;
              diagY = points[i + xNum + 1].y;
            } else {
              diagX = points[i].x + 100;
              diagY = points[i].y - 100;
            }
            positions.push(p.x);
            positions.push(p.y);
            positions.push(0);
            positions.push(downX);
            positions.push(downY);
            positions.push(jiggerZ);
            positions.push(rightX);
            positions.push(rightY);
            positions.push(0);
            positions.push(rightX);
            positions.push(rightY);
            positions.push(0);
            positions.push(downX);
            positions.push(downY);
            positions.push(jiggerZ);
            positions.push(diagX);
            positions.push(diagY);
            positions.push(0);
            let c1 = this.rng();
            let c2 = this.rng();
            colors.push(c1);
            colors.push(c1);
            colors.push(c1);
            colors.push(c1);
            colors.push(c1);
            colors.push(c1);
            colors.push(c1);
            colors.push(c1);
            colors.push(c1);
            colors.push(c2);
            colors.push(c2);
            colors.push(c2);
            colors.push(c2);
            colors.push(c2);
            colors.push(c2);
            colors.push(c2);
            colors.push(c2);
            colors.push(c2);
            uvs.push(p.x / this.canvasW);
            uvs.push(p.y / this.canvasH);
            uvs.push(downX / this.canvasW);
            uvs.push(downY / this.canvasH);
            uvs.push(rightX / this.canvasW);
            uvs.push(rightY / this.canvasH);
            uvs.push(p.x / this.canvasW);
            uvs.push(p.y / this.canvasH);
            uvs.push(downX / this.canvasW);
            uvs.push(downY / this.canvasH);
            uvs.push(rightX / this.canvasW);
            uvs.push(rightY / this.canvasH);
          }
          const planeGeo = new Geometry(this.gl, {
            position: {
              size: 3,
              data: new Float32Array(positions)
            },
            color: {
              size: 3,
              data: new Float32Array(colors)
            },
            uv: {
              size: 2,
              data: new Float32Array(uvs)
            }
          });
          const plane = new Mesh(this.gl, {
            // mode: this.gl.LINES,
            geometry: planeGeo,
            program: this._planeShader
          });
          plane.setParent(this.scene);
        }
        _resetColors() {
          this._planeShader.uniforms.u_color_0.value = new Color(this.palette[0]);
          this._planeShader.uniforms.u_color_1.value = new Color(this.palette[1]);
          this._planeShader.uniforms.u_color_2.value = new Color(this.palette[2]);
          this._planeShader.uniforms.u_color_3.value = new Color(this.palette[3]);
          this._planeShader.uniforms.u_color_4.value = new Color(this.palette[4]);
          this._planeShader.uniforms.u_color_5.value = new Color(this.palette[5]);
        }
        _animate() {
          this._planeShader.uniforms.uTime.value = this.frame / this.speed;
        }
        update(option, val) {
          switch (option) {
            case "noise":
              this._planeShader.uniforms.uNoiseFactor.value = parseFloat(val);
              break;
            case "speed":
              let v = parseInt(val);
              this.speed = v * -400 / 9 + 4900 / 9;
              break;
            case "factor":
              this.factor = parseFloat(val);
              break;
          }
        }
      };
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/color4bg/AbstractBackground/WavyWavesBg.js
  var WavyWavesBg;
  var init_WavyWavesBg = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/src/color4bg/AbstractBackground/WavyWavesBg.js"() {
      init_src();
      init_ColorBg();
      WavyWavesBg = class extends ColorBg {
        constructor(params = {}) {
          super(params, 6);
          this.name = "wavy-waves";
          this.options = this.params.options || {};
          this.start();
        }
        _size() {
          this.size = this.canvasW > this.canvasH ? this.canvasW : this.canvasH;
        }
        _resetSeed() {
          if (this._planeShader) {
            this._planeShader.uniforms.u_scale.value = this.rng() * 10 + 5;
          }
        }
        _makeMaterial() {
          this._planeShader = new Program(this.gl, {
            vertex: (
              /* glsl */
              `
                attribute vec3 position;
                attribute vec2 uv;

                uniform mat4 modelViewMatrix;
                uniform mat4 projectionMatrix;
                varying vec2 vUv;

                void main() {
                    vUv = uv;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `
            ),
            fragment: (
              /* glsl */
              `
                #ifdef GL_ES
                precision mediump float;
                #endif

                uniform vec2 u_resolution;
                uniform float u_time;
                uniform float u_expand;
                uniform float u_scale;

                varying vec2 vUv;

                float f(in vec2 p)
                {
                    //return sin(p.x+sin(p.y+u_time*0.1)) * sin(p.y*p.x*0.1+u_time*0.2);
                    return sin( p.x + sin( p.y + u_time ) ) * sin( p.y * p.x * 0.1 + u_time );
                }


                //---------------Field to visualize defined here-----------------
                vec2 field(in vec2 p)
                {
                    vec2 ep = vec2(.05,0.);
                    vec2 rz= vec2(0);
                    for( int i=0; i<7; i++ )
                    {
                    float t0 = f(p);
                    float t1 = f(p + ep.xy);
                    float t2 = f(p + ep.yx);
                    vec2 g = vec2((t1-t0), (t2-t0))/ep.xx;
                    vec2 t = vec2(-g.y,g.x);
                        
                    p += 0.9 * t + g * 0.3;
                    rz= t;
                    }
                    
                    return rz;
                }

                uniform vec3 u_color_0;
                uniform vec3 u_color_1;
                uniform vec3 u_color_2;
                uniform vec3 u_color_3;
                uniform vec3 u_color_4;
                uniform vec3 u_color_5;

                const float x1 = 0.0;
                const float x2 = 0.167;
                const float x3 = 0.334;
                const float x4 = 0.500;
                const float x5 = 0.667;
                const float x6 = 0.833;
                const float x7 = 1.0;


                vec3 lut( float x ) {

                    if(x<0.0 || x>1.0)
                        return u_color_0;

                    vec3 color = vec3(1.0);
                    
                    float P1 = abs(x - x1);
                    float P2 = abs(x - x2);
                    float P3 = abs(x - x3);
                    float P4 = abs(x - x4);
                    float P5 = abs(x - x5);
                    float P6 = abs(x - x6);
                    float P7 = abs(x - x7);
                    
                    float R1 = smoothstep( 1., -0.0, P1 * u_expand) / 1.;
                    float R2 = smoothstep( 1., -0.0, P2 * u_expand) / 1.;
                    float R3 = smoothstep( 1., -0.0, P3 * u_expand) / 1.;
                    float R4 = smoothstep( 1., -0.0, P4 * u_expand) / 1.;
                    float R5 = smoothstep( 1., -0.0, P5 * u_expand) / 1.;
                    float R6 = smoothstep( 1., -0.0, P6 * u_expand) / 1.;
                    float R7 = smoothstep( 1., -0.0, P7 * u_expand) / 1.;
                    
                    color = u_color_0 * R1 + 
                            u_color_1 * R2 +
                            u_color_2 * R3 +
                            u_color_3 * R4 +
                            u_color_4 * R5 + 
                            u_color_5 * R6 +
                            u_color_0 * R7;
                    
                    return color;
                }

                void main()
                {
                    vec2 p = gl_FragCoord.xy / u_resolution.xy-0.5;
                    p.x *= u_resolution.x/u_resolution.x;
                    p *= u_scale;
                
                    vec2 fld = field(p);
                    
                    float factor = (1. - fld.y) * (0.5 - fld.x);
                    vec3 col = lut( factor );
                    
                    gl_FragColor = vec4(col,1.0);
                }
            `
            ),
            uniforms: {
              u_time: { value: 0 },
              u_resolution: { value: new Vec2(this.canvasW, this.canvasH) },
              u_color_0: { value: new Color(this.palette[0]) },
              u_color_1: { value: new Color(this.palette[1]) },
              u_color_2: { value: new Color(this.palette[2]) },
              u_color_3: { value: new Color(this.palette[3]) },
              u_color_4: { value: new Color(this.palette[4]) },
              u_color_5: { value: new Color(this.palette[5]) },
              u_expand: { value: 6 },
              u_scale: { value: this.rng() * 10 + 5 }
            }
          });
        }
        _make() {
          const planeGeo = new Plane(this.gl, {
            width: this.size,
            height: this.size
          });
          const plane = new Mesh(this.gl, {
            geometry: planeGeo,
            program: this._planeShader
          });
          plane.setParent(this.scene);
        }
        _resetColors() {
          this._planeShader.uniforms.u_color_0.value = new Color(this.palette[0]);
          this._planeShader.uniforms.u_color_1.value = new Color(this.palette[1]);
          this._planeShader.uniforms.u_color_2.value = new Color(this.palette[2]);
          this._planeShader.uniforms.u_color_3.value = new Color(this.palette[3]);
          this._planeShader.uniforms.u_color_4.value = new Color(this.palette[4]);
          this._planeShader.uniforms.u_color_5.value = new Color(this.palette[5]);
        }
        _animate() {
          this._planeShader.uniforms.u_time.value = this.frame / 100;
        }
      };
    }
  });

  // node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/index.js
  var init_color4bg = __esm({
    "node_modules/.pnpm/color4bg@0.1.1/node_modules/color4bg/index.js"() {
      init_ColorBg();
      init_AbstractShapeBg();
      init_AestheticFluidBg();
      init_AmbientLightBg();
      init_BigBlobBg();
      init_BlurDotBg();
      init_BlurGradientBg();
      init_ChaosWavesBg();
      init_CurveGradientBg();
      init_GridArrayBg();
      init_RandomCubesBg();
      init_StepGradientBg();
      init_SwirlingCurvesBg();
      init_TrianglesMosaicBg();
      init_WavyWavesBg();
    }
  });

  // node_modules/.pnpm/mp4-muxer@5.2.2/node_modules/mp4-muxer/build/mp4-muxer.mjs
  var __accessCheck, __privateGet, __privateAdd, __privateSet, __privateWrapper, __privateMethod, bytes, view, u8, u16, i16, u24, u32, i32, u64, fixed_8_8, fixed_16_16, fixed_2_30, ascii, last, lastPresentedSample, intoTimescale, rotationMatrix, IDENTITY_MATRIX, matrixToBytes, deepClone, isU32, box, fullBox, ftyp, mdat, free, moov, mvhd, trak, tkhd, mdia, mdhd, hdlr, minf, vmhd, smhd, dinf, dref, url, stbl, stsd, videoSampleDescription, COLOR_PRIMARIES_MAP, TRANSFER_CHARACTERISTICS_MAP, MATRIX_COEFFICIENTS_MAP, colr, avcC, hvcC, vpcC, av1C, soundSampleDescription, esds, dOps, stts, stss, stsc, stsz, stco, ctts, mvex, trex, moof, mfhd, fragmentSampleFlags, traf, tfhd, tfdt, trun, mfra, tfra, mfro, VIDEO_CODEC_TO_BOX_NAME, VIDEO_CODEC_TO_CONFIGURATION_BOX, AUDIO_CODEC_TO_BOX_NAME, AUDIO_CODEC_TO_CONFIGURATION_BOX, Target, ArrayBufferTarget, StreamTarget, FileSystemWritableFileStreamTarget, _helper, _helperView, Writer, _target, _buffer, _bytes, _maxPos, _ensureSize, ensureSize_fn, ArrayBufferTargetWriter, DEFAULT_CHUNK_SIZE, MAX_CHUNKS_AT_ONCE, _target2, _sections, _chunked, _chunkSize, _chunks, _writeDataIntoChunks, writeDataIntoChunks_fn, _insertSectionIntoChunk, insertSectionIntoChunk_fn, _createChunk, createChunk_fn, _flushChunks, flushChunks_fn, StreamTargetWriter, FileSystemWritableFileStreamTargetWriter, GLOBAL_TIMESCALE, SUPPORTED_VIDEO_CODECS, SUPPORTED_AUDIO_CODECS, TIMESTAMP_OFFSET, FIRST_TIMESTAMP_BEHAVIORS, _options, _writer, _ftypSize, _mdat, _videoTrack, _audioTrack, _creationTime, _finalizedChunks, _nextFragmentNumber, _videoSampleQueue, _audioSampleQueue, _finalized, _validateOptions, validateOptions_fn, _writeHeader, writeHeader_fn, _computeMoovSizeUpperBound, computeMoovSizeUpperBound_fn, _prepareTracks, prepareTracks_fn, _generateMpeg4AudioSpecificConfig, generateMpeg4AudioSpecificConfig_fn, _createSampleForTrack, createSampleForTrack_fn, _addSampleToTrack, addSampleToTrack_fn, _validateTimestamp, validateTimestamp_fn, _finalizeCurrentChunk, finalizeCurrentChunk_fn, _finalizeFragment, finalizeFragment_fn, _maybeFlushStreamingTargetWriter, maybeFlushStreamingTargetWriter_fn, _ensureNotFinalized, ensureNotFinalized_fn, Muxer;
  var init_mp4_muxer = __esm({
    "node_modules/.pnpm/mp4-muxer@5.2.2/node_modules/mp4-muxer/build/mp4-muxer.mjs"() {
      __accessCheck = (obj, member, msg) => {
        if (!member.has(obj))
          throw TypeError("Cannot " + msg);
      };
      __privateGet = (obj, member, getter) => {
        __accessCheck(obj, member, "read from private field");
        return getter ? getter.call(obj) : member.get(obj);
      };
      __privateAdd = (obj, member, value) => {
        if (member.has(obj))
          throw TypeError("Cannot add the same private member more than once");
        member instanceof WeakSet ? member.add(obj) : member.set(obj, value);
      };
      __privateSet = (obj, member, value, setter) => {
        __accessCheck(obj, member, "write to private field");
        setter ? setter.call(obj, value) : member.set(obj, value);
        return value;
      };
      __privateWrapper = (obj, member, setter, getter) => ({
        set _(value) {
          __privateSet(obj, member, value, setter);
        },
        get _() {
          return __privateGet(obj, member, getter);
        }
      });
      __privateMethod = (obj, member, method) => {
        __accessCheck(obj, member, "access private method");
        return method;
      };
      bytes = new Uint8Array(8);
      view = new DataView(bytes.buffer);
      u8 = (value) => {
        return [(value % 256 + 256) % 256];
      };
      u16 = (value) => {
        view.setUint16(0, value, false);
        return [bytes[0], bytes[1]];
      };
      i16 = (value) => {
        view.setInt16(0, value, false);
        return [bytes[0], bytes[1]];
      };
      u24 = (value) => {
        view.setUint32(0, value, false);
        return [bytes[1], bytes[2], bytes[3]];
      };
      u32 = (value) => {
        view.setUint32(0, value, false);
        return [bytes[0], bytes[1], bytes[2], bytes[3]];
      };
      i32 = (value) => {
        view.setInt32(0, value, false);
        return [bytes[0], bytes[1], bytes[2], bytes[3]];
      };
      u64 = (value) => {
        view.setUint32(0, Math.floor(value / 2 ** 32), false);
        view.setUint32(4, value, false);
        return [bytes[0], bytes[1], bytes[2], bytes[3], bytes[4], bytes[5], bytes[6], bytes[7]];
      };
      fixed_8_8 = (value) => {
        view.setInt16(0, 2 ** 8 * value, false);
        return [bytes[0], bytes[1]];
      };
      fixed_16_16 = (value) => {
        view.setInt32(0, 2 ** 16 * value, false);
        return [bytes[0], bytes[1], bytes[2], bytes[3]];
      };
      fixed_2_30 = (value) => {
        view.setInt32(0, 2 ** 30 * value, false);
        return [bytes[0], bytes[1], bytes[2], bytes[3]];
      };
      ascii = (text, nullTerminated = false) => {
        let bytes2 = Array(text.length).fill(null).map((_, i) => text.charCodeAt(i));
        if (nullTerminated)
          bytes2.push(0);
        return bytes2;
      };
      last = (arr) => {
        return arr && arr[arr.length - 1];
      };
      lastPresentedSample = (samples) => {
        let result = void 0;
        for (let sample of samples) {
          if (!result || sample.presentationTimestamp > result.presentationTimestamp) {
            result = sample;
          }
        }
        return result;
      };
      intoTimescale = (timeInSeconds, timescale, round = true) => {
        let value = timeInSeconds * timescale;
        return round ? Math.round(value) : value;
      };
      rotationMatrix = (rotationInDegrees) => {
        let theta = rotationInDegrees * (Math.PI / 180);
        let cosTheta = Math.cos(theta);
        let sinTheta = Math.sin(theta);
        return [
          cosTheta,
          sinTheta,
          0,
          -sinTheta,
          cosTheta,
          0,
          0,
          0,
          1
        ];
      };
      IDENTITY_MATRIX = rotationMatrix(0);
      matrixToBytes = (matrix) => {
        return [
          fixed_16_16(matrix[0]),
          fixed_16_16(matrix[1]),
          fixed_2_30(matrix[2]),
          fixed_16_16(matrix[3]),
          fixed_16_16(matrix[4]),
          fixed_2_30(matrix[5]),
          fixed_16_16(matrix[6]),
          fixed_16_16(matrix[7]),
          fixed_2_30(matrix[8])
        ];
      };
      deepClone = (x) => {
        if (!x)
          return x;
        if (typeof x !== "object")
          return x;
        if (Array.isArray(x))
          return x.map(deepClone);
        return Object.fromEntries(Object.entries(x).map(([key, value]) => [key, deepClone(value)]));
      };
      isU32 = (value) => {
        return value >= 0 && value < 2 ** 32;
      };
      box = (type2, contents, children) => ({
        type: type2,
        contents: contents && new Uint8Array(contents.flat(10)),
        children
      });
      fullBox = (type2, version, flags, contents, children) => box(
        type2,
        [u8(version), u24(flags), contents ?? []],
        children
      );
      ftyp = (details) => {
        let minorVersion = 512;
        if (details.fragmented)
          return box("ftyp", [
            ascii("iso5"),
            // Major brand
            u32(minorVersion),
            // Minor version
            // Compatible brands
            ascii("iso5"),
            ascii("iso6"),
            ascii("mp41")
          ]);
        return box("ftyp", [
          ascii("isom"),
          // Major brand
          u32(minorVersion),
          // Minor version
          // Compatible brands
          ascii("isom"),
          details.holdsAvc ? ascii("avc1") : [],
          ascii("mp41")
        ]);
      };
      mdat = (reserveLargeSize) => ({ type: "mdat", largeSize: reserveLargeSize });
      free = (size) => ({ type: "free", size });
      moov = (tracks, creationTime, fragmented = false) => box("moov", null, [
        mvhd(creationTime, tracks),
        ...tracks.map((x) => trak(x, creationTime)),
        fragmented ? mvex(tracks) : null
      ]);
      mvhd = (creationTime, tracks) => {
        let duration = intoTimescale(Math.max(
          0,
          ...tracks.filter((x) => x.samples.length > 0).map((x) => {
            const lastSample = lastPresentedSample(x.samples);
            return lastSample.presentationTimestamp + lastSample.duration;
          })
        ), GLOBAL_TIMESCALE);
        let nextTrackId = Math.max(...tracks.map((x) => x.id)) + 1;
        let needsU64 = !isU32(creationTime) || !isU32(duration);
        let u32OrU64 = needsU64 ? u64 : u32;
        return fullBox("mvhd", +needsU64, 0, [
          u32OrU64(creationTime),
          // Creation time
          u32OrU64(creationTime),
          // Modification time
          u32(GLOBAL_TIMESCALE),
          // Timescale
          u32OrU64(duration),
          // Duration
          fixed_16_16(1),
          // Preferred rate
          fixed_8_8(1),
          // Preferred volume
          Array(10).fill(0),
          // Reserved
          matrixToBytes(IDENTITY_MATRIX),
          // Matrix
          Array(24).fill(0),
          // Pre-defined
          u32(nextTrackId)
          // Next track ID
        ]);
      };
      trak = (track, creationTime) => box("trak", null, [
        tkhd(track, creationTime),
        mdia(track, creationTime)
      ]);
      tkhd = (track, creationTime) => {
        let lastSample = lastPresentedSample(track.samples);
        let durationInGlobalTimescale = intoTimescale(
          lastSample ? lastSample.presentationTimestamp + lastSample.duration : 0,
          GLOBAL_TIMESCALE
        );
        let needsU64 = !isU32(creationTime) || !isU32(durationInGlobalTimescale);
        let u32OrU64 = needsU64 ? u64 : u32;
        let matrix;
        if (track.info.type === "video") {
          matrix = typeof track.info.rotation === "number" ? rotationMatrix(track.info.rotation) : track.info.rotation;
        } else {
          matrix = IDENTITY_MATRIX;
        }
        return fullBox("tkhd", +needsU64, 3, [
          u32OrU64(creationTime),
          // Creation time
          u32OrU64(creationTime),
          // Modification time
          u32(track.id),
          // Track ID
          u32(0),
          // Reserved
          u32OrU64(durationInGlobalTimescale),
          // Duration
          Array(8).fill(0),
          // Reserved
          u16(0),
          // Layer
          u16(0),
          // Alternate group
          fixed_8_8(track.info.type === "audio" ? 1 : 0),
          // Volume
          u16(0),
          // Reserved
          matrixToBytes(matrix),
          // Matrix
          fixed_16_16(track.info.type === "video" ? track.info.width : 0),
          // Track width
          fixed_16_16(track.info.type === "video" ? track.info.height : 0)
          // Track height
        ]);
      };
      mdia = (track, creationTime) => box("mdia", null, [
        mdhd(track, creationTime),
        hdlr(track.info.type === "video" ? "vide" : "soun"),
        minf(track)
      ]);
      mdhd = (track, creationTime) => {
        let lastSample = lastPresentedSample(track.samples);
        let localDuration = intoTimescale(
          lastSample ? lastSample.presentationTimestamp + lastSample.duration : 0,
          track.timescale
        );
        let needsU64 = !isU32(creationTime) || !isU32(localDuration);
        let u32OrU64 = needsU64 ? u64 : u32;
        return fullBox("mdhd", +needsU64, 0, [
          u32OrU64(creationTime),
          // Creation time
          u32OrU64(creationTime),
          // Modification time
          u32(track.timescale),
          // Timescale
          u32OrU64(localDuration),
          // Duration
          u16(21956),
          // Language ("und", undetermined)
          u16(0)
          // Quality
        ]);
      };
      hdlr = (componentSubtype) => fullBox("hdlr", 0, 0, [
        ascii("mhlr"),
        // Component type
        ascii(componentSubtype),
        // Component subtype
        u32(0),
        // Component manufacturer
        u32(0),
        // Component flags
        u32(0),
        // Component flags mask
        ascii("mp4-muxer-hdlr", true)
        // Component name
      ]);
      minf = (track) => box("minf", null, [
        track.info.type === "video" ? vmhd() : smhd(),
        dinf(),
        stbl(track)
      ]);
      vmhd = () => fullBox("vmhd", 0, 1, [
        u16(0),
        // Graphics mode
        u16(0),
        // Opcolor R
        u16(0),
        // Opcolor G
        u16(0)
        // Opcolor B
      ]);
      smhd = () => fullBox("smhd", 0, 0, [
        u16(0),
        // Balance
        u16(0)
        // Reserved
      ]);
      dinf = () => box("dinf", null, [
        dref()
      ]);
      dref = () => fullBox("dref", 0, 0, [
        u32(1)
        // Entry count
      ], [
        url()
      ]);
      url = () => fullBox("url ", 0, 1);
      stbl = (track) => {
        const needsCtts = track.compositionTimeOffsetTable.length > 1 || track.compositionTimeOffsetTable.some((x) => x.sampleCompositionTimeOffset !== 0);
        return box("stbl", null, [
          stsd(track),
          stts(track),
          stss(track),
          stsc(track),
          stsz(track),
          stco(track),
          needsCtts ? ctts(track) : null
        ]);
      };
      stsd = (track) => fullBox("stsd", 0, 0, [
        u32(1)
        // Entry count
      ], [
        track.info.type === "video" ? videoSampleDescription(
          VIDEO_CODEC_TO_BOX_NAME[track.info.codec],
          track
        ) : soundSampleDescription(
          AUDIO_CODEC_TO_BOX_NAME[track.info.codec],
          track
        )
      ]);
      videoSampleDescription = (compressionType, track) => box(compressionType, [
        Array(6).fill(0),
        // Reserved
        u16(1),
        // Data reference index
        u16(0),
        // Pre-defined
        u16(0),
        // Reserved
        Array(12).fill(0),
        // Pre-defined
        u16(track.info.width),
        // Width
        u16(track.info.height),
        // Height
        u32(4718592),
        // Horizontal resolution
        u32(4718592),
        // Vertical resolution
        u32(0),
        // Reserved
        u16(1),
        // Frame count
        Array(32).fill(0),
        // Compressor name
        u16(24),
        // Depth
        i16(65535)
        // Pre-defined
      ], [
        VIDEO_CODEC_TO_CONFIGURATION_BOX[track.info.codec](track),
        track.info.decoderConfig.colorSpace ? colr(track) : null
      ]);
      COLOR_PRIMARIES_MAP = {
        "bt709": 1,
        // ITU-R BT.709
        "bt470bg": 5,
        // ITU-R BT.470BG
        "smpte170m": 6
        // ITU-R BT.601 525 - SMPTE 170M
      };
      TRANSFER_CHARACTERISTICS_MAP = {
        "bt709": 1,
        // ITU-R BT.709
        "smpte170m": 6,
        // SMPTE 170M
        "iec61966-2-1": 13
        // IEC 61966-2-1
      };
      MATRIX_COEFFICIENTS_MAP = {
        "rgb": 0,
        // Identity
        "bt709": 1,
        // ITU-R BT.709
        "bt470bg": 5,
        // ITU-R BT.470BG
        "smpte170m": 6
        // SMPTE 170M
      };
      colr = (track) => box("colr", [
        ascii("nclx"),
        // Colour type
        u16(COLOR_PRIMARIES_MAP[track.info.decoderConfig.colorSpace.primaries]),
        // Colour primaries
        u16(TRANSFER_CHARACTERISTICS_MAP[track.info.decoderConfig.colorSpace.transfer]),
        // Transfer characteristics
        u16(MATRIX_COEFFICIENTS_MAP[track.info.decoderConfig.colorSpace.matrix]),
        // Matrix coefficients
        u8((track.info.decoderConfig.colorSpace.fullRange ? 1 : 0) << 7)
        // Full range flag
      ]);
      avcC = (track) => track.info.decoderConfig && box("avcC", [
        // For AVC, description is an AVCDecoderConfigurationRecord, so nothing else to do here
        ...new Uint8Array(track.info.decoderConfig.description)
      ]);
      hvcC = (track) => track.info.decoderConfig && box("hvcC", [
        // For HEVC, description is a HEVCDecoderConfigurationRecord, so nothing else to do here
        ...new Uint8Array(track.info.decoderConfig.description)
      ]);
      vpcC = (track) => {
        if (!track.info.decoderConfig) {
          return null;
        }
        let decoderConfig = track.info.decoderConfig;
        if (!decoderConfig.colorSpace) {
          throw new Error(`'colorSpace' is required in the decoder config for VP9.`);
        }
        let parts = decoderConfig.codec.split(".");
        let profile = Number(parts[1]);
        let level = Number(parts[2]);
        let bitDepth = Number(parts[3]);
        let chromaSubsampling = 0;
        let thirdByte = (bitDepth << 4) + (chromaSubsampling << 1) + Number(decoderConfig.colorSpace.fullRange);
        let colourPrimaries = 2;
        let transferCharacteristics = 2;
        let matrixCoefficients = 2;
        return fullBox("vpcC", 1, 0, [
          u8(profile),
          // Profile
          u8(level),
          // Level
          u8(thirdByte),
          // Bit depth, chroma subsampling, full range
          u8(colourPrimaries),
          // Colour primaries
          u8(transferCharacteristics),
          // Transfer characteristics
          u8(matrixCoefficients),
          // Matrix coefficients
          u16(0)
          // Codec initialization data size
        ]);
      };
      av1C = () => {
        let marker = 1;
        let version = 1;
        let firstByte = (marker << 7) + version;
        return box("av1C", [
          firstByte,
          0,
          0,
          0
        ]);
      };
      soundSampleDescription = (compressionType, track) => box(compressionType, [
        Array(6).fill(0),
        // Reserved
        u16(1),
        // Data reference index
        u16(0),
        // Version
        u16(0),
        // Revision level
        u32(0),
        // Vendor
        u16(track.info.numberOfChannels),
        // Number of channels
        u16(16),
        // Sample size (bits)
        u16(0),
        // Compression ID
        u16(0),
        // Packet size
        fixed_16_16(track.info.sampleRate)
        // Sample rate
      ], [
        AUDIO_CODEC_TO_CONFIGURATION_BOX[track.info.codec](track)
      ]);
      esds = (track) => {
        let description = new Uint8Array(track.info.decoderConfig.description);
        return fullBox("esds", 0, 0, [
          // https://stackoverflow.com/a/54803118
          u32(58753152),
          // TAG(3) = Object Descriptor ([2])
          u8(32 + description.byteLength),
          // length of this OD (which includes the next 2 tags)
          u16(1),
          // ES_ID = 1
          u8(0),
          // flags etc = 0
          u32(75530368),
          // TAG(4) = ES Descriptor ([2]) embedded in above OD
          u8(18 + description.byteLength),
          // length of this ESD
          u8(64),
          // MPEG-4 Audio
          u8(21),
          // stream type(6bits)=5 audio, flags(2bits)=1
          u24(0),
          // 24bit buffer size
          u32(130071),
          // max bitrate
          u32(130071),
          // avg bitrate
          u32(92307584),
          // TAG(5) = ASC ([2],[3]) embedded in above OD
          u8(description.byteLength),
          // length
          ...description,
          u32(109084800),
          // TAG(6)
          u8(1),
          // length
          u8(2)
          // data
        ]);
      };
      dOps = (track) => {
        let preskip = 3840;
        let gain = 0;
        const description = track.info.decoderConfig?.description;
        if (description) {
          if (description.byteLength < 18) {
            throw new TypeError("Invalid decoder description provided for Opus; must be at least 18 bytes long.");
          }
          const view2 = ArrayBuffer.isView(description) ? new DataView(description.buffer, description.byteOffset, description.byteLength) : new DataView(description);
          preskip = view2.getUint16(10, true);
          gain = view2.getInt16(14, true);
        }
        return box("dOps", [
          u8(0),
          // Version
          u8(track.info.numberOfChannels),
          // OutputChannelCount
          u16(preskip),
          u32(track.info.sampleRate),
          // InputSampleRate
          fixed_8_8(gain),
          // OutputGain
          u8(0)
          // ChannelMappingFamily
        ]);
      };
      stts = (track) => {
        return fullBox("stts", 0, 0, [
          u32(track.timeToSampleTable.length),
          // Number of entries
          track.timeToSampleTable.map((x) => [
            // Time-to-sample table
            u32(x.sampleCount),
            // Sample count
            u32(x.sampleDelta)
            // Sample duration
          ])
        ]);
      };
      stss = (track) => {
        if (track.samples.every((x) => x.type === "key"))
          return null;
        let keySamples = [...track.samples.entries()].filter(([, sample]) => sample.type === "key");
        return fullBox("stss", 0, 0, [
          u32(keySamples.length),
          // Number of entries
          keySamples.map(([index]) => u32(index + 1))
          // Sync sample table
        ]);
      };
      stsc = (track) => {
        return fullBox("stsc", 0, 0, [
          u32(track.compactlyCodedChunkTable.length),
          // Number of entries
          track.compactlyCodedChunkTable.map((x) => [
            // Sample-to-chunk table
            u32(x.firstChunk),
            // First chunk
            u32(x.samplesPerChunk),
            // Samples per chunk
            u32(1)
            // Sample description index
          ])
        ]);
      };
      stsz = (track) => fullBox("stsz", 0, 0, [
        u32(0),
        // Sample size (0 means non-constant size)
        u32(track.samples.length),
        // Number of entries
        track.samples.map((x) => u32(x.size))
        // Sample size table
      ]);
      stco = (track) => {
        if (track.finalizedChunks.length > 0 && last(track.finalizedChunks).offset >= 2 ** 32) {
          return fullBox("co64", 0, 0, [
            u32(track.finalizedChunks.length),
            // Number of entries
            track.finalizedChunks.map((x) => u64(x.offset))
            // Chunk offset table
          ]);
        }
        return fullBox("stco", 0, 0, [
          u32(track.finalizedChunks.length),
          // Number of entries
          track.finalizedChunks.map((x) => u32(x.offset))
          // Chunk offset table
        ]);
      };
      ctts = (track) => {
        return fullBox("ctts", 0, 0, [
          u32(track.compositionTimeOffsetTable.length),
          // Number of entries
          track.compositionTimeOffsetTable.map((x) => [
            // Time-to-sample table
            u32(x.sampleCount),
            // Sample count
            u32(x.sampleCompositionTimeOffset)
            // Sample offset
          ])
        ]);
      };
      mvex = (tracks) => {
        return box("mvex", null, tracks.map(trex));
      };
      trex = (track) => {
        return fullBox("trex", 0, 0, [
          u32(track.id),
          // Track ID
          u32(1),
          // Default sample description index
          u32(0),
          // Default sample duration
          u32(0),
          // Default sample size
          u32(0)
          // Default sample flags
        ]);
      };
      moof = (sequenceNumber, tracks) => {
        return box("moof", null, [
          mfhd(sequenceNumber),
          ...tracks.map(traf)
        ]);
      };
      mfhd = (sequenceNumber) => {
        return fullBox("mfhd", 0, 0, [
          u32(sequenceNumber)
          // Sequence number
        ]);
      };
      fragmentSampleFlags = (sample) => {
        let byte1 = 0;
        let byte2 = 0;
        let byte3 = 0;
        let byte4 = 0;
        let sampleIsDifferenceSample = sample.type === "delta";
        byte2 |= +sampleIsDifferenceSample;
        if (sampleIsDifferenceSample) {
          byte1 |= 1;
        } else {
          byte1 |= 2;
        }
        return byte1 << 24 | byte2 << 16 | byte3 << 8 | byte4;
      };
      traf = (track) => {
        return box("traf", null, [
          tfhd(track),
          tfdt(track),
          trun(track)
        ]);
      };
      tfhd = (track) => {
        let tfFlags = 0;
        tfFlags |= 8;
        tfFlags |= 16;
        tfFlags |= 32;
        tfFlags |= 131072;
        let referenceSample = track.currentChunk.samples[1] ?? track.currentChunk.samples[0];
        let referenceSampleInfo = {
          duration: referenceSample.timescaleUnitsToNextSample,
          size: referenceSample.size,
          flags: fragmentSampleFlags(referenceSample)
        };
        return fullBox("tfhd", 0, tfFlags, [
          u32(track.id),
          // Track ID
          u32(referenceSampleInfo.duration),
          // Default sample duration
          u32(referenceSampleInfo.size),
          // Default sample size
          u32(referenceSampleInfo.flags)
          // Default sample flags
        ]);
      };
      tfdt = (track) => {
        return fullBox("tfdt", 1, 0, [
          u64(intoTimescale(track.currentChunk.startTimestamp, track.timescale))
          // Base Media Decode Time
        ]);
      };
      trun = (track) => {
        let allSampleDurations = track.currentChunk.samples.map((x) => x.timescaleUnitsToNextSample);
        let allSampleSizes = track.currentChunk.samples.map((x) => x.size);
        let allSampleFlags = track.currentChunk.samples.map(fragmentSampleFlags);
        let allSampleCompositionTimeOffsets = track.currentChunk.samples.map((x) => intoTimescale(x.presentationTimestamp - x.decodeTimestamp, track.timescale));
        let uniqueSampleDurations = new Set(allSampleDurations);
        let uniqueSampleSizes = new Set(allSampleSizes);
        let uniqueSampleFlags = new Set(allSampleFlags);
        let uniqueSampleCompositionTimeOffsets = new Set(allSampleCompositionTimeOffsets);
        let firstSampleFlagsPresent = uniqueSampleFlags.size === 2 && allSampleFlags[0] !== allSampleFlags[1];
        let sampleDurationPresent = uniqueSampleDurations.size > 1;
        let sampleSizePresent = uniqueSampleSizes.size > 1;
        let sampleFlagsPresent = !firstSampleFlagsPresent && uniqueSampleFlags.size > 1;
        let sampleCompositionTimeOffsetsPresent = uniqueSampleCompositionTimeOffsets.size > 1 || [...uniqueSampleCompositionTimeOffsets].some((x) => x !== 0);
        let flags = 0;
        flags |= 1;
        flags |= 4 * +firstSampleFlagsPresent;
        flags |= 256 * +sampleDurationPresent;
        flags |= 512 * +sampleSizePresent;
        flags |= 1024 * +sampleFlagsPresent;
        flags |= 2048 * +sampleCompositionTimeOffsetsPresent;
        return fullBox("trun", 1, flags, [
          u32(track.currentChunk.samples.length),
          // Sample count
          u32(track.currentChunk.offset - track.currentChunk.moofOffset || 0),
          // Data offset
          firstSampleFlagsPresent ? u32(allSampleFlags[0]) : [],
          track.currentChunk.samples.map((_, i) => [
            sampleDurationPresent ? u32(allSampleDurations[i]) : [],
            // Sample duration
            sampleSizePresent ? u32(allSampleSizes[i]) : [],
            // Sample size
            sampleFlagsPresent ? u32(allSampleFlags[i]) : [],
            // Sample flags
            // Sample composition time offsets
            sampleCompositionTimeOffsetsPresent ? i32(allSampleCompositionTimeOffsets[i]) : []
          ])
        ]);
      };
      mfra = (tracks) => {
        return box("mfra", null, [
          ...tracks.map(tfra),
          mfro()
        ]);
      };
      tfra = (track, trackIndex) => {
        let version = 1;
        return fullBox("tfra", version, 0, [
          u32(track.id),
          // Track ID
          u32(63),
          // This specifies that traf number, trun number and sample number are 32-bit ints
          u32(track.finalizedChunks.length),
          // Number of entries
          track.finalizedChunks.map((chunk) => [
            u64(intoTimescale(chunk.startTimestamp, track.timescale)),
            // Time
            u64(chunk.moofOffset),
            // moof offset
            u32(trackIndex + 1),
            // traf number
            u32(1),
            // trun number
            u32(1)
            // Sample number
          ])
        ]);
      };
      mfro = () => {
        return fullBox("mfro", 0, 0, [
          // This value needs to be overwritten manually from the outside, where the actual size of the enclosing mfra box
          // is known
          u32(0)
          // Size
        ]);
      };
      VIDEO_CODEC_TO_BOX_NAME = {
        "avc": "avc1",
        "hevc": "hvc1",
        "vp9": "vp09",
        "av1": "av01"
      };
      VIDEO_CODEC_TO_CONFIGURATION_BOX = {
        "avc": avcC,
        "hevc": hvcC,
        "vp9": vpcC,
        "av1": av1C
      };
      AUDIO_CODEC_TO_BOX_NAME = {
        "aac": "mp4a",
        "opus": "Opus"
      };
      AUDIO_CODEC_TO_CONFIGURATION_BOX = {
        "aac": esds,
        "opus": dOps
      };
      Target = class {
      };
      ArrayBufferTarget = class extends Target {
        constructor() {
          super(...arguments);
          this.buffer = null;
        }
      };
      StreamTarget = class extends Target {
        constructor(options) {
          super();
          this.options = options;
          if (typeof options !== "object") {
            throw new TypeError("StreamTarget requires an options object to be passed to its constructor.");
          }
          if (options.onData) {
            if (typeof options.onData !== "function") {
              throw new TypeError("options.onData, when provided, must be a function.");
            }
            if (options.onData.length < 2) {
              throw new TypeError(
                "options.onData, when provided, must be a function that takes in at least two arguments (data and position). Ignoring the position argument, which specifies the byte offset at which the data is to be written, can lead to broken outputs."
              );
            }
          }
          if (options.chunked !== void 0 && typeof options.chunked !== "boolean") {
            throw new TypeError("options.chunked, when provided, must be a boolean.");
          }
          if (options.chunkSize !== void 0 && (!Number.isInteger(options.chunkSize) || options.chunkSize < 1024)) {
            throw new TypeError("options.chunkSize, when provided, must be an integer and not smaller than 1024.");
          }
        }
      };
      FileSystemWritableFileStreamTarget = class extends Target {
        constructor(stream, options) {
          super();
          this.stream = stream;
          this.options = options;
          if (!(stream instanceof FileSystemWritableFileStream)) {
            throw new TypeError("FileSystemWritableFileStreamTarget requires a FileSystemWritableFileStream instance.");
          }
          if (options !== void 0 && typeof options !== "object") {
            throw new TypeError("FileSystemWritableFileStreamTarget's options, when provided, must be an object.");
          }
          if (options) {
            if (options.chunkSize !== void 0 && (!Number.isInteger(options.chunkSize) || options.chunkSize <= 0)) {
              throw new TypeError("options.chunkSize, when provided, must be a positive integer");
            }
          }
        }
      };
      Writer = class {
        constructor() {
          this.pos = 0;
          __privateAdd(this, _helper, new Uint8Array(8));
          __privateAdd(this, _helperView, new DataView(__privateGet(this, _helper).buffer));
          this.offsets = /* @__PURE__ */ new WeakMap();
        }
        /** Sets the current position for future writes to a new one. */
        seek(newPos) {
          this.pos = newPos;
        }
        writeU32(value) {
          __privateGet(this, _helperView).setUint32(0, value, false);
          this.write(__privateGet(this, _helper).subarray(0, 4));
        }
        writeU64(value) {
          __privateGet(this, _helperView).setUint32(0, Math.floor(value / 2 ** 32), false);
          __privateGet(this, _helperView).setUint32(4, value, false);
          this.write(__privateGet(this, _helper).subarray(0, 8));
        }
        writeAscii(text) {
          for (let i = 0; i < text.length; i++) {
            __privateGet(this, _helperView).setUint8(i % 8, text.charCodeAt(i));
            if (i % 8 === 7)
              this.write(__privateGet(this, _helper));
          }
          if (text.length % 8 !== 0) {
            this.write(__privateGet(this, _helper).subarray(0, text.length % 8));
          }
        }
        writeBox(box2) {
          this.offsets.set(box2, this.pos);
          if (box2.contents && !box2.children) {
            this.writeBoxHeader(box2, box2.size ?? box2.contents.byteLength + 8);
            this.write(box2.contents);
          } else {
            let startPos = this.pos;
            this.writeBoxHeader(box2, 0);
            if (box2.contents)
              this.write(box2.contents);
            if (box2.children) {
              for (let child of box2.children)
                if (child)
                  this.writeBox(child);
            }
            let endPos = this.pos;
            let size = box2.size ?? endPos - startPos;
            this.seek(startPos);
            this.writeBoxHeader(box2, size);
            this.seek(endPos);
          }
        }
        writeBoxHeader(box2, size) {
          this.writeU32(box2.largeSize ? 1 : size);
          this.writeAscii(box2.type);
          if (box2.largeSize)
            this.writeU64(size);
        }
        measureBoxHeader(box2) {
          return 8 + (box2.largeSize ? 8 : 0);
        }
        patchBox(box2) {
          let endPos = this.pos;
          this.seek(this.offsets.get(box2));
          this.writeBox(box2);
          this.seek(endPos);
        }
        measureBox(box2) {
          if (box2.contents && !box2.children) {
            let headerSize = this.measureBoxHeader(box2);
            return headerSize + box2.contents.byteLength;
          } else {
            let result = this.measureBoxHeader(box2);
            if (box2.contents)
              result += box2.contents.byteLength;
            if (box2.children) {
              for (let child of box2.children)
                if (child)
                  result += this.measureBox(child);
            }
            return result;
          }
        }
      };
      _helper = /* @__PURE__ */ new WeakMap();
      _helperView = /* @__PURE__ */ new WeakMap();
      ArrayBufferTargetWriter = class extends Writer {
        constructor(target) {
          super();
          __privateAdd(this, _ensureSize);
          __privateAdd(this, _target, void 0);
          __privateAdd(this, _buffer, new ArrayBuffer(2 ** 16));
          __privateAdd(this, _bytes, new Uint8Array(__privateGet(this, _buffer)));
          __privateAdd(this, _maxPos, 0);
          __privateSet(this, _target, target);
        }
        write(data) {
          __privateMethod(this, _ensureSize, ensureSize_fn).call(this, this.pos + data.byteLength);
          __privateGet(this, _bytes).set(data, this.pos);
          this.pos += data.byteLength;
          __privateSet(this, _maxPos, Math.max(__privateGet(this, _maxPos), this.pos));
        }
        finalize() {
          __privateMethod(this, _ensureSize, ensureSize_fn).call(this, this.pos);
          __privateGet(this, _target).buffer = __privateGet(this, _buffer).slice(0, Math.max(__privateGet(this, _maxPos), this.pos));
        }
      };
      _target = /* @__PURE__ */ new WeakMap();
      _buffer = /* @__PURE__ */ new WeakMap();
      _bytes = /* @__PURE__ */ new WeakMap();
      _maxPos = /* @__PURE__ */ new WeakMap();
      _ensureSize = /* @__PURE__ */ new WeakSet();
      ensureSize_fn = function(size) {
        let newLength = __privateGet(this, _buffer).byteLength;
        while (newLength < size)
          newLength *= 2;
        if (newLength === __privateGet(this, _buffer).byteLength)
          return;
        let newBuffer = new ArrayBuffer(newLength);
        let newBytes = new Uint8Array(newBuffer);
        newBytes.set(__privateGet(this, _bytes), 0);
        __privateSet(this, _buffer, newBuffer);
        __privateSet(this, _bytes, newBytes);
      };
      DEFAULT_CHUNK_SIZE = 2 ** 24;
      MAX_CHUNKS_AT_ONCE = 2;
      StreamTargetWriter = class extends Writer {
        constructor(target) {
          super();
          __privateAdd(this, _writeDataIntoChunks);
          __privateAdd(this, _insertSectionIntoChunk);
          __privateAdd(this, _createChunk);
          __privateAdd(this, _flushChunks);
          __privateAdd(this, _target2, void 0);
          __privateAdd(this, _sections, []);
          __privateAdd(this, _chunked, void 0);
          __privateAdd(this, _chunkSize, void 0);
          __privateAdd(this, _chunks, []);
          __privateSet(this, _target2, target);
          __privateSet(this, _chunked, target.options?.chunked ?? false);
          __privateSet(this, _chunkSize, target.options?.chunkSize ?? DEFAULT_CHUNK_SIZE);
        }
        write(data) {
          __privateGet(this, _sections).push({
            data: data.slice(),
            start: this.pos
          });
          this.pos += data.byteLength;
        }
        flush() {
          if (__privateGet(this, _sections).length === 0)
            return;
          let chunks = [];
          let sorted = [...__privateGet(this, _sections)].sort((a, b) => a.start - b.start);
          chunks.push({
            start: sorted[0].start,
            size: sorted[0].data.byteLength
          });
          for (let i = 1; i < sorted.length; i++) {
            let lastChunk = chunks[chunks.length - 1];
            let section = sorted[i];
            if (section.start <= lastChunk.start + lastChunk.size) {
              lastChunk.size = Math.max(lastChunk.size, section.start + section.data.byteLength - lastChunk.start);
            } else {
              chunks.push({
                start: section.start,
                size: section.data.byteLength
              });
            }
          }
          for (let chunk of chunks) {
            chunk.data = new Uint8Array(chunk.size);
            for (let section of __privateGet(this, _sections)) {
              if (chunk.start <= section.start && section.start < chunk.start + chunk.size) {
                chunk.data.set(section.data, section.start - chunk.start);
              }
            }
            if (__privateGet(this, _chunked)) {
              __privateMethod(this, _writeDataIntoChunks, writeDataIntoChunks_fn).call(this, chunk.data, chunk.start);
              __privateMethod(this, _flushChunks, flushChunks_fn).call(this);
            } else {
              __privateGet(this, _target2).options.onData?.(chunk.data, chunk.start);
            }
          }
          __privateGet(this, _sections).length = 0;
        }
        finalize() {
          if (__privateGet(this, _chunked)) {
            __privateMethod(this, _flushChunks, flushChunks_fn).call(this, true);
          }
        }
      };
      _target2 = /* @__PURE__ */ new WeakMap();
      _sections = /* @__PURE__ */ new WeakMap();
      _chunked = /* @__PURE__ */ new WeakMap();
      _chunkSize = /* @__PURE__ */ new WeakMap();
      _chunks = /* @__PURE__ */ new WeakMap();
      _writeDataIntoChunks = /* @__PURE__ */ new WeakSet();
      writeDataIntoChunks_fn = function(data, position) {
        let chunkIndex = __privateGet(this, _chunks).findIndex((x) => x.start <= position && position < x.start + __privateGet(this, _chunkSize));
        if (chunkIndex === -1)
          chunkIndex = __privateMethod(this, _createChunk, createChunk_fn).call(this, position);
        let chunk = __privateGet(this, _chunks)[chunkIndex];
        let relativePosition = position - chunk.start;
        let toWrite = data.subarray(0, Math.min(__privateGet(this, _chunkSize) - relativePosition, data.byteLength));
        chunk.data.set(toWrite, relativePosition);
        let section = {
          start: relativePosition,
          end: relativePosition + toWrite.byteLength
        };
        __privateMethod(this, _insertSectionIntoChunk, insertSectionIntoChunk_fn).call(this, chunk, section);
        if (chunk.written[0].start === 0 && chunk.written[0].end === __privateGet(this, _chunkSize)) {
          chunk.shouldFlush = true;
        }
        if (__privateGet(this, _chunks).length > MAX_CHUNKS_AT_ONCE) {
          for (let i = 0; i < __privateGet(this, _chunks).length - 1; i++) {
            __privateGet(this, _chunks)[i].shouldFlush = true;
          }
          __privateMethod(this, _flushChunks, flushChunks_fn).call(this);
        }
        if (toWrite.byteLength < data.byteLength) {
          __privateMethod(this, _writeDataIntoChunks, writeDataIntoChunks_fn).call(this, data.subarray(toWrite.byteLength), position + toWrite.byteLength);
        }
      };
      _insertSectionIntoChunk = /* @__PURE__ */ new WeakSet();
      insertSectionIntoChunk_fn = function(chunk, section) {
        let low = 0;
        let high = chunk.written.length - 1;
        let index = -1;
        while (low <= high) {
          let mid = Math.floor(low + (high - low + 1) / 2);
          if (chunk.written[mid].start <= section.start) {
            low = mid + 1;
            index = mid;
          } else {
            high = mid - 1;
          }
        }
        chunk.written.splice(index + 1, 0, section);
        if (index === -1 || chunk.written[index].end < section.start)
          index++;
        while (index < chunk.written.length - 1 && chunk.written[index].end >= chunk.written[index + 1].start) {
          chunk.written[index].end = Math.max(chunk.written[index].end, chunk.written[index + 1].end);
          chunk.written.splice(index + 1, 1);
        }
      };
      _createChunk = /* @__PURE__ */ new WeakSet();
      createChunk_fn = function(includesPosition) {
        let start = Math.floor(includesPosition / __privateGet(this, _chunkSize)) * __privateGet(this, _chunkSize);
        let chunk = {
          start,
          data: new Uint8Array(__privateGet(this, _chunkSize)),
          written: [],
          shouldFlush: false
        };
        __privateGet(this, _chunks).push(chunk);
        __privateGet(this, _chunks).sort((a, b) => a.start - b.start);
        return __privateGet(this, _chunks).indexOf(chunk);
      };
      _flushChunks = /* @__PURE__ */ new WeakSet();
      flushChunks_fn = function(force = false) {
        for (let i = 0; i < __privateGet(this, _chunks).length; i++) {
          let chunk = __privateGet(this, _chunks)[i];
          if (!chunk.shouldFlush && !force)
            continue;
          for (let section of chunk.written) {
            __privateGet(this, _target2).options.onData?.(
              chunk.data.subarray(section.start, section.end),
              chunk.start + section.start
            );
          }
          __privateGet(this, _chunks).splice(i--, 1);
        }
      };
      FileSystemWritableFileStreamTargetWriter = class extends StreamTargetWriter {
        constructor(target) {
          super(new StreamTarget({
            onData: (data, position) => target.stream.write({
              type: "write",
              data,
              position
            }),
            chunked: true,
            chunkSize: target.options?.chunkSize
          }));
        }
      };
      GLOBAL_TIMESCALE = 1e3;
      SUPPORTED_VIDEO_CODECS = ["avc", "hevc", "vp9", "av1"];
      SUPPORTED_AUDIO_CODECS = ["aac", "opus"];
      TIMESTAMP_OFFSET = 2082844800;
      FIRST_TIMESTAMP_BEHAVIORS = ["strict", "offset", "cross-track-offset"];
      Muxer = class {
        constructor(options) {
          __privateAdd(this, _validateOptions);
          __privateAdd(this, _writeHeader);
          __privateAdd(this, _computeMoovSizeUpperBound);
          __privateAdd(this, _prepareTracks);
          __privateAdd(this, _generateMpeg4AudioSpecificConfig);
          __privateAdd(this, _createSampleForTrack);
          __privateAdd(this, _addSampleToTrack);
          __privateAdd(this, _validateTimestamp);
          __privateAdd(this, _finalizeCurrentChunk);
          __privateAdd(this, _finalizeFragment);
          __privateAdd(this, _maybeFlushStreamingTargetWriter);
          __privateAdd(this, _ensureNotFinalized);
          __privateAdd(this, _options, void 0);
          __privateAdd(this, _writer, void 0);
          __privateAdd(this, _ftypSize, void 0);
          __privateAdd(this, _mdat, void 0);
          __privateAdd(this, _videoTrack, null);
          __privateAdd(this, _audioTrack, null);
          __privateAdd(this, _creationTime, Math.floor(Date.now() / 1e3) + TIMESTAMP_OFFSET);
          __privateAdd(this, _finalizedChunks, []);
          __privateAdd(this, _nextFragmentNumber, 1);
          __privateAdd(this, _videoSampleQueue, []);
          __privateAdd(this, _audioSampleQueue, []);
          __privateAdd(this, _finalized, false);
          __privateMethod(this, _validateOptions, validateOptions_fn).call(this, options);
          options.video = deepClone(options.video);
          options.audio = deepClone(options.audio);
          options.fastStart = deepClone(options.fastStart);
          this.target = options.target;
          __privateSet(this, _options, {
            firstTimestampBehavior: "strict",
            ...options
          });
          if (options.target instanceof ArrayBufferTarget) {
            __privateSet(this, _writer, new ArrayBufferTargetWriter(options.target));
          } else if (options.target instanceof StreamTarget) {
            __privateSet(this, _writer, new StreamTargetWriter(options.target));
          } else if (options.target instanceof FileSystemWritableFileStreamTarget) {
            __privateSet(this, _writer, new FileSystemWritableFileStreamTargetWriter(options.target));
          } else {
            throw new Error(`Invalid target: ${options.target}`);
          }
          __privateMethod(this, _prepareTracks, prepareTracks_fn).call(this);
          __privateMethod(this, _writeHeader, writeHeader_fn).call(this);
        }
        addVideoChunk(sample, meta, timestamp, compositionTimeOffset) {
          if (!(sample instanceof EncodedVideoChunk)) {
            throw new TypeError("addVideoChunk's first argument (sample) must be of type EncodedVideoChunk.");
          }
          if (meta && typeof meta !== "object") {
            throw new TypeError("addVideoChunk's second argument (meta), when provided, must be an object.");
          }
          if (timestamp !== void 0 && (!Number.isFinite(timestamp) || timestamp < 0)) {
            throw new TypeError(
              "addVideoChunk's third argument (timestamp), when provided, must be a non-negative real number."
            );
          }
          if (compositionTimeOffset !== void 0 && !Number.isFinite(compositionTimeOffset)) {
            throw new TypeError(
              "addVideoChunk's fourth argument (compositionTimeOffset), when provided, must be a real number."
            );
          }
          let data = new Uint8Array(sample.byteLength);
          sample.copyTo(data);
          this.addVideoChunkRaw(
            data,
            sample.type,
            timestamp ?? sample.timestamp,
            sample.duration,
            meta,
            compositionTimeOffset
          );
        }
        addVideoChunkRaw(data, type2, timestamp, duration, meta, compositionTimeOffset) {
          if (!(data instanceof Uint8Array)) {
            throw new TypeError("addVideoChunkRaw's first argument (data) must be an instance of Uint8Array.");
          }
          if (type2 !== "key" && type2 !== "delta") {
            throw new TypeError("addVideoChunkRaw's second argument (type) must be either 'key' or 'delta'.");
          }
          if (!Number.isFinite(timestamp) || timestamp < 0) {
            throw new TypeError("addVideoChunkRaw's third argument (timestamp) must be a non-negative real number.");
          }
          if (!Number.isFinite(duration) || duration < 0) {
            throw new TypeError("addVideoChunkRaw's fourth argument (duration) must be a non-negative real number.");
          }
          if (meta && typeof meta !== "object") {
            throw new TypeError("addVideoChunkRaw's fifth argument (meta), when provided, must be an object.");
          }
          if (compositionTimeOffset !== void 0 && !Number.isFinite(compositionTimeOffset)) {
            throw new TypeError(
              "addVideoChunkRaw's sixth argument (compositionTimeOffset), when provided, must be a real number."
            );
          }
          __privateMethod(this, _ensureNotFinalized, ensureNotFinalized_fn).call(this);
          if (!__privateGet(this, _options).video)
            throw new Error("No video track declared.");
          if (typeof __privateGet(this, _options).fastStart === "object" && __privateGet(this, _videoTrack).samples.length === __privateGet(this, _options).fastStart.expectedVideoChunks) {
            throw new Error(`Cannot add more video chunks than specified in 'fastStart' (${__privateGet(this, _options).fastStart.expectedVideoChunks}).`);
          }
          let videoSample = __privateMethod(this, _createSampleForTrack, createSampleForTrack_fn).call(this, __privateGet(this, _videoTrack), data, type2, timestamp, duration, meta, compositionTimeOffset);
          if (__privateGet(this, _options).fastStart === "fragmented" && __privateGet(this, _audioTrack)) {
            while (__privateGet(this, _audioSampleQueue).length > 0 && __privateGet(this, _audioSampleQueue)[0].decodeTimestamp <= videoSample.decodeTimestamp) {
              let audioSample = __privateGet(this, _audioSampleQueue).shift();
              __privateMethod(this, _addSampleToTrack, addSampleToTrack_fn).call(this, __privateGet(this, _audioTrack), audioSample);
            }
            if (videoSample.decodeTimestamp <= __privateGet(this, _audioTrack).lastDecodeTimestamp) {
              __privateMethod(this, _addSampleToTrack, addSampleToTrack_fn).call(this, __privateGet(this, _videoTrack), videoSample);
            } else {
              __privateGet(this, _videoSampleQueue).push(videoSample);
            }
          } else {
            __privateMethod(this, _addSampleToTrack, addSampleToTrack_fn).call(this, __privateGet(this, _videoTrack), videoSample);
          }
        }
        addAudioChunk(sample, meta, timestamp) {
          if (!(sample instanceof EncodedAudioChunk)) {
            throw new TypeError("addAudioChunk's first argument (sample) must be of type EncodedAudioChunk.");
          }
          if (meta && typeof meta !== "object") {
            throw new TypeError("addAudioChunk's second argument (meta), when provided, must be an object.");
          }
          if (timestamp !== void 0 && (!Number.isFinite(timestamp) || timestamp < 0)) {
            throw new TypeError(
              "addAudioChunk's third argument (timestamp), when provided, must be a non-negative real number."
            );
          }
          let data = new Uint8Array(sample.byteLength);
          sample.copyTo(data);
          this.addAudioChunkRaw(data, sample.type, timestamp ?? sample.timestamp, sample.duration, meta);
        }
        addAudioChunkRaw(data, type2, timestamp, duration, meta) {
          if (!(data instanceof Uint8Array)) {
            throw new TypeError("addAudioChunkRaw's first argument (data) must be an instance of Uint8Array.");
          }
          if (type2 !== "key" && type2 !== "delta") {
            throw new TypeError("addAudioChunkRaw's second argument (type) must be either 'key' or 'delta'.");
          }
          if (!Number.isFinite(timestamp) || timestamp < 0) {
            throw new TypeError("addAudioChunkRaw's third argument (timestamp) must be a non-negative real number.");
          }
          if (!Number.isFinite(duration) || duration < 0) {
            throw new TypeError("addAudioChunkRaw's fourth argument (duration) must be a non-negative real number.");
          }
          if (meta && typeof meta !== "object") {
            throw new TypeError("addAudioChunkRaw's fifth argument (meta), when provided, must be an object.");
          }
          __privateMethod(this, _ensureNotFinalized, ensureNotFinalized_fn).call(this);
          if (!__privateGet(this, _options).audio)
            throw new Error("No audio track declared.");
          if (typeof __privateGet(this, _options).fastStart === "object" && __privateGet(this, _audioTrack).samples.length === __privateGet(this, _options).fastStart.expectedAudioChunks) {
            throw new Error(`Cannot add more audio chunks than specified in 'fastStart' (${__privateGet(this, _options).fastStart.expectedAudioChunks}).`);
          }
          let audioSample = __privateMethod(this, _createSampleForTrack, createSampleForTrack_fn).call(this, __privateGet(this, _audioTrack), data, type2, timestamp, duration, meta);
          if (__privateGet(this, _options).fastStart === "fragmented" && __privateGet(this, _videoTrack)) {
            while (__privateGet(this, _videoSampleQueue).length > 0 && __privateGet(this, _videoSampleQueue)[0].decodeTimestamp <= audioSample.decodeTimestamp) {
              let videoSample = __privateGet(this, _videoSampleQueue).shift();
              __privateMethod(this, _addSampleToTrack, addSampleToTrack_fn).call(this, __privateGet(this, _videoTrack), videoSample);
            }
            if (audioSample.decodeTimestamp <= __privateGet(this, _videoTrack).lastDecodeTimestamp) {
              __privateMethod(this, _addSampleToTrack, addSampleToTrack_fn).call(this, __privateGet(this, _audioTrack), audioSample);
            } else {
              __privateGet(this, _audioSampleQueue).push(audioSample);
            }
          } else {
            __privateMethod(this, _addSampleToTrack, addSampleToTrack_fn).call(this, __privateGet(this, _audioTrack), audioSample);
          }
        }
        /** Finalizes the file, making it ready for use. Must be called after all video and audio chunks have been added. */
        finalize() {
          if (__privateGet(this, _finalized)) {
            throw new Error("Cannot finalize a muxer more than once.");
          }
          if (__privateGet(this, _options).fastStart === "fragmented") {
            for (let videoSample of __privateGet(this, _videoSampleQueue))
              __privateMethod(this, _addSampleToTrack, addSampleToTrack_fn).call(this, __privateGet(this, _videoTrack), videoSample);
            for (let audioSample of __privateGet(this, _audioSampleQueue))
              __privateMethod(this, _addSampleToTrack, addSampleToTrack_fn).call(this, __privateGet(this, _audioTrack), audioSample);
            __privateMethod(this, _finalizeFragment, finalizeFragment_fn).call(this, false);
          } else {
            if (__privateGet(this, _videoTrack))
              __privateMethod(this, _finalizeCurrentChunk, finalizeCurrentChunk_fn).call(this, __privateGet(this, _videoTrack));
            if (__privateGet(this, _audioTrack))
              __privateMethod(this, _finalizeCurrentChunk, finalizeCurrentChunk_fn).call(this, __privateGet(this, _audioTrack));
          }
          let tracks = [__privateGet(this, _videoTrack), __privateGet(this, _audioTrack)].filter(Boolean);
          if (__privateGet(this, _options).fastStart === "in-memory") {
            let mdatSize;
            for (let i = 0; i < 2; i++) {
              let movieBox2 = moov(tracks, __privateGet(this, _creationTime));
              let movieBoxSize = __privateGet(this, _writer).measureBox(movieBox2);
              mdatSize = __privateGet(this, _writer).measureBox(__privateGet(this, _mdat));
              let currentChunkPos = __privateGet(this, _writer).pos + movieBoxSize + mdatSize;
              for (let chunk of __privateGet(this, _finalizedChunks)) {
                chunk.offset = currentChunkPos;
                for (let { data } of chunk.samples) {
                  currentChunkPos += data.byteLength;
                  mdatSize += data.byteLength;
                }
              }
              if (currentChunkPos < 2 ** 32)
                break;
              if (mdatSize >= 2 ** 32)
                __privateGet(this, _mdat).largeSize = true;
            }
            let movieBox = moov(tracks, __privateGet(this, _creationTime));
            __privateGet(this, _writer).writeBox(movieBox);
            __privateGet(this, _mdat).size = mdatSize;
            __privateGet(this, _writer).writeBox(__privateGet(this, _mdat));
            for (let chunk of __privateGet(this, _finalizedChunks)) {
              for (let sample of chunk.samples) {
                __privateGet(this, _writer).write(sample.data);
                sample.data = null;
              }
            }
          } else if (__privateGet(this, _options).fastStart === "fragmented") {
            let startPos = __privateGet(this, _writer).pos;
            let mfraBox = mfra(tracks);
            __privateGet(this, _writer).writeBox(mfraBox);
            let mfraBoxSize = __privateGet(this, _writer).pos - startPos;
            __privateGet(this, _writer).seek(__privateGet(this, _writer).pos - 4);
            __privateGet(this, _writer).writeU32(mfraBoxSize);
          } else {
            let mdatPos = __privateGet(this, _writer).offsets.get(__privateGet(this, _mdat));
            let mdatSize = __privateGet(this, _writer).pos - mdatPos;
            __privateGet(this, _mdat).size = mdatSize;
            __privateGet(this, _mdat).largeSize = mdatSize >= 2 ** 32;
            __privateGet(this, _writer).patchBox(__privateGet(this, _mdat));
            let movieBox = moov(tracks, __privateGet(this, _creationTime));
            if (typeof __privateGet(this, _options).fastStart === "object") {
              __privateGet(this, _writer).seek(__privateGet(this, _ftypSize));
              __privateGet(this, _writer).writeBox(movieBox);
              let remainingBytes = mdatPos - __privateGet(this, _writer).pos;
              __privateGet(this, _writer).writeBox(free(remainingBytes));
            } else {
              __privateGet(this, _writer).writeBox(movieBox);
            }
          }
          __privateMethod(this, _maybeFlushStreamingTargetWriter, maybeFlushStreamingTargetWriter_fn).call(this);
          __privateGet(this, _writer).finalize();
          __privateSet(this, _finalized, true);
        }
      };
      _options = /* @__PURE__ */ new WeakMap();
      _writer = /* @__PURE__ */ new WeakMap();
      _ftypSize = /* @__PURE__ */ new WeakMap();
      _mdat = /* @__PURE__ */ new WeakMap();
      _videoTrack = /* @__PURE__ */ new WeakMap();
      _audioTrack = /* @__PURE__ */ new WeakMap();
      _creationTime = /* @__PURE__ */ new WeakMap();
      _finalizedChunks = /* @__PURE__ */ new WeakMap();
      _nextFragmentNumber = /* @__PURE__ */ new WeakMap();
      _videoSampleQueue = /* @__PURE__ */ new WeakMap();
      _audioSampleQueue = /* @__PURE__ */ new WeakMap();
      _finalized = /* @__PURE__ */ new WeakMap();
      _validateOptions = /* @__PURE__ */ new WeakSet();
      validateOptions_fn = function(options) {
        if (typeof options !== "object") {
          throw new TypeError("The muxer requires an options object to be passed to its constructor.");
        }
        if (!(options.target instanceof Target)) {
          throw new TypeError("The target must be provided and an instance of Target.");
        }
        if (options.video) {
          if (!SUPPORTED_VIDEO_CODECS.includes(options.video.codec)) {
            throw new TypeError(`Unsupported video codec: ${options.video.codec}`);
          }
          if (!Number.isInteger(options.video.width) || options.video.width <= 0) {
            throw new TypeError(`Invalid video width: ${options.video.width}. Must be a positive integer.`);
          }
          if (!Number.isInteger(options.video.height) || options.video.height <= 0) {
            throw new TypeError(`Invalid video height: ${options.video.height}. Must be a positive integer.`);
          }
          const videoRotation = options.video.rotation;
          if (typeof videoRotation === "number" && ![0, 90, 180, 270].includes(videoRotation)) {
            throw new TypeError(`Invalid video rotation: ${videoRotation}. Has to be 0, 90, 180 or 270.`);
          } else if (Array.isArray(videoRotation) && (videoRotation.length !== 9 || videoRotation.some((value) => typeof value !== "number"))) {
            throw new TypeError(`Invalid video transformation matrix: ${videoRotation.join()}`);
          }
          if (options.video.frameRate !== void 0 && (!Number.isInteger(options.video.frameRate) || options.video.frameRate <= 0)) {
            throw new TypeError(
              `Invalid video frame rate: ${options.video.frameRate}. Must be a positive integer.`
            );
          }
        }
        if (options.audio) {
          if (!SUPPORTED_AUDIO_CODECS.includes(options.audio.codec)) {
            throw new TypeError(`Unsupported audio codec: ${options.audio.codec}`);
          }
          if (!Number.isInteger(options.audio.numberOfChannels) || options.audio.numberOfChannels <= 0) {
            throw new TypeError(
              `Invalid number of audio channels: ${options.audio.numberOfChannels}. Must be a positive integer.`
            );
          }
          if (!Number.isInteger(options.audio.sampleRate) || options.audio.sampleRate <= 0) {
            throw new TypeError(
              `Invalid audio sample rate: ${options.audio.sampleRate}. Must be a positive integer.`
            );
          }
        }
        if (options.firstTimestampBehavior && !FIRST_TIMESTAMP_BEHAVIORS.includes(options.firstTimestampBehavior)) {
          throw new TypeError(`Invalid first timestamp behavior: ${options.firstTimestampBehavior}`);
        }
        if (typeof options.fastStart === "object") {
          if (options.video) {
            if (options.fastStart.expectedVideoChunks === void 0) {
              throw new TypeError(`'fastStart' is an object but is missing property 'expectedVideoChunks'.`);
            } else if (!Number.isInteger(options.fastStart.expectedVideoChunks) || options.fastStart.expectedVideoChunks < 0) {
              throw new TypeError(`'expectedVideoChunks' must be a non-negative integer.`);
            }
          }
          if (options.audio) {
            if (options.fastStart.expectedAudioChunks === void 0) {
              throw new TypeError(`'fastStart' is an object but is missing property 'expectedAudioChunks'.`);
            } else if (!Number.isInteger(options.fastStart.expectedAudioChunks) || options.fastStart.expectedAudioChunks < 0) {
              throw new TypeError(`'expectedAudioChunks' must be a non-negative integer.`);
            }
          }
        } else if (![false, "in-memory", "fragmented"].includes(options.fastStart)) {
          throw new TypeError(`'fastStart' option must be false, 'in-memory', 'fragmented' or an object.`);
        }
        if (options.minFragmentDuration !== void 0 && (!Number.isFinite(options.minFragmentDuration) || options.minFragmentDuration < 0)) {
          throw new TypeError(`'minFragmentDuration' must be a non-negative number.`);
        }
      };
      _writeHeader = /* @__PURE__ */ new WeakSet();
      writeHeader_fn = function() {
        __privateGet(this, _writer).writeBox(ftyp({
          holdsAvc: __privateGet(this, _options).video?.codec === "avc",
          fragmented: __privateGet(this, _options).fastStart === "fragmented"
        }));
        __privateSet(this, _ftypSize, __privateGet(this, _writer).pos);
        if (__privateGet(this, _options).fastStart === "in-memory") {
          __privateSet(this, _mdat, mdat(false));
        } else if (__privateGet(this, _options).fastStart === "fragmented") {
        } else {
          if (typeof __privateGet(this, _options).fastStart === "object") {
            let moovSizeUpperBound = __privateMethod(this, _computeMoovSizeUpperBound, computeMoovSizeUpperBound_fn).call(this);
            __privateGet(this, _writer).seek(__privateGet(this, _writer).pos + moovSizeUpperBound);
          }
          __privateSet(this, _mdat, mdat(true));
          __privateGet(this, _writer).writeBox(__privateGet(this, _mdat));
        }
        __privateMethod(this, _maybeFlushStreamingTargetWriter, maybeFlushStreamingTargetWriter_fn).call(this);
      };
      _computeMoovSizeUpperBound = /* @__PURE__ */ new WeakSet();
      computeMoovSizeUpperBound_fn = function() {
        if (typeof __privateGet(this, _options).fastStart !== "object")
          return;
        let upperBound = 0;
        let sampleCounts = [
          __privateGet(this, _options).fastStart.expectedVideoChunks,
          __privateGet(this, _options).fastStart.expectedAudioChunks
        ];
        for (let n of sampleCounts) {
          if (!n)
            continue;
          upperBound += (4 + 4) * Math.ceil(2 / 3 * n);
          upperBound += 4 * n;
          upperBound += (4 + 4 + 4) * Math.ceil(2 / 3 * n);
          upperBound += 4 * n;
          upperBound += 8 * n;
        }
        upperBound += 4096;
        return upperBound;
      };
      _prepareTracks = /* @__PURE__ */ new WeakSet();
      prepareTracks_fn = function() {
        if (__privateGet(this, _options).video) {
          __privateSet(this, _videoTrack, {
            id: 1,
            info: {
              type: "video",
              codec: __privateGet(this, _options).video.codec,
              width: __privateGet(this, _options).video.width,
              height: __privateGet(this, _options).video.height,
              rotation: __privateGet(this, _options).video.rotation ?? 0,
              decoderConfig: null
            },
            // The fallback contains many common frame rates as factors
            timescale: __privateGet(this, _options).video.frameRate ?? 57600,
            samples: [],
            finalizedChunks: [],
            currentChunk: null,
            firstDecodeTimestamp: void 0,
            lastDecodeTimestamp: -1,
            timeToSampleTable: [],
            compositionTimeOffsetTable: [],
            lastTimescaleUnits: null,
            lastSample: null,
            compactlyCodedChunkTable: []
          });
        }
        if (__privateGet(this, _options).audio) {
          __privateSet(this, _audioTrack, {
            id: __privateGet(this, _options).video ? 2 : 1,
            info: {
              type: "audio",
              codec: __privateGet(this, _options).audio.codec,
              numberOfChannels: __privateGet(this, _options).audio.numberOfChannels,
              sampleRate: __privateGet(this, _options).audio.sampleRate,
              decoderConfig: null
            },
            timescale: __privateGet(this, _options).audio.sampleRate,
            samples: [],
            finalizedChunks: [],
            currentChunk: null,
            firstDecodeTimestamp: void 0,
            lastDecodeTimestamp: -1,
            timeToSampleTable: [],
            compositionTimeOffsetTable: [],
            lastTimescaleUnits: null,
            lastSample: null,
            compactlyCodedChunkTable: []
          });
          if (__privateGet(this, _options).audio.codec === "aac") {
            let guessedCodecPrivate = __privateMethod(this, _generateMpeg4AudioSpecificConfig, generateMpeg4AudioSpecificConfig_fn).call(
              this,
              2,
              // Object type for AAC-LC, since it's the most common
              __privateGet(this, _options).audio.sampleRate,
              __privateGet(this, _options).audio.numberOfChannels
            );
            __privateGet(this, _audioTrack).info.decoderConfig = {
              codec: __privateGet(this, _options).audio.codec,
              description: guessedCodecPrivate,
              numberOfChannels: __privateGet(this, _options).audio.numberOfChannels,
              sampleRate: __privateGet(this, _options).audio.sampleRate
            };
          }
        }
      };
      _generateMpeg4AudioSpecificConfig = /* @__PURE__ */ new WeakSet();
      generateMpeg4AudioSpecificConfig_fn = function(objectType, sampleRate, numberOfChannels) {
        let frequencyIndices = [96e3, 88200, 64e3, 48e3, 44100, 32e3, 24e3, 22050, 16e3, 12e3, 11025, 8e3, 7350];
        let frequencyIndex = frequencyIndices.indexOf(sampleRate);
        let channelConfig = numberOfChannels;
        let configBits = "";
        configBits += objectType.toString(2).padStart(5, "0");
        configBits += frequencyIndex.toString(2).padStart(4, "0");
        if (frequencyIndex === 15)
          configBits += sampleRate.toString(2).padStart(24, "0");
        configBits += channelConfig.toString(2).padStart(4, "0");
        let paddingLength = Math.ceil(configBits.length / 8) * 8;
        configBits = configBits.padEnd(paddingLength, "0");
        let configBytes = new Uint8Array(configBits.length / 8);
        for (let i = 0; i < configBits.length; i += 8) {
          configBytes[i / 8] = parseInt(configBits.slice(i, i + 8), 2);
        }
        return configBytes;
      };
      _createSampleForTrack = /* @__PURE__ */ new WeakSet();
      createSampleForTrack_fn = function(track, data, type2, timestamp, duration, meta, compositionTimeOffset) {
        let presentationTimestampInSeconds = timestamp / 1e6;
        let decodeTimestampInSeconds = (timestamp - (compositionTimeOffset ?? 0)) / 1e6;
        let durationInSeconds = duration / 1e6;
        let adjusted = __privateMethod(this, _validateTimestamp, validateTimestamp_fn).call(this, presentationTimestampInSeconds, decodeTimestampInSeconds, track);
        presentationTimestampInSeconds = adjusted.presentationTimestamp;
        decodeTimestampInSeconds = adjusted.decodeTimestamp;
        if (meta?.decoderConfig) {
          if (track.info.decoderConfig === null) {
            track.info.decoderConfig = meta.decoderConfig;
          } else {
            Object.assign(track.info.decoderConfig, meta.decoderConfig);
          }
        }
        let sample = {
          presentationTimestamp: presentationTimestampInSeconds,
          decodeTimestamp: decodeTimestampInSeconds,
          duration: durationInSeconds,
          data,
          size: data.byteLength,
          type: type2,
          // Will be refined once the next sample comes in
          timescaleUnitsToNextSample: intoTimescale(durationInSeconds, track.timescale)
        };
        return sample;
      };
      _addSampleToTrack = /* @__PURE__ */ new WeakSet();
      addSampleToTrack_fn = function(track, sample) {
        if (__privateGet(this, _options).fastStart !== "fragmented") {
          track.samples.push(sample);
        }
        const sampleCompositionTimeOffset = intoTimescale(sample.presentationTimestamp - sample.decodeTimestamp, track.timescale);
        if (track.lastTimescaleUnits !== null) {
          let timescaleUnits = intoTimescale(sample.decodeTimestamp, track.timescale, false);
          let delta = Math.round(timescaleUnits - track.lastTimescaleUnits);
          track.lastTimescaleUnits += delta;
          track.lastSample.timescaleUnitsToNextSample = delta;
          if (__privateGet(this, _options).fastStart !== "fragmented") {
            let lastTableEntry = last(track.timeToSampleTable);
            if (lastTableEntry.sampleCount === 1) {
              lastTableEntry.sampleDelta = delta;
              lastTableEntry.sampleCount++;
            } else if (lastTableEntry.sampleDelta === delta) {
              lastTableEntry.sampleCount++;
            } else {
              lastTableEntry.sampleCount--;
              track.timeToSampleTable.push({
                sampleCount: 2,
                sampleDelta: delta
              });
            }
            const lastCompositionTimeOffsetTableEntry = last(track.compositionTimeOffsetTable);
            if (lastCompositionTimeOffsetTableEntry.sampleCompositionTimeOffset === sampleCompositionTimeOffset) {
              lastCompositionTimeOffsetTableEntry.sampleCount++;
            } else {
              track.compositionTimeOffsetTable.push({
                sampleCount: 1,
                sampleCompositionTimeOffset
              });
            }
          }
        } else {
          track.lastTimescaleUnits = 0;
          if (__privateGet(this, _options).fastStart !== "fragmented") {
            track.timeToSampleTable.push({
              sampleCount: 1,
              sampleDelta: intoTimescale(sample.duration, track.timescale)
            });
            track.compositionTimeOffsetTable.push({
              sampleCount: 1,
              sampleCompositionTimeOffset
            });
          }
        }
        track.lastSample = sample;
        let beginNewChunk = false;
        if (!track.currentChunk) {
          beginNewChunk = true;
        } else {
          let currentChunkDuration = sample.presentationTimestamp - track.currentChunk.startTimestamp;
          if (__privateGet(this, _options).fastStart === "fragmented") {
            let mostImportantTrack = __privateGet(this, _videoTrack) ?? __privateGet(this, _audioTrack);
            const chunkDuration = __privateGet(this, _options).minFragmentDuration ?? 1;
            if (track === mostImportantTrack && sample.type === "key" && currentChunkDuration >= chunkDuration) {
              beginNewChunk = true;
              __privateMethod(this, _finalizeFragment, finalizeFragment_fn).call(this);
            }
          } else {
            beginNewChunk = currentChunkDuration >= 0.5;
          }
        }
        if (beginNewChunk) {
          if (track.currentChunk) {
            __privateMethod(this, _finalizeCurrentChunk, finalizeCurrentChunk_fn).call(this, track);
          }
          track.currentChunk = {
            startTimestamp: sample.presentationTimestamp,
            samples: []
          };
        }
        track.currentChunk.samples.push(sample);
      };
      _validateTimestamp = /* @__PURE__ */ new WeakSet();
      validateTimestamp_fn = function(presentationTimestamp, decodeTimestamp, track) {
        const strictTimestampBehavior = __privateGet(this, _options).firstTimestampBehavior === "strict";
        const noLastDecodeTimestamp = track.lastDecodeTimestamp === -1;
        const timestampNonZero = decodeTimestamp !== 0;
        if (strictTimestampBehavior && noLastDecodeTimestamp && timestampNonZero) {
          throw new Error(
            `The first chunk for your media track must have a timestamp of 0 (received DTS=${decodeTimestamp}).Non-zero first timestamps are often caused by directly piping frames or audio data from a MediaStreamTrack into the encoder. Their timestamps are typically relative to the age of thedocument, which is probably what you want.

If you want to offset all timestamps of a track such that the first one is zero, set firstTimestampBehavior: 'offset' in the options.
`
          );
        } else if (__privateGet(this, _options).firstTimestampBehavior === "offset" || __privateGet(this, _options).firstTimestampBehavior === "cross-track-offset") {
          if (track.firstDecodeTimestamp === void 0) {
            track.firstDecodeTimestamp = decodeTimestamp;
          }
          let baseDecodeTimestamp;
          if (__privateGet(this, _options).firstTimestampBehavior === "offset") {
            baseDecodeTimestamp = track.firstDecodeTimestamp;
          } else {
            baseDecodeTimestamp = Math.min(
              __privateGet(this, _videoTrack)?.firstDecodeTimestamp ?? Infinity,
              __privateGet(this, _audioTrack)?.firstDecodeTimestamp ?? Infinity
            );
          }
          decodeTimestamp -= baseDecodeTimestamp;
          presentationTimestamp -= baseDecodeTimestamp;
        }
        if (decodeTimestamp < track.lastDecodeTimestamp) {
          throw new Error(
            `Timestamps must be monotonically increasing (DTS went from ${track.lastDecodeTimestamp * 1e6} to ${decodeTimestamp * 1e6}).`
          );
        }
        track.lastDecodeTimestamp = decodeTimestamp;
        return { presentationTimestamp, decodeTimestamp };
      };
      _finalizeCurrentChunk = /* @__PURE__ */ new WeakSet();
      finalizeCurrentChunk_fn = function(track) {
        if (__privateGet(this, _options).fastStart === "fragmented") {
          throw new Error("Can't finalize individual chunks if 'fastStart' is set to 'fragmented'.");
        }
        if (!track.currentChunk)
          return;
        track.finalizedChunks.push(track.currentChunk);
        __privateGet(this, _finalizedChunks).push(track.currentChunk);
        if (track.compactlyCodedChunkTable.length === 0 || last(track.compactlyCodedChunkTable).samplesPerChunk !== track.currentChunk.samples.length) {
          track.compactlyCodedChunkTable.push({
            firstChunk: track.finalizedChunks.length,
            // 1-indexed
            samplesPerChunk: track.currentChunk.samples.length
          });
        }
        if (__privateGet(this, _options).fastStart === "in-memory") {
          track.currentChunk.offset = 0;
          return;
        }
        track.currentChunk.offset = __privateGet(this, _writer).pos;
        for (let sample of track.currentChunk.samples) {
          __privateGet(this, _writer).write(sample.data);
          sample.data = null;
        }
        __privateMethod(this, _maybeFlushStreamingTargetWriter, maybeFlushStreamingTargetWriter_fn).call(this);
      };
      _finalizeFragment = /* @__PURE__ */ new WeakSet();
      finalizeFragment_fn = function(flushStreamingWriter = true) {
        if (__privateGet(this, _options).fastStart !== "fragmented") {
          throw new Error("Can't finalize a fragment unless 'fastStart' is set to 'fragmented'.");
        }
        let tracks = [__privateGet(this, _videoTrack), __privateGet(this, _audioTrack)].filter((track) => track && track.currentChunk);
        if (tracks.length === 0)
          return;
        let fragmentNumber = __privateWrapper(this, _nextFragmentNumber)._++;
        if (fragmentNumber === 1) {
          let movieBox = moov(tracks, __privateGet(this, _creationTime), true);
          __privateGet(this, _writer).writeBox(movieBox);
        }
        let moofOffset = __privateGet(this, _writer).pos;
        let moofBox = moof(fragmentNumber, tracks);
        __privateGet(this, _writer).writeBox(moofBox);
        {
          let mdatBox = mdat(false);
          let totalTrackSampleSize = 0;
          for (let track of tracks) {
            for (let sample of track.currentChunk.samples) {
              totalTrackSampleSize += sample.size;
            }
          }
          let mdatSize = __privateGet(this, _writer).measureBox(mdatBox) + totalTrackSampleSize;
          if (mdatSize >= 2 ** 32) {
            mdatBox.largeSize = true;
            mdatSize = __privateGet(this, _writer).measureBox(mdatBox) + totalTrackSampleSize;
          }
          mdatBox.size = mdatSize;
          __privateGet(this, _writer).writeBox(mdatBox);
        }
        for (let track of tracks) {
          track.currentChunk.offset = __privateGet(this, _writer).pos;
          track.currentChunk.moofOffset = moofOffset;
          for (let sample of track.currentChunk.samples) {
            __privateGet(this, _writer).write(sample.data);
            sample.data = null;
          }
        }
        let endPos = __privateGet(this, _writer).pos;
        __privateGet(this, _writer).seek(__privateGet(this, _writer).offsets.get(moofBox));
        let newMoofBox = moof(fragmentNumber, tracks);
        __privateGet(this, _writer).writeBox(newMoofBox);
        __privateGet(this, _writer).seek(endPos);
        for (let track of tracks) {
          track.finalizedChunks.push(track.currentChunk);
          __privateGet(this, _finalizedChunks).push(track.currentChunk);
          track.currentChunk = null;
        }
        if (flushStreamingWriter) {
          __privateMethod(this, _maybeFlushStreamingTargetWriter, maybeFlushStreamingTargetWriter_fn).call(this);
        }
      };
      _maybeFlushStreamingTargetWriter = /* @__PURE__ */ new WeakSet();
      maybeFlushStreamingTargetWriter_fn = function() {
        if (__privateGet(this, _writer) instanceof StreamTargetWriter) {
          __privateGet(this, _writer).flush();
        }
      };
      _ensureNotFinalized = /* @__PURE__ */ new WeakSet();
      ensureNotFinalized_fn = function() {
        if (__privateGet(this, _finalized)) {
          throw new Error("Cannot add new video or audio chunks after the file has been finalized.");
        }
      };
    }
  });

  // src/renderer/i18n.js
  var I18N, GEN_I18N, PARAM_I18N;
  var init_i18n = __esm({
    "src/renderer/i18n.js"() {
      I18N = {
        zh: {
          ready: "\u5C31\u7EEA",
          exportPng: "\u5BFC\u51FA PNG",
          lightness: "\u660E\u5EA6",
          saturation: "\u7EAF\u5EA6",
          savePalette: "\u4FDD\u5B58\u5F53\u524D\u914D\u8272",
          saveScene: "\u4FDD\u5B58\u5F53\u524D\u573A\u666F",
          sceneCustom: "\u6211\u7684\u573A\u666F",
          noCustomScene: "\u8FD8\u6CA1\u6709\u4FDD\u5B58\u7684\u573A\u666F",
          noCustomPalette: "\u8FD8\u6CA1\u6709\u4FDD\u5B58\u7684\u914D\u8272",
          nameIt: "\u7ED9\u8FD9\u4E2A\u9884\u8BBE\u8D77\u4E2A\u540D\u5B57",
          namePlaceholder: "\u4F8B\u5982\uFF1A\u6DF1\u591C\u84DD / Deep Night",
          cancel: "\u53D6\u6D88",
          save: "\u4FDD\u5B58",
          paletteSaved: "\u5DF2\u4FDD\u5B58\u914D\u8272\u300C{name}\u300D",
          sceneSaved: "\u5DF2\u4FDD\u5B58\u573A\u666F\u300C{name}\u300D",
          presetDeleted: "\u5DF2\u5220\u9664\u300C{name}\u300D",
          customPalettes: "\u6211\u7684\u914D\u8272",
          deletePreset: "\u5220\u9664",
          undoDone: "\u5DF2\u64A4\u9500",
          redoDone: "\u5DF2\u91CD\u505A",
          nothingToUndo: "\u6CA1\u6709\u53EF\u64A4\u9500\u7684\u64CD\u4F5C",
          nothingToRedo: "\u6CA1\u6709\u53EF\u91CD\u505A\u7684\u64CD\u4F5C",
          exportMp4: "\u5BFC\u51FA MP4",
          generators: "\u751F\u6210\u5668",
          palette: "\u914D\u8272",
          randomize: "\u968F\u673A\u914D\u8272",
          palettePresets: "\u9884\u8BBE\u914D\u8272",
          scenePresets: "\u573A\u666F\u9884\u8BBE",
          sceneHint: "\u6765\u81EA color4bg \u7684\u300C\u6F14\u793A\u6587\u7A3F\u300D\u573A\u666F",
          sceneSlides: "\u6F14\u793A\u6587\u7A3F",
          sceneApplied: "\u5DF2\u5E94\u7528\u573A\u666F\u300C{name}\u300D",
          theme: "\u4E3B\u9898",
          selectPalette: "\u9009\u62E9\u914D\u8272\u9884\u8BBE",
          paletteHint: "\u8272\u5E26\u6309\u5F53\u524D\u751F\u6210\u5668\u7684\u8272\u4F4D\u663E\u793A\u3002\u70B9\u51FB\u5373\u53EF\u5E94\u7528\u3002",
          paletteApplied: "\u5DF2\u5E94\u7528\u300C{name}\u300D",
          favorites: "\u6536\u85CF",
          recent: "\u6700\u8FD1\u4F7F\u7528",
          noFavorites: "\u8FD8\u6CA1\u6709\u6536\u85CF\u7684\u914D\u8272",
          noRecent: "\u8FD8\u6CA1\u6709\u6700\u8FD1\u4F7F\u7528\u7684\u914D\u8272",
          favorite: "\u6536\u85CF",
          unfavorite: "\u53D6\u6D88\u6536\u85CF",
          close: "\u5173\u95ED",
          seed: "\u79CD\u5B50",
          sidebarNote: "14 \u4E2A\u751F\u6210\u5668\u5DF2\u63A5\u5165\uFF1BPOC \u8986\u76D6\u4E24\u6761\u6E32\u67D3\u8DEF\u5F84\u3002",
          transform: "\u53D8\u6362",
          rotation: "\u65CB\u8F6C",
          parameters: "\u53C2\u6570",
          exportSection: "\u5BFC\u51FA",
          preset: "\u9884\u8BBE",
          presetUltrawide: "\u8D85\u5BBD 3840 \xD7 708",
          preset4k: "4K UHD 3840 \xD7 2160",
          preset21x9: "21:9 \u5E26\u9C7C\u5C4F 3440 \xD7 1440",
          preset32x9: "32:9 \u5E26\u9C7C\u5C4F 3840 \xD7 1080",
          presetQhd: "QHD 2560 \xD7 1440",
          presetHd: "HD 1920 \xD7 1080",
          presetPortrait: "\u7AD6\u5C4F 1080 \xD7 1920",
          presetSquare: "\u65B9\u5F62 1080 \xD7 1080",
          presetCustom: "\u81EA\u5B9A\u4E49",
          width: "\u5BBD\u5EA6",
          height: "\u9AD8\u5EA6",
          fps: "\u5E27\u7387",
          bitrate: "\u7801\u7387",
          inPoint: "\u5165\u70B9 (\u79D2)",
          outPoint: "\u51FA\u70B9 (\u79D2)",
          rangeLabel: "\u65F6\u95F4\u533A\u95F4",
          loop: "\u5FAA\u73AF",
          loopCrossfade: "\u4EA4\u53C9\u6DE1\u5316",
          loopPingpong: "\u6B63\u5012\u653E",
          loopCut: "\u786C\u5207",
          fade: "\u6DE1\u5316 (\u79D2)",
          previewHint: "60fps \u9884\u89C8",
          pause: "\u6682\u505C",
          play: "\u64AD\u653E",
          seconds: "{s} \u79D2",
          summaryOutput: "\u8F93\u51FA {seconds}s \xB7 {frames} \u5E27",
          summaryLoop: "\u5FAA\u73AF {loop}",
          summaryFade: " \xB7 \u6DE1\u5316 {fade}s",
          summarySize: "\u7EA6 {mb} MB @ {bitrate} Mbps",
          preparing: "\u6B63\u5728\u51C6\u5907\u5BFC\u51FA\u2026",
          prerenderTail: "\u6B63\u5728\u9884\u6E32\u67D3\u5FAA\u73AF\u5C3E\u90E8\u2026",
          encodingFrame: "\u6B63\u5728\u7F16\u7801 {i} / {total} \u5E27",
          finalizing: "\u6B63\u5728\u5C01\u88C5 MP4\u2026",
          done: "\u5B8C\u6210",
          saved: "\u5DF2\u4FDD\u5B58 \xB7 {path}",
          cancelled: "\u5DF2\u53D6\u6D88\u5BFC\u51FA",
          pngSaved: "PNG \u5DF2\u4FDD\u5B58 \xB7 {path}",
          pngCancelled: "\u5DF2\u53D6\u6D88 PNG \u5BFC\u51FA",
          exportFailed: "\u5BFC\u51FA\u5931\u8D25\uFF1A{msg}",
          alreadyExporting: "\u5DF2\u6709\u5BFC\u51FA\u6B63\u5728\u8FDB\u884C\u3002",
          noEncoder: "\u8FD9\u53F0\u673A\u5668\u6CA1\u6709\u53EF\u7528\u7684 H.264 \u7F16\u7801\u5668\u914D\u7F6E\u3002",
          minSize: "\u5BBD\u5EA6\u548C\u9AD8\u5EA6\u81F3\u5C11 64\u3002",
          pixelBudget: "\u5206\u8FA8\u7387\u8D85\u8FC7 3840 \xD7 2160 \u7684\u50CF\u7D20\u4E0A\u9650\u3002",
          durationRange: "\u65F6\u957F\u5FC5\u987B\u5728 1\u201360 \u79D2\u4E4B\u95F4\u3002",
          directSave: "\u76F4\u63A5\u4FDD\u5B58\u4E0D\u53EF\u7528\u3002"
        },
        en: {
          ready: "Ready",
          exportPng: "Export PNG",
          lightness: "Light",
          saturation: "Sat",
          savePalette: "Save palette",
          saveScene: "Save scene",
          sceneCustom: "My scenes",
          noCustomScene: "No saved scenes yet",
          noCustomPalette: "No saved palettes yet",
          nameIt: "Name this preset",
          namePlaceholder: "e.g. Deep Night",
          cancel: "Cancel",
          save: "Save",
          paletteSaved: "Palette saved: {name}",
          sceneSaved: "Scene saved: {name}",
          presetDeleted: "Deleted {name}",
          customPalettes: "My palettes",
          deletePreset: "Delete",
          undoDone: "Undone",
          redoDone: "Redone",
          nothingToUndo: "Nothing to undo",
          nothingToRedo: "Nothing to redo",
          exportMp4: "Export MP4",
          generators: "Generators",
          palette: "Palette",
          randomize: "Randomize",
          palettePresets: "Palette presets",
          scenePresets: "Scene presets",
          sceneHint: "Recreated from color4bg presentation scenes",
          sceneSlides: "Slides",
          sceneApplied: "Applied scene \u201C{name}\u201D",
          theme: "Theme",
          selectPalette: "Select a palette",
          paletteHint: "Swatches show how each palette maps to this generator. Click to apply.",
          paletteApplied: "Applied \u201C{name}\u201D",
          favorites: "Favorites",
          recent: "Recent",
          noFavorites: "No favorite palettes yet",
          noRecent: "No recent palettes yet",
          favorite: "Favorite",
          unfavorite: "Remove favorite",
          close: "Close",
          seed: "Seed",
          sidebarNote: "14 generators wired in; POC covers two render paths.",
          transform: "Transform",
          rotation: "Rotation",
          parameters: "Parameters",
          exportSection: "Export",
          preset: "Preset",
          presetUltrawide: "Ultrawide 3840 \xD7 708",
          preset4k: "4K UHD 3840 \xD7 2160",
          preset21x9: "21:9 ultrawide 3440 \xD7 1440",
          preset32x9: "32:9 super ultrawide 3840 \xD7 1080",
          presetQhd: "QHD 2560 \xD7 1440",
          presetHd: "HD 1920 \xD7 1080",
          presetPortrait: "Portrait 1080 \xD7 1920",
          presetSquare: "Square 1080 \xD7 1080",
          presetCustom: "Custom",
          width: "Width",
          height: "Height",
          fps: "FPS",
          bitrate: "Bitrate",
          inPoint: "In (s)",
          outPoint: "Out (s)",
          rangeLabel: "Time range",
          loop: "Loop",
          loopCrossfade: "Crossfade",
          loopPingpong: "Ping-pong",
          loopCut: "Hard cut",
          fade: "Fade (s)",
          previewHint: "preview at 60 fps",
          pause: "Pause",
          play: "Play",
          seconds: "{s}s",
          summaryOutput: "Output {seconds}s \xB7 {frames} frames",
          summaryLoop: "Loop {loop}",
          summaryFade: " \xB7 {fade}s fade",
          summarySize: "\u2248 {mb} MB @ {bitrate} Mbps",
          preparing: "Preparing export\u2026",
          prerenderTail: "Pre-rendering loop tail\u2026",
          encodingFrame: "Encoding frame {i} / {total}",
          finalizing: "Finalizing MP4\u2026",
          done: "Done",
          saved: "Saved \xB7 {path}",
          cancelled: "Export cancelled.",
          pngSaved: "PNG saved \xB7 {path}",
          pngCancelled: "PNG cancelled.",
          exportFailed: "Export failed: {msg}",
          alreadyExporting: "An export is already running.",
          noEncoder: "No H.264 encoder configuration supported on this machine.",
          minSize: "Width and height must be at least 64.",
          pixelBudget: "Resolution exceeds the 3840 \xD7 2160 pixel budget.",
          durationRange: "Duration must be between 1 and 60 seconds.",
          directSave: "Direct save is unavailable."
        }
      };
      GEN_I18N = {
        /* Names are WHAT IT DOES, not a vibe: every one is 「动作 + 对象」 in four
           characters where possible, and every subtitle follows one format —
           「宾语 + 动作」 — so the list reads as a consistent catalogue. */
        "ambient-light": { name: "\u5149\u6655\u6F02\u79FB", sub: "\u8272\u96FE\u7F13\u6162\u6E38\u79FB" },
        "aesthetic-fluid": { name: "\u7EF8\u9762\u6D41\u52A8", sub: "\u7EF8\u9762\u76F8\u4E92\u63A8\u6324" },
        "abstract-shape": { name: "\u5F62\u72B6\u626D\u52A8", sub: "\u5F62\u4F53\u6301\u7EED\u53D8\u5F62" },
        "big-blob": { name: "\u8272\u5757\u547C\u5438", sub: "\u8272\u56E2\u80C0\u7F29\u805A\u5408" },
        "blur-dot": { name: "\u5706\u70B9\u6D6E\u6E38", sub: "\u5149\u70B9\u67D4\u6563\u98D8\u52A8" },
        "blur-gradient": { name: "\u67D4\u7126\u63A8\u79FB", sub: "\u8272\u5E26\u865A\u5316\u6D41\u52A8" },
        "chaos-waves": { name: "\u6CE2\u7EB9\u4EA4\u9519", sub: "\u6CE2\u5CF0\u5F7C\u6B64\u63A8\u6324" },
        "curve-gradient": { name: "\u66F2\u7EBF\u6ED1\u79FB", sub: "\u8272\u5E26\u6CBF\u7EBF\u722C\u884C" },
        "grid-array": { name: "\u65B9\u683C\u8D77\u4F0F", sub: "\u65B9\u683C\u6210\u6392\u5F8B\u52A8" },
        "random-cubes": { name: "\u65B9\u5757\u6E38\u8D70", sub: "\u7ACB\u65B9\u7F13\u6162\u6F02\u79FB" },
        "step-gradient": { name: "\u8272\u9636\u8DF3\u53D8", sub: "\u5C42\u7EA7\u9010\u683C\u5207\u6362" },
        "swirling-curves": { name: "\u66F2\u7EBF\u7F20\u7ED5", sub: "\u7EC6\u7EBF\u87BA\u65CB\u7F20\u7ED5" },
        "triangles-mosaic": { name: "\u4E09\u89D2\u7FFB\u9762", sub: "\u4E09\u89D2\u9762\u7247\u7FFB\u8F6C" },
        "wavy-waves": { name: "\u6CE2\u5E26\u8D77\u4F0F", sub: "\u6A2A\u5411\u6CE2\u7EB9\u5347\u964D" }
      };
      PARAM_I18N = {
        Speed: "\u901F\u5EA6",
        Scale: "\u7F29\u653E",
        Blur: "\u6A21\u7CCA",
        Shape: "\u4EAE\u5EA6",
        Background: "\u80CC\u666F",
        Noise: "\u566A\u70B9",
        Wavy: "\u6CE2\u52A8",
        Width: "\u5BBD\u5EA6",
        Height: "\u9AD8\u5EA6",
        Amplitude: "\u632F\u5E45",
        Radius: "\u534A\u5F84",
        Border: "\u8FB9\u6846",
        "Rotate canvas": "\u65CB\u8F6C\u753B\u5E03",
        "Rotate unit": "\u65CB\u8F6C\u5355\u5143",
        Density: "\u5BC6\u5EA6"
      };
    }
  });

  // src/renderer/palettes.js
  var PALETTE_CATEGORIES;
  var init_palettes = __esm({
    "src/renderer/palettes.js"() {
      PALETTE_CATEGORIES = [
        {
          name: "Vivid",
          zh: "\u9C9C\u8273",
          palettes: [{ "name": "Yellow-Orange-Pink-Purple Gradient", "colors": ["#fbdd49", "#ff8103", "#ff1c6a", "#e200a3", "#9b04db", "#6d1dc6"] }, { "name": "Happy Halloween", "colors": ["#1c1c1c", "#f4831b", "#902ebb", "#63c328", "#eeeb27", "#d02823"] }, { "name": "LGBT Flag Colors", "colors": ["#ff0018", "#ffa52c", "#ffff41", "#008018", "#0000f9", "#86007d"] }, { "name": "70s Bright", "colors": ["#28ac00", "#e0201b", "#ff8202", "#f7ce00", "#0087ee", "#da06ac"] }, { "name": "Aesthetic Neon", "colors": ["#ff9113", "#f6e384", "#f41aa7", "#0728e9", "#27e224"] }, { "name": "Vivid Socks", "colors": ["#c12e26", "#fb731c", "#f8d81d", "#acbf4c", "#0eafc8", "#0d2570"] }, { "name": "RGB Rainbow", "colors": ["#ff0000", "#ff7f00", "#ffff02", "#00ff02", "#0000e2", "#9900ff"] }, { "name": "Bright Sunny Rainbow", "colors": ["#ff0821", "#ff9202", "#ffec02", "#29ff00", "#007eff", "#9500f6"] }, { "name": "Flash Light", "colors": ["#ff161c", "#fff000", "#fdf5ca", "#00dbff", "#005cff"] }, { "name": "Hispanic Culture", "colors": ["#00e671", "#9a2cf8", "#0939ff", "#00c0e9", "#f8cd1d", "#f3292a"] }, { "name": "Cool And Happy", "colors": ["#ff00d3", "#9a00ff", "#003aff", "#00baff", "#00ff4e", "#b1ff00"] }, { "name": "Electric Shock", "colors": ["#7cfffd", "#1c75ed", "#383a3c", "#ede82f", "#fcbd33", "#ec2025"] }, { "name": "Flash Lightning", "colors": ["#f00911", "#f3aa00", "#f6ee0b", "#39e90d", "#195ed2"] }, { "name": "Dream Of Spring", "colors": ["#229454", "#a8dc00", "#ffea56", "#ff89bb", "#4a7fc3"] }, { "name": "Durga Puja", "colors": ["#e52b00", "#fff5e3", "#f97e04", "#fbc222", "#fbef00", "#45a701"] }, { "name": "Rajasthani Tradition", "colors": ["#e62a81", "#ff7d61", "#f0e245", "#f05c03", "#172c64", "#24a32b"] }, { "name": "Diwali Crackers", "colors": ["#ea2b97", "#2b1e90", "#f8da3b", "#72d653", "#ee3238"] }, { "name": "Happy Unicorn Story", "colors": ["#cf1e1e", "#f3a226", "#f6e32b", "#5dd247", "#df59de", "#3337c8"] }, { "name": "Happy Easter", "colors": ["#f68016", "#f02c77", "#870edf", "#75fd1e", "#f3fd00", "#00c0df"] }, { "name": "Neon Street", "colors": ["#ff0000", "#75ff00", "#fcffef", "#ffd600", "#00d3ff", "#0018ff"] }, { "name": "Happy", "colors": ["#f02416", "#35e900", "#ebd600", "#f07a00", "#f01ad2", "#002de9"] }, { "name": "Contrast Orange", "colors": ["#281b92", "#ffb053", "#ff7900", "#ff4600", "#39cf15"] }, { "name": "Full Rainbow", "colors": ["#e60005", "#f06e08", "#e9e400", "#10e60e", "#3246eb", "#5e1174"] }, { "name": "Happy Deepavali", "colors": ["#dd4400", "#ec6535", "#f3dd43", "#23345d", "#4f7934"] }, { "name": "Ultra Bright", "colors": ["#77ecf2", "#2132ff", "#ff03e4", "#fff40a"] }, { "name": "Birthday Party #2", "colors": ["#ff307f", "#ffdd00", "#00bf00", "#00007e", "#ff3100"] }, { "name": "Play Group", "colors": ["#6938c9", "#71a9fb", "#85e695", "#f7f580", "#ffc347"] }, { "name": "Vibrant Nature", "colors": ["#ffd04f", "#fb2b3c", "#5932c2", "#15d5eb", "#d8ff9e"] }, { "name": "Summer Princess", "colors": ["#03b3e8", "#f75868", "#fddd56", "#aa69f7", "#36dd4a", "#ff862e"] }, { "name": "Happy Dussehra", "colors": ["#5f0101", "#c00301", "#fd0503", "#feff03", "#ffb905"] }, { "name": "Loud Music", "colors": ["#2aa1d4", "#4e3a6d", "#f85774", "#ffdc69"] }, { "name": "Diwali Rangoli", "colors": ["#83d222", "#f100e3", "#fffb00", "#0048f7", "#ff8a00", "#fb0009"] }, { "name": "Season Sale", "colors": ["#e60000", "#ff7f14", "#ffd02b", "#34298a"] }, { "name": "Persian Empire", "colors": ["#502873", "#c63d66", "#ffca61", "#3a878c", "#313b6f"] }, { "name": "Domain Of Wizards", "colors": ["#005792", "#ffdda8", "#fff6ba", "#553975", "#9e3c72", "#f57864"] }, { "name": "Shubh Diwali", "colors": ["#7700c0", "#fe005f", "#ff8800", "#ffdd22", "#46a701"] }, { "name": "Timeless", "colors": ["#552a6a", "#cd2d5d", "#ff8f0f", "#ffca1c", "#ffda61"] }, { "name": "Kushmanda", "colors": ["#cdf185", "#89b32b", "#fedf59", "#e10300", "#a10003"] }, { "name": "Clown In The Mirror", "colors": ["#f29544", "#f2c444", "#f9f069", "#9dd160", "#9867df", "#504fbd"] }, { "name": "Medieval Lust", "colors": ["#403a5c", "#58ad8b", "#f7da20", "#e48f15", "#b33254"] }, { "name": "Loving Myself", "colors": ["#6edcba", "#9394f4", "#bd88fc", "#f897c3", "#fac071", "#fbd353"] }, { "name": "Love For Sport", "colors": ["#451788", "#dc4a9b", "#70e461", "#fffc3a", "#1031da", "#ff9d3f"] }, { "name": "Navarathri Golu Theme", "colors": ["#fd0a26", "#ff8b05", "#fafb33", "#20cc61"] }, { "name": "Great Fun", "colors": ["#01b8f0", "#f8d95b", "#ff69b5", "#1a3180"] }, { "name": "Day Time", "colors": ["#5483d6", "#fbe052", "#f9b09d", "#409f5d", "#8c3c6f", "#fbe4c8"] }, { "name": "Just Chilling", "colors": ["#f5dc63", "#2f1fa6", "#af98f1", "#ffaabb"] }, { "name": "Greatest Joys", "colors": ["#59e2fd", "#6c58ee", "#f54595", "#fce500"] }, { "name": "Seasons Come & Go", "colors": ["#ffa3dd", "#fa4894", "#5f65ba", "#4db05c", "#a4d03b", "#f5f484"] }, { "name": "Contrasting Things", "colors": ["#1d5cf2", "#fe317c", "#fed816", "#019f13"] }, { "name": "Disco Vibe", "colors": ["#8ae7c3", "#403feb", "#f04bf7"] }, { "name": "Youth Festival", "colors": ["#80184f", "#f65b1b", "#fecb31", "#19a080", "#b8d20c", "#617ac3"] }, { "name": "Colorful Prime", "colors": ["#7a1995", "#1efc64", "#f847b6", "#132ffe", "#0ee6fe"] }, { "name": "Chandraghanta", "colors": ["#411414", "#e03b1f", "#fbf9c6", "#f8de7e", "#d4af37", "#7f3c0f"] }, { "name": "Disco Ball", "colors": ["#fe6a46", "#2916c8", "#feee5f", "#e8498b", "#2cfcbe"] }, { "name": "Retro Video Game #2", "colors": ["#e6502f", "#fce73f", "#9de34c", "#4879f9", "#393178"] }, { "name": "Source Code", "colors": ["#1f439a", "#23c99a", "#fade8c", "#df6fa6", "#5c1f83", "#71dcd7"] }, { "name": "Boldest And Brightest", "colors": ["#f427a9", "#faff0d", "#69d70b", "#50369f", "#55bdea", "#fccac5"] }, { "name": "Happy Child", "colors": ["#04d3e6", "#541ca8", "#ed8ec1", "#ffdf4a", "#fb9964", "#f75b89"] }, { "name": "Holiday Lights", "colors": ["#ff2f2a", "#2fdb6a", "#fee551", "#8b6afb", "#5edeff"] }, { "name": "Items Of Value", "colors": ["#fe8d1b", "#f8c946", "#f1f7f7", "#f86aa5", "#632777"] }]
        },
        {
          name: "Pastel",
          zh: "\u7C89\u5F69",
          palettes: [{ "name": "Pastel Color Tones", "colors": ["#e0bbe4", "#957dad", "#d291bc", "#fec8d8", "#ffdfd3"] }, { "name": "Purple And Pink Pastels", "colors": ["#b69fd5", "#dbc2ee", "#f4daf9", "#ffece9", "#f9d7e2", "#fec5d8"] }, { "name": "Pastel Cream And Pinks", "colors": ["#f9c3d2", "#ffd0d9", "#fbdcdc", "#fbebe8", "#f6e1d7", "#f1d6bb"] }, { "name": "Soft Colors For Girls", "colors": ["#fba9b7", "#fbc8bd", "#f4efdf", "#c5ecd1", "#f6c8f1", "#d2c0ee"] }, { "name": "Barbie Theme", "colors": ["#ff9fd6", "#febde2", "#fed9e9", "#fbfbfb", "#f1daa5", "#c693ec"] }, { "name": "Retro & Soft", "colors": ["#816666", "#7e9c8e", "#d1ad9d", "#f5f4f2", "#ffd6ee", "#bbc3f0"] }, { "name": "Orange To Pink Pastel Gradient", "colors": ["#fac39e", "#fbd0b7", "#fbd6c4", "#fcdbdc", "#fdcfd7", "#fcc7d5"] }, { "name": "Soft Colors Of Fall", "colors": ["#bbe8b1", "#f0f3cd", "#eecaaf", "#eeaaaa", "#ada5b8"] }, { "name": "Pinks And Silver", "colors": ["#f096cf", "#ffacde", "#fbd7ed", "#eef1f0", "#dddddd", "#b4b4b4"] }, { "name": "Pink And Peach Pastels", "colors": ["#f192a1", "#f9a49e", "#ffb9a7", "#ffcab6", "#fedacf", "#c0c88b"] }, { "name": "Purple-Blue-Pink Pastels", "colors": ["#f5b3d7", "#edc2f0", "#e5d6f2", "#edf1ff", "#c7e6fc", "#b0e3f6"] }, { "name": "Pastel Trend", "colors": ["#f0c0ae", "#f0cfdb", "#f8ffce", "#c4f0c2", "#b8b4ee"] }, { "name": "Softie", "colors": ["#d8b4ed", "#f0c8c9", "#ffe5c5", "#fff9e3", "#ccf0f0", "#d2ccf0"] }, { "name": "Blue-Pink Pastel Gradient", "colors": ["#a0bcf6", "#afc0f1", "#bec3eb", "#ccc7e6", "#dbcae0", "#eacedb"] }, { "name": "Soft Clouds", "colors": ["#d4b3f0", "#efc3d7", "#f0e0ba", "#fafcf6", "#c7e5f0", "#b4bdee"] }, { "name": "Pastel Food", "colors": ["#d0c4d6", "#f6d3d3", "#fbe0ca", "#fcf5e1", "#c3dbd5"] }, { "name": "Red-Pink-Purple Pastels", "colors": ["#dbbef0", "#ffb9e5", "#ffc4df", "#ffe8f2", "#f8afb4"] }, { "name": "Happy Peace", "colors": ["#dba9ed", "#ebb9c8", "#eff0ca", "#c6e9ee", "#c2eeb1", "#f0caa4"] }, { "name": "I Trust You", "colors": ["#f0cdbb", "#f0eedf", "#f0c5e4", "#c19ddd", "#9c90dd"] }, { "name": "Gray To Pink Pastel Gradient", "colors": ["#d3d0d1", "#e0e0e0", "#efefef", "#f7e1e1", "#f0cfcf", "#f0c3c9"] }, { "name": "Brilliant Pastels", "colors": ["#bef0b9", "#d8f0ed", "#f4f4f4", "#f0edb9", "#efbddd", "#d2b5eb"] }, { "name": "Seashell Blues", "colors": ["#98b2d4", "#c6e1e4", "#f0ebe2", "#e6d5ab", "#93bdb9", "#d8f0e5"] }, { "name": "Dreamland", "colors": ["#b3e6f3", "#f4d1e5", "#e3f3c9", "#fbf6d2", "#ffd2c1", "#ffbcbc"] }, { "name": "Soft Ice", "colors": ["#d3d7f0", "#c0eeed", "#faf7d9", "#c8e6a3", "#cfb5e4"] }, { "name": "Dreamy Romantic", "colors": ["#8c88d2", "#ebdea4", "#ffffef", "#f3c7d3", "#f0aaea", "#b28bca"] }, { "name": "White Skin", "colors": ["#eddee3", "#f6e9f1", "#fef7ff", "#f8dee4", "#ffd1e4"] }, { "name": "Bold Pastel Colors", "colors": ["#8179dc", "#c392d2", "#e9a8a6", "#f0c998", "#efecaa", "#a0dd85"] }, { "name": "Blue To Purple Pastels", "colors": ["#98cef3", "#b9e0ff", "#d0e6fb", "#e6d6fd", "#e4c5fb", "#d2acfb"] }, { "name": "Light Blue & Green Pastels", "colors": ["#c2e5f2", "#d0eff4", "#e0f7fe", "#c6f4e3", "#bdf2d8", "#adedbf"] }, { "name": "Sea And Seashell", "colors": ["#ed9f9f", "#f9b67f", "#ffd7a1", "#f8e8da", "#7ad8e6", "#485f8c"] }, { "name": "Fleshy Meat", "colors": ["#c54d4e", "#d76969", "#f09683", "#f0ebec", "#f0c2c3", "#ee9fa6"] }, { "name": "Blue To Yellow Pastels", "colors": ["#c4e1ef", "#c8f7e2", "#e8ffd2", "#fdffcf", "#fcfeb3", "#f7efa6"] }, { "name": "Winter Pastels", "colors": ["#ccd8e9", "#9c8aac", "#f8ceca", "#f0e9c4", "#cedaa0", "#94d2c9"] }, { "name": "Day-Time Pastels", "colors": ["#fdd495", "#f8e4b2", "#f6f2ce", "#fffbf4", "#bff1f3", "#a8caff"] }, { "name": "Light Spring", "colors": ["#f6b7c8", "#ffc8a8", "#ffe6a6", "#bee094", "#fffcd1", "#9dedec"] }, { "name": "Blues For Winter", "colors": ["#fdcfe0", "#fff8f1", "#cae8f8", "#92caf0", "#729acf"] }, { "name": "Floral Pastel Colors", "colors": ["#bdbff0", "#f6cec8", "#c7eaee", "#f5f6a7", "#ceee9f", "#f0cd8f"] }, { "name": "Muted Sky", "colors": ["#f0ada8", "#f6cca7", "#f8e6a8", "#f6f4e3", "#d1e9ee", "#c7c7eb"] }, { "name": "Pastel Flower", "colors": ["#96d5bf", "#f5e7bf", "#fcf3e0", "#f8a8c2", "#cda8cf"] }, { "name": "Blue & Red Pastels", "colors": ["#f7b5b5", "#ebe7d3", "#a8d6ed", "#91bfe6"] }, { "name": "Flat Pastels", "colors": ["#d1adff", "#98d69b", "#fae390", "#ffacd8", "#7dd5ff"] }, { "name": "Beach Neutrals", "colors": ["#bad7d9", "#ceebe2", "#fbf3e9", "#f3ebd1", "#e9dac5"] }, { "name": "Modern Pastels Set", "colors": ["#c4dcf0", "#d3eeb9", "#f3f3c2", "#f0c7d0", "#cbbcd9"] }, { "name": "Feminine Girly Colors", "colors": ["#878bcd", "#d292d2", "#f6aec5", "#fdf1a1", "#bfeb88", "#83d1d4"] }, { "name": "Pale Wedding Palette", "colors": ["#efd485", "#e99ca6", "#f8bcbc", "#f3f2f0", "#d5b9e0", "#e9ceed"] }, { "name": "Pastel Candy", "colors": ["#f4bcc7", "#9edef2", "#f2e1b1", "#c6f2af", "#d5caf9"] }, { "name": "Fresh Salad", "colors": ["#c7ee9f", "#fef4e8", "#ffdbdb", "#ddc8ef", "#f9e6bb"] }, { "name": "Pantone Pastels", "colors": ["#bcbae6", "#afe6ac", "#c3e9db", "#f0f0b1", "#eec2c5", "#e0a0e6"] }, { "name": "Serene Blue & Pale Rose", "colors": ["#c3ecf7", "#d2f7f7", "#f9f9ef", "#ffe3ee", "#f5d5f7"] }, { "name": "Contrasting Pastels", "colors": ["#ffdbea", "#ddd8ff", "#d6eefc", "#fdf8e6", "#ffdebd"] }, { "name": "Pastels For Royals", "colors": ["#ad80c5", "#ef8cbb", "#f3b9d2", "#f2e6cc", "#eec873", "#7c79ec"] }, { "name": "Pastel Psychology", "colors": ["#c2bce6", "#e2c1e4", "#f0cece", "#f0ecca", "#caebe9", "#dbf5d5"] }, { "name": "Light Shades", "colors": ["#ffe3a1", "#fbf1d0", "#fbe3cc", "#c1ebb5", "#d4d2f6", "#cce7f4"] }, { "name": "Sugar Rush", "colors": ["#96d9e4", "#d7d1d0", "#e9e7e3", "#fddb95", "#f6b3bd"] }, { "name": "Warm Pastel Colors", "colors": ["#f0c4c4", "#f6d4b0", "#fcf2d7", "#bff0c4", "#f3d1ea", "#e7cceb"] }, { "name": "Soft Roses", "colors": ["#f07c7c", "#fd95a7", "#fbbed1", "#f3ebd3", "#f6d3c1"] }, { "name": "Light Blue Pastel Set", "colors": ["#90c9e6", "#aedde9", "#cee7f0", "#dbe9e9", "#b7c1e9"] }, { "name": "All Pastels", "colors": ["#e2edd7", "#fffbe4", "#e4eff1", "#d7dcf3", "#ffdeda"] }, { "name": "Fading Pastels", "colors": ["#f2dbe0", "#f8ece3", "#fcfcf6", "#e9f0e9", "#dbdbdb"] }, { "name": "Life Of A Child", "colors": ["#7ec27e", "#ffefa1", "#ffbe85", "#de8cd4", "#6964de"] }, { "name": "Helping Hand", "colors": ["#f7dbf0", "#c7b7ed", "#7c87cf", "#7bc4ba"] }, { "name": "Classic Pales", "colors": ["#d8f2e9", "#afcae6", "#9592ad", "#ffbaba", "#ffe6c2"] }, { "name": "Pastel Hope", "colors": ["#a7b6d9", "#b09bc4", "#f4b9b5", "#ffd7b5", "#ffead1"] }, { "name": "Soft Pink & Green", "colors": ["#f4c2c2", "#f4d4cb", "#f7f7e1", "#d1edcc", "#c4e6b8", "#b3d9b2"] }, { "name": "Red To Green Pastel Gradient", "colors": ["#ffc7c7", "#f7d1c8", "#f0dac9", "#e8e4cb", "#e1edcc", "#d9f7cd"] }, { "name": "Ocean Breeze", "colors": ["#c5c5fc", "#a1bbf0", "#a5e8e6", "#b0f5d9", "#d4fcca"] }, { "name": "Three Pastels #2", "colors": ["#ffdeeb", "#d6daf9", "#d6f3fc"] }, { "name": "Red To Blue Pastel Gradient", "colors": ["#f9bcbe", "#f8cbd2", "#f3d3e5", "#e2d1ed", "#cac9ee", "#aebae6"] }, { "name": "Relax With Me", "colors": ["#f1c198", "#f2e1bb", "#fff3ea", "#96cbc9", "#806c95"] }, { "name": "Light Blue And Red Pastel", "colors": ["#aac8fa", "#bad8ff", "#c2e7ff", "#fffffa", "#ffcfcf", "#ffb5b5"] }, { "name": "No Qualms", "colors": ["#66537a", "#f58ea6", "#f9c2c8", "#f8e8e2", "#bad9ca", "#9286b0"] }, { "name": "Pastel Green, Yellow And Red", "colors": ["#e0ffcc", "#caf2c2", "#fff8b8", "#feffd6", "#ffe7d1", "#ffd6c9"] }, { "name": "Summer Calm", "colors": ["#8fc0ae", "#f9e5c6", "#ff909a", "#f1d479"] }, { "name": "Soft Coral Glow", "colors": ["#fd9775", "#fd7c6d", "#fdb381", "#fadaaa", "#fae5c4", "#79ccc9"] }, { "name": "Feminine Website", "colors": ["#52c7ce", "#797cda", "#e892c5", "#e3c3b1", "#eee0c8", "#ffb771"] }, { "name": "Five Pastels", "colors": ["#9ca3d6", "#cfc1e8", "#f2d5ef", "#f7efda", "#b3ddc4"] }, { "name": "Light Purple & Cream Pastels", "colors": ["#b6b7e6", "#dad6ff", "#e9e3ff", "#fffbd4", "#ffefc9"] }, { "name": "Organic Always", "colors": ["#5797f8", "#64e0df", "#fdfbe8", "#e3f4a6", "#b0ee9a", "#64dea2"] }, { "name": "Pet Therapy", "colors": ["#ffa6be", "#fbebcb", "#a9e0e7"] }, { "name": "Soft Calm Pastels", "colors": ["#cfaec2", "#f4c7c9", "#fbeee2", "#e4d8eb", "#cccae8"] }, { "name": "Kindergarten #1", "colors": ["#fe9fbf", "#aa8eee", "#fbf0f6", "#ffcc9f", "#feafa1", "#2d79d6"] }, { "name": "Telegraph To Your Soul", "colors": ["#aa5684", "#f78e9e", "#f0e2cb", "#f7c2ad", "#65a8d8", "#74c8cf"] }, { "name": "Soul Searching", "colors": ["#f7da95", "#f7edcf", "#f6b8b6", "#ec9ca3"] }, { "name": "Light Yellow & Red Pastels", "colors": ["#ffebb5", "#fff7c4", "#fffde3", "#ffd0cf", "#ffbebf", "#fcabab"] }, { "name": "Discovering Love", "colors": ["#ffa8b9", "#f05d76", "#a4d602", "#fceaa1"] }, { "name": "Love For Snow", "colors": ["#d2e2fa", "#ebfaff", "#d4f5ff", "#bee1fa"] }, { "name": "Pale Gray And Rose", "colors": ["#bebebe", "#d3d3d3", "#ffe6e4", "#fcd4d1", "#f7c5c6"] }, { "name": "Wonderland", "colors": ["#f5939e", "#fbc56f", "#ffecce", "#4acef6", "#4e90cc", "#7dce87"] }, { "name": "Colorful Mess", "colors": ["#ffd363", "#ffa435", "#12a856", "#5f70bd", "#61aef7", "#ffb5d4"] }, { "name": "Dance School", "colors": ["#8278f5", "#fe93cb", "#fcdcd1", "#ffcbc2", "#efbf59", "#42a998"] }, { "name": "Soft Cool", "colors": ["#f1d1fc", "#fcdbf8", "#e8faff", "#c9f1ff", "#c5d9fc"] }, { "name": "Peacefull", "colors": ["#59cebe", "#be664f", "#feae71", "#fddfb9", "#feb8b4"] }, { "name": "Pastel Blues & Peach", "colors": ["#d5f0ef", "#b6d9e6", "#b3c9e6", "#ffeec7", "#ffe6ba", "#ffd8ba"] }, { "name": "Pastel Green Baby Shower", "colors": ["#bae6a2", "#dbf5ae", "#fff9d9", "#ace8d0", "#8fd3ff", "#fdd3e3"] }, { "name": "Super Pastels", "colors": ["#f8d9ab", "#fda8c0", "#fbcfc6", "#f8e6ce", "#faf7f5", "#cbefe3"] }, { "name": "Soft Purple-Pink Gradient", "colors": ["#b19cd9", "#d6b8e6", "#e9cced", "#fce6f4", "#fcc7d9", "#ffa6c9"] }, { "name": "Too Cure", "colors": ["#38a6e1", "#98d6ec", "#fffcf0", "#f6e1e7", "#cdcee7"] }]
        },
        {
          name: "Blue",
          zh: "\u84DD\u8272",
          palettes: [{ "name": "Clean Sky", "colors": ["#4098db", "#ecf3fc", "#c1ebfb", "#a9e0f8", "#5fd2fa", "#4cb0ed"] }, { "name": "Japan Denim", "colors": ["#193153", "#cedcef", "#95bde2", "#5886c8", "#1e498a"] }, { "name": "Vibrant Ocean", "colors": ["#0106ac", "#f2f8f4", "#b0fdc3", "#70e5e6", "#33d3df", "#0f67fe"] }, { "name": "Dark Blue Skies", "colors": ["#004880", "#cdcfcf", "#3390c0", "#2b71a1", "#005a92"] }, { "name": "Ocean Energy", "colors": ["#76eeeb", "#09c4cf", "#008095", "#032b76", "#0163df", "#b7d1ff"] }, { "name": "Sea Colors", "colors": ["#085d97", "#67d19f", "#f8f5f0", "#00eaeb", "#1fb6d6", "#107bac"] }, { "name": "Bombay Sapphire", "colors": ["#0f52bb", "#27c6e6", "#d2f6f7", "#b0eef4", "#439ae6"] }, { "name": "Cyan Shades", "colors": ["#4a86b4", "#265999", "#1781c2", "#0cbceb", "#d6fffa"] }, { "name": "Spring Blues", "colors": ["#3155a0", "#2984c3", "#5abad5", "#abede6", "#32bfae", "#118aad"] }, { "name": "Feeling The Blues", "colors": ["#565194", "#64a2c2", "#84bacf", "#899ed6", "#607cbf", "#4765a8"] }, { "name": "Dark Blue Monotone", "colors": ["#001657", "#002688", "#0135a7", "#0f40c5", "#3e66f0"] }, { "name": "Dark Ocean Waters", "colors": ["#9fe3ee", "#1e5880", "#103e62", "#002848", "#051124"] }, { "name": "Clear Skies", "colors": ["#1483c3", "#429ed2", "#7cd5eb", "#eff0ec", "#9ab9dc"] }, { "name": "Pale Blues", "colors": ["#aad6e9", "#d1e2ee", "#e1eaf3", "#c6d2d4", "#b2c1eb", "#a3aed2"] }, { "name": "Calming Dark Blues", "colors": ["#473e81", "#6578b9", "#a9bfdc", "#3d7ab1", "#2b6197", "#314488"] }, { "name": "Horizon Of Blue", "colors": ["#0e7fb0", "#88c5f9", "#fff8f1", "#eedad3", "#b8d7e4"] }, { "name": "Dark Blue Pastel Gradient", "colors": ["#9ca6d9", "#8793cc", "#7c8ac5", "#7280bf", "#6777b8"] }, { "name": "Purple And Blue Gradient", "colors": ["#8b72be", "#7863b6", "#6554ae", "#5245a6", "#3f369e", "#2c2796"] }, { "name": "Lord Krishna Blue", "colors": ["#9fcfff", "#6ba3fa", "#3667f0", "#284ce0"] }, { "name": "Azure Gradient", "colors": ["#007ffe", "#3099fe", "#60b2fe", "#90ccfe", "#c0e5fe", "#f0fffe"] }, { "name": "Cool Ocean Breeze", "colors": ["#072c63", "#047bbe", "#13c2eb", "#6fe8e2", "#b1f0d9", "#73ddbb"] }, { "name": "Blue To White Gradient", "colors": ["#003a6b", "#2c5d87", "#5880a2", "#83a3be", "#afc6d9", "#dbe9f5"] }, { "name": "Clear Blue Sky", "colors": ["#75b0fe", "#87c1ff", "#8fd5ff", "#a3e3ff"] }, { "name": "Searching For The Sea", "colors": ["#003366", "#005999", "#1b8bb8", "#e4e6e3", "#8bd9de", "#5eced7"] }]
        },
        {
          name: "Red",
          zh: "\u7EA2\u8272",
          palettes: [{ "name": "My Sweetheart", "colors": ["#ee3636", "#e7c589", "#fdfaef", "#f5bbda", "#f485aa", "#e7546d"] }, { "name": "Funky Red", "colors": ["#fc8408", "#ee340d", "#ca2406", "#46afe0", "#97e352"] }, { "name": "New Peach And Red", "colors": ["#ffebb5", "#ffbe9e", "#e58f77", "#990906", "#b32d2d"] }, { "name": "Naughty Reds", "colors": ["#f62929", "#e41b11", "#bd0303", "#d60a32", "#f2043a"] }, { "name": "Dark Reds Sample", "colors": ["#521212", "#741519", "#8a1723", "#ae2328"] }, { "name": "Red Monotone", "colors": ["#801300", "#ae1e00", "#d92800", "#eb3131", "#e66565"] }, { "name": "Flesh", "colors": ["#e6cadb", "#f3e0e3", "#f6c7c2", "#f88686", "#ba415d"] }, { "name": "Blood Is Thicker", "colors": ["#5e0101", "#910024", "#d1001c", "#ff1700", "#b21515"] }, { "name": "New Red And Gold", "colors": ["#900202", "#ebce54", "#e4a738", "#e91717", "#bb0000"] }, { "name": "Red To Pink Gradient", "colors": ["#b32134", "#c13450", "#ce476b", "#dc5987", "#e96ca2", "#f77fbe"] }, { "name": "Flame Scale", "colors": ["#98390a", "#ff2300", "#ff5e00", "#ff7f00", "#ffac00", "#ffd300"] }, { "name": "Red Of Lovers", "colors": ["#ff496c", "#9d0f16", "#850101", "#ce2c41", "#e73b57"] }, { "name": "Sunset Love", "colors": ["#fdca53", "#f56725", "#c43e47", "#8f3163", "#68306e", "#502c5e"] }, { "name": "Dushara Vibes", "colors": ["#980108", "#fd7600", "#fae60b"] }, { "name": "Diwali Puja", "colors": ["#ff6601", "#ffaa00", "#ffdb2d", "#cb000a"] }, { "name": "Shy Valentine", "colors": ["#b574aa", "#f0e5d5", "#e07498", "#c45e94"] }, { "name": "Ruby Red Gradient", "colors": ["#a31116", "#8f171b", "#831419", "#771318"] }, { "name": "Brahmacharini", "colors": ["#c2230d", "#f65751", "#f8f8f8", "#facf41", "#d4af37"] }, { "name": "Red To White Gradient", "colors": ["#fffaf0", "#f8d1cd", "#f0a8ab", "#e97e88", "#e15566", "#da2c43"] }, { "name": "Skandmata", "colors": ["#c20404", "#ff9e26", "#f1e031", "#aa1f52", "#dd3560"] }, { "name": "Red And Dark Grey", "colors": ["#de0000", "#b50000", "#3c3d3c", "#525252", "#8b8783"] }, { "name": "Rich Valentine", "colors": ["#2b1742", "#661044", "#ab1752", "#e251a1"] }, { "name": "Festival Of Lights", "colors": ["#f87e39", "#fab445", "#f9db00", "#f0e990", "#ef4f31", "#cf0022"] }]
        },
        {
          name: "Green",
          zh: "\u7EFF\u8272",
          palettes: [{ "name": "Soft Blue And Green", "colors": ["#86dfe9", "#a4eff4", "#fdfff0", "#d6f2c7", "#bdedad", "#aae0a6"] }, { "name": "Song Of Greens", "colors": ["#309f46", "#bccd2c", "#88ae24", "#699613", "#3c7908", "#08620f"] }, { "name": "Sea Of Turquoise", "colors": ["#0a8582", "#00b6a5", "#0ec5ae", "#0edcbd", "#4b9ad1"] }, { "name": "Taurus Stone", "colors": ["#3f9359", "#e4ad2b", "#e3df54", "#96dd28", "#5cce32", "#1e6018"] }, { "name": "Mint Tea", "colors": ["#0d4405", "#35620d", "#5c8a03", "#e8efa3", "#fffcb8"] }, { "name": "Muted Green", "colors": ["#4b663b", "#5f8356", "#769a62", "#90b270"] }, { "name": "Distinct Greens", "colors": ["#d8feaf", "#7efc28", "#29ce1f", "#198f24", "#055f2e", "#044321"] }, { "name": "Gas Mask", "colors": ["#38363e", "#635b5c", "#9fed4a", "#fff759", "#f6f3ee", "#329628"] }, { "name": "Pale Greens", "colors": ["#9edf96", "#e7f8e6", "#d4f6c9", "#c0f0b1", "#a6eb9e"] }, { "name": "Orange And Green Pastels", "colors": ["#ffc784", "#ffdc97", "#ffe5bc", "#cceea6", "#a8eb9d", "#99e194"] }, { "name": "Green-Turquoise Pastels", "colors": ["#bdffaa", "#d0ffd1", "#eafff2", "#c9ffef", "#a0fff0"] }, { "name": "Trees In The Amazon", "colors": ["#135a1f", "#2e7129", "#4b923a", "#93c05a", "#4f6719", "#15420f"] }, { "name": "Green To White Gradient", "colors": ["#89cb09", "#a6e83a", "#d6ff5a", "#e0ff9f", "#fbffea"] }, { "name": "Forest Green & Orange", "colors": ["#ed904c", "#3d6160", "#5d966d", "#bcd980", "#faffa1"] }, { "name": "Blue & Turquoise Pastels", "colors": ["#a0ded8", "#71c1d1", "#5c93b8", "#64c4be", "#8dd9c7"] }, { "name": "Dark Blue-green Monochromatic", "colors": ["#0d98ba", "#0ca0b1", "#0ba9a8", "#0ab19f", "#09ba96", "#08c28d"] }, { "name": "Sea Grass", "colors": ["#8bc7c1", "#61acb8", "#42627d", "#4d947a", "#8cbb74"] }, { "name": "Ocean Waters", "colors": ["#0ba5a4", "#44b9bd", "#99d9df", "#68b7d0", "#3d92c2", "#2e5d96"] }, { "name": "Green Grass", "colors": ["#1d4600", "#4f9900", "#82c23a", "#d7e356", "#a5c940"] }, { "name": "Dark Grass", "colors": ["#016403", "#222b29", "#084724", "#6cad18"] }, { "name": "Green Ocean", "colors": ["#a7ddbc", "#8fc5aa", "#78ae99", "#609687", "#497f76", "#316764"] }, { "name": "Sailing Free", "colors": ["#f7f1d2", "#cae6a5", "#84c2b4", "#5388a3", "#655e8a"] }, { "name": "Flowing Upwards", "colors": ["#dbf7cb", "#a3e3c6", "#64b5b0", "#3f4a59"] }, { "name": "Green Envelop", "colors": ["#11694e", "#48bf91", "#8fd9a8", "#15997a", "#01796f"] }, { "name": "Money Is Green", "colors": ["#598c58", "#dde8b3", "#bfcc98", "#63734a"] }]
        },
        {
          name: "White",
          zh: "\u767D\u8272",
          palettes: [{ "name": "Grey white", "colors": ["#cfcfce", "#d4d4d4", "#e8e8e8", "#ebebeb", "#f0f0f0", "#ffffff"] }, { "name": "Grey white reverse", "colors": ["#ffffff", "#f0f0f0", "#ebebeb", "#e8e8e8", "#d4d4d4", "#cfcfce"] }, { "name": "Grey white dual", "colors": ["#efefef", "#e8e8e8", "#ffffff", "#f0f0f0", "#efefef", "#e8e8e8"] }]
        },
        {
          name: "Black",
          zh: "\u9ED1\u8272",
          palettes: [{ "name": "Cold & Dark", "colors": ["#1c1450", "#332d71", "#7d709a", "#1e5286", "#143671", "#031d34"] }, { "name": "Shades Of Dark Blue", "colors": ["#00023e", "#3157b3", "#204299", "#132385", "#0c0d62"] }, { "name": "Black-Purple Gradient", "colors": ["#000000", "#1b1b1b", "#2a1e36", "#3a2152", "#49236d", "#582688"] }, { "name": "Shades Of Indigo", "colors": ["#142b9c", "#152085", "#07124a", "#182b6a", "#2b3e9e"] }]
        },
        {
          name: "Cream",
          zh: "\u5976\u6CB9",
          palettes: [{ "name": "Fair Skin", "colors": ["#f6c9b9", "#fdd2bf", "#ffd9ca", "#ffe5db", "#ffebe5", "#ffddde"] }, { "name": "Light-Dark Sand Gradient", "colors": ["#f0d0b8", "#f3d7c1", "#f7deca", "#fae5d3", "#fdecdc"] }, { "name": "Cream 01", "colors": ["#fff2d7", "#ffe0b5", "#f8c794", "#d8ae7e"] }, { "name": "Cream 02", "colors": ["#ffcca6", "#fffdd0", "#ffe8b8", "#ffcc99"] }, { "name": "Cream 03", "colors": ["#edd2a4", "#efd7ad", "#f1dbb6", "#f2e0bf", "#f4e4c8"] }, { "name": "Light cream", "colors": ["#f6e9d2", "#f8eddb", "#faf2e4", "#fbf6ed", "#fdfbf6"] }]
        },
        {
          name: "Black and White",
          zh: "\u9ED1\u767D",
          palettes: [{ "name": "It\u2019s In Black & White", "colors": ["#1e1e1e", "#3f3f3f", "#7f7f7f", "#dadada", "#eaebe8"] }, { "name": "Panda (Jujutsu Kaisen)", "colors": ["#212832", "#3f4659", "#8592a7", "#eeefea"] }, { "name": "White To Black", "colors": ["#fdfdfd", "#dddddd", "#bbbbbb", "#555555", "#343434", "#010101"] }]
        }
      ];
    }
  });

  // src/renderer/normalize.js
  function growToOutput(bg, width, height) {
    if (!bg || !bg.gl || !width || !height) return bg;
    const currentWidth = bg.canvasW || bg.gl.canvas.width;
    if (!currentWidth || currentWidth === width) {
      return bg;
    }
    const factor = width / currentWidth;
    bg.canvasW = width;
    bg.canvasH = height;
    bg.renderer.setSize(width, height);
    if (bg.camera && typeof bg.camera.orthographic === "function") {
      bg.camera.orthographic({
        near: 0.1,
        far: 10001,
        left: -width / 2,
        right: width / 2,
        bottom: -height / 2,
        top: height / 2,
        zoom: 1
      });
    }
    for (const child of bg.scene.children) {
      if (child.scale && typeof child.scale.set === "function") {
        child.scale.set(factor, factor, 1);
      }
    }
    const seen = /* @__PURE__ */ new Set();
    const scaleResolution = (program) => {
      if (!program || seen.has(program)) return;
      seen.add(program);
      const uniforms = program.uniforms;
      if (!uniforms) return;
      const resolution = uniforms.u_resolution;
      if (resolution && resolution.value) {
        resolution.value.x *= factor;
        resolution.value.y *= factor;
      }
    };
    scaleResolution(bg.planeShader);
    scaleResolution(bg._planeShader);
    for (const key of Object.keys(bg)) {
      if (key === "planeShader" || key === "_planeShader") continue;
      if (!/shader/i.test(key)) continue;
      const value = bg[key];
      if (value && typeof value === "object" && value.uniforms) scaleResolution(value);
    }
    return bg;
  }
  function pinPreview(bg, width, height) {
    if (!bg || !bg.gl || !width || !height) return bg;
    pinnedPreview = { bg, width, height };
    if (bg.canvasW !== width || bg.canvasH !== height) {
      growToOutput(bg, width, height);
    }
    bg.resize = function pinnedResize() {
    };
    if (!pinningInstalled) {
      pinningInstalled = true;
      window.addEventListener("resize", () => {
        if (!pinnedPreview) return;
        const { bg: b, width: w, height: h } = pinnedPreview;
        if (!b || !b.gl) return;
        if (b.canvasW !== w || b.canvasH !== h) {
          const factor = w / (b.canvasW || w);
          b.canvasW = w;
          b.canvasH = h;
          try {
            b.renderer.setSize(w, h);
          } catch (_) {
          }
          if (b.camera && typeof b.camera.orthographic === "function") {
            try {
              b.camera.orthographic({
                near: 0.1,
                far: 10001,
                left: -w / 2,
                right: w / 2,
                bottom: -h / 2,
                top: h / 2,
                zoom: 1
              });
            } catch (_) {
            }
          }
        }
      });
    }
    return bg;
  }
  function clearPreviewPin() {
    pinnedPreview = null;
  }
  function capturePreviewSize(canvas) {
    if (canvas && canvas.width > 0 && canvas.height > 0) {
      previewSize = { width: canvas.width, height: canvas.height };
    }
    return previewSize;
  }
  function getPreviewSize() {
    return previewSize;
  }
  var pinnedPreview, pinningInstalled, previewSize;
  var init_normalize = __esm({
    "src/renderer/normalize.js"() {
      pinnedPreview = null;
      pinningInstalled = false;
      previewSize = null;
    }
  });

  // src/renderer/surface/engine.js
  function hexToLinear(hex) {
    const h = String(hex).replace("#", "");
    const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
    return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
  }
  var MESH_VERT, MESH_FRAG, RING_FRAG, RING_VERT, QUAD_VERT, DOWN_FRAG, UP_FRAG, COMP_FRAG, SurfaceRenderer;
  var init_engine = __esm({
    "src/renderer/surface/engine.js"() {
      MESH_VERT = `#version 300 es
precision highp float;

uniform int   uNX;
uniform int   uNZ;
uniform float uPhase;
uniform float uAmp;
uniform float uFreq;
uniform float uWarp;
uniform float uWidth;
uniform float uNear;
uniform float uFar;
uniform float uFocal;
uniform float uPitch;
uniform float uDist;
uniform float uRoll;
uniform float uYaw;
uniform float uLayer;
uniform float uLayers;
uniform float uBright;
uniform float uSoft;
uniform float uSheen;
uniform float uMilk;
uniform float uAspectF;
uniform float uBandY;
uniform float uBandH;
uniform float uBandW;
uniform float uBandTilt;
uniform vec3  uC0;
uniform vec3  uC1;
uniform vec3  uC2;
uniform vec3  uC3;

out vec3  vColor;
out float vAlpha;

/* ---- height field ----
   One dominant fold travelling across the sheet, a second harmonic and a
   slow transverse lean so the crest is never a plain sine. All phase terms
   are integer harmonics, which is what makes the loop exact. */
float heightAt(vec2 p, float ph) {
  float k = uFreq;
  float h = sin(p.x * k + ph) * 1.00;
  h += sin(p.x * k * 0.50 - p.y * uWarp + ph * 2.0) * 0.42;
  h += sin(p.y * k * 0.34 + p.x * k * 0.21 + ph) * 0.24;
  h *= 0.88 + 0.12 * sin(ph + 1.7);
  return h * uAmp;
}

void main() {
  int ix = gl_VertexID % uNX;
  int iz = gl_VertexID / uNX;
  float fu = float(ix) / float(uNX - 1);
  float fv = float(iz) / float(uNZ - 1);

  float off = uLayer - (uLayers - 1.0) * 0.5;
  /* each veil gets its own lateral and depth offset so the stack fans out
     into distinct sheets instead of thickening in place */
  float x = (fu - 0.5) * uWidth * (1.0 + off * 0.045) + off * 0.075;
  float z = mix(uNear, uFar, fv) + off * 0.10;

  vec2 p = vec2(x, z);
  /* Layers must not be separated by a constant vertical offset: where two
     veils meet that produces a hard intersection line. A lateral shear plus
     a phase drift keeps every individual surface smooth. */
  float h = heightAt(p + vec2(off * 0.10, off * 0.06), uPhase + off * 0.42);

  /* analytic normal via central differences -> C1-continuous shading */
  float e = 0.010;
  float hx1 = heightAt(p + vec2(e, 0.0), uPhase);
  float hx0 = heightAt(p - vec2(e, 0.0), uPhase);
  float hz1 = heightAt(p + vec2(0.0, e), uPhase);
  float hz0 = heightAt(p - vec2(0.0, e), uPhase);
  vec3 N = normalize(vec3(-(hx1 - hx0) / (2.0 * e), 1.0, -(hz1 - hz0) / (2.0 * e)));

  vec3 P = vec3(x, h, z);

  /* yaw turns "looking down a corridor" into "looking across a ribbon" */
  float cyw = cos(uYaw), syw = sin(uYaw);
  vec3 Q = vec3(P.x * cyw + P.z * syw, P.y, -P.x * syw + P.z * cyw);

  float cp = cos(uPitch), sp = sin(uPitch);
  float yv = Q.y * cp - Q.z * sp;
  float zv = Q.y * sp + Q.z * cp + uDist;

  float cr = cos(uRoll), sr = sin(uRoll);
  vec2 rp = vec2(Q.x * cr - yv * sr, Q.x * sr + yv * cr);

  float inv = 1.0 / max(zv, 0.35);
  vec2 ndcOut = vec2(rp.x * uFocal * inv / uAspectF, rp.y * uFocal * inv);
  gl_Position = vec4(ndcOut, 0.0, 1.0);

  /* ---- shading, in view space ---- */
  vec3 Ny = vec3(N.x, N.y * cp - N.z * sp, N.y * sp + N.z * cp);
  vec3 Nv = normalize(vec3(Ny.x * cr - Ny.y * sr, Ny.x * sr + Ny.y * cr, Ny.z));

  vec3 V = vec3(0.0, 0.0, 1.0);
  vec3 L1 = normalize(vec3(-0.48, 0.62, 0.62));
  vec3 L2 = normalize(vec3(0.58, 0.28, 0.42));

  float ndl1 = dot(Nv, L1);
  float ndl2 = dot(Nv, L2);

  /* soft, wide terminator: the signature of fabric rather than plastic */
  float wrap = clamp((ndl1 + uSoft) / (1.0 + uSoft), 0.0, 1.0);
  float fill = clamp((ndl2 + 0.55) / 1.55, 0.0, 1.0);

  vec3 H = normalize(L1 + V);
  float specDot = clamp(dot(Nv, H), 0.0, 1.0);
  float spec = pow(specDot, uSheen);

  /* back-scatter: light bleeding through the sheet. this is what makes silk
     read as translucent instead of painted. */
  float through = clamp(dot(-Nv, L1) * 0.5 + 0.5, 0.0, 1.0);
  through = pow(through, 2.4);

  float fres = pow(1.0 - clamp(dot(Nv, V), 0.0, 1.0), 3.0);

  /* valley occlusion derived from the height field itself (no texture) */
  float hn = clamp(h / max(uAmp, 0.001) * 0.5 + 0.5, 0.0, 1.0);
  float ao = mix(0.42, 1.0, smoothstep(0.0, 0.92, hn));

  float lum = (0.020
             + wrap * 0.58 * ao
             + fill * 0.12
             + through * 0.30 * (1.0 - uMilk * 0.45)
             + spec * (0.42 + 0.45 * uMilk + 0.55 * fres)
             + fres * 0.10) * uBright;

  /* ---- content envelope ----
     The subject does not fill the frame: it exists only in a band across the
     middle and dissolves into true black well before the borders. A gaussian
     was not enough here because its tail never reaches zero, which left a
     faint glowing rim at the edges; a smoothstep window has bounded support. */
  vec2 ndc = gl_Position.xy;
  float ct = cos(uBandTilt), st = sin(uBandTilt);
  vec2 bd = vec2(ndc.x * ct - ndc.y * st, ndc.x * st + ndc.y * ct);

  float dv = clamp(abs(bd.y - uBandY) / uBandH, 0.0, 1.0);
  float envV = 1.0 - dv * dv * (3.0 - 2.0 * dv);

  float dh = clamp(abs(bd.x) / uBandW, 0.0, 1.0);
  float envH = 1.0 - dh * dh * (3.0 - 2.0 * dh);

  /* the sheet's parametric ends must die out too, otherwise after yaw its
     far end wraps back into frame as a hard-edged slab */
  float lx = abs(x) / max(uWidth * 0.5, 0.001);
  envH *= 1.0 - smoothstep(0.38, 0.90, lx);

  float env = envV * envH;

  float farFade = 1.0 - smoothstep(0.45, 0.98, fv);
  float nearFade = smoothstep(0.0, 0.52, fv);
  env *= farFade * nearFade;

  lum *= env;

  vec3 col = uC0;
  col = mix(col, uC1, smoothstep(0.00, 0.42, lum));
  col = mix(col, uC2, smoothstep(0.26, 0.95, lum));
  col = mix(col, uC3, smoothstep(0.92, 2.30, lum) * 0.86);

  /* Hard ceiling on emission. This target is RGBA16F: one texel above 65504
     turns into Inf and smears across the bloom chain as a white slab. */
  vColor = min(col * lum, vec3(60.0));

  /* alpha: each layer is a thin veil; richness comes from stacking many. */
  vAlpha = clamp((0.16 + 0.52 * wrap + 0.40 * spec) * env * 0.55, 0.0, 1.0);
}
`;
      MESH_FRAG = `#version 300 es
precision highp float;
in vec3 vColor;
in float vAlpha;
out vec4 fragColor;
void main() {
  fragColor = vec4(vColor, vAlpha);
}
`;
      RING_FRAG = `#version 300 es
precision highp float;

in vec2 vUv;

uniform vec2  uRes;
uniform float uPhase;
uniform float uRadius;    // ring radius in normalised height units
uniform float uThickness; // core half-width
uniform float uGlow;      // halo width multiplier, outward
uniform float uInnerGlow; // inward halo as a fraction of the outward one
uniform float uBright;    // overall intensity
uniform float uSpin;      // hue rotation speed, radians
uniform float uPulse;     // brightness breathing depth
uniform float uTilt;      // vertical squash, makes it a slight ellipse
uniform float uWobble;    // overall strength of the organic radius deformation
uniform float uWobbleH1;  // first harmonic amplitude
uniform float uWobbleH2;  // second harmonic amplitude
uniform float uWobbleA1;  // first harmonic phase, degrees
uniform float uWobbleA2;  // second harmonic phase, degrees
uniform float uWobbleSpin; // how fast the lobes orbit per loop
uniform float uBgLevel;   // ambient background lift inside the frame
uniform vec3  uBg;
uniform vec3  uC0;        // tint A (cool)
uniform vec3  uC1;        // tint B (hot white)
uniform vec3  uC2;        // tint C (warm)

out vec4 fragColor;

void main() {
  /* square aspect so the ring never becomes an ellipse by accident */
  float aspect = uRes.x / uRes.y;
  vec2 p = (vUv - 0.5) * vec2(aspect, 1.0);

  /* optional vertical squash: the reference ring reads a touch wider than tall */
  p.y /= uTilt;

  float r = length(p);
  float a = atan(p.y, p.x);

  /* ---- organic radius ----
     The reference ring is NOT a circle: measured from the still, its radius
     swings \xB120% with a strong first harmonic plus a smaller second one. That
     deformation is what gives it the "breathing" quality; a perfect circle
     reads as a geometric diagram instead.

     r(theta) = R * (1 + h1*cos(theta - ph1) + h2*cos(2*theta - ph2))
     Fitted to the reference: h1 = 0.179 @ 3deg, h2 = 0.045 @ 30deg. */
  /* the lobes slowly orbit, which is the visible "\u5F8B\u52A8". one full turn per
     loop keeps the cycle exact. */
  /* fitted from the reference still: first harmonic 0.179 @ 3deg, second
     0.045 @ 30deg */
  const float H1 = 0.179;
  const float H2 = 0.045;
  float ph1 = radians(uWobbleA1) + uPhase * uWobbleSpin;
  float ph2 = radians(uWobbleA2) + uPhase * uWobbleSpin * 2.0;
  float k = 1.0
          + uWobble * (H1 * cos(a - ph1) + H2 * cos(2.0 * a - ph2));
  /* radius of the rim *in this direction*, not a rescaling of r */
  float rRim = uRadius * max(k, 1e-3);

  /* ---- angle tint ----
     The reference travels cyan -> white -> violet around the ring. Two
     cosines offset by a third of a turn give a smooth cyclic blend with no
     seam where the angle wraps. */
  /* ---- measured colour structure ----
     Sampling the reference around the ring gives three zones, not a simple
     two-colour ramp:
        ~160-240deg  strong cyan      (saturation ~0.30)
        ~40-100deg   broad near-white (saturation ~0.10)
        ~320-350deg  strong violet    (saturation ~0.45)
     Two tinted lobes with a wide desaturated stretch between them. */
  float t = a + uPhase * uSpin;
  /* a cool lobe and a warm lobe, 180deg apart, plus the white filler */
  /* Lobe shapes use a clamped base: a fractional pow() on a value that can
     dip slightly below zero returns NaN, which then blooms into a bright
     streak. smoothstep gives the same soft lobe without that risk. */
  float coolRaw = 0.5 + 0.5 * cos(t - 3.316);       // peaks at 190deg
  float warmRaw = 0.5 + 0.5 * cos(t + 0.262);       // peaks at 345deg
  float coolLobe = smoothstep(0.02, 0.90, clamp(coolRaw, 0.0, 1.0));
  float warmLobe = smoothstep(0.00, 0.92, clamp(warmRaw, 0.0, 1.0));

  vec3 tint = uC1;                                   // start from white
  tint = mix(tint, uC0, coolLobe);                   // cool stop
  tint = mix(tint, uC2, warmLobe);                   // warm stop

  /* Keep the tint at its natural intensity. Normalising to unit luminance
     destroyed the colour: the ring rendered grey (mean saturation 0.15 against
     the reference's 0.62). Brightness balance instead comes from the profile,
     and the palette stops are chosen so the tinted arcs and the white filler
     land at similar luminance. */

  /* ---- ring profile ----
     A narrow Gaussian for the core plus a much wider one for the halo. The
     core is what reads as "lit"; the halo is the bloom-feeding glow. */
  /* ---- asymmetric radial profile ----
     Measured from the reference: the lit core is only ~6-10 px wide, but the
     glow bleeds much further OUTWARD than inward (outer tail ~40 px, inner
     tail ~25 px). A symmetric gaussian cannot produce that; the inside would
     look as hazy as the outside, which reads as a flat donut instead of a
     lit rim. Split the distance into inside/outside and give each its own
     width. */
  float dSigned = r - rRim;
  float d = abs(dSigned);

  /* ---- three-part radial structure ----
     The reference reads as a hair-thin filament with light bleeding off it in
     two stages: a tight glow close in, then a wide soft haze. Collapsing that
     into a single gaussian makes a thick painted band instead of a lit wire. */
  float coreW = max(uThickness, 1e-4);
  float core = exp(-pow(d / coreW, 2.0));

  /* solved from the reference profile: near glow \u2248 2.0x core half-width,
     far haze \u2248 3.2x. uGlow scales both, uInnerGlow only tightens the inside. */
  float nearW = coreW * uGlow;
  float nearIn = nearW * uInnerGlow;
  float sideMix = smoothstep(-coreW, coreW, dSigned);
  float nearW2 = mix(nearIn, nearW, sideMix);
  float near = exp(-pow(d / nearW2, 2.0));

  float farW = coreW * uGlow * 4.6;
  /* the wide haze is heavily suppressed on the inside: the reference keeps a
     clean dark hole in the middle of the ring */
  float insideCut = smoothstep(-farW * 0.9, farW * 0.15, dSigned);
  float far = exp(-pow(d / farW, 2.0)) * mix(0.10, 1.0, insideCut);

  float halo = near * 0.52 + far * 0.72;

  /* inner face of the ring is slightly dimmer than the outer, so the annulus
     reads as a lit tube instead of a flat stripe */
  float inward = smoothstep(-uThickness * 2.0, uThickness, dSigned);
  float shell = mix(0.55, 1.0, inward);

  float pulse = 1.0 - uPulse + uPulse * (0.5 + 0.5 * cos(uPhase * 2.0));

  float lum = (core * shell * 1.0 + halo * 0.16) * uBright * pulse;

  /* ---- background ----
     Not pure black: a very low, slightly violet lift, darkest at the corners
     (matching the reference's vignetted field). */
  /* deep indigo field, essentially uniform: sampled from the reference at
     (12,7,36) in the corners and (16,7,50) inside the ring's hole */
  vec3 bg = uBg * uBgLevel;
  bg += vec3(0.030, 0.014, 0.055) * uBgLevel;

  vec3 col = bg + tint * lum;

  /* hard ceiling: this target is RGBA16F and a single texel above 65504
     becomes Inf and smears across the bloom chain */
  fragColor = vec4(min(col, vec3(60.0)), 1.0);
}
`;
      RING_VERT = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID == 1) ? 3.0 : -1.0, (gl_VertexID == 2) ? 3.0 : -1.0);
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
`;
      QUAD_VERT = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID == 1) ? 3.0 : -1.0, (gl_VertexID == 2) ? 3.0 : -1.0);
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
`;
      DOWN_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uTexel;
uniform float uThreshold;
out vec4 fragColor;
void main() {
  vec3 a = texture(uTex, vUv + uTexel * vec2(-2.0, -2.0)).rgb;
  vec3 b = texture(uTex, vUv + uTexel * vec2( 0.0, -2.0)).rgb;
  vec3 c = texture(uTex, vUv + uTexel * vec2( 2.0, -2.0)).rgb;
  vec3 d = texture(uTex, vUv + uTexel * vec2(-1.0, -1.0)).rgb;
  vec3 e = texture(uTex, vUv + uTexel * vec2( 1.0, -1.0)).rgb;
  vec3 f = texture(uTex, vUv + uTexel * vec2(-2.0,  0.0)).rgb;
  vec3 g = texture(uTex, vUv).rgb;
  vec3 h = texture(uTex, vUv + uTexel * vec2( 2.0,  0.0)).rgb;
  vec3 i = texture(uTex, vUv + uTexel * vec2(-1.0,  1.0)).rgb;
  vec3 j = texture(uTex, vUv + uTexel * vec2( 1.0,  1.0)).rgb;
  vec3 k = texture(uTex, vUv + uTexel * vec2(-2.0,  2.0)).rgb;
  vec3 l = texture(uTex, vUv + uTexel * vec2( 0.0,  2.0)).rgb;
  vec3 m = texture(uTex, vUv + uTexel * vec2( 2.0,  2.0)).rgb;

  vec3 col = (d + e + i + j) * 0.125
           + (a + c + k + m) * 0.03125
           + (b + f + h + l) * 0.0625
           + g * 0.125;

  if (uThreshold > 0.0) {
    float lum = dot(col, vec3(0.2126, 0.7152, 0.0722));
    float knee = uThreshold * 0.7;
    float soft = clamp(lum - uThreshold + knee, 0.0, 2.0 * knee);
    soft = soft * soft / (4.0 * knee + 1e-4);
    col *= max(soft, lum - uThreshold) / max(lum, 1e-4);
  }
  fragColor = vec4(col, 1.0);
}
`;
      UP_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uTexel;
uniform float uIntensity;
out vec4 fragColor;
void main() {
  vec3 col = texture(uTex, vUv + uTexel * vec2(-1.0, -1.0)).rgb;
  col += texture(uTex, vUv + uTexel * vec2( 0.0, -1.0)).rgb * 2.0;
  col += texture(uTex, vUv + uTexel * vec2( 1.0, -1.0)).rgb;
  col += texture(uTex, vUv + uTexel * vec2(-1.0,  0.0)).rgb * 2.0;
  col += texture(uTex, vUv).rgb * 4.0;
  col += texture(uTex, vUv + uTexel * vec2( 1.0,  0.0)).rgb * 2.0;
  col += texture(uTex, vUv + uTexel * vec2(-1.0,  1.0)).rgb;
  col += texture(uTex, vUv + uTexel * vec2( 0.0,  1.0)).rgb * 2.0;
  col += texture(uTex, vUv + uTexel * vec2( 1.0,  1.0)).rgb;
  fragColor = vec4(col / 16.0 * uIntensity, 1.0);
}
`;
      COMP_FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform vec2  uTexel;
uniform float uExposure;
uniform float uBloomAmount;
uniform float uSaturation;
uniform float uContrast;
uniform float uTint;
uniform float uVignette;
uniform float uSideMask;
uniform float uSidePow;
out vec4 fragColor;

vec3 aces(vec3 x) {
  const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

void main() {
  /* 2x2 box downsample: this is the anti-aliasing. */
  vec3 col = texture(uScene, vUv + uTexel * vec2(-0.5, -0.5)).rgb;
  col += texture(uScene, vUv + uTexel * vec2( 0.5, -0.5)).rgb;
  col += texture(uScene, vUv + uTexel * vec2(-0.5,  0.5)).rgb;
  col += texture(uScene, vUv + uTexel * vec2( 0.5,  0.5)).rgb;
  col *= 0.25;

  col += clamp(texture(uBloom, vUv).rgb, 0.0, 60.0) * uBloomAmount;

  col *= uExposure;
  col = aces(col);

  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(l), col, uSaturation);
  col = mix(col, l * vec3(0.985, 0.97, 1.045), uTint);
  col = clamp((col - 0.5) * uContrast + 0.5, 0.0, 1.0);

  /* Final safety mask, applied AFTER bloom is added, so even light that
     leaked sideways through the blur cannot survive at the frame edges. */
  float edge = max(smoothstep(0.0, uSideMask, vUv.x),
                   smoothstep(0.0, uSideMask, 1.0 - vUv.x));
  col *= pow(clamp(edge, 0.0, 1.0), uSidePow);

  vec2 d = vUv - 0.5;
  col *= 1.0 - uVignette * smoothstep(0.34, 1.02, length(d * vec2(1.0, 1.10)));

  col = max(col, 0.0);
  fragColor = vec4(pow(col, vec3(1.0 / 2.2)), 1.0);
}
`;
      SurfaceRenderer = class {
        /**
         * @param {HTMLCanvasElement} canvas
         * @param {{ssaa?: number}} [opts]
         */
        constructor(canvas, opts) {
          opts = opts || {};
          const gl = canvas.getContext("webgl2", {
            alpha: false,
            antialias: false,
            depth: false,
            premultipliedAlpha: false,
            powerPreference: "high-performance",
            preserveDrawingBuffer: true
          });
          if (!gl) throw new Error("WebGL2 is required for the surface renderer.");
          this.gl = gl;
          this.canvas = canvas;
          this.extFloat = !!gl.getExtension("EXT_color_buffer_float");
          this.extLinear = !!gl.getExtension("OES_texture_float_linear");
          this.meshProg = this._program(MESH_VERT, MESH_FRAG);
          this.ringProg = this._program(RING_VERT, RING_FRAG);
          this.mode = opts.mode || "surface";
          this.downProg = this._program(QUAD_VERT, DOWN_FRAG);
          this.upProg = this._program(QUAD_VERT, UP_FRAG);
          this.compProg = this._program(QUAD_VERT, COMP_FRAG);
          this.vao = gl.createVertexArray();
          this.levels = [];
          this.sceneTarget = null;
          this.w = 0;
          this.h = 0;
          this.ssaa = opts.ssaa || 2;
          this.look = this.mode === "ring" ? {
            exposure: 0.92,
            bloom: 0.17,
            saturation: 1.08,
            contrast: 1.06,
            tint: 0,
            vignette: 0.55,
            sideMask: 0,
            sidePow: 1
          } : {
            exposure: 1.05,
            bloom: 0.72,
            saturation: 1.04,
            contrast: 1.02,
            tint: 0,
            vignette: 0.42,
            sideMask: 0.22,
            sidePow: 1.3
          };
          this.params = this.mode === "ring" ? this._ringDefaults() : this._defaults();
          this.colors = ["#07030d", "#2a1050", "#7b46d6", "#f6ebff"];
          this.duration = 6;
          this.quality = 1;
          this._indexKey = "";
        }
        _ringDefaults() {
          return {
            radius: 0.26,
            thickness: 9e-3,
            glow: 12,
            bright: 3.2,
            spin: 0.55,
            pulse: 0.1,
            tilt: 0.92,
            bgLevel: 0.55
          };
        }
        _defaults() {
          return {
            amp: 0.3,
            freq: 0.9,
            warp: 1.2,
            pitch: 9,
            dist: 3.2,
            layers: 4,
            bright: 2.6,
            sheen: 45,
            soft: 0.55,
            milk: 0.15,
            roll: 0,
            width: 20,
            depth: 5,
            yaw: -14,
            bandW: 1.3,
            bandH: 0.3,
            bandY: -0.1
          };
        }
        _compile(type2, src) {
          const gl = this.gl;
          const sh = gl.createShader(type2);
          gl.shaderSource(sh, src);
          gl.compileShader(sh);
          if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
            const log = gl.getShaderInfoLog(sh);
            gl.deleteShader(sh);
            throw new Error("Shader compile failed: " + log);
          }
          return sh;
        }
        _program(vert, frag) {
          const gl = this.gl;
          const p = gl.createProgram();
          const vs = this._compile(gl.VERTEX_SHADER, vert);
          const fs = this._compile(gl.FRAGMENT_SHADER, frag);
          gl.attachShader(p, vs);
          gl.attachShader(p, fs);
          gl.linkProgram(p);
          gl.deleteShader(vs);
          gl.deleteShader(fs);
          if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
            throw new Error("Program link failed: " + gl.getProgramInfoLog(p));
          }
          const u = {};
          const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
          for (let i = 0; i < n; i++) {
            const info = gl.getActiveUniform(p, i);
            u[info.name] = gl.getUniformLocation(p, info.name);
          }
          return { program: p, u };
        }
        _target(w, h) {
          const gl = this.gl;
          const tex = gl.createTexture();
          gl.bindTexture(gl.TEXTURE_2D, tex);
          const internal = this.extFloat ? gl.RGBA16F : gl.RGBA8;
          const type2 = this.extFloat ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;
          gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, gl.RGBA, type2, null);
          const filter = this.extFloat && !this.extLinear ? gl.NEAREST : gl.LINEAR;
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          const fbo = gl.createFramebuffer();
          gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
          gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
          const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          if (!ok) throw new Error("Framebuffer incomplete at " + w + "x" + h);
          return { tex, fbo, w, h };
        }
        _freeTarget(t) {
          if (!t) return;
          this.gl.deleteTexture(t.tex);
          this.gl.deleteFramebuffer(t.fbo);
        }
        /**
         * Size the render surface. The caller must always pass the same logical
         * size for the same composition — this is what keeps the preview stable.
         */
        setSize(w, h) {
          w = Math.max(2, Math.round(w));
          h = Math.max(2, Math.round(h));
          if (this.w === w && this.h === h && this.sceneTarget) return;
          const gl = this.gl;
          this.w = w;
          this.h = h;
          this.ssW = Math.max(2, Math.round(w * this.ssaa));
          this.ssH = Math.max(2, Math.round(h * this.ssaa));
          this.canvas.width = w;
          this.canvas.height = h;
          gl.deleteVertexArray(this.vao);
          this.vao = gl.createVertexArray();
          this._indexKey = "";
          for (const t of this.levels) this._freeTarget(t);
          this.levels = [];
          this._freeTarget(this.sceneTarget);
          this.sceneTarget = this._target(this.ssW, this.ssH);
          let cw = this.ssW;
          let ch = this.ssH;
          for (let i = 0; i < 5; i++) {
            cw = Math.max(2, Math.floor(cw / 2));
            ch = Math.max(2, Math.floor(ch / 2));
            this.levels.push(this._target(cw, ch));
          }
          this._buildMesh();
          this._upload();
        }
        setQuality(q) {
          q = Math.max(0.5, Math.min(2, q || 1));
          if (q === this.quality) return;
          this.quality = q;
          this._indexKey = "";
          this._buildMesh();
        }
        _nx() {
          return Math.max(32, Math.round(300 * this.quality));
        }
        _nz() {
          return Math.max(24, Math.round(150 * this.quality));
        }
        _buildMesh() {
          const gl = this.gl;
          const nx = this._nx();
          const nz = this._nz();
          const key = nx + "x" + nz;
          if (key === this._indexKey) return;
          this._indexKey = key;
          const quads = (nx - 1) * (nz - 1);
          const idx = new Uint32Array(quads * 6);
          let o = 0;
          for (let z = 0; z < nz - 1; z++) {
            for (let x = 0; x < nx - 1; x++) {
              const a = z * nx + x;
              const b = a + 1;
              const c = a + nx;
              const d = c + 1;
              idx[o++] = a;
              idx[o++] = c;
              idx[o++] = b;
              idx[o++] = b;
              idx[o++] = c;
              idx[o++] = d;
            }
          }
          if (this.ibo) gl.deleteBuffer(this.ibo);
          this.ibo = gl.createBuffer();
          gl.bindVertexArray(this.vao);
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.ibo);
          gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
          gl.bindVertexArray(null);
          this.indexCount = idx.length;
          this.vertexCount = nx * nz;
        }
        /** Push every uniform derived from params/colours into the active program. */
        _upload() {
          if (this.mode === "ring") {
            this._uploadRing();
            return;
          }
          const gl = this.gl;
          const p = this.params;
          const u = this.meshProg.u;
          if (!this.meshProg) return;
          gl.useProgram(this.meshProg.program);
          gl.uniform1i(u.uNX, this._nx());
          gl.uniform1i(u.uNZ, this._nz());
          gl.uniform1f(u.uAmp, p.amp);
          gl.uniform1f(u.uFreq, p.freq);
          gl.uniform1f(u.uWarp, p.warp);
          gl.uniform1f(u.uWidth, p.width);
          gl.uniform1f(u.uFocal, 2.2);
          gl.uniform1f(u.uPitch, p.pitch * Math.PI / 180);
          gl.uniform1f(u.uRoll, (p.roll || 0) * Math.PI / 180);
          gl.uniform1f(u.uYaw, (p.yaw || 0) * Math.PI / 180);
          gl.uniform1f(u.uBright, p.bright);
          gl.uniform1f(u.uSoft, p.soft);
          gl.uniform1f(u.uSheen, p.sheen);
          gl.uniform1f(u.uMilk, p.milk);
          gl.uniform1f(u.uLayers, Math.max(1, Math.round(p.layers)));
          gl.uniform1f(u.uBandY, p.bandY);
          gl.uniform1f(u.uBandH, p.bandH);
          gl.uniform1f(u.uBandW, p.bandW);
          gl.uniform1f(u.uBandTilt, 0);
          gl.uniform1f(u.uAspectF, this.w && this.h ? this.w / this.h : 1);
          const near = 0.55;
          const depth = p.depth;
          const yawR = (p.yaw || 0) * Math.PI / 180;
          const pitchR = p.pitch * Math.PI / 180;
          const halfW = p.width * 0.5;
          const qzA = -halfW * Math.sin(yawR) + near * Math.cos(yawR);
          const qzB = halfW * Math.sin(yawR) + near * Math.cos(yawR);
          const qzMin = Math.min(qzA, qzB);
          const yMin = -Math.abs(p.amp) * Math.sin(Math.abs(pitchR)) - 0.02;
          const margin = 1.15;
          const distMin = margin - qzMin * Math.cos(pitchR) - yMin;
          const dist = Math.max(p.dist, distMin);
          gl.uniform1f(u.uNear, near);
          gl.uniform1f(u.uFar, near + depth);
          gl.uniform1f(u.uDist, dist);
          const c = this.colors.map(hexToLinear);
          while (c.length < 4) c.push(c[c.length - 1]);
          gl.uniform3fv(u.uC0, c[0]);
          gl.uniform3fv(u.uC1, c[1]);
          gl.uniform3fv(u.uC2, c[2]);
          gl.uniform3fv(u.uC3, c[3]);
        }
        _uploadRing() {
          const gl = this.gl;
          const u = this.ringProg.u;
          const p = this.params;
          if (!this.ringProg) return;
          gl.useProgram(this.ringProg.program);
          gl.uniform2f(u.uRes, this.w || 1, this.h || 1);
          gl.uniform1f(u.uRadius, p.radius);
          gl.uniform1f(u.uThickness, p.thickness);
          gl.uniform1f(u.uGlow, p.glow);
          gl.uniform1f(u.uInnerGlow, p.innerGlow);
          gl.uniform1f(u.uBright, p.bright);
          gl.uniform1f(u.uSpin, p.spin);
          gl.uniform1f(u.uPulse, p.pulse);
          gl.uniform1f(u.uTilt, Math.max(0.5, p.tilt));
          gl.uniform1f(u.uWobble, p.wobble);
          gl.uniform1f(u.uWobbleH1, 0.179);
          gl.uniform1f(u.uWobbleH2, 0.045);
          gl.uniform1f(u.uWobbleA1, 3);
          gl.uniform1f(u.uWobbleA2, 30);
          gl.uniform1f(u.uWobbleSpin, p.wobbleSpin);
          gl.uniform1f(u.uBgLevel, p.bgLevel);
          const c = this.colors.map(hexToLinear);
          while (c.length < 4) c.push(c[c.length - 1]);
          gl.uniform3fv(u.uC0, c[1]);
          gl.uniform3fv(u.uC1, c[2]);
          gl.uniform3fv(u.uC2, c[3]);
          gl.uniform3fv(u.uBg, c[0]);
        }
        setParams(next) {
          Object.assign(this.params, next);
          this._upload();
        }
        setParam(key, value) {
          const n = Number(value);
          this.params[key] = Number.isFinite(n) ? n : this.params[key];
          this._upload();
        }
        /** Four-stop ramp: shadow / body / crest / specular. */
        setColors(list) {
          if (!Array.isArray(list) || !list.length) return;
          const four = list.slice(0, 4);
          while (four.length < 4) four.push(four[four.length - 1]);
          this.colors = four;
          this._upload();
        }
        setDuration(seconds) {
          const s = Number(seconds);
          if (Number.isFinite(s) && s > 0) this.duration = s;
        }
        /** Render one frame at `seconds`, wrapped into the clip. */
        render(seconds) {
          const gl = this.gl;
          if (!this.sceneTarget) return;
          const dur = this.duration || 6;
          const t = (seconds % dur + dur) % dur;
          this.time = t;
          const phase = t / dur * Math.PI * 2;
          gl.bindFramebuffer(gl.FRAMEBUFFER, this.sceneTarget.fbo);
          gl.viewport(0, 0, this.ssW, this.ssH);
          gl.clearColor(0, 0, 0, 0);
          gl.clear(gl.COLOR_BUFFER_BIT);
          gl.disable(gl.DEPTH_TEST);
          gl.bindVertexArray(this.vao);
          if (this.mode === "ring") {
            gl.useProgram(this.ringProg.program);
            gl.uniform1f(this.ringProg.u.uPhase, phase);
            gl.disable(gl.BLEND);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
          } else {
            gl.useProgram(this.meshProg.program);
            gl.uniform1f(this.meshProg.u.uPhase, phase);
            gl.enable(gl.BLEND);
            gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
            const layers = Math.max(1, Math.round(this.params.layers));
            for (let i = 0; i < layers; i++) {
              gl.uniform1f(this.meshProg.u.uLayer, i);
              gl.drawElements(gl.TRIANGLES, this.indexCount, gl.UNSIGNED_INT, 0);
            }
            gl.disable(gl.BLEND);
          }
          gl.bindVertexArray(null);
          let src = this.sceneTarget;
          gl.bindVertexArray(this.vao);
          gl.useProgram(this.downProg.program);
          for (let i = 0; i < this.levels.length; i++) {
            const dst = this.levels[i];
            gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fbo);
            gl.viewport(0, 0, dst.w, dst.h);
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, src.tex);
            gl.uniform1i(this.downProg.u.uTex, 0);
            gl.uniform2f(this.downProg.u.uTexel, 1 / src.w, 1 / src.h);
            gl.uniform1f(this.downProg.u.uThreshold, i === 0 ? 0.58 : 0);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
            src = dst;
          }
          gl.useProgram(this.upProg.program);
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.ONE, gl.ONE);
          for (let i = this.levels.length - 1; i > 0; i--) {
            const s = this.levels[i];
            const d = this.levels[i - 1];
            gl.bindFramebuffer(gl.FRAMEBUFFER, d.fbo);
            gl.viewport(0, 0, d.w, d.h);
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, s.tex);
            gl.uniform1i(this.upProg.u.uTex, 0);
            gl.uniform2f(this.upProg.u.uTexel, 1 / s.w, 1 / s.h);
            gl.uniform1f(this.upProg.u.uIntensity, 0.94);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
          }
          gl.disable(gl.BLEND);
          gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          gl.viewport(0, 0, this.w, this.h);
          gl.useProgram(this.compProg.program);
          gl.activeTexture(gl.TEXTURE0);
          gl.bindTexture(gl.TEXTURE_2D, this.sceneTarget.tex);
          gl.uniform1i(this.compProg.u.uScene, 0);
          gl.activeTexture(gl.TEXTURE1);
          gl.bindTexture(gl.TEXTURE_2D, this.levels[0].tex);
          gl.uniform1i(this.compProg.u.uBloom, 1);
          gl.uniform2f(this.compProg.u.uTexel, 1 / this.ssW, 1 / this.ssH);
          const L = this.look;
          gl.uniform1f(this.compProg.u.uExposure, L.exposure);
          gl.uniform1f(this.compProg.u.uBloomAmount, L.bloom);
          gl.uniform1f(this.compProg.u.uSaturation, L.saturation);
          gl.uniform1f(this.compProg.u.uContrast, L.contrast);
          gl.uniform1f(this.compProg.u.uTint, L.tint);
          gl.uniform1f(this.compProg.u.uVignette, L.vignette);
          gl.uniform1f(this.compProg.u.uSideMask, L.sideMask);
          gl.uniform1f(this.compProg.u.uSidePow, L.sidePow);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
          gl.activeTexture(gl.TEXTURE0);
        }
        destroy() {
          const gl = this.gl;
          for (const t of this.levels) this._freeTarget(t);
          this.levels = [];
          this._freeTarget(this.sceneTarget);
          this.sceneTarget = null;
          if (this.ibo) {
            gl.deleteBuffer(this.ibo);
            this.ibo = null;
          }
          for (const prog of [this.meshProg, this.downProg, this.upProg, this.compProg]) {
            if (prog && prog.program) gl.deleteProgram(prog.program);
          }
          this.meshProg = this.downProg = this.upProg = this.compProg = null;
          if (this.vao) {
            gl.deleteVertexArray(this.vao);
            this.vao = null;
          }
          this.gl = null;
        }
      };
    }
  });

  // src/renderer/surface/gradflow-presets.js
  var GRADIENT_SHADER, GRADIENT_TYPES, GRADIENT_PRESETS;
  var init_gradflow_presets = __esm({
    "src/renderer/surface/gradflow-presets.js"() {
      GRADIENT_SHADER = `#version 300 es
precision highp float;
out vec4 fragColor;
  uniform float u_loopPhase;
  uniform vec3 u_color1;
  uniform vec3 u_color2;
  uniform vec3 u_color3;
  uniform float u_scale;
  uniform int u_type;
  uniform int u_prevType;
  uniform float u_mix;
  uniform float u_noise;
  uniform vec2 u_resolution;
  // xy: pointer in uv space, z: lens strength
  uniform vec3 u_pointer;

  in vec2 vUv;

  #define PI 3.14159265359
  #define TAU 6.28318530718

  // Move through procedural fields on a closed path. Zero phase starts at
  // the upstream field origin, and both position and tangent close at TAU.
  vec2 orbit(float phase) {
    return vec2(sin(phase), 1.0 - cos(phase));
  }


  // @Utility
  float noise(vec2 st) {
    return fract(sin(dot(st, vec2(12.9898, 78.233))) * 43758.5453);
  }

  // @Gradient Types
  vec3 linearGradient(vec2 uv, float time) {
    float t = (uv.y * u_scale) + sin(uv.x * PI + time) * 0.1;
    t = clamp(t, 0.0, 1.0);

    return t < 0.5
      ? mix(u_color1, u_color2, t * 2.0)
      : mix(u_color2, u_color3, (t - 0.5) * 2.0);
  }

  vec3 conicGradient(vec2 uv, float time) {
    vec2 center = vec2(0.5);
    vec2 pos = uv - center;

    float angle = atan(pos.y, pos.x);
    float normalizedAngle = (angle + PI) / (2.0 * PI);

    float angleWarp = sin(angle) * (u_scale - 1.0) * 0.15;
    float t = fract(normalizedAngle + angleWarp + time / TAU);
    float smoothT = t;

    vec3 color;
    if (smoothT < 0.33) {
      color = mix(u_color1, u_color2, smoothstep(0.0, 0.33, smoothT));
    } else if (smoothT < 0.66) {
      color = mix(u_color2, u_color3, smoothstep(0.33, 0.66, smoothT));
    } else {
      color = mix(u_color3, u_color1, smoothstep(0.66, 1.0, smoothT));
    }

    float dist = length(pos);
    color += sin(dist * 8.0 + time * 2.0) * 0.03;

    return color;
  }

  #define S(a,b,t) smoothstep(a,b,t)

  mat2 Rot(float a) {
    float s = sin(a);
    float c = cos(a);
    return mat2(c, -s, s, c);
  }

  vec2 hash(vec2 p) {
    p = vec2(dot(p, vec2(2127.1, 81.17)), dot(p, vec2(1269.5, 283.37)));
    return fract(sin(p) * 43758.5453);
  }

  float advancedNoise(in vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);

    vec2 u = f * f * (3.0 - 2.0 * f);
    float n = mix(mix(dot(-1.0 + 2.0 * hash(i + vec2(0.0, 0.0)), f - vec2(0.0, 0.0)),
                      dot(-1.0 + 2.0 * hash(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0)), u.x),
                  mix(dot(-1.0 + 2.0 * hash(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0)),
                      dot(-1.0 + 2.0 * hash(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0)), u.x), u.y);
    return 0.5 + 0.5 * n;
  }

  vec3 animatedGradient(vec2 uv, float time) {
    float ratio = u_resolution.x / u_resolution.y;
    vec2 tuv = uv;
    tuv -= 0.5;

    float degree = advancedNoise(vec2(0.0, tuv.x * tuv.y) + 0.45 * orbit(time));
    tuv.y *= 1.0 / ratio;
    tuv *= Rot(radians((degree - 0.5) * 720.0 * u_scale + 180.0));
    tuv.y *= ratio;

    float frequency = 5.0 * u_scale;
    float amplitude = 30.0;
    float speed = time * 2.0;
    tuv.x += sin(tuv.y * frequency + speed) / amplitude;
    tuv.y += sin(tuv.x * frequency * 1.5 + speed) / (amplitude * 0.5);

    vec3 layer1 = mix(u_color1, u_color2, S(-0.3, 0.2, (tuv * Rot(radians(-5.0))).x));
    vec3 layer2 = mix(u_color2, u_color3, S(-0.3, 0.2, (tuv * Rot(radians(-5.0))).x));

    vec3 finalComp = mix(layer1, layer2, (1.0 - smoothstep(-0.2, 0.05, tuv.y)));

    return finalComp;
  }

  vec3 waveGradient(vec2 uv, float time) {
    float y = uv.y;

    float wave1 = sin(uv.x * PI * u_scale * 0.8 + time * 2.0) * 0.1;
    float wave2 = sin(uv.x * PI * u_scale * 0.5 + time) * 0.15;
    float wave3 = sin(uv.x * PI * u_scale * 1.2 + time * 3.0) * 0.2;

    float flowingY = y + wave1 + wave2 + wave3;
    float pattern = smoothstep(0.0, 1.0, clamp(flowingY, 0.0, 1.0));

    vec3 color;
    if (pattern < 0.33) {
      float t = smoothstep(0.0, 0.33, pattern);
      color = mix(u_color1, u_color2, t);
    } else if (pattern < 0.66) {
      float t = smoothstep(0.33, 0.66, pattern);
      color = mix(u_color2, u_color3, t);
    } else {
      float t = smoothstep(0.66, 1.0, pattern);
      color = mix(u_color3, u_color1, t);
    }

    float variation = sin(uv.x * PI * 2.0 + time * 4.0) *
                      cos(uv.y * PI * 1.5 + time * 3.0) * 0.02;
    color += variation;

    return clamp(color, 0.0, 1.0);
  }

  vec3 silkGradient(vec2 uv, float time) {
    vec2 fragCoord = uv * u_resolution;
    vec2 invResolution = 1.0 / u_resolution.xy;
    vec2 centeredUv = (fragCoord * 2.0 - u_resolution.xy) * invResolution;

    centeredUv *= u_scale;

    float dampening = 1.0 / (1.0 + u_scale * 0.1);

    float d = -time;
    float a = 0.0;

    for (float i = 0.0; i < 8.0; ++i) {
        a += cos(i - d - a * centeredUv.x) * dampening;
        d += sin(centeredUv.y * i + a) * dampening;
    }

    d += time;

    vec3 patterns = vec3(
      cos(centeredUv.x * d + a) * 0.5 + 0.5,
      cos(centeredUv.y * a + d) * 0.5 + 0.5,
      cos((centeredUv.x + centeredUv.y) * (d + a) * 0.5) * 0.5 + 0.5
    );

    vec3 color1Mix = mix(u_color1, u_color2, patterns.x);
    vec3 color2Mix = mix(u_color2, u_color3, patterns.y);
    vec3 color3Mix = mix(u_color3, u_color1, patterns.z);

    vec3 finalColor = mix(color1Mix, color2Mix, patterns.z);
    finalColor = mix(finalColor, color3Mix, patterns.x * 0.5);

    vec3 originalPattern = vec3(cos(centeredUv * vec2(d, a)) * 0.6 + 0.4, cos(a + d) * 0.5 + 0.5);
    originalPattern = cos(originalPattern * cos(vec3(d, a, 2.5)) * 0.5 + 0.5);

    return mix(finalColor, originalPattern * finalColor, 0.3);
  }

  vec3 smokeGradient(vec2 uv, float time) {
    float mr = min(u_resolution.x, u_resolution.y);
    vec2 fragCoord = uv * u_resolution;
    vec2 p = (2.0 * fragCoord.xy - u_resolution.xy) / mr;

    p *= u_scale;

    float iTime = time;

    for(int i = 1; i < 10; i++) {
      vec2 newp = p;
      float fi = float(i);
      newp.x += 0.6 / fi * sin(fi * p.y + iTime + 0.3 * fi) + 1.0;
      newp.y += 0.6 / fi * sin(fi * p.x + iTime + 0.3 * (fi + 10.0)) - 1.4;
      p = newp;
    }

    float redPattern = 1.0;
    float greenPattern = 1.0 - sin(p.y);
    float bluePattern = sin(p.x + p.y);

    greenPattern = clamp(greenPattern, 0.0, 1.0);
    bluePattern = bluePattern * 0.5 + 0.5;

    vec3 color;

    vec3 color12 = mix(u_color1, u_color2, greenPattern);

    color = mix(color12, u_color3, bluePattern);

    return clamp(color, 0.0, 1.0);
  }

  float fbm(vec2 p) {
    float value = 0.0;
    float amplitude = 0.5;
    for (int i = 0; i < 4; i++) {
      value += amplitude * advancedNoise(p);
      p *= 2.0;
      amplitude *= 0.5;
    }
    return value;
  }

  vec3 meshGradient(vec2 uv, float time) {
    float ratio = u_resolution.x / u_resolution.y;
    vec2 p = vec2(uv.x * ratio, uv.y);
    float t = time;

    vec2 c1 = vec2((0.3 + 0.25 * sin(t * 2.0)) * ratio, 0.4 + 0.3 * cos(t));
    vec2 c2 = vec2((0.7 + 0.25 * cos(t * 2.0)) * ratio, 0.6 + 0.3 * sin(t * 3.0));
    vec2 c3 = vec2((0.5 + 0.3 * sin(t + 2.0)) * ratio, 0.5 + 0.35 * cos(t * 2.0 + 4.0));

    float falloff = 1.5 + u_scale * 2.5;
    float w1 = exp(-falloff * dot(p - c1, p - c1));
    float w2 = exp(-falloff * dot(p - c2, p - c2));
    float w3 = exp(-falloff * dot(p - c3, p - c3));

    // soft base so areas far from every blob stay colored
    float wBase = 0.08;
    vec3 base = mix(u_color1, u_color3, uv.y);

    vec3 color = (u_color1 * w1 + u_color2 * w2 + u_color3 * w3 + base * wBase)
               / (w1 + w2 + w3 + wBase);

    return clamp(color, 0.0, 1.0);
  }

  vec3 auroraGradient(vec2 uv, float time) {
    float t = time;

    // curtains: fbm-driven horizontal displacement, stronger near the top
    float curve = fbm(vec2(uv.x * 2.0 * u_scale, 0.0) + orbit(t) * vec2(0.9, 0.5)) - 0.5;
    float y = uv.y + curve * 0.5;

    float band = smoothstep(0.15, 0.55, y) * (1.0 - smoothstep(0.6, 1.05, y));
    float shimmer = fbm(vec2(uv.x * 5.0 * u_scale, y * 3.0) - orbit(t + 1.4) * vec2(1.0, 0.65));
    float intensity = band * (0.5 + 0.9 * shimmer);

    // color2 is the sky, color1/color3 tint the curtains bottom-to-top
    vec3 sky = mix(u_color2, u_color2 * 0.35, uv.y);
    vec3 curtain = mix(u_color1, u_color3, clamp(y + (shimmer - 0.5) * 0.6, 0.0, 1.0));

    return clamp(sky + curtain * intensity, 0.0, 1.0);
  }

  vec3 stripeGradient(vec2 uv, float time) {
    vec2 p = ((uv * u_resolution * 2.0 - u_resolution.xy) / (u_resolution.x + u_resolution.y) * 2.0) * u_scale;
    float t = time, a = 4.0 * p.y - sin(-p.x * 3.0 + p.y - t);
    a = smoothstep(cos(a) * 0.7, sin(a) * 0.7 + 1.0, cos(a - 4.0 * p.y) - sin(a + 3.0 * p.x));

    vec2 warped = (cos(a) * p + sin(a) * vec2(-p.y, p.x)) * 0.5 + 0.5;
    vec3 color = mix(u_color1, u_color2, warped.x);

    color = mix(color, u_color3, warped.y);
    color *= color + 0.6 * sqrt(color);

    return clamp(color, 0.0, 1.0);
  }

  // ---- shared helpers for the newer types ----------------------------------

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);

    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  // each octave is rotated and scaled slightly off 2.0 so the lattice never
  // lines up with itself and shows through as a grid
  float vfbm(vec2 p) {
    const mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
    float f = 0.0;
    float a = 0.5;
    for (int i = 0; i < 5; i++) {
      f += a * vnoise(p);
      p = m * p * 2.03 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return f / 0.96875;
  }

  float vfbm3(vec2 p) {
    const mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
    float f = 0.5 * vnoise(p);
    p = m * p * 2.03 + vec2(1.7, 9.2);
    f += 0.25 * vnoise(p);
    p = m * p * 2.03 + vec2(1.7, 9.2);
    f += 0.125 * vnoise(p);
    return f / 0.875;
  }

  // centered coordinates, y in [-0.5, 0.5], x stretched by the aspect ratio
  vec2 centered(vec2 uv) {
    vec2 p = uv - 0.5;
    p.x *= u_resolution.x / max(u_resolution.y, 1.0);
    return p;
  }

  // @Gradient Types (next)

  // the sun behind a moon: a dark disc with a crisp bright rim and a long soft
  // corona outside it. One side burns brighter, and that side drifts around.
  vec3 eclipseGradient(vec2 uv, float time) {
    vec2 p = centered(uv) * 2.0;

    /* ---- exact loop ----
       Upstream drives this with t*0.7, t*0.5 and t*0.35, which are mutually
       incommensurate: no clip length makes all three land on a whole turn, so
       the type can never repeat. Driving them from the clip phase with integer
       harmonics (2 / 1 / 3) keeps the same look and closes the loop exactly. */
    float T = time;

    float r = length(p);
    float a = atan(p.y, p.x);
    float radius = 0.58 / sqrt(max(u_scale, 0.05));

    float wobble = 0.007 * sin(a * 3.0 + T * 2.0) + 0.004 * sin(a * 5.0 - T * 1.0);
    float d = r - radius - wobble;
    float away = max(d, 0.0);

    float arc = 0.5 + 0.5 * cos(a - T * 3.0 - 1.2);
    arc *= arc;

    float outside = smoothstep(-0.05, 0.0, d);
    float corona = exp(-away * (6.5 - 4.0 * arc)) * outside;
    float rim = exp(-abs(d) * 46.0);
    float flare = exp(-away * 2.2) * arc * outside;

    vec3 color = u_color2 * (1.0 - 0.45 * smoothstep(0.0, 1.8, r));
    color *= mix(0.4, 1.0, smoothstep(-0.3, 0.02, d));

    color += u_color1 * (corona * (0.5 + 0.5 * arc) + flare * 0.35);
    color += u_color3 * (rim * (0.35 + 0.65 * arc) + corona * corona * arc * 0.55);

    return clamp(color, 0.0, 1.0);
  }

  vec3 causticsGradient(vec2 uv, float time) {
    vec2 p = centered(uv) * TAU * 0.55 * u_scale - 250.0;
    vec2 i = p;
    float t = time;
    float c = 1.0;
    const float inten = 0.005;

    for (int n = 0; n < 5; n++) {
      float tt = t * float(n - 2);
      i = p + vec2(cos(tt - i.x) + sin(tt + i.y), sin(tt - i.y) + cos(tt + i.x));
      c += 1.0 / length(vec2(p.x / (sin(i.x + tt) / inten), p.y / (cos(i.y + tt) / inten)));
    }

    c /= 5.0;
    c = 1.17 - pow(c, 1.4);
    float light = pow(abs(c), 8.0);

    vec3 color = mix(u_color2, u_color1, clamp(light * 1.4 + uv.y * 0.3, 0.0, 1.0));
    color = mix(color, u_color3, clamp(light * light * 1.3, 0.0, 1.0));

    return clamp(color, 0.0, 1.0);
  }

  // one layer of stars on a grid: a pinpoint with a soft halo, twinkling
  float starLayer(vec2 p, float cells, float density, float time) {
    vec2 g = p * cells;
    vec2 id = floor(g);
    vec2 f = fract(g) - 0.5;
    float seed = hash21(id);
    vec2 offset = (vec2(hash21(id + 7.0), hash21(id + 3.0)) - 0.5) * 0.4;
    float d = length(f - offset);
    float size = 0.4 + 0.6 * hash21(id + 11.0);
    // the halo has to die out before it reaches the edge of its cell
    float star = size * 0.006 / (d * d + 0.006) * (1.0 - smoothstep(0.04, 0.3, d));
    star *= 0.65 + 0.35 * sin(time * 2.0 + seed * 40.0);
    return star * step(1.0 - density, seed);
  }

  // glowing gas: a twice-warped cloud lit from inside, with thin bright
  // filaments, dark dust lanes across it, and stars behind
  vec3 nebulaGradient(vec2 uv, float time) {
    vec2 c = centered(uv);
    vec2 p = c * (1.8 * u_scale);
    float t = time;

    vec2 q = vec2(vfbm3(p + 0.25 * orbit(t)), vfbm3(p + vec2(5.2, 1.3) - 0.2 * orbit(t + 1.6)));
    vec2 r = vec2(
      vfbm3(p + 3.0 * q + vec2(1.7, 9.2) + 0.12 * orbit(t + 0.7)),
      vfbm3(p + 3.0 * q + vec2(8.3, 2.8) - 0.12 * orbit(t + 2.3))
    );

    float gas = vfbm(p * 0.9 + 2.6 * r);
    float filament = 1.0 - abs(2.0 * vfbm3(p * 1.4 + 2.2 * r + 3.0) - 1.0);
    filament = pow(filament, 5.0);
    float dust = smoothstep(0.45, 0.72, vfbm3(p * 1.1 - 2.0 * q + 4.0));

    // the cloud is a warped band across the frame, not a fill
    float across = dot(p + (q - 0.5) * 1.4, vec2(0.45, 0.89));
    float cloud = exp(-across * across * 1.1);

    float glow = smoothstep(0.25, 0.7, gas) * cloud;
    float core = smoothstep(0.42, 0.74, gas) * cloud;

    // the cores turn to color3 rather than adding it, so it keeps its hue
    vec3 light = mix(u_color1 * glow * 1.15, u_color3 * 1.15, core * core * 0.85)
               + u_color3 * filament * glow * 0.4;
    light *= 1.0 - 0.6 * dust;

    vec3 color = u_color2 * (0.3 + 0.5 * vfbm3(p * 0.7 + 7.0));

    float stars = starLayer(c, 46.0, 0.1, time) + starLayer(c + 3.7, 17.0, 0.05, time + 1.0) * 1.5;
    color += mix(vec3(1.0), u_color3, 0.3) * stars * (1.0 - 0.85 * glow);

    // roll off instead of clipping, so the bright gas glows
    color += 1.0 - exp(-light * 1.5);

    return clamp(color, 0.0, 1.0);
  }

  // shafts of light: 1d noise in angle around an off-screen source
  vec3 raysGradient(vec2 uv, float time) {
    vec2 p = centered(uv);
    float t = time;

    vec2 source = vec2(0.18 * sin(t), 0.78);
    vec2 d = p - source;
    float angle = atan(d.x, -d.y);
    float dist = length(d);

    float a = angle * (6.0 * u_scale);
    float shaft = vnoise(vec2(a, 0.0) + 0.45 * orbit(t)) * 0.6
                + vnoise(vec2(a * 2.3, 3.0) - 0.6 * orbit(t + 1.0)) * 0.4;
    shaft = pow(shaft, 1.6);

    float falloff = exp(-dist * 1.35) * (1.0 - smoothstep(0.2, 1.45, abs(angle)));
    float beam = shaft * falloff * 2.3;

    vec3 color = mix(u_color2 * 0.55, u_color2, uv.y);
    color += u_color1 * beam;
    color += u_color3 * (pow(beam, 2.5) * 0.9 + exp(-dist * 5.0) * 0.6);

    return clamp(color, 0.0, 1.0);
  }

  float topoHeight(vec2 p, float t) {
    return vfbm(p + vec2(0.35, -0.24) * orbit(t));
  }

  // contour map: the height field is sampled three times so the lines can be
  // kept one pixel-width wide wherever the slope changes
  vec3 topoGradient(vec2 uv, float time) {
    float zoom = 2.2 * u_scale;
    vec2 p = centered(uv) * zoom;
    float t = time;
    const float levels = 10.0;
    const float e = 0.01;

    float h = topoHeight(p, t);
    float hx = topoHeight(p + vec2(e, 0.0), t);
    float hy = topoHeight(p + vec2(0.0, e), t);
    float slope = length(vec2(hx - h, hy - h)) / e;

    float v = h * levels;
    float pixel = zoom / max(u_resolution.y, 1.0);
    float distPx = abs(fract(v) - 0.5) / (slope * levels * pixel + 0.0001);
    float line = 1.0 - smoothstep(0.5, 1.6, distPx);

    vec3 color = mix(u_color2, u_color1, smoothstep(0.25, 0.8, h));
    color = mix(color, u_color3, line * 0.85);

    return clamp(color, 0.0, 1.0);
  }

  vec3 softField(vec2 p, float t) {
    float a = vfbm3(p * 0.9 + 0.35 * orbit(t));
    float b = vfbm3(p * 0.9 + vec2(4.1, 2.7) - 0.3 * orbit(t + 1.7));
    vec3 c = mix(u_color1, u_color2, smoothstep(0.3, 0.7, a));
    return mix(c, u_color3, smoothstep(0.42, 0.75, b));
  }

  // fluted glass: every rib is a cylindrical lens that squeezes and flips the
  // soft field behind it
  vec3 glassGradient(vec2 uv, float time) {
    vec2 p = centered(uv) * 2.0;
    float ribs = 9.0 * u_scale;

    float x = p.x * ribs;
    float f = fract(x) - 0.5;
    float bent = (floor(x) + 0.5 + sin(f * PI) * 1.7) / ribs;

    vec3 color = softField(vec2(bent, p.y), time);

    float edge = smoothstep(0.38, 0.5, abs(f));
    float sheen = pow(1.0 - abs(f) * 2.0, 4.0);
    color *= 1.0 - edge * 0.22;
    color += sheen * 0.07;

    return clamp(color, 0.0, 1.0);
  }

  // panes of glass folded over each other. Each pane has one creased edge
  // that catches the light and thins out to nothing behind it; panes screen
  // over one another, so overlaps get brighter instead of darker.
  vec3 foldGradient(vec2 uv, float time) {
    vec2 q = Rot(0.6) * centered(uv) * 2.0 * u_scale;
    float t = time;
    float pixel = 2.0 * u_scale / max(u_resolution.y, 1.0);

    vec3 color = mix(u_color2, u_color2 * 0.45, clamp(length(centered(uv)) * 1.3, 0.0, 1.0));

    for (int i = 0; i < 6; i++) {
      float fi = float(i);
      float bend = mod(fi, 2.0) * 2.0 - 1.0;

      float crease = (fi - 2.5) * 0.4
                   + 0.26 * sin(q.x * (1.05 + 0.12 * fi) + fi * 1.9 + t * (1.0 + mod(fi, 2.0)))
                   + 0.1 * bend * q.x * q.x;
      float s = q.y - crease;
      float pane = smoothstep(-pixel, pixel, s);
      float back = max(s, 0.0);

      // thick near the crease, clear further in
      float body = exp(-back * 1.7);
      float fresnel = exp(-back * 8.0);
      // the lit edge, and a fainter line just inside it for the glass's thickness
      float rim = exp(-back * 80.0);
      float inner = exp(-pow((back - 0.045) / 0.014, 2.0));
      float bloom = exp(-abs(s) * 20.0);

      vec3 tint = mix(u_color1, u_color3, clamp(fresnel * 0.6 + 0.08 + 0.14 * sin(fi * 2.1 + q.x * 0.8 + t), 0.0, 1.0));
      vec3 light = tint * pane * (body * 0.42 + fresnel * 0.4)
                 + u_color3 * (pane * (rim * 0.6 + inner * 0.12) + bloom * 0.1);

      // screen blend
      color += light * (1.0 - color);
    }

    return clamp(color, 0.0, 1.0);
  }

  // rotated dot screen; the dot radius follows a slow noise field
  vec3 halftoneGradient(vec2 uv, float time) {
    vec2 p = centered(uv);
    float cells = 34.0 * u_scale;
    mat2 screen = Rot(0.5236);
    float t = time;

    vec2 g = screen * p * cells;
    vec2 id = floor(g) + 0.5;
    vec2 f = g - id;
    // back to the cell center in unrotated space, so a whole dot shares one value
    vec2 cp = (id / cells) * screen;

    float v = vfbm3(cp * 2.4 + 0.55 * orbit(t));
    v = smoothstep(0.2, 0.8, v + 0.22 * sin(cp.x * 2.0 + t));
    float tint = vfbm3(cp * 1.3 + vec2(7.0, 2.0) - 0.25 * orbit(t + 1.3));

    float radius = sqrt(v) * 0.62;
    float pixel = cells / max(u_resolution.y, 1.0);
    float dotMask = 1.0 - smoothstep(radius - pixel, radius + pixel, length(f));

    vec3 ink = mix(u_color1, u_color3, smoothstep(0.4, 0.65, tint));

    return mix(u_color2, ink, dotMask);
  }

  float prismBand(float x) {
    float w = 0.5 + 0.5 * cos(TAU * x);
    return w * w * w;
  }

  // light split by a prism: one smoothly folded band field read at three
  // nearby phases, one per color. Where the bands overlap the colors add up
  // toward white, and at their edges they fringe apart.
  vec3 prismGradient(vec2 uv, float time) {
    vec2 p = centered(uv) * (1.15 * u_scale);
    float t = time;

    // sines rather than noise: the folds stay glassy at any zoom
    vec2 q = p;
    q += 0.38 * vec2(sin(q.y * 1.7 + t), cos(q.x * 1.3 - t));
    q += 0.22 * vec2(sin(q.y * 3.1 - t + 1.3), cos(q.x * 2.7 + t + 2.1));

    float base = dot(q, vec2(0.75, 0.66)) * 0.85 + 0.25 * sin(t);
    float spread = 0.13 + 0.05 * sin(q.x * 1.1 - q.y * 0.7 + t);

    vec3 beam = u_color1 * prismBand(base - spread)
              + u_color2 * prismBand(base)
              + u_color3 * prismBand(base + spread);

    // a wider, dimmer second order behind the first
    float far = base * 0.5 + 0.31;
    vec3 ghost = u_color3 * prismBand(far - spread * 1.6)
               + u_color2 * prismBand(far)
               + u_color1 * prismBand(far + spread * 1.6);

    vec3 color = (u_color1 + u_color2 + u_color3) * 0.035;
    color += ghost * 0.22;
    color += beam;

    // roll off instead of clipping, so overlaps glow rather than flatten
    return 1.0 - exp(-color * 1.2);
  }

  // one ridgeline: skewed swells, a long windward slope into a short slip face
  float duneCrest(float x, float seed) {
    float a = x * 1.1 + seed;
    return sin(a + 0.6 * sin(a)) * 0.6
         + sin(x * 2.3 + seed * 1.7) * 0.25
         + (vfbm3(vec2(x * 1.2, seed)) - 0.5) * 0.3;
  }

  // stacked dunes, far to near, each drifting at its own rate. A ridge's faces
  // split into sunlit and shadowed sides, and the split shears down the slope
  // so it reads as an edge running toward the viewer.
  vec3 dunesGradient(vec2 uv, float time) {
    float ratio = u_resolution.x / max(u_resolution.y, 1.0);
    vec2 p = vec2(uv.x * ratio, uv.y);
    float t = time;

    // sky: color3 at the horizon rising into color1, with a low sun in the haze
    vec3 haze = mix(u_color3, u_color1, 0.3);
    vec3 color = mix(u_color3, u_color1, smoothstep(0.5, 1.05, uv.y));
    vec2 sun = vec2(ratio * 0.7, 0.74);
    color = mix(color, u_color3, exp(-length(p - sun) * 3.0) * 0.9);

    for (int i = 0; i < 5; i++) {
      float fi = float(i);
      float depth = fi / 4.0;
      float seed = fi * 3.3;

      float x = p.x * (0.95 + depth * 0.75) * u_scale + fi * 13.7  + sin(t + depth * 1.5) * (0.30 + depth * 0.75);
      float amp = 0.1 + 0.1 * depth;
      float crest = 0.64 - depth * 0.6 + duneCrest(x, seed) * amp;
      float d = crest - p.y;
      float below = smoothstep(-0.003, 0.003, d);
      float fall = max(d, 0.0);

      // the sun is to the right: faces falling away to the right catch it
      float sx = x + fall * (3.0 - depth * 1.4);
      float slope = duneCrest(sx + 0.04, seed) - duneCrest(sx - 0.04, seed);
      float lit = (1.0 - smoothstep(-0.02, 0.02, slope));

      vec3 sunlit = mix(u_color1, u_color3, 0.12 + 0.3 * exp(-fall * 7.0));
      // shadows start as a deeper color1 and only reach color2 up close, so the
      // middle distance never mixes into mud
      vec3 shadow = mix(u_color1 * 0.5, u_color2, depth * depth);
      vec3 layer = mix(shadow, sunlit, lit);

      // a bright rim on the crest, and distance fading the far ridges out
      layer = mix(layer, u_color3, exp(-fall * 60.0) * (0.25 + 0.35 * lit));
      layer = mix(layer, haze, (1.0 - depth) * 0.45);
      color = mix(color, layer, below);
    }

    return clamp(color, 0.0, 1.0);
  }

  // a glow on the horizon: two soft-edged hills, a wide one in color1 and a
  // hot one in color3 beneath it, lit like blurred shapes set to plus-lighter
  vec3 horizonGradient(vec2 uv, float time) {
    float x = uv.x - 0.5;
    float t = time;
    float rise = 0.42 * u_scale;

    float body = rise + 0.15 * sin(x * 2.6 + t + 0.7) + 0.04 * sin(x * 5.3 - t * 2.0);
    float hot = rise * 0.32 + 0.1 * sin(x * 2.1 - t + 2.2) + 0.03 * sin(x * 4.7 + t * 2.0);

    // the width of each smoothstep is the blur radius
    float glow = (1.0 - smoothstep(-0.3, 0.34, uv.y - body));
    float core = (1.0 - smoothstep(-0.2, 0.26, uv.y - hot));
    glow *= glow;
    core *= core;

    vec3 color = mix(u_color2, u_color2 * 0.6, uv.y);
    color = mix(color, u_color1, glow);
    color += u_color1 * glow * core * 0.35;
    color += u_color3 * core;

    return clamp(color, 0.0, 1.0);
  }

  vec3 shade(int type, vec2 uv, float time) {
    if (type == 0) return linearGradient(uv, time);
    if (type == 1) return conicGradient(uv, time);
    if (type == 2) return animatedGradient(uv, time);
    if (type == 3) return waveGradient(uv, time);
    if (type == 4) return silkGradient(uv, time);
    if (type == 5) return smokeGradient(uv, time);
    if (type == 6) return stripeGradient(uv, time);
    if (type == 7) return meshGradient(uv, time);
    if (type == 8) return auroraGradient(uv, time);
    if (type == 9) return eclipseGradient(uv, time);
    if (type == 10) return causticsGradient(uv, time);
    if (type == 11) return nebulaGradient(uv, time);
    if (type == 12) return raysGradient(uv, time);
    if (type == 13) return topoGradient(uv, time);
    if (type == 14) return glassGradient(uv, time);
    if (type == 15) return foldGradient(uv, time);
    if (type == 16) return halftoneGradient(uv, time);
    if (type == 17) return prismGradient(uv, time);
    if (type == 18) return dunesGradient(uv, time);
    if (type == 19) return horizonGradient(uv, time);
    return animatedGradient(uv, time);
  }

  // @Main
  void main() {
    vec2 uv = vUv;
    float time = u_loopPhase * TAU;

    // pointer lens: pull the sample point toward the pointer so the pattern
    // swells underneath it
    if (u_pointer.z > 0.001) {
      vec2 d = uv - u_pointer.xy;
      d.x *= u_resolution.x / max(u_resolution.y, 1.0);
      float lens = exp(-dot(d, d) * 7.0) * u_pointer.z;
      uv -= (uv - u_pointer.xy) * lens * 0.4;
    }

    vec3 color = shade(u_type, uv, time);

    // while a type change is in flight the old pattern dissolves into the
    // new one along a noise front instead of a flat cross-fade
    if (u_mix < 0.999) {
      vec3 from = shade(u_prevType, uv, time);
      float front = vfbm3(centered(uv) * 2.5 + 3.0);
      float k = smoothstep(0.0, 1.0, clamp(u_mix * 1.7 - front * 0.7, 0.0, 1.0));
      color = mix(from, color, k);
    }

    if (u_noise > 0.001) {
      float grain = noise(vUv * 200.0);
      color *= (1.0 - u_noise * 0.4 + u_noise * grain * 0.4);
    }

    fragColor = vec4(color, 1.0);
  }
`;
      GRADIENT_TYPES = ["linear", "conic", "animated", "wave", "silk", "smoke", "stripe", "mesh", "aurora", "eclipse", "caustics", "nebula", "rays", "topo", "glass", "fold", "halftone", "prism", "dunes", "horizon"];
      GRADIENT_PRESETS = {
        "cosmic": {
          "colors": [
            [
              70,
              50,
              220
            ],
            [
              160,
              150,
              255
            ],
            [
              6,
              6,
              28
            ]
          ],
          "speed": 0.4,
          "scale": 1.2,
          "type": "silk",
          "noise": 0.1
        },
        "matrix": {
          "colors": [
            [
              4,
              44,
              48
            ],
            [
              2,
              8,
              14
            ],
            [
              40,
              230,
              180
            ]
          ],
          "speed": 0.8,
          "scale": 1,
          "type": "silk",
          "noise": 0.12
        },
        "electric": {
          "colors": [
            [
              14,
              82,
              255
            ],
            [
              130,
              220,
              255
            ],
            [
              255,
              255,
              255
            ]
          ],
          "speed": 0.9,
          "scale": 2,
          "type": "animated",
          "noise": 0.16
        },
        "inferno": {
          "colors": [
            [
              10,
              16,
              60
            ],
            [
              255,
              110,
              30
            ],
            [
              255,
              225,
              180
            ]
          ],
          "speed": 0.9,
          "scale": 1.1,
          "type": "wave",
          "noise": 0.2
        },
        "mystic": {
          "colors": [
            [
              170,
              170,
              255
            ],
            [
              6,
              6,
              30
            ],
            [
              40,
              40,
              160
            ]
          ],
          "speed": 0.7,
          "scale": 1.8,
          "type": "smoke",
          "noise": 0.16
        },
        "cyber": {
          "colors": [
            [
              20,
              70,
              230
            ],
            [
              4,
              8,
              30
            ],
            [
              110,
              220,
              255
            ]
          ],
          "speed": 0.9,
          "scale": 2,
          "type": "silk",
          "noise": 0.2
        },
        "neon": {
          "colors": [
            [
              255,
              90,
              20
            ],
            [
              8,
              10,
              30
            ],
            [
              30,
              90,
              255
            ]
          ],
          "speed": 0.6,
          "scale": 1.6,
          "type": "animated",
          "noise": 0.18
        },
        "plasma": {
          "colors": [
            [
              255,
              80,
              20
            ],
            [
              40,
              4,
              10
            ],
            [
              255,
              190,
              90
            ]
          ],
          "speed": 0.6,
          "scale": 1.2,
          "type": "silk",
          "noise": 0.18
        },
        "dream": {
          "colors": [
            [
              110,
              165,
              255
            ],
            [
              255,
              200,
              160
            ],
            [
              240,
              238,
              255
            ]
          ],
          "speed": 0.5,
          "scale": 1,
          "type": "mesh",
          "noise": 0.06
        },
        "borealis": {
          "colors": [
            [
              60,
              220,
              200
            ],
            [
              4,
              8,
              30
            ],
            [
              70,
              110,
              255
            ]
          ],
          "speed": 0.5,
          "scale": 1.2,
          "type": "aurora",
          "noise": 0.1
        },
        "magma": {
          "colors": [
            [
              255,
              90,
              20
            ],
            [
              8,
              10,
              36
            ],
            [
              255,
              225,
              170
            ]
          ],
          "speed": 0.6,
          "scale": 1.2,
          "type": "eclipse",
          "noise": 0.14
        },
        "lagoon": {
          "colors": [
            [
              20,
              150,
              190
            ],
            [
              4,
              40,
              80
            ],
            [
              190,
              255,
              245
            ]
          ],
          "speed": 0.6,
          "scale": 1,
          "type": "caustics",
          "noise": 0.08
        },
        "andromeda": {
          "colors": [
            [
              50,
              70,
              230
            ],
            [
              6,
              6,
              24
            ],
            [
              255,
              140,
              70
            ]
          ],
          "speed": 0.5,
          "scale": 1,
          "type": "nebula",
          "noise": 0.1
        },
        "cathedral": {
          "colors": [
            [
              255,
              150,
              60
            ],
            [
              8,
              12,
              40
            ],
            [
              255,
              236,
              200
            ]
          ],
          "speed": 0.6,
          "scale": 1,
          "type": "rays",
          "noise": 0.12
        },
        "atlas": {
          "colors": [
            [
              24,
              70,
              190
            ],
            [
              8,
              20,
              64
            ],
            [
              255,
              170,
              90
            ]
          ],
          "speed": 0.5,
          "scale": 1,
          "type": "topo",
          "noise": 0.06
        },
        "reeded": {
          "colors": [
            [
              30,
              80,
              235
            ],
            [
              6,
              14,
              56
            ],
            [
              255,
              120,
              50
            ]
          ],
          "speed": 0.6,
          "scale": 1,
          "type": "glass",
          "noise": 0.1
        },
        "maelstrom": {
          "colors": [
            [
              30,
              60,
              200
            ],
            [
              6,
              8,
              30
            ],
            [
              150,
              215,
              255
            ]
          ],
          "speed": 0.5,
          "scale": 1,
          "type": "fold",
          "noise": 0.12
        },
        "newsprint": {
          "colors": [
            [
              16,
              24,
              64
            ],
            [
              243,
              236,
              222
            ],
            [
              240,
              80,
              30
            ]
          ],
          "speed": 0.6,
          "scale": 1,
          "type": "halftone",
          "noise": 0
        },
        "spectrum": {
          "colors": [
            [
              255,
              90,
              30
            ],
            [
              40,
              90,
              255
            ],
            [
              120,
              210,
              255
            ]
          ],
          "speed": 0.5,
          "scale": 1,
          "type": "prism",
          "noise": 0.1
        },
        "sahara": {
          "colors": [
            [
              244,
              132,
              62
            ],
            [
              26,
              16,
              50
            ],
            [
              255,
              226,
              176
            ]
          ],
          "speed": 0.6,
          "scale": 1,
          "type": "dunes",
          "noise": 0.14
        },
        "twilight": {
          "colors": [
            [
              91,
              61,
              245
            ],
            [
              5,
              4,
              14
            ],
            [
              244,
              236,
              255
            ]
          ],
          "speed": 0.5,
          "scale": 1,
          "type": "horizon",
          "noise": 0.12
        },
        "mono": {
          "colors": [
            [
              235,
              235,
              235
            ],
            [
              10,
              10,
              10
            ],
            [
              120,
              120,
              120
            ]
          ],
          "speed": 0.5,
          "scale": 1.4,
          "type": "smoke",
          "noise": 0.18
        }
      };
    }
  });

  // src/renderer/surface/generator.js
  var SURFACE_DEFAULTS, SURFACE_PARAMS, SURFACE_GROUPS, SURFACE_COLORS, surfaceGenerator, RING_DEFAULTS, RING_PARAMS, RING_GROUPS, RING_COLORS, ringGenerator, GRADFLOW_EFFECTS, GRADFLOW_GENERATORS;
  var init_generator = __esm({
    "src/renderer/surface/generator.js"() {
      init_gradflow_presets();
      SURFACE_DEFAULTS = {
        amp: 0.3,
        freq: 0.9,
        warp: 1.2,
        pitch: 9,
        dist: 3.2,
        layers: 4,
        bright: 0.8,
        sheen: 45,
        soft: 0.55,
        milk: 0.15,
        roll: 0,
        width: 20,
        depth: 5,
        yaw: -14,
        bandW: 1.3,
        bandH: 0.3,
        bandY: -0.1
      };
      SURFACE_PARAMS = [
        { name: "amp", label: "Amplitude", min: 0.05, max: 1.6, step: 0.01, value: SURFACE_DEFAULTS.amp, group: "shape" },
        { name: "freq", label: "Frequency", min: 0.4, max: 4, step: 0.01, value: SURFACE_DEFAULTS.freq, group: "shape" },
        { name: "warp", label: "Warp", min: 0, max: 3, step: 0.01, value: SURFACE_DEFAULTS.warp, group: "shape" },
        { name: "pitch", label: "Camera pitch", min: 2, max: 40, step: 0.5, value: SURFACE_DEFAULTS.pitch, group: "camera" },
        { name: "dist", label: "Distance", min: 1, max: 9, step: 0.01, value: SURFACE_DEFAULTS.dist, group: "camera" },
        { name: "yaw", label: "Yaw", min: -70, max: 70, step: 0.5, value: SURFACE_DEFAULTS.yaw, group: "camera" },
        { name: "roll", label: "Rotation", min: -30, max: 30, step: 0.5, value: SURFACE_DEFAULTS.roll, group: "camera" },
        { name: "width", label: "Sheet width", min: 6, max: 30, step: 0.5, value: SURFACE_DEFAULTS.width, group: "camera" },
        { name: "depth", label: "Depth", min: 1.5, max: 12, step: 0.1, value: SURFACE_DEFAULTS.depth, group: "camera" },
        { name: "layers", label: "Layers", min: 1, max: 5, step: 1, value: SURFACE_DEFAULTS.layers, group: "look" },
        { name: "bright", label: "Brightness", min: 0.2, max: 2.6, step: 0.01, value: SURFACE_DEFAULTS.bright, group: "look" },
        { name: "sheen", label: "Sheen", min: 4, max: 160, step: 1, value: SURFACE_DEFAULTS.sheen, group: "look" },
        { name: "soft", label: "Softness", min: 0.05, max: 1.2, step: 0.01, value: SURFACE_DEFAULTS.soft, group: "look" },
        { name: "milk", label: "Milkiness", min: 0, max: 1, step: 0.01, value: SURFACE_DEFAULTS.milk, group: "look" },
        { name: "bandW", label: "Band width", min: 0.5, max: 3, step: 0.01, value: SURFACE_DEFAULTS.bandW, group: "frame" },
        { name: "bandH", label: "Band height", min: 0.15, max: 0.9, step: 0.01, value: SURFACE_DEFAULTS.bandH, group: "frame" },
        { name: "bandY", label: "Band offset", min: -0.6, max: 0.6, step: 0.01, value: SURFACE_DEFAULTS.bandY, group: "frame" }
      ];
      SURFACE_GROUPS = [
        { id: "shape", label: "Shape", open: true },
        { id: "camera", label: "Camera", open: false },
        { id: "look", label: "Look", open: false },
        { id: "frame", label: "Framing", open: false }
      ];
      SURFACE_COLORS = [
        "#07030d",
        // shadow
        "#2a1050",
        // deep body
        "#7b46d6",
        // crest
        "#f6ebff",
        // specular
        "#0a0612",
        // extra dark, keeps six-slot palettes intact
        "#c9a8ff"
        // extra light
      ];
      surfaceGenerator = {
        id: "surface-satin",
        name: "Satin Sheet",
        sub: "Surface field \xB7 grazed light",
        backend: "surface",
        colors: SURFACE_COLORS.slice(),
        params: SURFACE_PARAMS,
        groups: SURFACE_GROUPS
      };
      RING_DEFAULTS = {
        /* radius as a fraction of frame height. Measured from the reference: the
           lit rim sits at ~102 px of a 600 px frame = 0.17. The shader's p.y spans
           exactly 1.0 over the full height, so the radius in shader units is that
           same fraction. */
        radius: 0.163,
        /* measured core half-width: ~5 px of 600 = 0.0083 of height -> 0.017 of the
           half-height unit. Kept slightly wider so it survives at small previews. */
        thickness: 5e-3,
        glow: 2.6,
        // outward halo width, in core half-widths
        innerGlow: 0.42,
        // inward halo, deliberately tighter than the outside
        bright: 0.8,
        spin: 1,
        pulse: 0.1,
        tilt: 1,
        bgLevel: 0.3,
        /* organic deformation: values fitted from the reference still */
        wobble: 0,
        wobbleSpin: 1
      };
      RING_PARAMS = [
        { name: "radius", label: "Radius", min: 0.06, max: 0.55, step: 5e-3, value: RING_DEFAULTS.radius, group: "ring" },
        { name: "thickness", label: "Thickness", min: 2e-3, max: 0.06, step: 5e-4, value: RING_DEFAULTS.thickness, group: "ring" },
        { name: "glow", label: "Glow", min: 1, max: 40, step: 0.5, value: RING_DEFAULTS.glow, group: "ring" },
        { name: "tilt", label: "Tilt", min: 0.55, max: 1, step: 0.01, value: RING_DEFAULTS.tilt, group: "ring" },
        { name: "innerGlow", label: "Inner glow", min: 0.1, max: 1, step: 0.01, value: RING_DEFAULTS.innerGlow, group: "ring" },
        { name: "wobble", label: "Wobble", min: 0, max: 1.6, step: 0.01, value: RING_DEFAULTS.wobble, group: "ring" },
        { name: "wobbleSpin", label: "Wobble drift", min: -2, max: 2, step: 1, value: RING_DEFAULTS.wobbleSpin, group: "ring" },
        { name: "bright", label: "Brightness", min: 0.1, max: 4, step: 0.01, value: RING_DEFAULTS.bright, group: "ringLight" },
        { name: "pulse", label: "Pulse", min: 0, max: 0.6, step: 0.01, value: RING_DEFAULTS.pulse, group: "ringLight" },
        { name: "spin", label: "Spin", min: -2, max: 2, step: 1, value: RING_DEFAULTS.spin, group: "ringLight" },
        { name: "bgLevel", label: "Backdrop", min: 0, max: 2, step: 0.01, value: RING_DEFAULTS.bgLevel, group: "ringBg" }
      ];
      RING_GROUPS = [
        { id: "ring", label: "Geometry", open: true },
        { id: "ringLight", label: "Light", open: true },
        { id: "ringBg", label: "Backdrop", open: false }
      ];
      RING_COLORS = [
        "#0c0724",
        // backdrop indigo, matched to the reference
        "#3fc4ff",
        // cool stop (cyan)
        "#eaf4ff",
        // hot core white
        "#8a3cff",
        // warm stop (violet)
        "#0a0620",
        "#e0d4ff"
      ];
      ringGenerator = {
        id: "surface-ring",
        name: "Glow Ring",
        sub: "Eclipse ring \xB7 angular tint",
        backend: "surface",
        surfaceMode: "ring",
        /* The ring is one closed cycle by construction, so the export is always
           exactly one loop; an in/out window has no meaning and the control is
           disabled in the UI. */
        exactLoop: true,
        fixedWindow: true,
        colors: RING_COLORS.slice(),
        params: RING_PARAMS,
        groups: RING_GROUPS
      };
      GRADFLOW_EFFECTS = {
        linear: ["Linear", "\u7EBF\u6027\u6E10\u53D8", "dream", 16],
        conic: ["Conic", "\u65CB\u8F6C\u6E10\u53D8", "spectrum", 18],
        animated: ["Flow", "\u6D41\u52A8\u6E10\u53D8", "electric", 14],
        wave: ["Wave", "\u53E0\u6D6A", "inferno", 18],
        silk: ["Silk", "\u6D41\u5149\u4E1D\u7EF8", "cosmic", 16],
        smoke: ["Smoke", "\u6D41\u70DF", "mystic", 16],
        stripe: ["Stripe", "\u6D41\u52A8\u6761\u7EB9", "cyber", 14],
        mesh: ["Mesh", "\u7F51\u683C\u6E10\u53D8", "dream", 18],
        aurora: ["Aurora", "\u6781\u5149", "borealis", 20],
        eclipse: ["Eclipse", "\u65E5\u98DF", "magma", 40],
        caustics: ["Caustics", "\u6C34\u5149\u7126\u6563", "lagoon", 20],
        nebula: ["Nebula", "\u661F\u4E91", "andromeda", 22],
        rays: ["Light Rays", "\u5149\u675F", "cathedral", 20],
        topo: ["Topography", "\u7B49\u9AD8\u7EBF", "atlas", 20],
        glass: ["Fluted Glass", "\u957F\u8679\u73BB\u7483", "reeded", 20],
        fold: ["Fold", "\u6298\u5149", "maelstrom", 18],
        halftone: ["Halftone", "\u534A\u8C03\u7F51\u70B9", "newsprint", 18],
        prism: ["Prism", "\u68F1\u955C", "spectrum", 18],
        dunes: ["Dunes", "\u6C99\u4E18", "sahara", 22],
        horizon: ["Horizon", "\u5730\u5E73\u7EBF", "twilight", 20]
      };
      GRADFLOW_GENERATORS = GRADIENT_TYPES.map((type2) => {
        const [name, zh, presetName, period] = GRADFLOW_EFFECTS[type2];
        const preset = GRADIENT_PRESETS[presetName];
        const colors = preset.colors.map((rgb) => "#" + rgb.map((channel) => channel.toString(16).padStart(2, "0")).join(""));
        const eclipse = type2 === "eclipse";
        return {
          id: eclipse ? "gradflow" : "gradflow-" + type2,
          name,
          zh,
          sub: "GradFlow",
          backend: "gradflow",
          type: type2,
          period,
          exactLoop: true,
          fixedWindow: true,
          colors: [colors[2], ...colors, colors[0], colors[1]],
          params: [
            { name: "scale", label: "Scale", min: 0.4, max: 3, step: 0.01, value: preset.scale },
            { name: "noise", label: "Grain", min: 0, max: 0.5, step: 0.01, value: eclipse ? 0.06 : preset.noise }
          ]
        };
      });
    }
  });

  // src/renderer/surface/backend.js
  var STAGE_PADDING, MAX_PREVIEW_WIDTH, SurfaceBackend, SURFACE_GENERATORS;
  var init_backend = __esm({
    "src/renderer/surface/backend.js"() {
      init_engine();
      init_generator();
      STAGE_PADDING = 0;
      MAX_PREVIEW_WIDTH = 1600;
      SurfaceBackend = class {
        constructor(opts) {
          opts = opts || {};
          this.backend = this;
          this.container = opts.container;
          this.mode = opts.mode || "surface";
          this.renderer = null;
          this.canvas = null;
          this.colorList = null;
          this.params = {};
        }
        /** Insert the canvas into a host element and instantiate the renderer. */
        mount() {
          if (this.renderer) return this;
          const canvas = document.createElement("canvas");
          canvas.className = "surface-canvas";
          this.container.appendChild(canvas);
          this.canvas = canvas;
          this.renderer = new SurfaceRenderer(canvas, { ssaa: 2, mode: this.mode });
          return this;
        }
        get mounted() {
          return !!this.renderer;
        }
        /**
         * Set the logical render surface. The composition of the surface is tied to
         * this size, exactly like the color4bg generators, so the editor calls it
         * only when the *composition* changes (aspect preset), never on window
         * resize. CSS handles the on-screen size.
         */
        setSurface(width, height) {
          if (!this.renderer) return;
          this.renderer.setSize(width, height);
        }
        /** Size the surface from the preview box's laid-out pixel size. */
        fitToBox(box2) {
          if (!this.renderer || !box2) return null;
          const rect = box2.getBoundingClientRect();
          const availW = Math.max(2, rect.width - STAGE_PADDING);
          const availH = Math.max(2, rect.height - STAGE_PADDING);
          if (availW < 2 || availH < 2) return null;
          const aspect = availW / availH;
          let w = Math.min(availW * (window.devicePixelRatio || 1), MAX_PREVIEW_WIDTH);
          let h = w / aspect;
          w = Math.round(w);
          h = Math.round(h);
          this.setSurface(w, h);
          return { width: w, height: h };
        }
        setColors(list) {
          if (!this.renderer) return;
          this.colorList = list ? list.slice() : null;
          if (list && list.length) this.renderer.setColors(list);
        }
        setParams(values) {
          if (!this.renderer) return;
          this.params = Object.assign({}, values);
          this.renderer.setParams(this.params);
        }
        setParam(key, value) {
          this.params[key] = value;
          if (this.renderer) this.renderer.setParam(key, value);
        }
        setDuration(seconds) {
          if (this.renderer) this.renderer.setDuration(seconds);
        }
        /**
         * Render by frame index.
         *
         * The divisor must be the fps the caller counts in: the preview ticks at
         * PREVIEW_FPS (60), but an export may be 24/25/30/50/60. Hard-coding 60
         * here made a 30fps export treat frame 240 as 4.0s instead of 8.0s, which
         * put the clip half a cycle out and produced a visible seam.
         */
        renderFromFrame(frame, fps) {
          if (!this.renderer) return;
          this.renderer.render(frame / (fps || 60));
        }
        render(seconds) {
          if (this.renderer) this.renderer.render(seconds);
        }
        /** Source canvas for PNG/MP4 — same contract as `bg.gl.canvas`. */
        captureCanvas() {
          return this.canvas;
        }
        /** Grow the drawing buffer for export without re-deriving the composition.
         *  The shader's framing is resolution independent, so a plain resize keeps
         *  the preview picture and only adds pixels. */
        growTo(width, height) {
          if (!this.renderer) return;
          this.renderer.setSize(width, height);
        }
        destroy() {
          if (this.renderer) {
            const gl = this.renderer.gl;
            try {
              this.renderer.destroy();
            } catch (_) {
            }
            gl?.getExtension("WEBGL_lose_context")?.loseContext();
            this.renderer = null;
          }
          if (this.canvas && this.canvas.parentNode) {
            this.canvas.parentNode.removeChild(this.canvas);
          }
          this.canvas = null;
        }
      };
      SURFACE_GENERATORS = [surfaceGenerator, ringGenerator, ...GRADFLOW_GENERATORS];
    }
  });

  // src/renderer/surface/gradflow-backend.js
  var TYPE_INDEX, VERT, GradFlowBackend;
  var init_gradflow_backend = __esm({
    "src/renderer/surface/gradflow-backend.js"() {
      init_gradflow_presets();
      TYPE_INDEX = Object.fromEntries(GRADIENT_TYPES.map((t, i) => [t, i]));
      VERT = `#version 300 es
precision highp float;
in vec2 position;
out vec2 vUv;
void main() {
  vUv = position * 0.5 + 0.5;
  gl_Position = vec4(position, 0.0, 1.0);
}
`;
      GradFlowBackend = class {
        constructor({ container, type: type2 }) {
          this.backend = this;
          this.kind = "gradflow";
          this.container = container;
          this.type = type2;
          this.canvas = null;
          this.params = {};
          this.freeRun = false;
        }
        mount() {
          if (this.gl) return this;
          const canvas = document.createElement("canvas");
          canvas.className = "surface-canvas";
          this.container.appendChild(canvas);
          this.canvas = canvas;
          const gl = canvas.getContext("webgl2", {
            alpha: false,
            antialias: false,
            depth: false,
            powerPreference: "high-performance",
            preserveDrawingBuffer: true
          });
          if (!gl) throw new Error("WebGL2 required");
          const compile = (type2, src) => {
            const sh = gl.createShader(type2);
            gl.shaderSource(sh, src);
            gl.compileShader(sh);
            if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
              throw new Error("GradFlow shader: " + gl.getShaderInfoLog(sh));
            }
            return sh;
          };
          const prog = gl.createProgram();
          gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
          gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, GRADIENT_SHADER));
          gl.linkProgram(prog);
          if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
            throw new Error("GradFlow link: " + gl.getProgramInfoLog(prog));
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
          const attr = gl.getAttribLocation(prog, "position");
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
          this.colors = list.slice(1, 4).map((color) => {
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
        fitToBox(box2) {
          if (!this.gl || !box2) return null;
          const rect = box2.getBoundingClientRect();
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
          const phase = this.freeRun ? seconds / dur : (seconds % dur + dur) % dur / dur;
          const { scale: scale6, noise } = this.params;
          gl.viewport(0, 0, this.w, this.h);
          gl.useProgram(this.prog.program);
          const u = this.prog.u;
          gl.uniform1f(u.u_loopPhase, phase);
          gl.uniform3fv(u.u_color1, this.colors[0]);
          gl.uniform3fv(u.u_color2, this.colors[1]);
          gl.uniform3fv(u.u_color3, this.colors[2]);
          gl.uniform1f(u.u_scale, scale6);
          gl.uniform1i(u.u_type, TYPE_INDEX[this.type]);
          gl.uniform1i(u.u_prevType, TYPE_INDEX[this.type]);
          gl.uniform1f(u.u_mix, 1);
          gl.uniform1f(u.u_noise, noise);
          gl.uniform2f(u.u_resolution, this.w, this.h);
          gl.uniform3f(u.u_pointer, 0.5, 0.5, 0);
          gl.bindVertexArray(this.vao);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
          gl.bindVertexArray(null);
        }
        destroy() {
          this.gl?.getExtension("WEBGL_lose_context")?.loseContext();
          if (this.canvas && this.canvas.parentNode) {
            this.canvas.parentNode.removeChild(this.canvas);
          }
          this.canvas = null;
          this.gl = null;
        }
      };
    }
  });

  // src/renderer/surface/labels.js
  var PARAM_I18N_EXTRA, SURFACE_GEN_I18N, SURFACE_GROUP_I18N;
  var init_labels = __esm({
    "src/renderer/surface/labels.js"() {
      PARAM_I18N_EXTRA = {
        Grain: "\u9897\u7C92",
        Amplitude: "\u8D77\u4F0F",
        Frequency: "\u6CE2\u957F",
        Warp: "\u626D\u8F6C",
        "Camera pitch": "\u673A\u4F4D\u4FEF\u89D2",
        Distance: "\u8DDD\u79BB",
        Yaw: "\u6A2A\u6446",
        Rotation: "\u65CB\u8F6C",
        "Sheet width": "\u9762\u5BBD",
        Depth: "\u666F\u6DF1",
        Layers: "\u5C42\u6570",
        Brightness: "\u4EAE\u5EA6",
        Sheen: "\u5149\u6CFD",
        Softness: "\u67D4\u548C",
        Milkiness: "\u5976\u611F",
        "Band width": "\u5185\u5BB9\u5BBD\u5EA6",
        "Band height": "\u5185\u5BB9\u9AD8\u5EA6",
        "Band offset": "\u5185\u5BB9\u4F4D\u7F6E",
        /* ring / eclipse */
        Radius: "\u534A\u5F84",
        Thickness: "\u7C97\u7EC6",
        Glow: "\u5149\u6655",
        Tilt: "\u692D\u5706\u5EA6",
        Pulse: "\u8109\u52A8",
        Spin: "\u6D41\u8F6C",
        Backdrop: "\u80CC\u666F\u4EAE\u5EA6",
        "Inner glow": "\u5185\u6655",
        Wobble: "\u5F62\u53D8",
        "Wobble drift": "\u5F62\u53D8\u6F02\u79FB"
      };
      SURFACE_GEN_I18N = {
        /* same 「宾语 + 动作」 subtitle voice as the rest of the catalogue */
        "surface-satin": { name: "\u7F0E\u9762\u63A0\u5149", sub: "\u7EF8\u9762\u660E\u6697\u63A0\u8FC7" },
        "surface-ring": { name: "\u5149\u73AF\u6D41\u8F6C", sub: "\u73AF\u4E0A\u5149\u8272\u65CB\u52A8" }
      };
      SURFACE_GROUP_I18N = {
        Shape: "\u5F62\u6001",
        Camera: "\u673A\u4F4D",
        Look: "\u8D28\u611F",
        Framing: "\u6784\u56FE",
        Geometry: "\u51E0\u4F55",
        Light: "\u5149",
        Backdrop: "\u80CC\u666F"
      };
    }
  });

  // src/renderer/app.js
  var require_app = __commonJS({
    "src/renderer/app.js"() {
      init_color_influence();
      init_palette_slots();
      init_generator_categories();
      init_color4bg();
      init_mp4_muxer();
      init_i18n();
      init_palettes();
      init_normalize();
      init_backend();
      init_gradflow_backend();
      init_labels();
      function presetColors(category, name) {
        const cat = PALETTE_CATEGORIES.find((c) => c.name === category);
        const p = cat?.palettes.find((x) => x.name === name);
        if (!p) return null;
        const six = p.colors.slice(0, 6);
        while (six.length < 6) six.push(p.colors[six.length % p.colors.length]);
        return six;
      }
      var PALETTES = {
        vivid: ["#F00911", "#F3AA00", "#F6EE0B", "#39E90D", "#195ED2", "#F00911"],
        pastel: ["#D1ADFF", "#98D69B", "#FAE390", "#FFACD8", "#7DD5FF", "#D1ADFF"],
        pastelglossy: ["#FE8BFC", "#BD9FFB", "#8EDBFD", "#C4F5EF", "#E7F9FE", "#E9FFE0"],
        blue: ["#007FFE", "#3099FE", "#60B2FE", "#90CCFE", "#C0E5FE", "#F0FFFE"],
        deep: ["#0F0B2C", "#1C193E", "#453E55", "#112D4A", "#0B1E3E", "#02101D"]
      };
      var GENERATORS = [
        {
          id: "ambient-light",
          name: "Ambient Light",
          sub: "Curl noise \xB7 RTT",
          cls: AmbientLightBg,
          colors: presetColors("Black", "Shades Of Dark Blue") || PALETTES.deep,
          params: [
            { name: "speed", label: "Speed", min: 1, max: 10, step: 1, value: 1 },
            { name: "pattern scale", label: "Scale", min: 0, max: 1, step: 0.05, value: 1 },
            { name: "edge blur", label: "Blur", min: 0, max: 1, step: 0.01, value: 0 },
            { name: "brightness", label: "Shape", min: 0, max: 1.2, step: 0.01, value: 0.2 },
            { name: "darkness", label: "Background", min: 0, max: 1, step: 0.01, value: 0 }
          ]
        },
        {
          id: "aesthetic-fluid",
          name: "Aesthetic Fluid",
          sub: "Fluid gradient \xB7 RTT",
          cls: AestheticFluidBg,
          colors: presetColors("Red", "Red Monotone") || PALETTES.pastel,
          params: [{ name: "scale", label: "Scale", min: 0.01, max: 0.3, step: 0.01, value: 0.15 }]
        },
        {
          id: "abstract-shape",
          name: "Abstract Shape",
          sub: "Noise shape",
          cls: AbstractShapeBg,
          colors: presetColors("Black", "Cold & Dark") || PALETTES.blue,
          params: [
            { name: "noise", label: "Noise", min: 0, max: 0.5, step: 0.01, value: 0.1 },
            { name: "wavy", label: "Wavy", min: 0, max: 20, step: 1, value: 10 }
          ]
        },
        {
          id: "big-blob",
          name: "Big Blob",
          sub: "Soft blob",
          cls: BigBlobBg,
          colors: presetColors("Black", "Black-Purple Gradient") || PALETTES.pastel,
          params: []
        },
        {
          id: "blur-dot",
          name: "Blur Dot",
          sub: "Soft dots",
          cls: BlurDotBg,
          colors: presetColors("Black and White", "It\u2019s In Black & White") || PALETTES.pastelglossy,
          params: []
        },
        {
          id: "blur-gradient",
          name: "Blur Gradient",
          sub: "Soft gradient",
          cls: BlurGradientBg,
          colors: presetColors("Blue", "Dark Ocean Waters") || PALETTES.pastelglossy,
          params: [{ name: "noise", label: "Noise", min: 0, max: 0.5, step: 0.01, value: 0.1 }]
        },
        {
          id: "chaos-waves",
          name: "Chaos Waves",
          sub: "Wave field",
          cls: ChaosWavesBg,
          colors: presetColors("Green", "Dark Grass") || PALETTES.pastel,
          params: [
            { name: "noise", label: "Noise", min: 0, max: 0.5, step: 0.01, value: 0.1 },
            { name: "speed", label: "Speed", min: 1, max: 20, step: 1, value: 1 }
          ]
        },
        {
          id: "curve-gradient",
          name: "Curve Gradient",
          sub: "Curved bands",
          cls: CurveGradientBg,
          colors: presetColors("Red", "Dark Reds Sample") || PALETTES.pastelglossy,
          params: [
            { name: "noise", label: "Noise", min: 0, max: 0.5, step: 0.01, value: 0.1 },
            { name: "speed", label: "Speed", min: 1, max: 20, step: 1, value: 1 },
            { name: "scale", label: "Scale", min: 0.01, max: 4, step: 0.01, value: 1 }
          ]
        },
        {
          id: "grid-array",
          name: "Grid Array",
          sub: "Animated grid",
          cls: GridArrayBg,
          colors: presetColors("Blue", "Dark Blue Monotone") || PALETTES.blue,
          params: [
            { name: "scale", label: "Scale", min: 1, max: 200, step: 1, value: 100 },
            { name: "u_w", label: "Width", min: 0.1, max: 0.99, step: 0.01, value: 0.8 },
            { name: "u_h", label: "Height", min: 0.1, max: 0.99, step: 0.01, value: 0.8 },
            { name: "amplitude", label: "Amplitude", min: 0, max: 5, step: 0.01, value: 0.5 },
            { name: "radius", label: "Radius", min: 0, max: 1, step: 0.01, value: 0.1 },
            { name: "borderwidth", label: "Border", min: 0.01, max: 0.1, step: 0.01, value: 0.01 },
            { name: "rotateCanvas", label: "Rotate canvas", min: 0, max: 360, step: 1, value: 0 },
            { name: "rotateUnit", label: "Rotate unit", min: 0, max: 360, step: 1, value: 0 },
            { name: "speed", label: "Speed", min: 1, max: 10, step: 1, value: 5 }
          ]
        },
        {
          id: "random-cubes",
          name: "Random Cubes",
          sub: "Cubes",
          cls: RandomCubesBg,
          colors: presetColors("Black", "Shades Of Indigo") || PALETTES.pastelglossy,
          params: []
        },
        {
          id: "step-gradient",
          name: "Step Gradient",
          sub: "Band steps",
          cls: StepGradientBg,
          colors: presetColors("Black", "Black-Purple Gradient") || PALETTES.pastel,
          params: []
        },
        {
          id: "swirling-curves",
          name: "Swirling Curves",
          sub: "Curve field",
          cls: SwirlingCurvesBg,
          colors: presetColors("Black", "Cold & Dark") || PALETTES.pastelglossy,
          params: [
            { name: "noise", label: "Noise", min: 0, max: 0.5, step: 0.01, value: 0.1 },
            { name: "speed", label: "Speed", min: 0.1, max: 5, step: 0.01, value: 1 },
            { name: "density", label: "Density", min: 100, max: 2e3, step: 100, value: 1500 },
            { name: "scale", label: "Scale", min: 0.1, max: 50, step: 0.1, value: 8 }
          ]
        },
        {
          id: "triangles-mosaic",
          name: "Triangles Mosaic",
          sub: "Triangle field",
          cls: TrianglesMosaicBg,
          colors: presetColors("Green", "Trees In The Amazon") || PALETTES.pastel,
          params: [
            { name: "noise", label: "Noise", min: 0, max: 0.5, step: 0.01, value: 0.1 },
            { name: "speed", label: "Speed", min: 1, max: 10, step: 1, value: 10 }
          ]
        },
        {
          id: "wavy-waves",
          name: "Wavy Waves",
          sub: "Wave bands",
          cls: WavyWavesBg,
          colors: presetColors("Blue", "Shades Of Dark Blue") || PALETTES.pastelglossy,
          params: []
        }
      ].concat(SURFACE_GENERATORS);
      var GENERATOR_PRIORITY = [
        "ambient-light",
        // 环境光
        "aesthetic-fluid",
        // 唯美流体
        "big-blob",
        // 大色团
        "blur-dot",
        // 模糊圆点
        "blur-gradient",
        // 模糊渐变
        "gradflow",
        // 日食
        "surface-ring"
        // 光环
      ];
      (function orderGenerators() {
        const rank = new Map(GENERATOR_PRIORITY.map((id, i) => [id, i]));
        const before = GENERATORS.slice();
        const pinned = GENERATOR_PRIORITY.map((id) => before.find((g) => g.id === id)).filter(Boolean);
        const rest = before.filter((g) => !rank.has(g.id));
        GENERATORS.length = 0;
        GENERATORS.push(...pinned, ...rest);
      })();
      var SCENE_PRESETS = [
        {
          id: "black-red",
          image: "./scenes/black-red.jpg",
          generator: "blur-gradient",
          zh: "\u9ED1\u7EA2\u6A21\u7CCA\u80CC\u666F",
          en: "Black-red blurred background",
          themeZh: "\u9ED1\u7EA2",
          themeEn: "black-and-red",
          colors: ["#ff000d", "#2b1e90", "#09001f", "#040f00"],
          params: { noise: 0.1 },
          seed: 94634
        },
        {
          id: "blue-ambient",
          image: "./scenes/blue-ambient.jpg",
          generator: "ambient-light",
          zh: "\u84DD\u8272\u6C1B\u56F4\u5149\u80CC\u666F",
          en: "Blue ambient light background",
          themeZh: "\u84DD\u8272",
          themeEn: "blue",
          colors: ["#007ffe", "#3099fe", "#60b2fe", "#90ccfe", "#c0e5fe", "#f0fffe"],
          params: { speed: 1, "pattern scale": 1, "edge blur": 0, brightness: 0.2, darkness: 0 },
          seed: 1e3
        },
        {
          id: "black-blur",
          image: "./scenes/black-blur.jpg",
          generator: "blur-gradient",
          zh: "\u9ED1\u8272\u6A21\u7CCA\u6E10\u53D8\u80CC\u666F",
          en: "Black blur gradient background",
          themeZh: "\u9ED1\u8272",
          themeEn: "black",
          colors: ["#212832", "#3f4659", "#8592a7", "#17181c"],
          params: { noise: 0.1 },
          seed: 94634
        },
        {
          id: "red-blur",
          image: "./scenes/red-blur.jpg",
          generator: "blur-gradient",
          zh: "\u7EA2\u8272\u6A21\u7CCA\u6E10\u53D8\u80CC\u666F",
          en: "Red blur gradient background",
          themeZh: "\u7EA2\u8272",
          themeEn: "red",
          colors: ["#ff6601", "#ffae00", "#ff2e2e", "#cb000a"],
          params: { noise: 0.1 },
          seed: 94634
        }
      ];
      var PREVIEW_FPS = 60;
      var SURFACE_LOOP_SECONDS = 6;
      function gradflowPeriodForSpeed(speed) {
        const sv = Number.isFinite(speed) ? speed : 0.5;
        const p = 20 / Math.max(0.1, Math.min(2, sv));
        return Math.round(Math.max(10, Math.min(45, p)));
      }
      var MAX_SECONDS = 60;
      var MAX_PIXELS = 3840 * 2160;
      var state = {
        generator: "aesthetic-fluid",
        lang: "zh",
        colors: [],
        seed: 1e3,
        params: {},
        previewFrame: 0,
        playing: true,
        exporting: false,
        transform: { rotation: 0, scale: 1 },
        paletteCategory: "Pastel",
        favorites: [],
        recent: [],
        customPalettes: [],
        customScenes: [],
        lightnessOffset: 0,
        saturationOffset: 0,
        /* which inspector groups the user has expanded; per generator id */
        groupOpen: {}
      };
      var previewBg = null;
      var previewBackend = null;
      var previewRaf = null;
      var lastNow = 0;
      var acc = 0;
      var $ = (id) => document.getElementById(id);
      var els = {
        generatorList: $("generator-list"),
        colorRow: $("color-row"),
        random: $("btn-random"),
        seed: $("seed"),
        stage: $("stage"),
        frame: $("preview-frame"),
        badge: $("preview-badge"),
        play: $("btn-play"),
        scrub: $("scrub"),
        time: $("time-label"),
        params: $("params"),
        preset: $("preset"),
        width: $("exp-w"),
        height: $("exp-h"),
        fps: $("exp-fps"),
        bitrate: $("exp-bitrate"),
        inPoint: $("in-point"),
        outPoint: $("out-point"),
        loop: $("loop-mode"),
        fade: $("fade"),
        fadeRow: $("fade-row"),
        summary: $("export-summary"),
        progressBar: $("progress-bar"),
        progressText: $("progress-text"),
        status: $("status"),
        exportBtn: $("btn-export"),
        pngBtn: $("btn-png"),
        rot: $("rot"),
        rotOut: $("rot-out"),
        paletteBtn: $("btn-palettes"),
        paletteModal: $("palette-modal"),
        paletteCats: $("palette-cats"),
        paletteGrid: $("palette-grid"),
        paletteClose: $("palette-close"),
        sceneBtn: $("btn-scenes"),
        sceneModal: $("scene-modal"),
        sceneGrid: $("scene-grid"),
        sceneCustomGrid: $("scene-custom-grid"),
        sceneClose: $("scene-close"),
        langSlider: $("lang-slider"),
        lightUp: $("btn-light-up"),
        lightDown: $("btn-light-down"),
        lightVal: $("light-val"),
        satUp: $("btn-sat-up"),
        satDown: $("btn-sat-down"),
        satVal: $("sat-val"),
        savePaletteBtn: $("btn-save-palette"),
        saveSceneBtn: $("btn-save-scene"),
        nameModal: $("name-modal"),
        nameInput: $("name-input"),
        nameOk: $("name-ok"),
        nameCancel: $("name-cancel"),
        nameTitle: $("name-title")
      };
      var colorInfluence = $("color-influence") ? new ColorInfluence($("color-influence"), $("color-influence-note"), $("color-playback-note"), getColorProbeState, makeColorProbe) : null;
      var hoveredColor;
      var focusedColor;
      var pinnedColor;
      function selectColorInfluence() {
        colorInfluence?.show(hoveredColor ?? focusedColor ?? pinnedColor);
        for (const locate of els.colorRow.querySelectorAll(".color-locate")) {
          locate.setAttribute("aria-pressed", String(Number(locate.dataset.slot) === pinnedColor));
        }
      }
      function clearColorSelection() {
        hoveredColor = focusedColor = pinnedColor = void 0;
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
        if (state.lang !== "zh") return g.name;
        return GEN_I18N[g.id]?.name || SURFACE_GEN_I18N[g.id]?.name || g.zh || g.name;
      }
      function genSub(g) {
        if (state.lang !== "zh") return g.sub;
        return GEN_I18N[g.id]?.sub || SURFACE_GEN_I18N[g.id]?.sub || g.sub;
      }
      function paramLabel(p) {
        if (state.lang !== "zh") return p.label;
        return PARAM_I18N[p.label] || PARAM_I18N_EXTRA[p.label] || p.label;
      }
      function groupLabel(label) {
        if (state.lang !== "zh") return label;
        return SURFACE_GROUP_I18N[label] || label;
      }
      var lastStatus = { key: "ready", params: {}, kind: "" };
      function setStatusKey(key, params = {}, kind = "") {
        lastStatus = { key, params, kind };
        els.status.textContent = t(key, params);
        els.status.className = "status" + (kind ? " " + kind : "");
      }
      function translateError(err) {
        const msg = err?.message || String(err);
        const map = {
          "An export is already running.": "alreadyExporting",
          "No H.264 encoder configuration supported on this machine.": "noEncoder",
          "Width and height must be at least 64.": "minSize",
          "Resolution exceeds the 3840 \xD7 2160 pixel budget.": "pixelBudget",
          "Duration must be between 1 and 60 seconds.": "durationRange",
          "Direct save is unavailable.": "directSave"
        };
        return map[msg] ? t(map[msg]) : msg;
      }
      function stopLibraryLoop(bg) {
        bg.loop = true;
        bg._update = () => {
        };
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
          gl?.getExtension("WEBGL_lose_context")?.loseContext();
        }
      }
      function renderBgFrame(bg, frame, stretch = cycleStretch()) {
        bg.frame = frame / stretch;
        if (typeof bg._animate === "function") bg._animate();
        if (bg.isRenderTarget && bg.rttPlane && bg.rttCamera) {
          bg.gl.clearColor(0, 0, 0, 1);
          bg.renderer.render({ scene: bg.rttPlane, camera: bg.rttCamera, target: bg.rtt });
        }
        bg.gl.clearColor(0, 0, 0, 1);
        bg.renderer.render({ scene: bg.scene, camera: bg.camera });
        bg.gl.finish();
      }
      function renderAnyFrame(target, frame) {
        if (target && target.backend) {
          target.backend.renderFromFrame(frame);
          return;
        }
        if (target) renderBgFrame(target, frame);
      }
      function sourceCanvasOf(target) {
        if (!target) return null;
        if (target.backend) return target.backend.captureCanvas();
        return target.gl ? target.gl.canvas : null;
      }
      function setColorsOn(target, colors) {
        if (!target) return;
        if (target.backend) {
          target.backend.setColors(colors);
          return;
        }
        try {
          target.colors(colors.slice());
        } catch (_) {
        }
      }
      function applyPreviewPalette() {
        const target = previewBg || previewBackend;
        setColorsOn(target, state.colors);
        if (!target || state.playing) return;
        if (target.img) {
          const redraw = () => {
            if (target === previewBg && !state.playing) renderAnyFrame(target, state.previewFrame);
          };
          target.img.decode().then(() => requestAnimationFrame(redraw)).catch(() => {
          });
        } else {
          renderAnyFrame(target, state.previewFrame);
        }
      }
      function getColorProbeState() {
        const target = previewBg || previewBackend;
        const source = sourceCanvasOf(target);
        if (!source?.width || state.playing || state.exporting || document.hidden || document.querySelector(".modal.open, dialog[open]")) return null;
        return {
          gen: currentGen(),
          target,
          source,
          colors: state.colors.slice(),
          params: { ...state.params },
          seed: state.seed,
          stretch: cycleStretch(),
          duration: loopPeriodOf(),
          frame: state.previewFrame
        };
      }
      function makeColorProbe({ gen, target, source, colors, seed: seed2 }) {
        const host = document.createElement("div");
        host.id = "color-probe-stage";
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
            probe = createBgPreserved(gen.cls, { dom: host.id, colors: colors.slice(), seed: seed2, loop: true });
            stopLibraryLoop(probe);
            probe.resize = () => {
            };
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
              if (seed2 !== snapshot.seed) {
                seed2 = snapshot.seed;
                probe.reset(seed2);
                frameKey = void 0;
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
      function isBackendGen(gen) {
        return gen && (gen.backend === "surface" || gen.backend === "gradflow");
      }
      function createBackendFor(gen, container) {
        if (gen.backend === "gradflow") {
          return new GradFlowBackend({ container, type: gen.type });
        }
        return new SurfaceBackend({ container, mode: gen.surfaceMode || "surface" });
      }
      function makeSurfacePreview(gen) {
        const backend = createBackendFor(gen, els.stage);
        backend.mount();
        const box2 = els.frame;
        const size = backend.fitToBox(box2);
        if (!size) {
          requestAnimationFrame(() => {
            if (previewBackend !== backend) return;
            const retry = backend.fitToBox(els.frame);
            if (retry) backend.render(state.previewFrame / PREVIEW_FPS);
          });
        }
        if (typeof backend.onColorsChanged === "function" || gen.backend === "gradflow") {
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
        els.scrub.value = "0";
        requestAnimationFrame(() => requestAnimationFrame(() => {
          if (previewBackend !== backend) return;
          backend.render(0);
          updateTimeUI();
        }));
        if (!new URLSearchParams(location.search).has("live")) startPreviewLoop();
      }
      function makePreviewBg() {
        colorInfluence?.resetProbe();
        syncScrubRange(currentGen());
        if (previewBg) {
          clearPreviewPin();
          try {
            destroyColorBackground(previewBg);
          } catch (_) {
          }
          previewBg = null;
        }
        if (previewBackend) {
          try {
            previewBackend.destroy();
          } catch (_) {
          }
          previewBackend = null;
        }
        els.stage.innerHTML = "";
        const gen = currentGen();
        if (isBackendGen(gen)) {
          makeSurfacePreview(gen);
          return;
        }
        const bg = new gen.cls({
          dom: "stage",
          colors: state.colors.slice(),
          seed: state.seed,
          loop: true
        });
        const livePreview = new URLSearchParams(location.search).has("live");
        if (!livePreview) stopLibraryLoop(bg);
        bg.loop = true;
        for (const p of gen.params) {
          try {
            bg.update(p.name, state.params[p.name]);
          } catch (_) {
          }
        }
        previewBg = bg;
        const surface = capturePreviewSize(bg.gl && bg.gl.canvas);
        if (surface && surface.width > 0) {
          pinPreview(bg, surface.width, surface.height);
        }
        applyPreviewTransform();
        state.previewFrame = 0;
        els.scrub.value = "0";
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
        const step = 1e3 / PREVIEW_FPS;
        const tick = (now) => {
          previewRaf = requestAnimationFrame(tick);
          if (!previewBg && !previewBackend || !state.playing || state.exporting) {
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
        els.time.textContent = t("seconds", { s: seconds.toFixed(2) });
        els.scrub.value = String(Math.min(state.previewFrame, Number(els.scrub.max)));
      }
      var generatorScope = "all";
      function renderGeneratorList(revealSelection = true) {
        const { generatorList } = els;
        const filter = $("generator-search");
        const query = filter?.value.trim().toLowerCase() || "";
        const scope = GENERATOR_CATEGORIES.find((category) => category.id === generatorScope);
        const visible = GENERATORS.filter((g) => {
          if (scope && !scope.effects.includes(g.id)) return false;
          return [g.name, genName(g), genSub(g), g.type, g.id, g.zh, g.id === "gradflow" ? "\u65E5\u8680" : ""].some((term) => term?.toLowerCase().includes(query));
        });
        const scrollLeft = generatorList.scrollLeft;
        const focusedEffect = generatorList.contains(document.activeElement) ? document.activeElement.dataset.generator : "";
        generatorList.replaceChildren();
        for (const g of visible) {
          const btn = document.createElement("button");
          const selected = g.id === state.generator;
          btn.type = "button";
          btn.dataset.generator = g.id;
          btn.className = "gen-item" + (selected ? " active" : "");
          btn.setAttribute("aria-pressed", String(selected));
          btn.title = genName(g) + " \xB7 " + genSub(g);
          btn.innerHTML = `
      <span class="gen-thumb" style="background:${g.colors[2]};">
        <img src="./thumbs/${g.id}.webp" alt="" loading="lazy" decoding="async" draggable="false" width="576" height="324" />
      </span>
      <span class="gen-meta"><span class="gen-name">${genName(g)}</span><br><span class="gen-sub">${genSub(g)}</span></span>
    `;
          btn.addEventListener("click", () => setGenerator(g.id));
          generatorList.appendChild(btn);
          if (g.id === focusedEffect) btn.focus({ preventScroll: true });
        }
        if (!filter) return;
        filter.placeholder = state.lang === "zh" ? "\u641C\u7D22\u751F\u6210\u5668" : "Search generators";
        filter.setAttribute("aria-label", filter.placeholder);
        $("generator-count").textContent = query || scope ? visible.length + " / " + GENERATORS.length : String(GENERATORS.length);
        $("generator-empty").hidden = visible.length > 0;
        generatorList.hidden = visible.length === 0;
        $("generator-scopes").replaceChildren();
        for (const category of [{ id: "all", zh: "\u5168\u90E8", en: "All" }, ...GENERATOR_CATEGORIES]) {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.textContent = category[state.lang];
          btn.setAttribute("aria-pressed", String(generatorScope === category.id));
          btn.addEventListener("click", () => {
            generatorScope = category.id;
            renderGeneratorList(false);
            $("generator-scopes").querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
          });
          $("generator-scopes").appendChild(btn);
        }
        generatorList.scrollLeft = revealSelection ? scrollLeft : 0;
        if (revealSelection) {
          const active = generatorList.querySelector(".active");
          if (active) {
            const item = active.getBoundingClientRect();
            const rail = generatorList.getBoundingClientRect();
            if (item.left < rail.left || item.right > rail.right) {
              active.scrollIntoView({ block: "nearest", inline: "nearest" });
            }
          }
        }
        for (const id of ["prev", "next"]) $(id).disabled = visible.length === 0;
      }
      function hexToHsl(hex) {
        const m = /^#?([0-9a-f]{6})$/i.exec(String(hex).trim());
        if (!m) return null;
        const int = parseInt(m[1], 16);
        const r = (int >> 16 & 255) / 255;
        const g = (int >> 8 & 255) / 255;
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
        const hue = (h % 1 + 1) % 1;
        const sat = Math.min(1, Math.max(0, s));
        const lig = Math.min(1, Math.max(0, l));
        const q = lig < 0.5 ? lig * (1 + sat) : lig + sat - lig * sat;
        const p = 2 * lig - q;
        const conv = (t2) => {
          let v = t2;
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
        return "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("");
      }
      var LIGHT_STEP = 0.04;
      var SAT_STEP = 0.06;
      var OFFSET_LIMIT = 8;
      function applyColorOffsets(bases) {
        return bases.map((hex) => {
          const hsl = hexToHsl(hex);
          if (!hsl) return hex;
          const l = Math.min(1, Math.max(0, hsl.l + state.lightnessOffset * LIGHT_STEP));
          let sat = hsl.s;
          let lig = l;
          if (state.saturationOffset > 0) {
            const t2 = Math.min(1, state.saturationOffset * SAT_STEP * 1.6);
            sat = Math.min(1, sat + (1 - sat) * t2);
            lig = Math.max(0, lig - t2 * 0.05);
          } else if (state.saturationOffset < 0) {
            const t2 = Math.min(1, Math.abs(state.saturationOffset) * SAT_STEP * 2.2);
            sat = Math.max(0, sat * (1 - t2));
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
        if ($("light-range")) $("light-range").value = state.lightnessOffset;
        if ($("sat-range")) $("sat-range").value = state.saturationOffset;
      }
      function signedInt(n) {
        const v = Math.round(n);
        return v > 0 ? `+${v}` : String(v);
      }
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
          hoveredColor = focusedColor = void 0;
        }
        els.colorRow.dataset.generator = state.generator;
        const gen = currentGen();
        const slots = colorInfluence ? paletteSlots(gen, state.lang) : state.colors.flatMap((_, index) => gen.backend !== "gradflow" || index >= 1 && index <= 3 ? [{ index }] : []);
        els.colorRow.replaceChildren();
        if (colorInfluence) {
          $("palette-unavailable").hidden = slots.length !== 0;
          for (const control of [els.random, els.paletteBtn, els.savePaletteBtn, $("light-range"), $("sat-range")]) {
            control.disabled = slots.length === 0;
          }
          els.colorRow.style.setProperty("--palette-columns", String(Math.max(1, slots.length)));
        }
        for (const [position, { index, label }] of slots.entries()) {
          const color = state.colors[index];
          if (!color) continue;
          const chip = document.createElement("label");
          chip.className = "color-chip";
          chip.style.background = color;
          const input = document.createElement("input");
          input.type = "color";
          input.value = color;
          input.addEventListener("pointerdown", () => pushHistory());
          input.addEventListener("input", () => {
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
          const cell = document.createElement("div");
          cell.className = "color-slot";
          const controlName = label || (state.lang === "en" ? "Color " : "\u989C\u8272 ") + (position + 1);
          input.setAttribute("aria-label", controlName);
          const locate = document.createElement("button");
          locate.type = "button";
          locate.className = "color-locate";
          locate.dataset.slot = index;
          locate.textContent = "\u2316";
          const pinLabel = state.lang === "en" ? "Pin influence" : "\u56FA\u5B9A\u5F71\u54CD\u8303\u56F4";
          locate.title = label ? pinLabel + " \xB7 " + label : pinLabel;
          locate.setAttribute("aria-label", pinLabel + " \xB7 " + controlName);
          locate.addEventListener("click", () => {
            pinnedColor = pinnedColor === index ? void 0 : index;
            selectColorInfluence();
          });
          cell.addEventListener("pointerenter", () => {
            hoveredColor = index;
            selectColorInfluence();
          });
          cell.addEventListener("pointerleave", () => {
            hoveredColor = void 0;
            selectColorInfluence();
          });
          input.addEventListener("focus", () => {
            if (!input.matches(":focus-visible")) return;
            focusedColor = index;
            selectColorInfluence();
          });
          input.addEventListener("blur", () => {
            focusedColor = void 0;
            selectColorInfluence();
          });
          cell.append(chip, locate);
          if (label) {
            const caption = document.createElement("span");
            caption.className = "color-slot-name";
            caption.textContent = label;
            caption.title = label;
            cell.appendChild(caption);
          }
          els.colorRow.appendChild(cell);
        }
        selectColorInfluence();
      }
      function renderParams() {
        const region = $("generator-params-section");
        const gen = currentGen();
        if (region) {
          region.hidden = gen.params.length === 0;
          if (els.params.dataset.generator !== state.generator) {
            region.closest(".inspector").scrollTop = 0;
            els.params.dataset.generator = state.generator;
          }
        }
        els.params.replaceChildren();
        const groups = gen.groups || null;
        const openState = state.groupOpen;
        const makeParam = (p, host) => {
          const wrap = document.createElement("div");
          wrap.className = "param";
          const id = "param-" + p.name.replace(/\s+/g, "-");
          if (p.kind === "select") {
            wrap.innerHTML = `
        <label for="${id}">${paramLabel(p)}</label>
        <select id="${id}"></select>
      `;
            const sel = wrap.querySelector("select");
            for (const opt of p.options) {
              const o = document.createElement("option");
              o.value = String(opt.value);
              o.textContent = opt.label;
              sel.appendChild(o);
            }
            sel.value = String(state.params[p.name]);
            sel.addEventListener("change", () => {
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
          const input = wrap.querySelector("input");
          const out = wrap.querySelector("output");
          input.addEventListener("pointerdown", () => pushHistory());
          input.addEventListener("keydown", (e) => {
            if (e.key.startsWith("Arrow") || e.key === "Home" || e.key === "End") pushHistory();
          });
          input.addEventListener("input", () => {
            const v = Number(input.value);
            state.params[p.name] = v;
            out.textContent = formatParam(v, p.step);
            if (previewBackend) {
              previewBackend.setParam(p.name, v);
            } else if (previewBg) {
              try {
                previewBg.update(p.name, v);
              } catch (_) {
              }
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
          const isOpen = openState[group.id] !== void 0 ? openState[group.id] : group.open;
          const head = document.createElement("button");
          head.type = "button";
          head.className = "param-group-head" + (isOpen ? " open" : "");
          head.innerHTML = `<span>${groupLabel(group.label)}</span><span class="param-group-chevron">${isOpen ? "\u2212" : "+"}</span>`;
          const body = document.createElement("div");
          body.className = "param-group-body";
          body.style.display = isOpen ? "" : "none";
          for (const p of items) makeParam(p, body);
          head.addEventListener("click", () => {
            const next = body.style.display === "none";
            body.style.display = next ? "" : "none";
            openState[group.id] = next;
            head.classList.toggle("open", next);
            head.querySelector(".param-group-chevron").textContent = next ? "\u2212" : "+";
          });
          els.params.appendChild(head);
          els.params.appendChild(body);
        }
      }
      function formatParam(v, step) {
        const decimals = String(step).includes(".") ? Math.min(2, String(step).split(".")[1].length) : 0;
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
        syncWindowFields(gen);
        updateSummary();
        makePreviewBg();
      }
      function syncScrubRange(gen) {
        const g = gen || currentGen();
        const period = loopPeriodOf(g);
        els.scrub.max = String(Math.round((period || MAX_SECONDS) * PREVIEW_FPS));
        els.scrub.value = String(state.previewFrame);
      }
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
      function loopPeriodOf(gen) {
        const g = gen || currentGen();
        if (g.backend === "surface") return SURFACE_LOOP_SECONDS * cycleStretch();
        if (g.backend === "gradflow") {
          const sp = state.params.speed;
          const period = g.type === "eclipse" ? gradflowPeriodForSpeed(sp) : g.period;
          return period * cycleStretch();
        }
        return 0;
      }
      function hasExactLoop(gen) {
        const g = gen || currentGen();
        return !!g.exactLoop || g.backend === "surface";
      }
      function planLoopExport(s, period) {
        if (!period) return s;
        const fps = s.fps;
        const gen = currentGen();
        const cycles = gen.fixedWindow ? 1 : Math.max(1, Math.round(s.duration / period));
        const frames = Math.max(1, Math.round(cycles * period * fps));
        const duration = frames / fps;
        const inPoint = gen.fixedWindow ? 0 : Math.max(0, Math.round(s.inPoint / period) * period);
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
      function syncWindowFields(gen) {
        const fixed = !!(gen || currentGen()).fixedWindow;
        for (const el of [els.inPoint, els.outPoint]) {
          if (!el) continue;
          el.disabled = fixed;
          el.title = fixed ? "\u6B64\u751F\u6210\u5668\u56FA\u5B9A\u5BFC\u51FA\u4E00\u4E2A\u5B8C\u6574\u5FAA\u73AF" : "";
        }
        const field = document.querySelector(".range-field");
        if (field) {
          field.classList.toggle("is-disabled", fixed);
          field.title = fixed ? "\u6B64\u751F\u6210\u5668\u56FA\u5B9A\u5BFC\u51FA\u4E00\u4E2A\u5B8C\u6574\u5FAA\u73AF" : "";
        }
        if (typeof window.__paintRange === "function") window.__paintRange();
      }
      function applyAspect() {
        const s = readSettings();
        els.frame.style.aspectRatio = `${s.width} / ${s.height}`;
        els.badge.textContent = `${s.width} \xD7 ${s.height}`;
      }
      function refreshWorkspace(s) {
        if (!$("gen-title")) return;
        const rate = 1 / cycleStretch();
        $("cycle-stretch").value = String(Math.round(rate * 300));
        const speedText = rate === 1 / 3 ? "\u2153\xD7" : rate === 0.5 ? "\xBD\xD7" : Number(rate.toFixed(3)) + "\xD7";
        $("rate-val").textContent = speedText;
        $("cycle-stretch").setAttribute("aria-valuetext", speedText);
        $("gen-title").textContent = genName(currentGen());
        const cycle = state.lang === "en" ? "Full cycle" : "\u5B8C\u6574\u5468\u671F";
        const period = loopPeriodOf();
        $("cycle").textContent = currentGen().fixedWindow ? cycle + " \xB7 " + formatCycleSeconds(period) + " s" : "";
        $("out-info").textContent = s.width + " \xD7 " + s.height + " \xB7 " + s.fps + " fps";
        document.documentElement.style.setProperty("--picture-ratio", s.width / s.height);
      }
      function formatCycleSeconds(period) {
        return Number(period.toFixed(2)).toLocaleString(state.lang);
      }
      function updateSummary() {
        syncWindowFields();
        let s = readSettings();
        refreshWorkspace(s);
        const period = loopPeriodOf();
        if (period > 0) s = planLoopExport(s, period);
        const pingpong = !s.looped && s.loopMode === "pingpong";
        const outSeconds = pingpong ? s.duration * 2 : s.duration;
        const frames = Math.round(s.duration * s.fps);
        const outFrames = pingpong ? frames * 2 - 1 : frames;
        const mb = s.bitrate * outSeconds / 8;
        let loopLine;
        if (s.looped) {
          const summary = s.cycles + " \xD7 " + formatCycleSeconds(s.duration / s.cycles) + " s";
          loopLine = state.lang === "en" ? summary + " \xB7 Exact loop" : summary + " \xB7 \u7CBE\u786E\u5FAA\u73AF";
        } else {
          const loopKey = s.loopMode === "crossfade" ? "loopCrossfade" : s.loopMode === "pingpong" ? "loopPingpong" : "loopCut";
          loopLine = t("summaryLoop", { loop: t(loopKey) });
          if (s.loopMode === "crossfade") loopLine += t("summaryFade", { fade: s.fade.toFixed(1) });
        }
        els.summary.innerHTML = [
          t("summaryOutput", { seconds: outSeconds.toFixed(2), frames: outFrames }),
          loopLine,
          t("summarySize", { mb: mb.toFixed(1), bitrate: s.bitrate })
        ].join("<br>");
        els.fadeRow.style.display = !s.looped && s.loopMode === "crossfade" ? "grid" : "none";
        if (els.loop) els.loop.disabled = s.looped;
      }
      function applyPreset() {
        const v = els.preset.value;
        if (v === "custom") {
          if ($("gen-title")) els.width.focus();
          return;
        }
        const [w, h] = v.split("x").map(Number);
        els.width.value = w;
        els.height.value = h;
        applyAspect();
        updateSummary();
        makePreviewBg();
      }
      function coverScale(width, height, degrees) {
        const r = degrees * Math.PI / 180;
        const c = Math.abs(Math.cos(r));
        const s = Math.abs(Math.sin(r));
        return Math.max((width * c + height * s) / width, (width * s + height * c) / height);
      }
      function applyPreviewTransform() {
        const canvas = els.stage.querySelector("canvas");
        if (!canvas) return;
        const s = readSettings();
        const factor = coverScale(s.width, s.height, state.transform.rotation) * state.transform.scale;
        canvas.style.transformOrigin = "50% 50%";
        const transform = `rotate(${state.transform.rotation}deg) scale(${factor})`;
        canvas.style.transform = transform;
        if (colorInfluence) $("color-influence").style.transform = transform;
      }
      function setTransform(rotation, scale6) {
        state.transform.rotation = ((Number(rotation) || 0) % 360 + 360) % 360;
        state.transform.scale = scale6 === void 0 || scale6 === null ? 1 : Number(scale6);
        els.rot.value = String(state.transform.rotation);
        els.rotOut.textContent = `${state.transform.rotation}\xB0`;
        applyPreviewTransform();
      }
      function makeTransformCanvas(source, width, height, rotation, scale6, reuse) {
        if (rotation === 0 && scale6 === 1 && source.width === width && source.height === height) return source;
        const out = reuse || document.createElement("canvas");
        out.width = width;
        out.height = height;
        const ctx = out.getContext("2d", { alpha: false });
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.fillStyle = "#000";
        ctx.fillRect(0, 0, width, height);
        ctx.translate(width / 2, height / 2);
        ctx.rotate(rotation * Math.PI / 180);
        const factor = coverScale(width, height, rotation) * scale6;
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
        if (typeof VideoEncoder === "undefined") {
          throw new Error("Hardware video encoding is unavailable in this build.");
        }
        const pixels = width * height;
        const candidates = pixels > 1920 * 1080 ? ["avc1.640034", "avc1.640033", "avc1.640032", "avc1.640028", "avc1.4D4033"] : ["avc1.640028", "avc1.4D4028", "avc1.640033", "avc1.42E01E"];
        for (const codec of candidates) {
          try {
            const support = await VideoEncoder.isConfigSupported({
              codec,
              width,
              height,
              bitrate: bitrate * 1e6,
              framerate: fps
            });
            if (support.supported) return codec;
          } catch (_) {
          }
        }
        throw new Error("No H.264 encoder configuration supported on this machine.");
      }
      function createBgPreserved(Cls, params) {
        const orig = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function(type2, attrs) {
          if (type2 === "webgl" || type2 === "webgl2" || type2 === "experimental-webgl") {
            attrs = Object.assign({}, attrs, { preserveDrawingBuffer: true });
          }
          return orig.call(this, type2, attrs);
        };
        try {
          return new Cls(params);
        } finally {
          HTMLCanvasElement.prototype.getContext = orig;
        }
      }
      async function exportMP4(options = {}) {
        if (state.exporting) throw new Error("An export is already running.");
        let s = readSettings();
        const stretch = cycleStretch();
        const period = loopPeriodOf();
        if (period > 0) s = planLoopExport(s, period);
        const width = even(s.width);
        const height = even(s.height);
        if (width < 64 || height < 64) throw new Error("Width and height must be at least 64.");
        if (width * height > MAX_PIXELS) throw new Error("Resolution exceeds the 3840 \xD7 2160 pixel budget.");
        if (!s.looped && (s.duration <= 0 || s.duration > MAX_SECONDS)) {
          throw new Error("Duration must be between 1 and 60 seconds.");
        }
        state.exporting = true;
        els.exportBtn.disabled = true;
        els.progressBar.style.width = "0%";
        setStatusKey("preparing");
        const gen = currentGen();
        const reference = previewPixelSize();
        const buildWidth = Math.max(2, Math.round(reference.width));
        const buildHeight = Math.max(2, Math.round(buildWidth * height / width));
        const stage = document.createElement("div");
        stage.id = "export-stage";
        stage.style.cssText = `position:fixed;left:-20000px;top:0;width:${buildWidth}px;height:${buildHeight}px;`;
        document.body.appendChild(stage);
        let bg = null;
        let exportBackend = null;
        let encoder = null;
        let muxer = null;
        const tail = [];
        const transformCanvas = document.createElement("canvas");
        const rotation = state.transform.rotation;
        const zoom = state.transform.scale;
        const cleanup = () => {
          for (const b of tail) {
            try {
              b.close();
            } catch (_) {
            }
          }
          tail.length = 0;
          if (encoder && encoder.state !== "closed") {
            try {
              encoder.close();
            } catch (_) {
            }
          }
          if (bg) {
            try {
              destroyColorBackground(bg);
            } catch (_) {
            }
          }
          if (exportBackend) {
            try {
              exportBackend.destroy();
            } catch (_) {
            }
          }
          stage.remove();
          state.exporting = false;
          els.exportBtn.disabled = false;
        };
        try {
          if (isBackendGen(gen)) {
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
              dom: "export-stage",
              colors: state.colors.slice(),
              seed: state.seed,
              loop: true
            });
            stopLibraryLoop(bg);
            bg.loop = true;
            for (const p of gen.params) {
              try {
                bg.update(p.name, state.params[p.name]);
              } catch (_) {
              }
            }
            await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
            growToOutput(bg, width, height);
          }
          const bitrate = s.bitrate;
          const codec = await pickCodec(width, height, s.fps, bitrate);
          muxer = new Muxer({
            target: new ArrayBufferTarget(),
            video: { codec: "avc", width, height, frameRate: s.fps },
            fastStart: "in-memory"
          });
          encoder = new VideoEncoder({
            output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
            error: (e) => {
              throw e;
            }
          });
          encoder.configure({
            codec,
            width,
            height,
            bitrate: bitrate * 1e6,
            framerate: s.fps,
            latencyMode: "quality",
            avc: { format: "avc" }
          });
          const renderExportFrame = (frameIndex, freeRun) => {
            if (exportBackend) {
              exportBackend.freeRun = !!freeRun;
              exportBackend.renderFromFrame(frameIndex, PREVIEW_FPS);
              exportBackend.freeRun = false;
              return exportBackend.captureCanvas();
            }
            renderBgFrame(bg, frameIndex, stretch);
            return bg.gl.canvas;
          };
          const totalFrames = s.totalFrames ? s.totalFrames : Math.max(1, Math.round(s.duration * s.fps));
          const periodic = s.looped && s.exactLoop;
          const fadeFrames = !periodic && s.loopMode === "crossfade" ? Math.max(1, Math.min(totalFrames - 1, Math.round(s.fade * s.fps))) : 0;
          for (let k = 0; k < fadeFrames; k++) {
            const animTime = s.inPoint + s.duration + k / s.fps;
            const tailCanvas = renderExportFrame(animTime * PREVIEW_FPS, true);
            const tailSource = makeTransformCanvas(tailCanvas, width, height, rotation, zoom, transformCanvas);
            tail.push(await createImageBitmap(tailSource));
            setProgress(0, totalFrames, "prerenderTail");
          }
          const blend = document.createElement("canvas");
          blend.width = width;
          blend.height = height;
          const blendCtx = blend.getContext("2d", { alpha: false });
          const pingpong = !s.looped && s.loopMode === "pingpong";
          const outputFrames = pingpong ? totalFrames * 2 - 1 : totalFrames;
          for (let i = 0; i < outputFrames; i++) {
            const srcIndex = pingpong ? i < totalFrames ? i : totalFrames * 2 - 2 - i : i;
            const t2 = srcIndex / s.fps;
            const frameCanvas = renderExportFrame((s.inPoint + t2) * PREVIEW_FPS);
            let source = makeTransformCanvas(frameCanvas, width, height, rotation, zoom, transformCanvas);
            if (fadeFrames > 0 && i < fadeFrames) {
              blendCtx.globalAlpha = 1;
              blendCtx.drawImage(tail[i], 0, 0, width, height);
              blendCtx.globalAlpha = i / fadeFrames;
              blendCtx.drawImage(source, 0, 0, width, height);
              blendCtx.globalAlpha = 1;
              source = blend;
            }
            const frame = new VideoFrame(source, {
              timestamp: Math.round(i * 1e6 / s.fps),
              duration: Math.round(1e6 / s.fps)
            });
            encoder.encode(frame, { keyFrame: i % (s.fps * 2) === 0 });
            frame.close();
            if (encoder.encodeQueueSize > 6) {
              await new Promise((r) => setTimeout(r, 0));
            }
            if (i % 3 === 0) {
              setProgress(i + 1, outputFrames, "encodingFrame", { i: i + 1, total: outputFrames });
              await new Promise((r) => setTimeout(r, 0));
            }
          }
          setStatusKey("finalizing");
          await encoder.flush();
          encoder.close();
          encoder = null;
          muxer.finalize();
          const buffer = muxer.target.buffer;
          const name = `color4bg-${gen.id}-${width}x${height}-${s.fps}fps-${s.duration.toFixed(1)}s.mp4`;
          let saved = null;
          if (options.autoSavePath) {
            if (!window.desktop?.saveBufferDirect) throw new Error("Direct save is unavailable.");
            await window.desktop.saveBufferDirect(buffer, options.autoSavePath);
            saved = options.autoSavePath;
          } else if (window.desktop?.saveFile) {
            saved = await window.desktop.saveFile(buffer, name);
          }
          setProgress(outputFrames, outputFrames, "done");
          if (saved) {
            setStatusKey("saved", { path: saved }, "ok");
          } else {
            setStatusKey("cancelled");
          }
          return saved;
        } catch (err) {
          console.error(err);
          setStatusKey("exportFailed", { msg: translateError(err) }, "err");
          throw err;
        } finally {
          cleanup();
        }
      }
      async function exportPng() {
        const exportFrame = state.previewFrame;
        const stretch = cycleStretch();
        const s = readSettings();
        const width = even(s.width);
        const height = even(s.height);
        const reference = previewPixelSize();
        const liveH = previewBg && previewBg.canvasH ? previewBg.canvasH : reference.height;
        const buildWidth = Math.max(2, Math.round(reference.width));
        const buildHeight = Math.max(2, liveH);
        const stage = document.createElement("div");
        stage.id = "png-stage";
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
              dom: "png-stage",
              colors: state.colors.slice(),
              seed: state.seed,
              loop: true
            });
            stopLibraryLoop(bg);
            bg.loop = true;
            for (const p of gen.params) {
              try {
                bg.update(p.name, state.params[p.name]);
              } catch (_) {
              }
            }
            await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
            const liveBg = previewBg;
            if (liveBg && liveBg.canvasW && liveBg.canvasH) {
              bg.canvasW = liveBg.canvasW;
              bg.canvasH = liveBg.canvasH;
              bg.canvasRatio = bg.canvasW / bg.canvasH;
              bg.originRatio = liveBg.originRatio || bg.originRatio;
              if (bg.camera && typeof bg.camera.orthographic === "function") {
                bg.camera.orthographic({
                  near: 0.1,
                  far: 10001,
                  left: -bg.canvasW / 2,
                  right: bg.canvasW / 2,
                  bottom: -bg.canvasH / 2,
                  top: bg.canvasH / 2,
                  zoom: liveBg.camera && liveBg.camera.zoom || 1
                });
              }
            }
            renderBgFrame(bg, exportFrame, stretch);
            pngCanvas = bg.gl.canvas;
          }
          const pngSource = makeTransformCanvas(pngCanvas, width, height, state.transform.rotation, state.transform.scale);
          const blob = await new Promise((resolve) => pngSource.toBlob(resolve, "image/png"));
          const buffer = await blob.arrayBuffer();
          const name = `color4bg-${currentGen().id}-${width}x${height}.png`;
          const saved = window.desktop?.saveFile ? await window.desktop.saveFile(buffer, name) : null;
          if (saved) setStatusKey("pngSaved", { path: saved }, "ok");
          else setStatusKey("pngCancelled");
        } catch (e) {
          setStatusKey("exportFailed", { msg: translateError(e) }, "err");
        } finally {
          if (bg) {
            try {
              destroyColorBackground(bg);
            } catch (_) {
            }
          }
          if (pngBackend) {
            try {
              pngBackend.destroy();
            } catch (_) {
            }
          }
          stage.remove();
        }
      }
      var lastProgress = { done: 0, total: 0, key: "", params: {} };
      function setProgress(done, total, key = "", params = {}) {
        lastProgress = { done, total, key, params };
        const pct = total > 0 ? Math.round(done / total * 100) : 0;
        els.progressBar.style.width = pct + "%";
        els.progressText.textContent = key ? t(key, params) : "";
      }
      function updateLangButtons() {
        document.querySelectorAll(".lang-switch button").forEach((btn) => {
          btn.classList.toggle("active", btn.dataset.lang === state.lang);
        });
      }
      function applyLanguage() {
        for (const label of document.querySelectorAll("[data-zh][data-en]")) {
          label.textContent = label.dataset[state.lang];
        }
        document.documentElement.lang = state.lang === "zh" ? "zh-CN" : "en";
        const side = document.querySelector(".sidebar");
        const insp = document.querySelector(".inspector");
        const sideScroll = side ? side.scrollTop : 0;
        const inspScroll = insp ? insp.scrollTop : 0;
        for (const el of document.querySelectorAll("[data-i18n]")) {
          const key = el.getAttribute("data-i18n");
          if (key) el.textContent = t(key);
        }
        els.play.textContent = state.playing ? t("pause") : t("play");
        els.play.title = `${t("pause")} / ${t("play")}`;
        renderGeneratorList();
        renderColors();
        renderParams();
        updateSummary();
        updateTimeUI();
        if (lastStatus.raw) {
          els.status.textContent = lastStatus.raw;
          els.status.className = "status" + (lastStatus.kind ? " " + lastStatus.kind : "");
        } else {
          els.status.textContent = t(lastStatus.key, lastStatus.params);
          els.status.className = "status" + (lastStatus.kind ? " " + lastStatus.kind : "");
        }
        if (lastProgress.key) els.progressText.textContent = t(lastProgress.key, lastProgress.params);
        els.paletteClose.setAttribute("aria-label", t("close"));
        els.sceneClose.setAttribute("aria-label", t("close"));
        if (els.paletteModal.classList.contains("open")) {
          renderPaletteCats();
          renderPaletteGrid();
        }
        if (els.sceneModal.classList.contains("open")) {
          renderSceneGrid();
        }
        updateLangButtons();
        if (window.__syncLangSlider) window.__syncLangSlider();
        if (side) side.scrollTop = sideScroll;
        if (insp) insp.scrollTop = inspScroll;
      }
      function setLanguage(lang) {
        state.lang = lang === "en" ? "en" : "zh";
        try {
          localStorage.setItem("studio.lang", state.lang);
        } catch (_) {
        }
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
        try {
          localStorage.setItem(key, JSON.stringify(value));
        } catch (_) {
        }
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
        const custom = state.customPalettes.map((p) => ({ ...p, category: "__custom", customId: p.id }));
        return [
          { name: "__custom", zh: "\u6211\u7684\u914D\u8272", en: "My palettes", special: true, dot: custom[0]?.colors[0] || "#0071e3", palettes: custom },
          { name: "__favorites", zh: "\u6536\u85CF", en: "Favorites", special: true, dot: "#0071e3", palettes: favorites },
          { name: "__recent", zh: "\u6700\u8FD1\u4F7F\u7528", en: "Recent", special: true, dot: "#6f6a62", palettes: recent },
          ...PALETTE_CATEGORIES
        ];
      }
      function paletteCatLabel(cat) {
        return state.lang === "zh" ? cat.zh || cat.name : cat.en || cat.name;
      }
      function paletteCatDot(cat) {
        return cat.dot || cat.palettes[0]?.colors[0] || "#888";
      }
      function isFavorite(category, name) {
        return state.favorites.some((f) => f.category === category && f.name === name);
      }
      function openPaletteModal() {
        const cats = allPaletteCategories();
        if (!cats.some((c) => c.name === state.paletteCategory)) {
          state.paletteCategory = cats.find((c) => c.name === "Pastel")?.name || cats[0]?.name || "";
        }
        renderPaletteCats();
        renderPaletteGrid();
        els.paletteModal.classList.add("open");
        els.paletteModal.setAttribute("aria-hidden", "false");
        els.paletteClose.setAttribute("aria-label", t("close"));
        els.paletteClose.focus();
      }
      function closePaletteModal() {
        els.paletteModal.classList.remove("open");
        els.paletteModal.setAttribute("aria-hidden", "true");
      }
      function renderPaletteCats() {
        els.paletteCats.innerHTML = "";
        for (const cat of allPaletteCategories()) {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "palette-cat" + (cat.special ? " special" : "") + (cat.name === state.paletteCategory ? " active" : "");
          btn.innerHTML = `<span class="dot" style="background:${paletteCatDot(cat)}"></span><span>${paletteCatLabel(cat)}</span>`;
          btn.addEventListener("click", () => {
            state.paletteCategory = cat.name;
            renderPaletteCats();
            renderPaletteGrid();
          });
          els.paletteCats.appendChild(btn);
        }
      }
      function renderPaletteGrid() {
        els.paletteGrid.innerHTML = "";
        const cat = allPaletteCategories().find((c) => c.name === state.paletteCategory);
        if (!cat) return;
        if (!cat.palettes.length) {
          const empty = document.createElement("div");
          empty.className = "palette-empty";
          empty.textContent = t(cat.name === "__custom" ? "noCustomPalette" : cat.name === "__favorites" ? "noFavorites" : "noRecent");
          els.paletteGrid.appendChild(empty);
          return;
        }
        for (const p of cat.palettes) {
          const category = p.category || cat.name;
          const card = document.createElement("div");
          card.className = "palette-card";
          card.setAttribute("role", "button");
          card.tabIndex = 0;
          const strip = document.createElement("div");
          strip.className = "palette-strip";
          const { id } = currentGen();
          const slots = paletteSlots(currentGen(), state.lang);
          const projected = projectPalette(p, slots, id);
          const swatches = colorInfluence && slots.length ? slots.map((slot) => projected[slot.index]) : p.colors;
          for (const color of swatches) {
            const sw = document.createElement("span");
            sw.style.background = color;
            strip.appendChild(sw);
          }
          const name = document.createElement("div");
          name.className = "palette-name";
          name.textContent = p.name;
          name.title = p.name;
          if (p.customId) {
            const del = document.createElement("button");
            del.type = "button";
            del.className = "preset-remove";
            del.textContent = "\xD7";
            del.title = t("deletePreset");
            del.setAttribute("aria-label", t("deletePreset"));
            del.addEventListener("click", (e) => {
              e.stopPropagation();
              removeCustomPalette(p.customId);
              renderPaletteCats();
              renderPaletteGrid();
            });
            const wrap = document.createElement("div");
            wrap.className = "preset-card-wrap";
            wrap.appendChild(card);
            wrap.appendChild(del);
            card.appendChild(strip);
            card.appendChild(name);
            const applyCustom = () => applyPalette(p, "__custom");
            card.addEventListener("click", applyCustom);
            card.addEventListener("keydown", (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                applyCustom();
              }
            });
            els.paletteGrid.appendChild(wrap);
            continue;
          }
          const fav = isFavorite(category, p.name);
          const star = document.createElement("button");
          star.type = "button";
          star.className = "palette-star" + (fav ? " fav" : "");
          star.textContent = fav ? "\u2605" : "\u2606";
          star.title = t(fav ? "unfavorite" : "favorite");
          star.setAttribute("aria-label", star.title);
          star.addEventListener("click", (e) => {
            e.stopPropagation();
            toggleFavorite(category, p.name);
          });
          card.appendChild(strip);
          card.appendChild(name);
          card.appendChild(star);
          const apply = () => applyPalette(p, category);
          card.addEventListener("click", apply);
          card.addEventListener("keydown", (e) => {
            if (e.key === "Enter" || e.key === " ") {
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
        saveStored("lumina.favorites.v1", state.favorites);
        renderPaletteCats();
        renderPaletteGrid();
      }
      function recordRecent(category, { name, colors, slots, generator }) {
        state.recent = [
          { category, name, colors: colors.slice(), slots, generator },
          ...state.recent.filter((r) => !(r.category === category && r.name === name))
        ].slice(0, 12);
        saveStored("lumina.recent.v1", state.recent);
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
        setStatusKey("paletteApplied", { name: preset.name }, "ok");
      }
      function sceneTitle(scene) {
        return state.lang === "zh" ? scene.zh : scene.en;
      }
      function sceneTheme(scene) {
        return state.lang === "zh" ? scene.themeZh : scene.themeEn;
      }
      function sceneSwatch(colors) {
        const wrap = document.createElement("div");
        wrap.className = "scene-thumb scene-swatch";
        for (const c of colors.slice(0, 6)) {
          const seg = document.createElement("span");
          seg.style.background = c;
          wrap.appendChild(seg);
        }
        return wrap;
      }
      function renderCustomSceneGrid() {
        if (!els.sceneCustomGrid) return;
        els.sceneCustomGrid.innerHTML = "";
        if (!state.customScenes.length) {
          const empty = document.createElement("div");
          empty.className = "scene-empty";
          empty.textContent = t("noCustomScene");
          els.sceneCustomGrid.appendChild(empty);
          return;
        }
        for (const scene of state.customScenes) {
          const card = document.createElement("button");
          card.type = "button";
          card.className = "scene-card";
          const thumb = sceneSwatch(scene.colors);
          const meta = document.createElement("div");
          meta.className = "scene-meta";
          const name = document.createElement("div");
          name.className = "scene-name";
          name.textContent = scene.name;
          const sub = document.createElement("div");
          sub.className = "scene-theme";
          const gen = GENERATORS.find((g) => g.id === scene.generator);
          sub.textContent = `${gen ? genName(gen) : scene.generator} \xB7 ${t("seed")} ${scene.seed}`;
          meta.appendChild(name);
          meta.appendChild(sub);
          card.appendChild(thumb);
          card.appendChild(meta);
          card.addEventListener("click", () => applyScene({
            generator: scene.generator,
            seed: scene.seed,
            colors: scene.colors,
            params: scene.params || {},
            zh: scene.name,
            en: scene.name,
            themeZh: "",
            themeEn: ""
          }));
          const del = document.createElement("button");
          del.type = "button";
          del.className = "preset-remove";
          del.textContent = "\xD7";
          del.title = t("deletePreset");
          del.addEventListener("click", (e) => {
            e.stopPropagation();
            removeCustomScene(scene.id);
            renderCustomSceneGrid();
          });
          const wrap = document.createElement("div");
          wrap.className = "preset-card-wrap";
          wrap.appendChild(card);
          wrap.appendChild(del);
          els.sceneCustomGrid.appendChild(wrap);
        }
      }
      function renderSceneGrid() {
        renderCustomSceneGrid();
        els.sceneGrid.innerHTML = "";
        for (const scene of SCENE_PRESETS) {
          const card = document.createElement("button");
          card.type = "button";
          card.className = "scene-card";
          const img = document.createElement("img");
          img.className = "scene-thumb";
          img.src = scene.image;
          img.alt = sceneTitle(scene);
          img.draggable = false;
          const meta = document.createElement("div");
          meta.className = "scene-meta";
          const name = document.createElement("div");
          name.className = "scene-name";
          name.textContent = sceneTitle(scene);
          const theme = document.createElement("div");
          theme.className = "scene-theme";
          theme.textContent = `${t("theme")} \xB7 ${sceneTheme(scene)}`;
          meta.appendChild(name);
          meta.appendChild(theme);
          card.appendChild(img);
          card.appendChild(meta);
          card.addEventListener("click", () => applyScene(scene));
          els.sceneGrid.appendChild(card);
        }
      }
      function openSceneModal() {
        renderSceneGrid();
        els.sceneModal.classList.add("open");
        els.sceneModal.setAttribute("aria-hidden", "false");
        els.sceneClose.setAttribute("aria-label", t("close"));
        els.sceneClose.focus();
      }
      function closeSceneModal() {
        els.sceneModal.classList.remove("open");
        els.sceneModal.setAttribute("aria-hidden", "true");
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
        setStatusKey("sceneApplied", { name: sceneTitle(scene) }, "ok");
      }
      var CUSTOM_PALETTES_KEY = "lumina.customPalettes.v1";
      var CUSTOM_SCENES_KEY = "lumina.customScenes.v1";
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
      var nameModalResolve = null;
      function askName(titleKey, initial) {
        return new Promise((resolve) => {
          nameModalResolve = resolve;
          els.nameTitle.textContent = t(titleKey);
          els.nameInput.value = initial || "";
          els.nameModal.classList.add("open");
          els.nameModal.setAttribute("aria-hidden", "false");
          els.nameInput.placeholder = t("namePlaceholder");
          setTimeout(() => {
            els.nameInput.focus();
            els.nameInput.select();
          }, 30);
        });
      }
      function closeNameModal(value) {
        els.nameModal.classList.remove("open");
        els.nameModal.setAttribute("aria-hidden", "true");
        const resolve = nameModalResolve;
        nameModalResolve = null;
        if (resolve) resolve(value);
      }
      async function saveCurrentPalette() {
        const name = await askName("nameIt", defaultPresetName());
        if (!name) return;
        const entry = {
          id: "p" + Date.now(),
          name: name.trim().slice(0, 40),
          colors: state.colors.slice(),
          generator: state.generator,
          slots: paletteSlots(currentGen(), state.lang).map(({ index, role }) => ({ index, role }))
        };
        state.customPalettes.unshift(entry);
        persistCustomPalettes();
        setStatusKey("paletteSaved", { name: entry.name }, "ok");
      }
      async function saveCurrentScene() {
        const name = await askName("nameIt", defaultPresetName());
        if (!name) return;
        const entry = {
          id: "s" + Date.now(),
          name: name.trim().slice(0, 40),
          generator: state.generator,
          seed: state.seed,
          colors: state.colors.slice(),
          params: { ...state.params }
        };
        state.customScenes.unshift(entry);
        persistCustomScenes();
        setStatusKey("sceneSaved", { name: entry.name }, "ok");
      }
      function defaultPresetName() {
        const d = /* @__PURE__ */ new Date();
        const pad = (n) => String(n).padStart(2, "0");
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
      var HISTORY_LIMIT = 60;
      var undoStack = [];
      var redoStack = [];
      var historySuspended = false;
      function snapshotState() {
        return JSON.stringify({
          generator: state.generator,
          seed: state.seed,
          colorBases: state.colorBases,
          params: state.params,
          lightnessOffset: state.lightnessOffset,
          saturationOffset: state.saturationOffset,
          rotation: state.transform.rotation,
          inPoint: els.inPoint ? els.inPoint.value : "0",
          outPoint: els.outPoint ? els.outPoint.value : "10",
          loopMode: els.loop ? els.loop.value : "crossfade",
          fade: els.fade ? els.fade.value : "2",
          zoom: state.transform.scale,
          exportW: els.width ? els.width.value : "",
          exportH: els.height ? els.height.value : "",
          fps: els.fps ? els.fps.value : "",
          bitrate: els.bitrate ? els.bitrate.value : "",
          preset: els.preset ? els.preset.value : ""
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
        state.colors = state.colorBases.length ? applyColorOffsets(state.colorBases.slice()) : state.colors;
        const gen = currentGen();
        for (const p of gen.params) {
          if (state.params[p.name] === void 0) state.params[p.name] = p.value;
        }
        if (els.inPoint && snap.inPoint !== void 0) els.inPoint.value = snap.inPoint;
        if (els.outPoint && snap.outPoint !== void 0) els.outPoint.value = snap.outPoint;
        if (els.loop && snap.loopMode) els.loop.value = snap.loopMode;
        if (els.fade && snap.fade !== void 0) els.fade.value = snap.fade;
        if (els.width && snap.exportW) els.width.value = snap.exportW;
        if (els.height && snap.exportH) els.height.value = snap.exportH;
        if (els.fps && snap.fps) els.fps.value = snap.fps;
        if (els.bitrate && snap.bitrate) els.bitrate.value = snap.bitrate;
        if (els.preset && snap.preset) els.preset.value = snap.preset;
        if (typeof window.__paintRange === "function") window.__paintRange();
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
      var preEditSnapshot = null;
      function rememberPreEdit() {
        if (historySuspended) return;
        if (preEditSnapshot) return;
        preEditSnapshot = snapshotState();
      }
      function commitPreEdit() {
        if (historySuspended) return;
        if (!preEditSnapshot) return;
        const snap = preEditSnapshot;
        preEditSnapshot = null;
        if (snap === snapshotState()) return;
        const top = undoStack.length ? undoStack[undoStack.length - 1] : null;
        if (top === snap) return;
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
      function installHistoryHooks() {
        const root = document;
        const INTERACTIVE = 'input, select, textarea, button, [role="slider"]';
        const snapshotFor = (el) => {
          if (!el) return;
          if (historySuspended) return;
          if (el.closest && el.closest(".modal:not(.open)")) return;
          pushHistory();
        };
        root.addEventListener("pointerdown", (e) => {
          if (e.button !== 0) return;
          const el = e.target.closest ? e.target.closest(INTERACTIVE) : null;
          if (!el || el.closest("#undo, #redo, #prev, #next, #output-open, #output-close, #generator-scopes, #generator-search, .color-locate")) return;
          if (el.matches("select")) {
            rememberPreEdit();
          } else {
            snapshotFor(el);
            rememberPreEdit();
          }
        }, true);
        root.addEventListener("keydown", (e) => {
          if (e.metaKey || e.ctrlKey || e.altKey) return;
          const el = document.activeElement;
          if (!el || !el.matches) return;
          if (!el.matches("input, select, textarea")) return;
          if (e.key === "Tab") return;
          snapshotFor(el);
        }, true);
        root.addEventListener("focusin", (e) => {
          const el = e.target;
          if (el && el.matches && el.matches("input, select, textarea")) rememberPreEdit();
        }, true);
        root.addEventListener("change", (e) => {
          if (historySuspended) return;
          const el = e.target;
          if (!el || !el.matches) return;
          if (preEditSnapshot) {
            commitPreEdit();
            return;
          }
          pushHistory();
        }, true);
      }
      function undo() {
        if (!undoStack.length) {
          setStatusKey("nothingToUndo");
          return false;
        }
        const current = snapshotState();
        const prev = undoStack.pop();
        redoStack.push(current);
        restoreState(prev);
        setStatusKey("undoDone");
        return true;
      }
      function redo() {
        if (!redoStack.length) {
          setStatusKey("nothingToRedo");
          return false;
        }
        const current = snapshotState();
        const next = redoStack.pop();
        undoStack.push(current);
        restoreState(next);
        setStatusKey("redoDone");
        return true;
      }
      function initRangeSlider() {
        const track = document.getElementById("range-track");
        const fill = document.getElementById("range-fill");
        const hIn = document.getElementById("range-in");
        const hOut = document.getElementById("range-out");
        const readout = document.getElementById("range-readout");
        const maxLabel = document.getElementById("range-max");
        if (!track || !hIn || !hOut) return;
        const MIN_SPAN = 0.5;
        const MAX = MAX_SECONDS;
        const get = () => ({
          a: Math.max(0, Math.min(MAX, Number(els.inPoint.value) || 0)),
          b: Math.max(0, Math.min(MAX, Number(els.outPoint.value) || MAX))
        });
        const paint = () => {
          const { a, b } = get();
          const pa = a / MAX * 100;
          const pb = b / MAX * 100;
          fill.style.left = pa + "%";
          fill.style.width = pb - pa + "%";
          hIn.style.left = pa + "%";
          hOut.style.left = pb + "%";
          hIn.setAttribute("aria-valuenow", Math.round(a));
          hOut.setAttribute("aria-valuenow", Math.round(b));
          hIn.setAttribute("aria-valuetext", Math.round(a) + "s");
          hOut.setAttribute("aria-valuetext", Math.round(b) + "s");
          if (readout) readout.textContent = Math.round(a) + " \u2013 " + Math.round(b) + "s";
          if (maxLabel) maxLabel.textContent = MAX + "s";
        };
        const commit = (a, b) => {
          a = Math.round(a);
          b = Math.round(b);
          a = Math.max(0, Math.min(a, b - MIN_SPAN));
          b = Math.min(MAX, Math.max(b, a + MIN_SPAN));
          els.inPoint.value = String(a);
          els.outPoint.value = String(b);
          paint();
          updateSummary();
        };
        const startDrag = (handle, which) => (ev) => {
          ev.preventDefault();
          handle.classList.add("dragging");
          handle.setPointerCapture?.(ev.pointerId);
          const rect = track.getBoundingClientRect();
          const at = (clientX) => {
            const t2 = (clientX - rect.left) / Math.max(1, rect.width);
            return Math.round(Math.max(0, Math.min(1, t2)) * MAX);
          };
          const move = (e) => {
            const v = at(e.clientX);
            const { a, b } = get();
            if (which === "in") commit(v, b);
            else commit(a, v);
          };
          pushHistory();
          const up = () => {
            handle.classList.remove("dragging");
            window.removeEventListener("pointermove", move);
            window.removeEventListener("pointerup", up);
          };
          window.addEventListener("pointermove", move);
          window.addEventListener("pointerup", up);
        };
        hIn.addEventListener("pointerdown", startDrag(hIn, "in"));
        hOut.addEventListener("pointerdown", startDrag(hOut, "out"));
        const key = (handle, which) => (e) => {
          const step = e.shiftKey ? 5 : 1;
          let d = 0;
          if (e.key === "ArrowLeft" || e.key === "ArrowDown") d = -step;
          else if (e.key === "ArrowRight" || e.key === "ArrowUp") d = step;
          else return;
          e.preventDefault();
          const { a, b } = get();
          if (which === "in") commit(a + d, b);
          else commit(a, b + d);
        };
        hIn.addEventListener("keydown", key(hIn, "in"));
        hOut.addEventListener("keydown", key(hOut, "out"));
        track.addEventListener("pointerdown", (e) => {
          if (e.target !== track && e.target !== fill) return;
          const rect = track.getBoundingClientRect();
          const v = (e.clientX - rect.left) / Math.max(1, rect.width) * MAX;
          const { a, b } = get();
          if (Math.abs(v - a) <= Math.abs(v - b)) commit(v, b);
          else commit(a, v);
        });
        paint();
        window.__paintRange = paint;
        window.__rangeCommit = commit;
      }
      function bind() {
        const speedControl = $("cycle-stretch");
        if (speedControl) speedControl.addEventListener("input", () => {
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
        $("generator-search")?.addEventListener("input", () => renderGeneratorList(false));
        const outputDialog = $("output");
        if (outputDialog) {
          $("output-open").addEventListener("click", () => outputDialog.showModal());
          $("output-close").addEventListener("click", () => outputDialog.close());
          $("undo").addEventListener("click", undo);
          $("redo").addEventListener("click", redo);
          for (const [id, direction] of [["prev", -1], ["next", 1]]) {
            $(id).addEventListener("click", () => els.generatorList.scrollBy({
              left: direction * els.generatorList.clientWidth * 0.9,
              behavior: "smooth"
            }));
          }
        }
        els.seed.addEventListener("change", () => {
          pushHistory();
          state.seed = Math.max(1, Math.round(Number(els.seed.value) || 1e3));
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
        els.random.addEventListener("click", () => {
          pushHistory();
          commitColorBase(state.colors.map(() => "#" + Math.floor(Math.random() * 16777215).toString(16).padStart(6, "0")));
          renderColors();
          applyPreviewPalette();
        });
        els.paletteBtn.addEventListener("click", openPaletteModal);
        els.paletteClose.addEventListener("click", closePaletteModal);
        els.paletteModal.addEventListener("click", (e) => {
          if (e.target === els.paletteModal) closePaletteModal();
        });
        els.sceneBtn.addEventListener("click", openSceneModal);
        els.sceneClose.addEventListener("click", closeSceneModal);
        els.sceneModal.addEventListener("click", (e) => {
          if (e.target === els.sceneModal) closeSceneModal();
        });
        els.play.addEventListener("click", () => {
          state.playing = !state.playing;
          colorInfluence?.setPlaying(state.playing);
          els.play.textContent = state.playing ? t("pause") : t("play");
        });
        els.rot.addEventListener("pointerdown", () => pushHistory());
        els.rot.addEventListener("input", () => {
          state.transform.rotation = Number(els.rot.value);
          els.rotOut.textContent = `${state.transform.rotation}\xB0`;
          applyPreviewTransform();
        });
        els.scrub.addEventListener("input", () => {
          state.previewFrame = Number(els.scrub.value);
          renderAnyFrame(previewBg || previewBackend, state.previewFrame);
          updateTimeUI();
        });
        for (const el of [els.width, els.height]) {
          el.addEventListener("change", () => {
            els.preset.value = "custom";
            applyAspect();
            updateSummary();
            makePreviewBg();
          });
        }
        els.preset.addEventListener("change", applyPreset);
        for (const el of [els.fps, els.bitrate, els.inPoint, els.outPoint, els.loop, els.fade]) {
          el.addEventListener("input", updateSummary);
          el.addEventListener("change", updateSummary);
        }
        els.exportBtn.addEventListener("click", () => {
          exportMP4().catch(() => {
          });
        });
        els.pngBtn.addEventListener("click", () => {
          exportPng().catch(() => {
          });
        });
        initRangeSlider();
        installHistoryHooks();
        const syncLangSlider = () => {
          const isEn = state.lang === "en";
          els.langSlider.setAttribute("aria-checked", isEn ? "true" : "false");
          els.langSlider.title = isEn ? "English" : "\u4E2D\u6587";
        };
        els.langSlider.addEventListener("click", () => {
          setLanguage(state.lang === "en" ? "zh" : "en");
          syncLangSlider();
        });
        syncLangSlider();
        window.__syncLangSlider = syncLangSlider;
        const themeBtn = document.getElementById("theme-toggle");
        if (themeBtn) {
          const root = document.documentElement;
          const mq = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
          const resolve = (pref) => pref === "day" || pref === "night" ? pref : mq && mq.matches ? "night" : "day";
          const apply = (pref) => {
            root.setAttribute("data-theme-pref", pref);
            root.setAttribute("data-theme", resolve(pref));
            try {
              localStorage.setItem("studio.theme", pref);
            } catch (_) {
            }
            const label = pref === "system" ? "\u8DDF\u968F\u7CFB\u7EDF / Follow system" : pref === "night" ? "\u591C\u95F4 / Dark" : "\u65E5\u95F4 / Light";
            themeBtn.title = label;
            themeBtn.setAttribute("aria-label", label);
          };
          themeBtn.addEventListener("click", () => {
            const cur = root.getAttribute("data-theme-pref") || "system";
            const next = cur === "system" ? "day" : cur === "day" ? "night" : "system";
            apply(next);
          });
          if (mq) {
            const sync = () => {
              if ((root.getAttribute("data-theme-pref") || "system") === "system") {
                root.setAttribute("data-theme", resolve("system"));
              }
            };
            if (mq.addEventListener) mq.addEventListener("change", sync);
            else if (mq.addListener) mq.addListener(sync);
          }
        }
        const nudge = (dLight, dSat) => {
          pushHistory();
          setColorOffsets(state.lightnessOffset + dLight, state.saturationOffset + dSat);
        };
        $("light-range")?.addEventListener("input", (e) => setColorOffsets(Number(e.target.value), state.saturationOffset));
        $("sat-range")?.addEventListener("input", (e) => setColorOffsets(state.lightnessOffset, Number(e.target.value)));
        els.lightUp?.addEventListener("click", () => nudge(1, 0));
        els.lightDown?.addEventListener("click", () => nudge(-1, 0));
        els.satUp?.addEventListener("click", () => nudge(0, 1));
        els.satDown?.addEventListener("click", () => nudge(0, -1));
        els.savePaletteBtn.addEventListener("click", () => {
          saveCurrentPalette().catch(() => {
          });
        });
        els.saveSceneBtn.addEventListener("click", () => {
          saveCurrentScene().catch(() => {
          });
        });
        els.nameOk.addEventListener("click", () => closeNameModal(els.nameInput.value));
        els.nameCancel.addEventListener("click", () => closeNameModal(null));
        els.nameModal.addEventListener("click", (e) => {
          if (e.target === els.nameModal) closeNameModal(null);
        });
        els.nameInput.addEventListener("keydown", (e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            closeNameModal(els.nameInput.value);
          }
          if (e.key === "Escape") {
            e.preventDefault();
            closeNameModal(null);
          }
        });
        if (window.desktop && typeof window.desktop.onMenu === "function") {
          window.desktop.onMenu((action) => {
            if (action === "undo") undo();
            else if (action === "redo") redo();
          });
        }
        window.addEventListener("keydown", (e) => {
          const mod = e.metaKey || e.ctrlKey;
          if (!mod) return;
          const key = e.key.toLowerCase();
          if (key === "z" && !e.shiftKey) {
            e.preventDefault();
            undo();
          } else if (key === "z" && e.shiftKey || key === "y") {
            e.preventDefault();
            redo();
          }
        });
        window.addEventListener("keydown", (e) => {
          if (e.key === "Escape" && els.nameModal.classList.contains("open")) {
            closeNameModal(null);
            return;
          }
          if (e.key === "Escape" && els.paletteModal.classList.contains("open")) {
            closePaletteModal();
            return;
          }
          if (e.key === "Escape" && els.sceneModal.classList.contains("open")) {
            closeSceneModal();
            return;
          }
          if (e.key === "Escape" && colorInfluence?.slot !== void 0) {
            clearColorSelection();
            return;
          }
          if (e.code !== "Space" || e.target.closest?.(".shelf button, .color-slot button, .color-slot input")) return;
          const t2 = e.target;
          const tag = t2 && t2.tagName ? t2.tagName.toLowerCase() : "";
          const typing = tag === "input" && ["text", "number", "search", "email", "password", "url"].includes(t2.type);
          const isTextarea = tag === "textarea";
          const isContentEditable = t2 && t2.isContentEditable;
          if (typing || isTextarea || isContentEditable) return;
          if (els.paletteModal.classList.contains("open")) return;
          if (els.sceneModal.classList.contains("open")) return;
          if (els.nameModal.classList.contains("open")) return;
          e.preventDefault();
          els.play.click();
        });
      }
      function init() {
        try {
          const saved = localStorage.getItem("studio.lang");
          if (saved === "en" || saved === "zh") state.lang = saved;
        } catch (_) {
        }
        state.favorites = loadStored("lumina.favorites.v1", []);
        state.recent = loadStored("lumina.recent.v1", []);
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
        if (params.get("lang") === "en" || params.get("lang") === "zh") {
          setLanguage(params.get("lang"));
        }
        if (params.get("gen") && params.get("gen") !== state.generator) {
          setGenerator(params.get("gen"));
        }
        if (params.has("rot")) {
          setTransform(params.get("rot") || 0);
        }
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
          debugHistory: () => ({
            undo: undoStack.length,
            redo: redoStack.length,
            top: undoStack.length ? JSON.parse(undoStack[undoStack.length - 1]).fps : null
          }),
          undo,
          redo,
          updateSummary
        };
      }
      init();
      async function stampVersion() {
        const el = document.getElementById("signature");
        if (!el) return;
        let ver = "";
        try {
          ver = window.desktop && window.desktop.appVersion ? await window.desktop.appVersion() : "";
        } catch (_) {
        }
        if (!ver) ver = "dev";
        el.innerHTML = 'ZION DESIGN <span class="ver">v' + ver + "</span>";
      }
      stampVersion();
    }
  });
  require_app();
})();
