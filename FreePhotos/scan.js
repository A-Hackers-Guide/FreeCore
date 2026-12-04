// Document scanner: photograph (or pick) a page, drag the 4 corners (found
// automatically), flatten the perspective, give it a clean scan look, collect
// several pages, then save them to the library, download them or print / save
// as PDF. All of it runs on this device; nothing is uploaded.
import { h, icon, iconBtn, clear, toast, haptic, keepAwake, downloadBlob, pickFiles, device } from "../core/core.js";
import { decodeBitmap, addGenerated } from "./library.js";
import { loadBitmap, makeCanvas } from "./render.js";
import { warpQuad, quadAspect, quadOK } from "./geometry.js";
import { findDocumentQuad, enhance } from "./scanmath.js";
import { chipRow, btn, pickPhotos } from "./ui.js";
import { cameraError } from "./camera.js";

const MAX_SRC = 4096, MAX_OUT = 3000, PREVIEW = 1400;
const PAPERS = [["orig", "Original shape"], ["a4", "A4"], ["letter", "Letter"]];
const LOOKS = [["color", "Colour"], ["gray", "Greyscale"], ["bw", "B&W"], ["magic", "Magic"], ["none", "No filter"]];
const CORNERS = ["Top-left", "Top-right", "Bottom-right", "Bottom-left"];
const localDay = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const ic = (n) => h("span", { html: icon(n), style: "display:contents" });
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
const toBlob = (c, q = 0.9) => new Promise((res) => c.toBlob((b) => res(b), "image/jpeg", q));

// Draw any image source into a canvas, long edge ≤ max.
function fitCanvas(src, max) {
  const w = src.width || src.videoWidth, hh = src.height || src.videoHeight;
  const k = Math.min(1, max / Math.max(w, hh));
  const c = makeCanvas(w * k, hh * k), ctx = c.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(src, 0, 0, c.width, c.height);
  return c;
}
const imageData = (c) => c.getContext("2d", { willReadFrequently: true }).getImageData(0, 0, c.width, c.height);
function detect(c) {
  const small = fitCanvas(c, 480), k = c.width / small.width;
  const r = findDocumentQuad(imageData(small));
  return { ...r, quad: r.quad.map(([x, y]) => [x * k, y * k]) };
}
function putCanvas(img) { const c = makeCanvas(img.width, img.height); c.getContext("2d").putImageData(new ImageData(img.data, img.width, img.height), 0, 0); return c; }
function rotated(c, quarter) {
  quarter = ((quarter % 4) + 4) % 4;
  if (!quarter) return c;
  const sw = quarter % 2 === 1, out = makeCanvas(sw ? c.height : c.width, sw ? c.width : c.height), ctx = out.getContext("2d");
  ctx.translate(out.width / 2, out.height / 2); ctx.rotate((quarter * Math.PI) / 2); ctx.drawImage(c, -c.width / 2, -c.height / 2);
  return out;
}

