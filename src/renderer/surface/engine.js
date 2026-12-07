/* ------------------------------------------------------------------ *
 * Surface renderer — a continuous parametric sheet, not a point cloud.
 *
 * A vertex shader *synthesises* a triangle mesh from gl_VertexID (no vertex
 * buffers), shading uses analytic normals, and the result goes through a
 * half-float bloom chain. Every animated term is an integer harmonic of the
 * loop phase, so frame N and frame 0 are the same state: the clip loops
 * exactly, with no crossfade.
 *
 * This module is deliberately framework-free. app.js drives it through
 * SurfaceBackend (see ./backend.js); it knows nothing about Lumina's UI.
 * ------------------------------------------------------------------ */

/* ----------------------------- shaders ----------------------------- */

const MESH_VERT = `#version 300 es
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

const MESH_FRAG = `#version 300 es
precision highp float;
in vec3 vColor;
in float vAlpha;
out vec4 fragColor;
void main() {
  fragColor = vec4(vColor, vAlpha);
}
`;


/* ------------------------------------------------------------------ *
 * Ring / eclipse shader.
 *
 * The reference is a glowing annulus: a thin, very bright core with a wide
 * soft halo around it, tinted by angle from cyan through white to violet.
 * Geometry is irrelevant here — the ring is drawn as a full-screen quad and
 * shaped entirely in the fragment shader from polar coordinates, so it stays
 * perfectly round and perfectly smooth at any resolution.
 * ------------------------------------------------------------------ */

const RING_FRAG = `#version 300 es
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
     swings ±20% with a strong first harmonic plus a smaller second one. That
     deformation is what gives it the "breathing" quality; a perfect circle
     reads as a geometric diagram instead.

     r(theta) = R * (1 + h1*cos(theta - ph1) + h2*cos(2*theta - ph2))
     Fitted to the reference: h1 = 0.179 @ 3deg, h2 = 0.045 @ 30deg. */
  /* the lobes slowly orbit, which is the visible "律动". one full turn per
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

  /* solved from the reference profile: near glow ≈ 2.0x core half-width,
     far haze ≈ 3.2x. uGlow scales both, uInnerGlow only tightens the inside. */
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

const RING_VERT = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID == 1) ? 3.0 : -1.0, (gl_VertexID == 2) ? 3.0 : -1.0);
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

const QUAD_VERT = `#version 300 es
precision highp float;
out vec2 vUv;
void main() {
  vec2 p = vec2((gl_VertexID == 1) ? 3.0 : -1.0, (gl_VertexID == 2) ? 3.0 : -1.0);
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}
`;

const DOWN_FRAG = `#version 300 es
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

const UP_FRAG = `#version 300 es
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

/* Composite. Deliberately contains no grain and no dithering: the reference
   stills look grainy only because they were heavily compressed. */
