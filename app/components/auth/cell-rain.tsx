import { useEffect, useRef } from "react";

import { ARC_PATH, MARK_PATH } from "~/components/ui/atoms/logomark-echo";
import { cn } from "~/utils/cn";

/*
 * "Cell rain", the auth screens' panel: a fixed grid of hairline cells where
 * nothing moves. Rain is light stepping down each column one cell at a time,
 * and on a ten-second cycle the Echo mark switches on cell by cell from
 * the top, holds, then switches off in the same order - noise resolving into
 * a signal. Every change lands on an 8-per-second beat, so nothing tweens.
 * Picked from the login-signal studies (study 4, 2026-11-04).
 *
 * The canvas paints its parent's background colour and follows its theme: on
 * a dark panel the ember ramp climbs from near-black to cream, on a light one
 * it runs the other way, from pale peach to deep burnt orange, so a strong
 * cell always stands furthest from the background.
 */

const FRAME_MS = 1000 / 30;
/** The mark's box: centred, this share of the panel's short side. */
const MARK_SCALE = 0.4;
/** Reduced motion rests on this moment of the cycle: the mark held. */
const STILL_TIME = 5;
/** The mark is rasterised at this size and blurred: its soft edges are what taper the strokes to hairlines. */
const MARK_TEXELS = 256;
/** Box-blur radius in texels; three passes each way approximate a Gaussian. */
const MARK_BLUR_RADIUS = 3;

/** The Echo logomark, the dot and its arc, viewBox 0 0 64 64. */
const MARK_PATHS = [MARK_PATH, ARC_PATH];

const VERT_SRC = `
attribute vec2 aPosition;
varying vec2 vUv;
void main() {
    vUv = aPosition * 0.5 + 0.5;
    gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

const FRAG_SRC = `
precision highp float;
varying vec2 vUv;
uniform vec2 uSize;
uniform float uTime;
uniform sampler2D uMark;
uniform vec4 uMarkRect;
uniform vec3 uBg;
uniform float uLight;

float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float h11(float x) { return fract(sin(x * 91.7 + 3.1) * 43758.5453); }
float vn(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), u.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), u.x), u.y);
}

// Ember ramp, weak to strong: dim ember, burnt orange, brand orange, amber,
// cream. On light, black is compensated for. The two dim stops are orange
// scaled toward black, so they become the same orange at that strength over
// the background. Amber and cream only stand out against black, so they
// deepen to burnt orange and rust instead.
vec3 ramp(float t) {
    t = clamp(t, 0.0, 1.0);
    vec3 c0 = mix(vec3(0.32, 0.10, 0.02), mix(uBg, vec3(1.0, 0.31, 0.06), 0.32), uLight);
    vec3 c1 = mix(vec3(0.85, 0.37, 0.07), mix(uBg, vec3(1.0, 0.44, 0.08), 0.85), uLight);
    vec3 c2 = vec3(1.0, 0.50, 0.0);
    vec3 c3 = mix(vec3(1.0, 0.67, 0.24), vec3(0.88, 0.38, 0.03), uLight);
    vec3 c4 = mix(vec3(1.0, 0.95, 0.89), vec3(0.66, 0.24, 0.02), uLight);
    if (t < 0.25) return mix(c0, c1, t * 4.0);
    if (t < 0.5) return mix(c1, c2, (t - 0.25) * 4.0);
    if (t < 0.75) return mix(c2, c3, (t - 0.5) * 4.0);
    return mix(c3, c4, (t - 0.75) * 4.0);
}

float mark(vec2 px) {
    vec2 uv = (px - uMarkRect.xy) / uMarkRect.zw;
    if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return 0.0;
    return texture2D(uMark, uv).r;
}

