// 360° viewer for equirectangular videos (your own files and CORS-clean
// sources): the player's <video> is drawn through a WebGL fragment shader that
// projects the view direction onto the 2:1 frame. Drag / swipe to look around,
// wheel or pinch to zoom, arrow keys while it's on, and the phone's motion
// sensors when allowed. Pure view maths lives in viewDir() / dirToUV().

export const FOV_MIN = 30, FOV_MAX = 110;
export const clampPitch = (p) => Math.max(-89, Math.min(89, p));
// Looks like an equirectangular frame (2:1)?
export const looks360 = (w, h, name = "") => (w > 0 && Math.abs(w / h - 2) < 0.02) || /(^|[^a-z0-9])(360|vr|equirect)/i.test(name);
// Direction (unit vector, -z forward) for yaw/pitch in degrees.
export function viewDir(yaw, pitch) {
  const y = (yaw * Math.PI) / 180, p = (pitch * Math.PI) / 180;
  return [Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p)];
}
// Equirectangular texture coordinates of a direction (u 0-1 left→right, v 0-1 top→bottom).
export function dirToUV([x, y, z]) {
  const u = Math.atan2(x, -z) / (2 * Math.PI) + 0.5;
  const v = Math.acos(Math.max(-1, Math.min(1, y))) / Math.PI;
  return [u, v];
}

const VS = `attribute vec2 p; varying vec2 q; void main(){ q = p; gl_Position = vec4(p, 0.0, 1.0); }`;
const FS = `precision highp float;
varying vec2 q; uniform sampler2D t; uniform float yaw, pitch, f, aspect;
const float PI = 3.141592653589793;
void main(){
  vec3 d = normalize(vec3(q.x * f * aspect, q.y * f, -1.0));
  float cp = cos(pitch), sp = sin(pitch);
  d = vec3(d.x, d.y * cp + d.z * sp, -d.y * sp + d.z * cp);
  float cy = cos(yaw), sy = sin(yaw);
  d = vec3(d.x * cy - d.z * sy, d.y, d.x * sy + d.z * cy);
  float u = atan(d.x, -d.z) / (2.0 * PI) + 0.5;
  float v = acos(clamp(d.y, -1.0, 1.0)) / PI;
  gl_FragColor = texture2D(t, vec2(u, v));
}`;

let active = null;
if (typeof addEventListener === "function") addEventListener("keydown", (e) => {
  if (!active || !active.player.el.isConnected || active.player.destroyed) return;
  if (document.querySelector(".backdrop, .menu") || (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))) return;
  if (active.player.panel && !active.player.panel.hidden) return;
  const k = { ArrowLeft: [-6, 0], ArrowRight: [6, 0], ArrowUp: [0, 5], ArrowDown: [0, -5] }[e.key];
  if (!k || e.shiftKey || e.ctrlKey || e.altKey) return;
  active.look(k[0], k[1]);
  e.preventDefault(); e.stopImmediatePropagation();
}, true);

export const is360On = (player) => !!(active && active.player === player);