const COMP_FRAG = `#version 300 es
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

/* ----------------------------- helpers ----------------------------- */

function hexToLinear(hex) {
  const h = String(hex).replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

/* ------------------------------ surface ---------------------------- */

export class SurfaceRenderer {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {{ssaa?: number}} [opts]
   */
  constructor(canvas, opts) {
    opts = opts || {};
    const gl = canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      premultipliedAlpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true
    });
    if (!gl) throw new Error('WebGL2 is required for the surface renderer.');
    this.gl = gl;
    this.canvas = canvas;

    this.extFloat = !!gl.getExtension('EXT_color_buffer_float');
    this.extLinear = !!gl.getExtension('OES_texture_float_linear');

    this.meshProg = this._program(MESH_VERT, MESH_FRAG);
    this.ringProg = this._program(RING_VERT, RING_FRAG);
    /* which shader family this instance draws: 'surface' (the sheet) or
       'ring' (the glowing annulus). Both share the bloom + composite tail. */
    this.mode = opts.mode || 'surface';
    this.downProg = this._program(QUAD_VERT, DOWN_FRAG);
    this.upProg = this._program(QUAD_VERT, UP_FRAG);
    this.compProg = this._program(QUAD_VERT, COMP_FRAG);
    this.vao = gl.createVertexArray();

    this.levels = [];
    this.sceneTarget = null;
    this.w = 0;
    this.h = 0;
    this.ssaa = opts.ssaa || 2;

    /* Look constants. These are the tuned, shipped values: exposure and bloom
       are global, everything else is exposed as a parameter. */
    this.look = this.mode === 'ring' ? {
      exposure: 0.92,
      bloom: 0.17,
      saturation: 1.08,
      contrast: 1.06,
      tint: 0.0,
      vignette: 0.55,
      sideMask: 0.0,
      sidePow: 1.0
    } : {
      exposure: 1.05,
      bloom: 0.72,
      saturation: 1.04,
      contrast: 1.02,
      tint: 0.0,
      vignette: 0.42,
      sideMask: 0.22,
      sidePow: 1.30
    };

    this.params = this.mode === 'ring' ? this._ringDefaults() : this._defaults();
    this.colors = ['#07030d', '#2a1050', '#7b46d6', '#f6ebff'];
    this.duration = 6;
    this.quality = 1;
    this._indexKey = '';
  }

  _ringDefaults() {
    return {
      radius: 0.26,
      thickness: 0.009,
      glow: 12.0,
      bright: 3.20,
      spin: 0.55,
      pulse: 0.10,
      tilt: 0.92,
      bgLevel: 0.55
    };
  }

  _defaults() {
    return {
      amp: 0.30,
      freq: 0.90,
      warp: 1.20,
      pitch: 9,
      dist: 3.20,
      layers: 4,
      bright: 2.60,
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
  }

  _compile(type, src) {
    const gl = this.gl;
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(sh);
      gl.deleteShader(sh);
      throw new Error('Shader compile failed: ' + log);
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
      throw new Error('Program link failed: ' + gl.getProgramInfoLog(p));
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
    const type = this.extFloat ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, gl.RGBA, type, null);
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
    if (!ok) throw new Error('Framebuffer incomplete at ' + w + 'x' + h);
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
    /* a fresh VAO holds no element-buffer binding, so force a rebuild */
    this._indexKey = '';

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
    this._indexKey = '';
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
    const key = nx + 'x' + nz;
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
        idx[o++] = a; idx[o++] = c; idx[o++] = b;
        idx[o++] = b; idx[o++] = c; idx[o++] = d;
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
    if (this.mode === 'ring') { this._uploadRing(); return; }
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
    gl.uniform1f(u.uPitch, (p.pitch * Math.PI) / 180);
    gl.uniform1f(u.uRoll, ((p.roll || 0) * Math.PI) / 180);
    gl.uniform1f(u.uYaw, ((p.yaw || 0) * Math.PI) / 180);
    gl.uniform1f(u.uBright, p.bright);
    gl.uniform1f(u.uSoft, p.soft);
    gl.uniform1f(u.uSheen, p.sheen);
    gl.uniform1f(u.uMilk, p.milk);
    gl.uniform1f(u.uLayers, Math.max(1, Math.round(p.layers)));
    gl.uniform1f(u.uBandY, p.bandY);
    gl.uniform1f(u.uBandH, p.bandH);
    gl.uniform1f(u.uBandW, p.bandW);
    gl.uniform1f(u.uBandTilt, 0);
    gl.uniform1f(u.uAspectF, this.w && this.h ? this.w / this.h : 1.0);

    /* ---- camera distance solver ----
       near/far define the sheet, and a vertex behind the lens would make 1/z
       explode and stretch its triangle across the frame. Choose the distance
       that keeps the whole sheet in front of the lens for the current
       width / yaw / pitch / amplitude. */
    const near = 0.55;
    const depth = p.depth;
    const yawR = ((p.yaw || 0) * Math.PI) / 180;
    const pitchR = (p.pitch * Math.PI) / 180;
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
    gl.uniform1f(u.uWobbleA1, 3.0);
    gl.uniform1f(u.uWobbleA2, 30.0);
    gl.uniform1f(u.uWobbleSpin, p.wobbleSpin);
    gl.uniform1f(u.uBgLevel, p.bgLevel);

    /* palette layout: [0] backdrop, [1] cool, [2] white, [3] warm */
    const c = this.colors.map(hexToLinear);
    while (c.length < 4) c.push(c[c.length - 1]);
    gl.uniform3fv(u.uC0, c[1]);   // cool stop
    gl.uniform3fv(u.uC1, c[2]);   // white / hot stop
    gl.uniform3fv(u.uC2, c[3]);   // warm stop
    /* background shares the deepest palette stop so palette changes read */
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
    const t = (((seconds % dur) + dur) % dur);
    this.time = t;
    const phase = (t / dur) * Math.PI * 2;

    /* ---- 1. scene into the supersampled HDR target ---- */
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.sceneTarget.fbo);
    gl.viewport(0, 0, this.ssW, this.ssH);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    gl.disable(gl.DEPTH_TEST);
    gl.bindVertexArray(this.vao);

    if (this.mode === 'ring') {
      /* one full-screen quad; the annulus is shaped in the fragment shader */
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

    /* ---- 2. bloom ---- */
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
      gl.uniform1f(this.downProg.u.uThreshold, i === 0 ? 0.58 : 0.0);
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

    /* ---- 3. composite to screen (4x box downsample = AA) ---- */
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
    if (this.ibo) { gl.deleteBuffer(this.ibo); this.ibo = null; }
    for (const prog of [this.meshProg, this.downProg, this.upProg, this.compProg]) {
      if (prog && prog.program) gl.deleteProgram(prog.program);
    }
    this.meshProg = this.downProg = this.upProg = this.compProg = null;
    if (this.vao) { gl.deleteVertexArray(this.vao); this.vao = null; }
    this.gl = null;
  }
}
