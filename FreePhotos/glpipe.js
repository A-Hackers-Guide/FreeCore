// WebGL version of pixels.js colorPass for fast live previews in the editor.
// Same maths, same lookup tables (uploaded as a texture), so the preview
// matches the CPU export closely. Falls back to the CPU when WebGL isn't
// there, the image is too big, or the context is lost. Exports always use the
// CPU so files are identical on every device.
import { effectiveAdjust, effectiveHsl, filterExtras, curveLUT, isIdentityCurve, HSL_BANDS } from "./recipe.js";
import { toneLUT, lumaLUT, userSplit } from "./pixels.js";

let canvas = null, gl = null, prog = null, texImg = null, texLut = null, ok = null, U = {};

const VS = `attribute vec2 p; varying vec2 v; void main(){ v = (p + 1.0) * 0.5; gl_Position = vec4(p, 0.0, 1.0); }`;
const FS = `precision highp float;
varying vec2 v;
uniform sampler2D uImg, uLut;
uniform vec3 uWB, uSh, uHi;
uniform float uDh, uA, uUseWB, uUseLum, uUseSat, uSat, uVib, uUseHsl, uMono, uSepia, uUseSplit, uBal, uUseCurves;
uniform vec3 uBands[8];
uniform float uHue[8], uSpanP[8], uSpanN[8];
float idx(float x){ return (floor(clamp(x, 0.0, 255.0)) + 0.5) / 256.0; }
vec3 rgb2hsl(vec3 c){
  float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b)), l = (mx + mn) * 0.5;
  if (mx == mn) return vec3(0.0, 0.0, l);
  float d = mx - mn, s = l > 0.5 ? d / (2.0 - mx - mn) : d / (mx + mn), h;
  if (mx == c.r) h = (c.g - c.b) / d + (c.g < c.b ? 6.0 : 0.0);
  else if (mx == c.g) h = (c.b - c.r) / d + 2.0;
  else h = (c.r - c.g) / d + 4.0;
  return vec3(h * 60.0, s, l);
}
float h2r(float p, float q, float t){
  if (t < 0.0) t += 1.0; if (t > 1.0) t -= 1.0;
  if (t < 1.0/6.0) return p + (q - p) * 6.0 * t;
  if (t < 0.5) return q;
  if (t < 2.0/3.0) return p + (q - p) * (2.0/3.0 - t) * 6.0;
  return p;
}
vec3 hsl2rgb(float h, float s, float l){
  if (s <= 0.0) return vec3(l);
  h = mod(mod(h, 360.0) + 360.0, 360.0) / 360.0;
  float q = l < 0.5 ? l * (1.0 + s) : l + s - l * s, p = 2.0 * l - q;
  return vec3(h2r(p, q, h + 1.0/3.0), h2r(p, q, h), h2r(p, q, h - 1.0/3.0));
}
void main(){
  vec4 src = texture2D(uImg, v);
  vec3 p = src.rgb * 255.0;
  if (uDh > 0.0) {
    float dark = min(p.r, min(p.g, p.b)) / 255.0;
    float t = max(0.3, 1.0 - uDh * 0.85 * (dark / uA));
    p = clamp((p - uA * 255.0) / t + uA * 255.0, 0.0, 255.0);
  } else if (uDh < 0.0) { p += (uA * 255.0 - p) * (-uDh * 0.5); }
  if (uUseWB > 0.5) p = min(p * uWB, 255.0);
  vec3 C = vec3(texture2D(uLut, vec2(idx(p.r), 0.25)).r, texture2D(uLut, vec2(idx(p.g), 0.25)).r, texture2D(uLut, vec2(idx(p.b), 0.25)).r);
  vec3 LW = vec3(0.2126, 0.7152, 0.0722);
  if (uUseLum > 0.5) {
    float L = dot(C, LW);
    float L2 = texture2D(uLut, vec2(idx(L * 255.0), 0.25)).g;
    if (L > 0.04) C *= L2 / L; else C += L2 - L;
  }
  if (uUseSat > 0.5) {
    float L = dot(C, LW), s = uSat;
    if (uVib != 0.0) {
      float cur = max(C.r, max(C.g, C.b)) - min(C.r, min(C.g, C.b));
      float skin = (C.r > C.g && C.g > C.b && uVib > 0.0) ? 0.5 : 1.0;
      s *= 1.0 + uVib * (1.0 - cur) * skin;
    }
    C = L + (C - L) * s;
  }
  if (uUseHsl > 0.5) {
    vec3 hsl = rgb2hsl(clamp(C, 0.0, 1.0));
    if (hsl.y > 0.02) {
      vec3 dsum = vec3(0.0);
      for (int k = 0; k < 8; k++) {
        float d = hsl.x - uHue[k];
        if (d > 180.0) d -= 360.0; if (d < -180.0) d += 360.0;
        float span = d >= 0.0 ? uSpanP[k] : uSpanN[k];
        float t = abs(d) / span;
        float w = t >= 1.0 ? 0.0 : 0.5 + 0.5 * cos(3.14159265 * t);
        dsum += uBands[k] * w;
      }
      float sw = min(1.0, hsl.y * 2.5);
      float h = hsl.x + dsum.x * 0.3;
      float s = clamp(hsl.y * (1.0 + dsum.y / 100.0), 0.0, 1.0);
      float l = clamp(hsl.z + (dsum.z / 100.0) * 0.25 * sw, 0.0, 1.0);
      C = hsl2rgb(h, s, l);
    }
  }
  if (uMono > 0.0) { float L = dot(C, vec3(0.299, 0.587, 0.114)); C += (L - C) * uMono; }
  if (uSepia > 0.0) {
    vec3 sp = vec3(dot(C, vec3(0.393, 0.769, 0.189)), dot(C, vec3(0.349, 0.686, 0.168)), dot(C, vec3(0.272, 0.534, 0.131)));
    C += (sp - C) * uSepia;
  }
  if (uUseSplit > 0.5) {
    float L = clamp(dot(C, LW), 0.0, 1.0);
    float shw = 1.0 - smoothstep(0.0, 0.55 - uBal * 0.25, L), hiw = smoothstep(0.45 - uBal * 0.25, 1.0, L);
    C += uSh * shw + uHi * hiw;
  }
  p = clamp(C * 255.0, 0.0, 255.0);
  if (uUseCurves > 0.5) p = vec3(texture2D(uLut, vec2(idx(p.r), 0.75)).r, texture2D(uLut, vec2(idx(p.g), 0.75)).g, texture2D(uLut, vec2(idx(p.b), 0.75)).b) * 255.0;
  gl_FragColor = vec4(p / 255.0, src.a);
}`;

