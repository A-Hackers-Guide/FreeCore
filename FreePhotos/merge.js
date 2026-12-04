// Merge: several shots of one scene into one picture, on this device.
// HDR from exposure brackets (exposure fusion), focus stacking, long exposure
// (average), light trails (lighten), and "remove moving people" (median).
// Hand-held shots are aligned first. The heavy maths runs in a worker
// (mergeworker.js → mergemath.js); a quick preview first, full size on save.
import { h, clear, icon, toast, device, plural } from "../core/core.js";
import { loadBitmap, makeCanvas, encodeCanvas } from "./render.js";
import { pickPhotos, chipRow, slider, btn, emptyState, thumbImg } from "./ui.js";
import { outputActions } from "./share.js";
import { meanBrightness } from "./mergemath.js";
import { store } from "./store.js";

export const MERGE_MODES = [
  ["hdr", "HDR", "Blend darker and brighter shots of the same scene: detail in both the sky and the shadows. Use 2 to 5 brackets from a tripod or a steady hand."],
  ["focus", "Focus stack", "Combine shots focused at different distances so everything is sharp (macro, products, landscapes)."],
  ["long", "Long exposure", "Average a burst: silky water, smooth clouds, no tripod filter needed."],
  ["trails", "Light trails", "Keep the brightest of every shot: car lights, stars, sparklers, fireworks."],
  ["clean", "Remove people", "Keep what most shots agree on, so people and cars passing through vanish. Use 5 or more shots."],
];

let worker = null, seq = 0;
function getWorker() {
  if (worker !== null) return worker;
  try { worker = new Worker(new URL("./mergeworker.js", import.meta.url), { type: "module" }); worker.onerror = () => { worker = false; }; }
  catch { worker = false; }
  return worker;
}
// → Promise<{ out, offsets }>
function merge(job, onProgress) {
  const w = getWorker();
  if (!w) return import("./mergeworker.js").then((m) => m.runMerge(job, onProgress));
  return new Promise((resolve, reject) => {
    const id = ++seq;
    const onMsg = (e) => {
      if (e.data.id !== id) return;
      if (e.data.progress != null) { onProgress(e.data.progress); return; }
      w.removeEventListener("message", onMsg);
      if (e.data.error) reject(new Error(e.data.error)); else resolve(e.data);
    };
    w.addEventListener("message", onMsg);
    w.postMessage({ id, ...job }, job.imgs.map((im) => im.data.buffer));
  });
}

async function pixelsOf(items, maxSide) {
  const bmps = [];
  for (const it of items) bmps.push(await loadBitmap(it, { maxSide }));
  // everything at the first photo's size (brackets share one size; others are fitted)
  const W = bmps[0].width, H = bmps[0].height;
  return bmps.map((b) => {
    const c = makeCanvas(W, H), x = c.getContext("2d", { willReadFrequently: true });
    x.imageSmoothingQuality = "high";
    x.drawImage(b, 0, 0, W, H);
    const d = x.getImageData(0, 0, W, H);
    return { data: d.data, width: W, height: H };
  });
}
const toCanvas = (img) => { const c = makeCanvas(img.width, img.height); c.getContext("2d").putImageData(new ImageData(new Uint8ClampedArray(img.data), img.width, img.height), 0, 0); return c; };

