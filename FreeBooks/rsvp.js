// FreeBooks speed reader (RSVP, Spritz-style): one word at a time at a fixed
// point, with the optimal recognition letter in colour and natural pauses at
// punctuation. Starts where you are, continues across chapters, and puts the
// reader back at the last word shown when you close it.
import { h, icon, iconBtn, rangeFill, clamp, toast } from "../core/core.js";
import { store } from "./store.js";
import { tokenizeRsvp, orpIndex, rsvpDelay } from "./logic.js";

let R = null;
export const rsvpOpen = () => !!R;
export function closeRsvp() { if (R) R.close(); }

// opts: { host, text, start, lang, title, chapter, next: async () => ({ text, chapter }) | null, onClose: (off) => void }
export function openRsvp(opts) {
  closeRsvp();
  let words = tokenizeRsvp(opts.text);
  let idx = Math.max(0, words.findIndex((w) => w.i + w.w.length > (opts.start || 0)));
  let wpmV = clamp(store.get("rsvpWpm", 300), 100, 1000);
  let timer = 0, playing = false, chunk = store.get("rsvpChunk", 1);
  const pre = h("span.rv-pre"), orp = h("span.rv-orp"), post = h("span.rv-post");
  const wordEl = h("div.rv-word", { "aria-live": "off" }, pre, orp, post);
  const ctx = h("p.rv-ctx", "");
  const chEl = h("span.small.ellipsis.grow", opts.chapter || "");
  const prog = h("div.rv-prog", h("i"));
  const wpmOut = h("span.small.rv-wpm", wpmV + " wpm");
  const slider = h("input.range", { type: "range", min: "100", max: "1000", step: "25", value: String(wpmV), "aria-label": "Words per minute",
    oninput: () => { wpmV = +slider.value; wpmOut.textContent = wpmV + " wpm"; rangeFill(slider); store.set("rsvpWpm", wpmV); } });
  const playBtn = iconBtn("play", "Play / pause (Space)", () => toggle(), "fill lg");
  const chunkBtn = h("button.chip", { type: "button", title: "Words shown at once", onclick: () => { chunk = chunk === 1 ? 2 : chunk === 2 ? 3 : 1; store.set("rsvpChunk", chunk); chunkBtn.textContent = chunk + (chunk === 1 ? " word" : " words"); show(); } }, chunk + (chunk === 1 ? " word" : " words"));
  const el = h("div.rsvp", { role: "dialog", "aria-label": "Speed reader", dataset: { nav: "capture" }, lang: opts.lang || "" },
    h("div.rv-top", h("strong.ellipsis", opts.title || "Speed reader"), chEl, iconBtn("close", "Close speed reader (Esc)", () => close())),
    h("div.rv-stage", { onclick: () => toggle() }, h("div.rv-guide"), wordEl, h("div.rv-guide.bot")),
    ctx,
    h("div.rv-bottom",
      prog,
      h("div.row.center.rv-ctrl",
        iconBtn("replay10", "Back a sentence (←)", () => step(-1, true)),
        iconBtn("prev", "Previous word", () => step(-1)),
        playBtn,
        iconBtn("next", "Next word", () => step(1)),
        iconBtn("forward10", "Forward a sentence (→)", () => step(1, true))),
      h("div.row.rv-speed", iconBtn("remove", "Slower (↓)", () => setWpm(wpmV - 25)), h("div.grow", slider), iconBtn("add", "Faster (↑)", () => setWpm(wpmV + 25)), wpmOut, chunkBtn),
      h("p.small.muted.center-text", "Space: play/pause · ←/→: sentence · ↑/↓: speed · Esc: back to the page")));
  setTimeout(() => rangeFill(slider));

  function setWpm(v) { wpmV = clamp(v, 100, 1000); slider.value = String(wpmV); slider.dispatchEvent(new Event("input")); }
  function current() { return words.slice(idx, idx + chunk); }
  function show() {
    const cur = current();
    if (!cur.length) { pre.textContent = ""; orp.textContent = ""; post.textContent = "The end."; return; }
    if (chunk === 1) {
      const w = cur[0].w, k = orpIndex(w);
      pre.textContent = w.slice(0, k); orp.textContent = w[k] || ""; post.textContent = w.slice(k + 1);
    } else {
      const s = cur.map((x) => x.w).join(" ");
      const mid = Math.floor(s.length / 2);
      pre.textContent = s.slice(0, mid); orp.textContent = s[mid]; post.textContent = s.slice(mid + 1);
    }
    // Context: a few words either side, dim.
    const a = Math.max(0, idx - 8), b = Math.min(words.length, idx + chunk + 8);
    ctx.replaceChildren(words.slice(a, idx).map((x) => x.w).join(" ") + " ", h("b", cur.map((x) => x.w).join(" ")), " " + words.slice(idx + chunk, b).map((x) => x.w).join(" "));
    prog.firstChild.style.width = (words.length ? (idx / words.length) * 100 : 100) + "%";
  }
  async function tick() {
    if (!playing || R !== api) return;
    const cur = current();
    if (!cur.length) {
      const more = opts.next ? await opts.next() : null;
      if (R !== api) return;
      if (more && more.text) { words = tokenizeRsvp(more.text); idx = 0; chEl.textContent = more.chapter || ""; show(); timer = setTimeout(tick, 900); return; }
      pause(); show(); return;
    }
    show();
    const d = cur.reduce((s, w) => s + rsvpDelay(w, wpmV), 0) / Math.max(1, Math.sqrt(chunk));
    timer = setTimeout(() => { idx += chunk; tick(); }, d);
  }
  function play() { if (playing) return; playing = true; setIcon(); tick(); }
  function pause() { playing = false; clearTimeout(timer); setIcon(); }
  function setIcon() { playBtn.innerHTML = icon(playing ? "pause" : "play"); playBtn.setAttribute("aria-pressed", String(playing)); el.classList.toggle("playing", playing); }
  function toggle() { playing ? pause() : play(); }
  function step(d, sentence = false) {
    pause();
    if (!sentence) idx = clamp(idx + d * chunk, 0, Math.max(0, words.length - 1));
    else if (d < 0) { let i = Math.max(0, idx - 2); while (i > 0 && !/[.!?…]["”’)\]]*$/.test(words[i - 1].w)) i--; idx = i; }
    else { let i = idx; while (i < words.length - 1 && !/[.!?…]["”’)\]]*$/.test(words[i].w)) i++; idx = Math.min(words.length - 1, i + 1); }
    show();
  }
  const onKey = (e) => {
    if (document.querySelector(".backdrop")) return;
    const k = e.key;
    const map = { " ": toggle, Enter: toggle, ArrowLeft: () => step(-1, true), ArrowRight: () => step(1, true), ArrowUp: () => setWpm(wpmV + 25), ArrowDown: () => setWpm(wpmV - 25), Escape: () => close(), MediaPlayPause: toggle, ",": () => step(-1), ".": () => step(1) };
    if (/^(INPUT|SELECT|TEXTAREA)$/.test((e.target || {}).tagName || "") && k !== "Escape") return;
    if (e.target && e.target.closest && e.target.closest("button") && (k === " " || k === "Enter")) return;
    const f = map[k];
    if (!f) return;
    e.preventDefault(); e.stopImmediatePropagation();
    f();
  };
  const onBack = (e) => { e.preventDefault(); close(); };
  addEventListener("keydown", onKey, true);
  addEventListener("fc:back", onBack);
  function close() {
    if (R !== api) return;
    pause();
    R = null;
    removeEventListener("keydown", onKey, true);
    removeEventListener("fc:back", onBack);
    el.remove();
    const w = words[Math.min(idx, words.length - 1)];
    opts.onClose && opts.onClose(w ? w.i : 0, api.chapterChanged);
  }
  const api = { close, el };
  R = api;
  (opts.host || document.body).append(el);
  show();
  setIcon();
  setTimeout(() => playBtn.focus(), 30);
  if (!store.get("seenRsvp")) { store.set("seenRsvp", true); toast("Speed reader: keep your eyes on the red letter. Press Space to start.", { ms: 6000 }); }
  return api;
}