// Turns the 360° view on for a player. -> { off() } ; throws if WebGL/pixels aren't available.
export function enable360(player) {
  if (active && active.player === player) return active;
  if (active) active.off();
  const v = player.v;
  const canvas = document.createElement("canvas");
  canvas.className = "vp-360";
  const gl = canvas.getContext("webgl", { premultipliedAlpha: false, antialias: false });
  if (!gl) throw new Error("This device can't show 360° video (no WebGL).");
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const prog = gl.createProgram();
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog); gl.useProgram(prog);
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const U = (n) => gl.getUniformLocation(prog, n);
  const uYaw = U("yaw"), uPitch = U("pitch"), uF = U("f"), uAspect = U("aspect");
  let yaw = 0, pitch = 0, fov = 80, raf = 0, failed = false, gyro = null;

  const look = (dy, dp) => { yaw = (yaw + dy + 360) % 360; pitch = clampPitch(pitch + dp); };
  function frame() {
    raf = requestAnimationFrame(frame);
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(2, devicePixelRatio || 1);
    const w = Math.max(2, Math.round(r.width * dpr)), h = Math.max(2, Math.round(r.height * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
    if (v.readyState >= 2) {
      try { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, v); }
      catch { if (!failed) { failed = true; off(); player.flash("warning", "This video's host doesn't let web pages read its pixels, so it can't be shown in 360°. Your own files work.", 4500); } return; }
    }
    gl.uniform1f(uYaw, (yaw * Math.PI) / 180); gl.uniform1f(uPitch, (pitch * Math.PI) / 180);
    gl.uniform1f(uF, Math.tan(((fov * Math.PI) / 180) / 2)); gl.uniform1f(uAspect, w / h);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  // drag / swipe / pinch / wheel
  const pts = new Map();
  let pinch0 = 0, fov0 = fov, moved = 0;
  const onDown = (e) => { moved = 0; pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); canvas.setPointerCapture(e.pointerId); if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); fov0 = fov; } e.stopPropagation(); };
  const onMove = (e) => {
    const p = pts.get(e.pointerId); if (!p) return;
    if (pts.size === 2) { const [a, b] = [...pts.values()]; p.x = e.clientX; p.y = e.clientY; const d = Math.hypot(a.x - b.x, a.y - b.y); if (pinch0) fov = Math.max(FOV_MIN, Math.min(FOV_MAX, fov0 * pinch0 / d)); return; }
    const k = fov / Math.max(200, canvas.clientWidth);
    moved += Math.abs(e.clientX - p.x) + Math.abs(e.clientY - p.y);
    look(-(e.clientX - p.x) * k, (e.clientY - p.y) * k);
    p.x = e.clientX; p.y = e.clientY;
    player.poke && player.poke();
  };
  // A tap (no drag) shows the controls like a tap on the normal picture.
  const onUp = (e) => { const was = pts.has(e.pointerId); pts.delete(e.pointerId); pinch0 = 0; if (was && moved < 6 && !pts.size) { player.poke && player.poke(); } };
  const onWheel = (e) => { e.preventDefault(); fov = Math.max(FOV_MIN, Math.min(FOV_MAX, fov + Math.sign(e.deltaY) * 5)); };
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onUp);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  canvas.addEventListener("dblclick", (e) => { e.stopPropagation(); player.toggleFullscreen && player.toggleFullscreen(); });

  function useMotion() {
    const start = () => {
      let base = null;
      gyro = (e) => {
        if (e.alpha == null) return;
        const yawNow = -e.alpha, pitchNow = (e.beta || 0) - 90;
        if (!base) base = { yaw: yawNow - yaw, pitch: pitchNow - pitch };
        yaw = ((yawNow - base.yaw) % 360 + 360) % 360; pitch = clampPitch(pitchNow - base.pitch);
      };
      addEventListener("deviceorientation", gyro);
    };
    const DOE = window.DeviceOrientationEvent;
    if (DOE && typeof DOE.requestPermission === "function") return DOE.requestPermission().then((s) => { if (s === "granted") { start(); return true; } return false; }).catch(() => false);
    if (!DOE) return Promise.resolve(false);
    start();
    return Promise.resolve(true);
  }

  const host = v.parentElement || player.el;
  host.insertBefore(canvas, v.nextSibling);
  player.el.classList.add("vp-is360");
  frame();
  function off() {
    cancelAnimationFrame(raf);
    if (gyro) removeEventListener("deviceorientation", gyro);
    canvas.remove();
    player.el.classList.remove("vp-is360");
    try { gl.getExtension("WEBGL_lose_context")?.loseContext(); } catch {}
    if (active && active.player === player) active = null;
  }
  addEventListener("fv:player-destroy", function d(e) { if (e.detail === player) { removeEventListener("fv:player-destroy", d); off(); } });
  active = { player, off, look, useMotion, get view() { return { yaw, pitch, fov }; } };
  return active;
}
export function toggle360(player) {
  if (is360On(player)) { active.off(); player.flash("movie", "360° view off"); return false; }
  enable360(player);
  player.flash("globe", "360° view: drag to look around", 2500);
  return true;
}