void main() {
    vec2 p = vec2(vUv.x * uSize.x, (1.0 - vUv.y) * uSize.y);
    vec3 bg = uBg;
    vec3 col = bg;
    vec2 q = p / uSize - 0.5;
    float vig = 1.0 - dot(q, q) * 0.9;

    float pitch = 11.0;
    float c = floor(p.x / pitch);
    float fx = (fract(p.x / pitch) - 0.5) * pitch;
    float cH = 12.0;
    float r = floor(p.y / cH);
    float fy = fract(p.y / cH) * cH;
    bool slot = fy > 1.0 && fy < cH - 1.0;
    col = mix(col, ramp(0.4), 0.09 * step(abs(fx), 0.5));

    // The ten-second cycle, read on the beat: 1.2s to form, about 5s held, 2s to dissolve, then rain alone.
    float tq = floor(uTime * 8.0) / 8.0;
    float ph = mod(tq, 10.0);
    float fp = clamp((ph - 0.4) / 1.2, 0.0, 1.0);
    float dp = clamp((ph - 6.4) / 2.0, 0.0, 1.0);
    float hold = smoothstep(0.0, 0.6, fp) * (1.0 - smoothstep(0.4, 1.0, dp));

    // Rain: every cell has its own fixed width and shows dimly when off; only
    // the light steps down a column, one cell every 1 to 3 beats.
    float k = 1.0 + floor(h11(c) * 3.0);
    float b = uTime * 8.0 / k + h11(c + 7.0) * 40.0;
    float pr = r - floor(b);
    float g = 1.0 - fract(b);
    float n = vn(vec2(c * 0.55, pr * 0.3));
    float nb = vn(vec2(c * 0.55, (pr + 1.0) * 0.3));
    float wl = floor(h21(vec2(c * 3.1, r * 1.7)) * 4.0) / 3.0;
    // The widest cell stays well short of the column, so a full one still reads as a cell.
    float sw = mix(1.5, pitch * 0.6, wl * wl);
    // A light background washes a blend out where black only dims it, so rain holds more of its colour there.
    // While the mark holds, the rain drops to about half its strength on both.
    float fade = mix(0.62, 0.9, uLight) * (1.0 - 0.48 * hold);
    if (slot && abs(fx) < sw * 0.5) {
        vec3 off = mix(col, ramp(0.06), 0.16 * (1.0 - 0.6 * hold));
        if (n > 0.66) {
            float tone = clamp((n - 0.66) / 0.34 + h21(vec2(c, pr)) * 0.35, 0.0, 1.0);
            vec3 rc = ramp(0.12 + tone * 0.45);
            rc = mix(rc, vec3(0.13, 0.47, 0.69), step(0.96, h21(vec2(c * 1.7, pr * 0.9))) * 0.7);
            // The bottom cell of a run just switched on: it flashes, then settles.
            if (nb <= 0.66) rc = mix(rc, ramp(0.92), 0.85 * g * g);
            col = mix(off, rc, fade);
        } else if (nb > 0.66) {
            // The cell below shows what this one showed a beat ago, so this one
            // just switched off: it fades back to its off state over the beat.
            float tone = clamp((nb - 0.66) / 0.34 + h21(vec2(c, pr + 1.0)) * 0.35, 0.0, 1.0);
            col = mix(off, ramp(0.12 + tone * 0.45), fade * g * g);
        } else {
            col = off;
        }
    }

    // Mark: width encodes brightness (thick cores, tapered edges). Each cell
    // climbs to its width in whole steps, top first, then steps back off in the
    // same order.
    vec2 cc = vec2((c + 0.5) * pitch, (r + 0.5) * cH);
    float m = mark(cc);
    if (m > 0.02) {
        vec2 muv = (cc - uMarkRect.xy) / uMarkRect.zw;
        float shade = clamp(1.15 - length(muv - vec2(0.3, 0.25)) * 1.05, 0.0, 1.0);
        float lv = ceil(clamp(m * (0.35 + 0.45 * shade) * (0.7 + 0.45 * vn(cc / 23.0 + 3.0)), 0.0, 1.0) * 4.0) / 4.0;
        float stag = clamp(muv.y, 0.0, 1.0) * 0.45 + vn(cc / 38.0) * 0.25;
        float e = smoothstep(stag, stag + 0.28, fp) * (1.0 - smoothstep(stag * 0.8, stag * 0.8 + 0.3, dp));
        float lit = min(floor(e * lv * 4.0 + 0.5) / 4.0, lv);
        float glint = exp(-pow((muv.y - fract(tq * 0.11)) / 0.06, 2.0)) * 0.25 * hold;
        if (lit > 0.0 && slot && abs(fx) < mix(2.0, pitch * 0.65, lit) * 0.5) {
            col = mix(bg, ramp(0.38 + lit * 0.42 + glint), 0.55 + 0.45 * lit / lv);
        }
    }

    gl_FragColor = vec4(mix(bg, col, vig), 1.0);
}
`;

/** One box-blur pass of `radius` along rows (`step` 1) or columns (`step` = width), clamped at the edges. */
export function boxBlur(src: Float32Array, size: number, step: number, radius: number): Float32Array {
  const out = new Float32Array(src.length);
  const span = 2 * radius + 1;
  for (let i = 0; i < src.length; i++) {
    const along = step === 1 ? i % size : Math.floor(i / size);
    let sum = 0;
    for (let d = -radius; d <= radius; d++) {
      const at = Math.min(size - 1, Math.max(0, along + d));
      sum += src[i + (at - along) * step];
    }
    out[i] = sum / span;
  }
  return out;
}

/**
 * The mark filled white on black and softly blurred, as one byte per texel.
 * Blurred here rather than with a canvas `filter`, which not every browser
 * supports, so the strokes taper the same everywhere.
 */
function markTexels(): Uint8Array | null {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = MARK_TEXELS;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.scale(MARK_TEXELS / 64, MARK_TEXELS / 64);
  ctx.fillStyle = "#fff";
  for (const d of MARK_PATHS) ctx.fill(new Path2D(d));
  const rgba = ctx.getImageData(0, 0, MARK_TEXELS, MARK_TEXELS).data;
  let level: Float32Array = Float32Array.from({ length: MARK_TEXELS * MARK_TEXELS }, (_, i) => rgba[i * 4 + 3]);
  for (let pass = 0; pass < 3; pass++) {
    level = boxBlur(level, MARK_TEXELS, 1, MARK_BLUR_RADIUS);
    level = boxBlur(level, MARK_TEXELS, MARK_TEXELS, MARK_BLUR_RADIUS);
  }
  return Uint8Array.from(level, Math.round);
}

/** An element's background as 0-1 RGB, read through a 2D canvas so any CSS colour syntax resolves. */
function backgroundOf(el: Element): [number, number, number] | null {
  const probe = document.createElement("canvas").getContext("2d");
  if (!probe) return null;
  probe.fillStyle = getComputedStyle(el).backgroundColor;
  probe.fillRect(0, 0, 1, 1);
  const [r, g, b] = probe.getImageData(0, 0, 1, 1).data;
  return [r / 255, g / 255, b / 255];
}

/** Sets the canvas up and starts drawing. Returns the teardown, or undefined where WebGL is unavailable. */
function start(canvas: HTMLCanvasElement): (() => void) | undefined {
  const gl = canvas.getContext("webgl", { antialias: false, alpha: false });
  const texels = gl ? markTexels() : null;
  if (!gl || !texels) return undefined;

  const program = gl.createProgram();
  for (const [type, src] of [
    [gl.VERTEX_SHADER, VERT_SRC],
    [gl.FRAGMENT_SHADER, FRAG_SRC],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return undefined;
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return undefined;
  gl.useProgram(program);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const aPosition = gl.getAttribLocation(program, "aPosition");
  gl.enableVertexAttribArray(aPosition);
  gl.vertexAttribPointer(aPosition, 2, gl.FLOAT, false, 0, 0);

  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, MARK_TEXELS, MARK_TEXELS, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, texels);
  gl.uniform1i(gl.getUniformLocation(program, "uMark"), 0);
  const uTime = gl.getUniformLocation(program, "uTime");
  const uSize = gl.getUniformLocation(program, "uSize");
  const uMarkRect = gl.getUniformLocation(program, "uMarkRect");
  const uBg = gl.getUniformLocation(program, "uBg");
  const uLight = gl.getUniformLocation(program, "uLight");

  // Paints the parent's background and picks the ramp for its lightness.
  const applyTheme = () => {
    const bg = canvas.parentElement ? backgroundOf(canvas.parentElement) : null;
    if (!bg) return;
    gl.uniform3f(uBg, ...bg);
    gl.uniform1f(uLight, 0.2126 * bg[0] + 0.7152 * bg[1] + 0.0722 * bg[2] > 0.5 ? 1 : 0);
  };

  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  let time = still.matches ? STILL_TIME : 0;
  let last = 0;
  let frame = 0;
  let visible = true;

  const draw = () => {
    gl.uniform1f(uTime, time);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };

  // The grid is in CSS pixels, so cells keep their size whatever the panel's size.
  const resize = () => {
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(uSize, width, height);
    const size = Math.min(width, height) * MARK_SCALE;
    gl.uniform4f(uMarkRect, (width - size) / 2, (height - size) / 2, size, size);
    draw();
    // Fades in on the first frame rather than popping in after hydration.
    canvas.dataset.ready = "";
  };

  // Time only advances while the panel is on screen.
  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);
    if (now - last < FRAME_MS) return;
    time += Math.min(now - last, 100) / 1000;
    last = now;
    draw();
  };

  const sync = () => {
    const run = visible && !document.hidden && !still.matches;
    if (run && !frame) {
      last = performance.now();
      frame = requestAnimationFrame(tick);
    } else if (!run && frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  };

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);
  const viewObserver = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  });
  viewObserver.observe(canvas);
  document.addEventListener("visibilitychange", sync);
  still.addEventListener("change", sync);
  // The theme is the root's `data-theme`, or the system's when that is unset.
  const retheme = () => {
    applyTheme();
    draw();
  };
  const themeObserver = new MutationObserver(retheme);
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  const scheme = window.matchMedia("(prefers-color-scheme: dark)");
  scheme.addEventListener("change", retheme);
  applyTheme();
  resize();
  sync();

  return () => {
    cancelAnimationFrame(frame);
    resizeObserver.disconnect();
    viewObserver.disconnect();
    themeObserver.disconnect();
    document.removeEventListener("visibilitychange", sync);
    still.removeEventListener("change", sync);
    scheme.removeEventListener("change", retheme);
  };
}

/**
 * The Cell rain panel on an opaque canvas that fills its box. Decorative: it
 * holds the frame where the mark is held under reduced motion, pauses while
 * off screen, and leaves the box to its background where WebGL is unavailable.
 */
export function CellRain({ className }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => (ref.current ? start(ref.current) : undefined), []);
  return (
    <canvas
      ref={ref}
      aria-hidden
      className={cn(
        "pointer-events-none block size-full opacity-0 transition-opacity duration-slow ease-out data-[ready]:opacity-100 motion-reduce:transition-none",
        className,
      )}
    />
  );
}