export function scanPage() {
  const pages = [];                 // { blob, url, w, h }
  let src = null, quad = null, conf = 0;   // full-res source canvas and corners in its px
  let flat = null, look = "magic", paper = "orig", rot = 0, printPaper = "A4";
  let stream = null, liveTimer = 0, camWanted = true;

  const body = h("div.scan-body");
  const pagesBox = h("section.scan-pages");
  const page = h("div.page.cr-page.scan-page",
    h("div.page-head", h("a.back-link", { href: "#/create", html: icon("back") + "<span>Create</span>" }), h("h1", "Scan documents")),
    h("p.muted.small", "Pages are found, flattened and cleaned up on this device. Nothing is uploaded."),
    body, pagesBox);

  /* ---------- camera ---------- */
  function stopCam() {
    clearInterval(liveTimer); liveTimer = 0;
    if (stream) for (const t of stream.getTracks()) { try { t.stop(); } catch {} }
    stream = null;
    keepAwake(false, "scan");
  }
  async function startCam(video, overlay, note) {
    stopCam();
    if (!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia)) { note.textContent = window.isSecureContext ? "This browser can't use a camera here. Choose a photo instead." : "The camera only works on a secure (https) page. Choose a photo instead."; return false; }
    note.textContent = "Starting the camera…";
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: device.lowEnd ? 1920 : 3840 }, height: { ideal: device.lowEnd ? 1080 : 2160 } } });
      if (!video.isConnected) { s.getTracks().forEach((t) => t.stop()); return false; }
      stream = s; video.srcObject = s;
      try { await video.play(); } catch {}
      keepAwake(true, "scan");
      note.textContent = "Fill the frame with the page, then press Capture.";
      // live outline of the page (cheap: 240 px frames, twice a second)
      const small = makeCanvas(240, 180), sctx = small.getContext("2d", { willReadFrequently: true });
      liveTimer = setInterval(() => {
        if (!video.isConnected || document.hidden || !video.videoWidth) return;
        const k = 240 / Math.max(video.videoWidth, video.videoHeight);
        small.width = Math.round(video.videoWidth * k); small.height = Math.round(video.videoHeight * k);
        sctx.drawImage(video, 0, 0, small.width, small.height);
        let r;
        try { r = findDocumentQuad(sctx.getImageData(0, 0, small.width, small.height), { maxSide: 240 }); } catch { return; }
        overlay.setAttribute("viewBox", `0 0 ${small.width} ${small.height}`);
        const poly = overlay.firstChild;
        poly.setAttribute("points", r.found && r.confidence > 0.45 ? r.quad.map((p) => p.join(",")).join(" ") : "");
      }, 500);
      return true;
    } catch (e) {
      note.textContent = cameraError(e) + " You can still choose a photo.";
      return false;
    }
  }
  // stop the camera (and free the pages) when the page goes away (route change)
  let ticks = 0, armed = false;
  const watch = setInterval(() => {
    ticks++;
    if (page.isConnected) armed = true;
    else if (armed || ticks > 60) cleanup();
  }, 1000);
  const onVis = () => {
    if (!page.isConnected) return;
    if (document.hidden) { if (stream) { stopCam(); camWanted = true; } }
    else if (step === "source" && !stream && camWanted) showSource();
  };
  document.addEventListener("visibilitychange", onVis);
  function cleanup() {
    clearInterval(watch); stopCam();
    document.removeEventListener("visibilitychange", onVis);
    for (const p of pages) URL.revokeObjectURL(p.url);
    pages.length = 0; src = null; flat = null;
  }

  /* ---------- step 1: source ---------- */
  let step = "source";
  function showSource() {
    step = "source";
    const video = h("video.scan-video", { playsInline: true, muted: true, autoplay: true });
    video.setAttribute("playsinline", "");
    const overlay = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    overlay.setAttribute("class", "scan-live"); overlay.setAttribute("preserveAspectRatio", "xMidYMid meet");
    overlay.append(document.createElementNS("http://www.w3.org/2000/svg", "polygon"));
    const note = h("p.small.scan-note", { role: "status" });
    const capture = h("button.btn.primary.scan-capture", { type: "button", onclick: () => grab() }, ic("camera"), "Capture");
    const camBox = h("div.scan-cam", video, overlay);
    const startB = btn("camera", "Use camera", async () => { camWanted = true; capture.disabled = !(await startCam(video, overlay, note)); }, "ghost");
    async function grab() {
      if (!stream || !video.videoWidth) { toast("The camera isn't ready."); return; }
      haptic("tap");
      const c = fitCanvas(video, MAX_SRC);
      stopCam();
      useSource(c);
    }
    clear(body).append(h("div.scan-src",
      camBox,
      h("div.scan-src-side",
        note,
        h("div.row.wrap", capture, startB),
        h("div.scan-or.small.muted", "or"),
        h("div.row.wrap",
          btn("photo", "Choose from library", fromLibrary, "ghost"),
          btn("file", "Choose a file", fromFile, "ghost")),
        pages.length ? h("p.small.muted", `${pages.length} page${pages.length > 1 ? "s" : ""} so far. Add another, or save them below.`) : null)));
    capture.disabled = true;
    if (camWanted) startCam(video, overlay, note).then((ok) => { capture.disabled = !ok; });
    else note.textContent = "Press Use camera to scan with your camera.";
  }
  async function fromLibrary() {
    const [it] = await pickPhotos({ title: "Choose a photo of a page", min: 1, max: 1 });
    if (!it) return;
    try { const bmp = await loadBitmap(it); stopCam(); useSource(fitCanvas(bmp, MAX_SRC)); }
    catch (e) { toast(e.message || "Couldn't open that photo."); }
  }
  async function fromFile() {
    const [f] = await pickFiles({ accept: "image/*", multiple: false });
    if (!f) return;
    try { const bmp = await decodeBitmap(f); const c = fitCanvas(bmp, MAX_SRC); bmp.close && bmp.close(); stopCam(); useSource(c); }
    catch { toast("Couldn't read that file as an image."); }
  }
  function useSource(c) {
    src = c;
    const r = detect(c);
    quad = r.quad; conf = r.confidence;
    showCorners(r.found);
  }

  /* ---------- step 2: corners ---------- */
  function showCorners(found) {
    step = "corners";
    const view = fitCanvas(src, PREVIEW);
    view.className = "scan-view";
    const k = view.width / src.width;
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "scan-quad"); svg.setAttribute("viewBox", `0 0 ${src.width} ${src.height}`); svg.setAttribute("preserveAspectRatio", "none");
    const poly = document.createElementNS("http://www.w3.org/2000/svg", "polygon");
    svg.append(poly);
    const mag = makeCanvas(150, 150); mag.className = "scan-mag"; mag.hidden = true;
    const handles = CORNERS.map((label, i) => h("button.scan-h", { type: "button", "aria-label": `${label} corner. Arrow keys move it.`, title: label, dataset: { i: String(i) } }));
    const wrap = h("div.scan-edit", { "data-nav": "off" }, view, svg, ...handles, mag);
    const info = h("p.small.muted", { role: "status" });
    const flatB = h("button.btn.primary", { type: "button", onclick: () => doFlatten() }, ic("perspective"), "Flatten");
    const upd = () => {
      poly.setAttribute("points", quad.map((p) => p.join(",")).join(" "));
      handles.forEach((b, i) => { b.style.left = (quad[i][0] / src.width) * 100 + "%"; b.style.top = (quad[i][1] / src.height) * 100 + "%"; });
      const ok = quadOK(quad);
      svg.classList.toggle("bad", !ok); flatB.disabled = !ok;
      info.textContent = ok ? "Drag the corners onto the page's corners." : "The corners cross over. Move them so they outline the page.";
    };
    const clampPt = ([x, y]) => [Math.min(src.width, Math.max(0, x)), Math.min(src.height, Math.max(0, y))];
    function drawMag(i) {
      const ctx = mag.getContext("2d"), z = 3, [x, y] = quad[i];
      ctx.fillStyle = "#000"; ctx.fillRect(0, 0, 150, 150);
      ctx.imageSmoothingEnabled = false;
      const sx = x * k - 75 / z, sy = y * k - 75 / z;
      ctx.drawImage(view, sx, sy, 150 / z, 150 / z, 0, 0, 150, 150);
      ctx.strokeStyle = "#fff"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(75, 60); ctx.lineTo(75, 90); ctx.moveTo(60, 75); ctx.lineTo(90, 75); ctx.stroke();
      // keep the magnifier away from the finger
      mag.classList.toggle("right", x < src.width / 2 && y < src.height / 2);
      mag.hidden = false;
    }
    handles.forEach((b, i) => {
      b.addEventListener("pointerdown", (e) => {
        e.preventDefault(); b.focus(); b.setPointerCapture(e.pointerId); b.classList.add("drag");
        const move = (ev) => {
          const r = view.getBoundingClientRect();
          quad[i] = clampPt([((ev.clientX - r.left) / r.width) * src.width, ((ev.clientY - r.top) / r.height) * src.height]);
          upd(); drawMag(i);
        };
        const up = () => { b.classList.remove("drag"); mag.hidden = true; b.removeEventListener("pointermove", move); b.removeEventListener("pointerup", up); b.removeEventListener("pointercancel", up); };
        b.addEventListener("pointermove", move); b.addEventListener("pointerup", up); b.addEventListener("pointercancel", up);
      });
      b.addEventListener("keydown", (e) => {
        const d = Math.max(1, src.width / (e.shiftKey ? 40 : 250));
        const mv = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[e.key];
        if (!mv) return;
        e.preventDefault(); e.stopPropagation();
        quad[i] = clampPt([quad[i][0] + mv[0], quad[i][1] + mv[1]]);
        upd(); drawMag(i);
        clearTimeout(b.magT); b.magT = setTimeout(() => { mag.hidden = true; }, 900);
      });
    });
    clear(body).append(h("div.scan-step",
      h("div.scan-stage", wrap),
      h("div.cr-controls.scan-ctl",
        info,
        h("div.row.wrap",
          btn("wand", "Auto-detect again", () => { const r = detect(src); quad = r.quad; conf = r.confidence; upd(); toast(r.found ? "Page found." : "Couldn't find a page edge. Place the corners yourself."); }, "ghost sm"),
          btn("fullscreen", "Reset to full", () => { quad = [[0, 0], [src.width, 0], [src.width, src.height], [0, src.height]]; upd(); }, "ghost sm")),
        h("div.row.wrap", btn("back", "Retake", () => showSource(), "ghost"), flatB))));
    upd();
    if (!found) toast("Couldn't find the page edges. Drag the corners onto the page.");
    void conf;
  }

  /* ---------- step 3: result ---------- */
  function outSize() {
    const a0 = quadAspect(quad);
    const target = paper === "a4" ? 1 / Math.SQRT2 : paper === "letter" ? 8.5 / 11 : a0;
    const a = paper === "orig" ? a0 : a0 >= 1 ? 1 / target : target;
    const d = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
    const long = Math.min(MAX_OUT, Math.max(d(quad[0], quad[1]), d(quad[3], quad[2]), d(quad[0], quad[3]), d(quad[1], quad[2])));
    return a >= 1 ? [Math.round(long), Math.round(long / a)] : [Math.round(long * a), Math.round(long)];
  }
  async function doFlatten() {
    const t = toast("Flattening…", { ms: 60000 });
    await nextFrame();
    try {
      const [w, hh] = outSize();
      const out = warpQuad(imageData(src), quad, w, hh);
      if (!out) throw new Error("Those corners can't be flattened.");
      for (let i = 3; i < out.data.length; i += 4) out.data[i] = 255;
      flat = putCanvas(out);
      rot = 0;
      showResult();
    } catch (e) { toast(e.message || "Couldn't flatten the page."); }
    finally { t.remove(); }
  }
  // final page canvas at full or preview resolution
  function finish(max) {
    const base = max ? fitCanvas(flat, max) : flat;
    const img = enhance(imageData(base), look);
    return rotated(putCanvas(img), rot);
  }
  function showResult() {
    step = "result";
    const view = h("div.scan-result");
    let pending = 0;
    const draw = async () => {
      const my = ++pending;
      view.classList.add("working");
      await nextFrame();
      if (my !== pending) return;
      const c = finish(PREVIEW);
      c.className = "scan-out";
      view.replaceChildren(c);
      view.classList.remove("working");
    };
    const keep = h("button.btn.primary", { type: "button", onclick: async () => {
      keep.disabled = true;
      const t = toast("Saving page…", { ms: 60000 });
      await nextFrame();
      try {
        const c = finish(0), blob = await toBlob(c, 0.9);
        if (!blob) throw new Error("Couldn't encode the page.");
        pages.push({ blob, url: URL.createObjectURL(blob), w: c.width, h: c.height });
        haptic("success");
        toast(`Page ${pages.length} added.`);
        flat = null; src = null;
        renderPages(); showSource();
      } catch (e) { toast(e.message || "Couldn't keep the page."); keep.disabled = false; }
      finally { t.remove(); }
    } }, ic("check"), "Keep page");
    clear(body).append(h("div.scan-step",
      h("div.scan-stage", view),
      h("div.cr-controls.scan-ctl",
        h("div.field", h("span.small.muted", "Look"), chipRow(LOOKS, look, (v) => { look = v; draw(); }, "wrap")),
        h("div.field", h("span.small.muted", "Page shape"), chipRow(PAPERS, paper, async (v) => { paper = v; await doFlatten(); })),
        h("div.row.wrap",
          btn("rotateRight", "Rotate", () => { rot = (rot + 1) % 4; draw(); }, "ghost sm"),
          btn("crop", "Adjust corners", () => showCorners(true), "ghost sm")),
        h("div.row.wrap", keep))));
    draw();
  }

  /* ---------- pages + output ---------- */
  function renderPages() {
    clear(pagesBox);
    if (!pages.length) return;
    const list = h("ol.scan-list");
    pages.forEach((p, i) => {
      const move = (d) => { const j = i + d; if (j < 0 || j >= pages.length) return; [pages[i], pages[j]] = [pages[j], pages[i]]; renderPages(); };
      list.append(h("li.scan-thumb",
        h("img", { src: p.url, alt: `Page ${i + 1}` }),
        h("span.scan-n", String(i + 1)),
        h("div.scan-tools",
          iconBtn("chevron", "Move earlier", () => move(-1), "sm up"),
          iconBtn("chevron", "Move later", () => move(1), "sm down"),
          iconBtn("delete", "Delete page", () => { URL.revokeObjectURL(p.url); pages.splice(i, 1); renderPages(); if (step === "source") showSource(); }, "sm"))));
    });
    pagesBox.append(
      h("div.row.scan-pages-head", h("h2", `${pages.length} page${pages.length > 1 ? "s" : ""}`)),
      list,
      h("div.field", h("span.small.muted", "PDF paper"), chipRow([["A4", "A4"], ["letter", "Letter"]], printPaper, (v) => { printPaper = v; })),
      h("div.row.wrap.out-actions",
        btn("save", "Save pages to library", saveAll, "primary"),
        btn("download", "Download", downloadAll, ""),
        btn("print", "Save as PDF / print", printAll, "ghost")));
  }
  const nameOf = (i) => `Scan ${localDay()} p${i + 1}.jpg`;
  async function saveAll() {
    const t = toast("Saving…", { ms: 60000 });
    let n = 0;
    try { for (let i = 0; i < pages.length; i++) { if (await addGenerated(pages[i].blob, nameOf(i), { taken: Date.now() })) n++; } }
    catch (e) { toast(e.message || "Couldn't save the pages."); }
    finally { t.remove(); }
    if (n) { haptic("success"); toast(`Saved ${n} page${n > 1 ? "s" : ""} to your library.`); }
  }
  async function downloadAll() {
    for (let i = 0; i < pages.length; i++) {
      downloadBlob(pages[i].blob, nameOf(i));
      if (pages.length > 1) await new Promise((r) => setTimeout(r, 350)); // browsers throttle bursts of downloads
    }
    if (pages.length > 3) toast(`Saved ${pages.length} files. If some are missing, allow multiple downloads for this site.`, { ms: 6000 });
  }
  async function printAll() {
    if (!pages.length) return;
    const root = h("div.print-root");
    for (const p of pages) {
      root.append(h("section.print-page", { style: { gridTemplateColumns: "1fr", gridTemplateRows: "1fr", padding: "0" } },
        h("figure.print-cell", { style: { gridTemplateRows: "1fr" } }, h("img", { src: p.url, alt: "", style: { objectFit: "contain" } }))));
    }
    const landscape = pages.filter((p) => p.w > p.h).length > pages.length / 2;
    const style = h("style", `@page { size: ${printPaper} ${landscape ? "landscape" : "portrait"}; margin: 0 }`);
    document.head.append(style); document.body.append(root);
    await Promise.all([...root.querySelectorAll("img")].map((i) => Promise.race([i.decode().catch(() => {}), new Promise((r) => setTimeout(r, 4000))])));
    document.documentElement.classList.add("printing");
    const done = () => { document.documentElement.classList.remove("printing"); root.remove(); style.remove(); removeEventListener("afterprint", done); };
    addEventListener("afterprint", done);
    setTimeout(() => { window.print(); setTimeout(() => { if (document.documentElement.classList.contains("printing") && !matchMedia("print").matches) done(); }, 1500); }, 60);
  }

  showSource();
  return page;
}
