/**
 * Exports must match the on-screen preview.
 *
 * Several color4bg generators derive their picture from the canvas pixel size:
 * Aesthetic Fluid's UV wobble, Ambient Light's u_resolution, and Triangles
 * Mosaic's grid density. Rendering them at 3840 wide therefore draws a
 * different composition than the ~868-wide preview, even with the same seed.
 *
 * The preview is the picture the user approved, so the export builds every
 * frame in preview space and only then grows the drawing surface to the output
 * resolution:
 *
 *   1. construct the generator in a box the size of the preview canvas,
 *   2. set the canvas and camera to the real output size,
 *   3. multiply every scene node transform by outputWidth / previewWidth.
 *
 * Geometry, uniforms and noise sampling all stay in preview space, so the
 * result is the preview picture at a higher resolution. Preview instances are
 * never resized or patched.
 */

/**
 * Resize a constructed generator from its current (preview-sized) surface to
 * the requested output resolution, scaling the scene to fill the new camera.
 */
export function growToOutput(bg, width, height) {
  if (!bg || !bg.gl || !width || !height) return bg;

  const currentWidth = bg.canvasW || bg.gl.canvas.width;
  if (!currentWidth || currentWidth === width) {
    return bg;
  }

  const factor = width / currentWidth;

  bg.canvasW = width;
  bg.canvasH = height;

  bg.renderer.setSize(width, height);
  if (bg.camera && typeof bg.camera.orthographic === 'function') {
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
    if (child.scale && typeof child.scale.set === 'function') {
      child.scale.set(factor, factor, 1);
    }
  }

  // Shaders that sample against the canvas size (rather than UV space) must
  // follow the new surface too, otherwise the pattern drifts or repeats.
  // Only the final display shader follows the surface size. Render-target
  // programs intentionally keep their fixed sampling resolution.
  /* Every shader that samples against the canvas size has to follow the new
     surface, not just the final display pass. The previous version only knew
     about `planeShader` / `_planeShader`, so generators that keep their work
     in another program — BigBlobBg's `_blobShader`, RandomCubesBg's
     `_cubeShader` — kept a stale u_resolution and exported a different
     picture than the preview. Scan the instance instead of guessing names. */
  const seen = new Set();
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
    if (key === 'planeShader' || key === '_planeShader') continue;
    if (!/shader/i.test(key)) continue;
    const value = bg[key];
    if (value && typeof value === 'object' && value.uniforms) scaleResolution(value);
  }

  return bg;
}


/* ------------------------------------------------------------------ *
 * preview pinning
 *
 * color4bg registers a global window "resize" listener in its constructor
 * which rewrites canvasW/canvasH and the camera projection. For the
 * pixel-sized generators that changes the actual composition, so resizing
 * the app window would silently redraw a different picture.
 *
 * The preview must always show the same picture, so we lock the render
 * surface to a fixed size and let CSS scale it on screen. Only user edits
 * (generator, seed, colours, params, aspect preset) may rebuild it.
 * ------------------------------------------------------------------ */

let pinnedPreview = null;
let pinningInstalled = false;

/**
 * Freeze a preview instance's render surface.
 * @param {object} bg      constructed color4bg instance
 * @param {number} width   render width in device pixels
 * @param {number} height  render height in device pixels
 */
export function pinPreview(bg, width, height) {
  if (!bg || !bg.gl || !width || !height) return bg;

  pinnedPreview = { bg, width, height };

  // Ensure the instance starts at exactly the pinned size.
  if (bg.canvasW !== width || bg.canvasH !== height) {
    growToOutput(bg, width, height);
  }

  // Neutralise the library's own resize handler: once pinned, a window
  // resize must not touch canvasW/canvasH or the camera again.
  bg.resize = function pinnedResize() {
    // Intentionally empty: the render surface is fixed.
    // CSS handles the on-screen size (see .preview-frame canvas).
  };

  if (!pinningInstalled) {
    pinningInstalled = true;
    // Re-apply the pin after any window resize, in case a generator
    // re-registered its own listener or a stray call slipped through.
    window.addEventListener('resize', () => {
      if (!pinnedPreview) return;
      const { bg: b, width: w, height: h } = pinnedPreview;
      if (!b || !b.gl) return;
      if (b.canvasW !== w || b.canvasH !== h) {
        const factor = w / (b.canvasW || w);
        b.canvasW = w;
        b.canvasH = h;
        try { b.renderer.setSize(w, h); } catch (_) {}
        if (b.camera && typeof b.camera.orthographic === 'function') {
          try {
            b.camera.orthographic({
              near: 0.1, far: 10001,
              left: -w / 2, right: w / 2,
              bottom: -h / 2, top: h / 2,
              zoom: 1
            });
          } catch (_) {}
        }
      }
    });
  }

  return bg;
}

export function clearPreviewPin() {
  pinnedPreview = null;
}

export function getPinnedPreviewSize() {
  return pinnedPreview ? { width: pinnedPreview.width, height: pinnedPreview.height } : null;
}

/** Remember the live preview canvas size so exports can reuse it. */
let previewSize = null;

export function capturePreviewSize(canvas) {
  if (canvas && canvas.width > 0 && canvas.height > 0) {
    previewSize = { width: canvas.width, height: canvas.height };
  }
  return previewSize;
}

export function getPreviewSize() {
  return previewSize;
}
