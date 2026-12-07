/* ------------------------------------------------------------------ *
 * Surface backend — the adapter between Lumina's editor and the surface
 * renderer.
 *
 * The editor used to talk to color4bg's ColorBg objects directly. Those
 * expose an OGL scene graph (gl / renderer / camera / scene.children) that
 * normalize.js relies on for preview pinning and export upscaling. The
 * surface renderer is plain WebGL2 with its own HDR chain and has none of
 * that, so this file hides the difference behind one small interface.
 *
 * Everything the editor needs goes through Browser/Backend calls:
 *
 *   mount(container)        create the canvas inside a DOM node
 *   setSurface(w, h)        logical render size (composition is tied to it)
 *   setColors(list)         palette ramp
 *   setParam(key, value)    one slider
 *   render(seconds)         draw one frame
 *   captureCanvas()         the canvas to read for PNG/MP4
 *   destroy()
 * ------------------------------------------------------------------ */

import { SurfaceRenderer } from './engine.js';
import { surfaceGenerator, ringGenerator, GRADFLOW_GENERATORS } from './generator.js';

const STAGE_PADDING = 0; // px reserved inside the preview box
const MAX_PREVIEW_WIDTH = 1600;

/**
 * Backend for one mounted surface preview.
 */
export class SurfaceBackend {
  constructor(opts) {
    opts = opts || {};
    /* Marker read by app.js's renderAnyFrame / sourceCanvasOf helpers: they
       dispatch on `target.backend` being present, then call into it. Point it
       at this instance so the same object is both the target and the backend. */
    this.backend = this;
    this.container = opts.container;
    /* 'surface' draws the ribbon sheet, 'ring' the glowing annulus. Both run
       through the same bloom + composite tail. */
    this.mode = opts.mode || 'surface';
    this.renderer = null;
    this.canvas = null;
    this.colorList = null;
    this.params = {};
  }

  /** Insert the canvas into a host element and instantiate the renderer. */
  mount() {
    if (this.renderer) return this;
    const canvas = document.createElement('canvas');
    canvas.className = 'surface-canvas';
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
  fitToBox(box) {
    if (!this.renderer || !box) return null;
    const rect = box.getBoundingClientRect();
    const availW = Math.max(2, rect.width - STAGE_PADDING);
    const availH = Math.max(2, rect.height - STAGE_PADDING);
    if (availW < 2 || availH < 2) return null;

    // preserve the box's aspect; cap the drawing buffer so 4K exports do not
    // force a huge preview surface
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
      try { this.renderer.destroy(); } catch (_) {}
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
      this.renderer = null;
    }
    if (this.canvas && this.canvas.parentNode) {
      this.canvas.parentNode.removeChild(this.canvas);
    }
    this.canvas = null;
  }
}

/** GENERATORS entry for the editor. */
export const SURFACE_GENERATORS = [surfaceGenerator, ringGenerator, ...GRADFLOW_GENERATORS];

export { SurfaceRenderer };