function init() {
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog));
  gl.useProgram(prog);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "p");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const mk = () => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
  texImg = mk(); texLut = mk();
  for (const n of ["uImg", "uLut", "uWB", "uSh", "uHi", "uDh", "uA", "uUseWB", "uUseLum", "uUseSat", "uSat", "uVib", "uUseHsl", "uMono", "uSepia", "uUseSplit", "uBal", "uUseCurves", "uBands", "uHue", "uSpanP", "uSpanN"]) U[n] = gl.getUniformLocation(prog, n);
  gl.uniform1i(U.uImg, 0); gl.uniform1i(U.uLut, 1);
  // static band geometry (same as pixels.js bandWeights)
  const hue = HSL_BANDS.map((b) => b.hue);
  const spanP = hue.map((c, i) => { let s = hue[(i + 1) % hue.length] - c; if (s <= 0) s += 360; return s; });
  const spanN = hue.map((c, i) => { let s = c - hue[(i + hue.length - 1) % hue.length]; if (s <= 0) s += 360; return s; });
  gl.uniform1fv(U.uHue, hue); gl.uniform1fv(U.uSpanP, spanP); gl.uniform1fv(U.uSpanN, spanN);
  return true;
}

export function glAvailable() {
  if (ok !== null) return ok;
  try {
    canvas = document.createElement("canvas");
    gl = canvas.getContext("webgl", { premultipliedAlpha: false, preserveDrawingBuffer: true, antialias: false }) || null;
    ok = !!gl && init();
    canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); ok = false; });
  } catch (e) { console.info("FreePhotos: WebGL preview off:", e.message); ok = false; }
  return ok;
}