export function mergePage(items = []) {
  const st = { items: items.slice(0, 9), mode: store.get("mergeMode", "hdr"), align: store.get("mergeAlign", true), wc: 1, ws: 1, we: 1, power: 4 };
  const stage = h("div.cr-stage.mg-stage");
  const controls = h("div.cr-controls");
  const thumbs = h("div.mg-thumbs");
  const status = h("p.small.muted.mg-status", { "aria-live": "polite" });
  let result = null, busy = false, again = false;

  const head = h("div.page-head", h("a.back-link", { href: "#/create", html: icon("back") + "<span>Create</span>" }), h("h1", "Merge"));
  const page = h("div.page.cr-page.mg-page", head, h("div.cr-layout", stage, controls));

  async function choose() {
    const got = await pickPhotos({ title: "Choose 2 to 9 shots of the same scene", min: 2, max: 9, preselect: st.items.map((i) => i.id) });
    if (got.length >= 2) { st.items = got; result = null; build(); run(); }
  }
  function build() {
    clear(thumbs).append(...st.items.map((it) => h("span.mg-th", thumbImg(it))));
    const desc = (MERGE_MODES.find((m) => m[0] === st.mode) || MERGE_MODES[0])[2];
    clear(controls).append(
      h("div.row.wrap", btn("photo", st.items.length ? "Change photos" : "Choose photos", choose, "ghost sm"), h("span.small.muted", plural(st.items.length, "shot"))),
      thumbs,
      chipRow(MERGE_MODES.map(([v, l]) => [v, l]), st.mode, (v) => { st.mode = v; store.set("mergeMode", v); build(); run(); }),
      h("p.small.muted", desc),
      h("label.setting", h("div.grow", h("div", "Align hand-held shots"), h("div.muted.small", "Lines the shots up first (small shifts only).")), h("span.switch", h("input", { type: "checkbox", checked: st.align, onchange: (e) => { st.align = e.target.checked; store.set("mergeAlign", st.align); run(); } }), h("i"))),
      st.mode === "hdr" ? h("div.ed-group", h("h4", "Blend"),
        slider({ label: "Detail", min: 0, max: 20, value: st.wc * 10, format: (v) => (v / 10).toFixed(1), reset: 10, onChange: (v) => { st.wc = v / 10; run(); } }),
        slider({ label: "Colour", min: 0, max: 20, value: st.ws * 10, format: (v) => (v / 10).toFixed(1), reset: 10, onChange: (v) => { st.ws = v / 10; run(); } }),
        slider({ label: "Mid-tones", min: 0, max: 20, value: st.we * 10, format: (v) => (v / 10).toFixed(1), reset: 10, onChange: (v) => { st.we = v / 10; run(); } })) : null,
      st.mode === "focus" ? slider({ label: "Selectivity", min: 1, max: 8, value: st.power, format: String, reset: 4, onChange: (v) => { st.power = v; run(); } }) : null,
      status,
      outputActions({
        name: () => "freephotos-" + st.mode + "-" + new Date().toISOString().slice(0, 10),
        taken: st.items[0] ? st.items[0].taken : undefined,
        title: "Merged photo",
        getBlob: async () => {
          if (!st.items.length) throw new Error("Choose photos first.");
          const max = device.lowEnd ? 1800 : 3200;
          const { out } = await compute(max);
          return encodeCanvas(toCanvas(out), { format: "image/jpeg", quality: 93 });
        },
      }));
  }
  async function compute(maxSide) {
    let imgs = await pixelsOf(st.items, maxSide);
    if (st.mode === "hdr") imgs = imgs.slice().sort((a, b) => meanBrightness(a) - meanBrightness(b)); // order doesn't matter for fusion, but keep the reference mid-exposed
    if (st.mode === "hdr" && imgs.length > 2) { const mid = imgs.splice(Math.floor(imgs.length / 2), 1)[0]; imgs.unshift(mid); }
    return merge({ mode: st.mode, imgs, opts: { align: st.align, wc: st.wc, ws: st.ws, we: st.we, power: st.power } }, (p) => { status.textContent = `Merging… ${Math.round(p * 100)}%`; });
  }
  async function run() {
    if (st.items.length < 2) return;
    if (busy) { again = true; return; }
    busy = true;
    clear(stage).append(h("div.loading", h("div.spinner")));
    status.textContent = "Loading shots…";
    const t0 = performance.now();
    try {
      const { out, offsets } = await compute(device.lowEnd ? 700 : 1100);
      result = toCanvas(out);
      result.className = "cr-canvas";
      result.setAttribute("role", "img"); result.setAttribute("aria-label", "Merged preview");
      clear(stage).append(result);
      const moved = (offsets || []).filter(([x, y]) => x || y).length;
      status.textContent = `Preview ready in ${((performance.now() - t0) / 1000).toFixed(1)} s${st.align ? ` · ${moved ? plural(moved, "shot") + " aligned" : "no shift needed"}` : ""}. Download or save renders at full size.`;
    } catch (e) {
      clear(stage).append(emptyState("warning", "Couldn't merge these photos", e.message || "Try fewer or smaller photos."));
      status.textContent = "";
    } finally {
      busy = false;
      if (again) { again = false; run(); }
    }
  }

  if (st.items.length >= 2) { build(); run(); }
  else {
    build();
    clear(stage).append(emptyState("hdr", "Merge shots of one scene", "HDR from brackets, focus stacking, long exposure, light trails, or remove people walking through.", btn("photo", "Choose photos", choose, "primary")));
  }
  return page;
}