// Runs the colour pass on `src` (canvas) on the GPU. Returns a canvas (shared, reused) or null.
export function glColorPass(src, recipe, A = 0.9) {
  if (!glAvailable()) return null;
  const w = src.width, h = src.height;
  const max = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  if (w > max || h > max) return null;
  const adj = effectiveAdjust(recipe), hsl = effectiveHsl(recipe), ex0 = filterExtras(recipe), us = userSplit(recipe.split);
  const tone = toneLUT(adj), lum = lumaLUT(adj);
  const lut = new Uint8Array(256 * 2 * 4);
  const cv = recipe.curves && !(isIdentityCurve(recipe.curves.rgb) && isIdentityCurve(recipe.curves.r) && isIdentityCurve(recipe.curves.g) && isIdentityCurve(recipe.curves.b)) ? recipe.curves : null;
  let cr, cg, cb;
  if (cv) { const m = curveLUT(cv.rgb), lr = curveLUT(cv.r), lg = curveLUT(cv.g), lb = curveLUT(cv.b); cr = (i) => lr[m[i]]; cg = (i) => lg[m[i]]; cb = (i) => lb[m[i]]; }
  for (let i = 0; i < 256; i++) {
    lut[i * 4] = tone[i]; lut[i * 4 + 1] = Math.round(lum[i] * 255); lut[i * 4 + 3] = 255;
    const j = (256 + i) * 4;
    lut[j] = cv ? cr(i) : i; lut[j + 1] = cv ? cg(i) : i; lut[j + 2] = cv ? cb(i) : i; lut[j + 3] = 255;
  }
  canvas.width = w; canvas.height = h;
  gl.viewport(0, 0, w, h);
  gl.useProgram(prog);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, texLut);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 2, 0, gl.RGBA, gl.UNSIGNED_BYTE, lut);
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, texImg);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
  const t = (adj.temperature || 0) / 100, ti = (adj.tint || 0) / 100;
  const wb = [1 + t * 0.16 + ti * 0.05, 1 - ti * 0.12, 1 - t * 0.16 + ti * 0.05];
  gl.uniform3fv(U.uWB, wb); gl.uniform1f(U.uUseWB, wb.some((x) => x !== 1) ? 1 : 0);
  gl.uniform1f(U.uDh, (adj.dehaze || 0) / 100); gl.uniform1f(U.uA, A);
  gl.uniform1f(U.uUseLum, adj.highlights || adj.shadows ? 1 : 0);
  const sat = 1 + (adj.saturation || 0) / 100, vib = (adj.vibrance || 0) / 100;
  gl.uniform1f(U.uUseSat, sat !== 1 || vib ? 1 : 0); gl.uniform1f(U.uSat, sat); gl.uniform1f(U.uVib, vib);
  const bands = HSL_BANDS.map((b) => (hsl && hsl[b.key]) || { h: 0, s: 0, l: 0 });
  gl.uniform3fv(U.uBands, bands.flatMap((b) => [b.h || 0, b.s || 0, b.l || 0]));
  gl.uniform1f(U.uUseHsl, bands.some((b) => b.h || b.s || b.l) ? 1 : 0);
  gl.uniform1f(U.uMono, ex0 ? ex0.mono : 0); gl.uniform1f(U.uSepia, ex0 ? ex0.sepia : 0);
  const fsp = ex0 && ex0.split;
  const sh = [0, 1, 2].map((i) => (us ? us.sh[i] : 0) + (fsp ? fsp.sh[i] : 0)), hi = [0, 1, 2].map((i) => (us ? us.hi[i] : 0) + (fsp ? fsp.hi[i] : 0));
  gl.uniform3fv(U.uSh, sh); gl.uniform3fv(U.uHi, hi); gl.uniform1f(U.uUseSplit, us || fsp ? 1 : 0); gl.uniform1f(U.uBal, us ? us.bal : 0);
  gl.uniform1f(U.uUseCurves, cv ? 1 : 0);
  gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  return canvas;
}
