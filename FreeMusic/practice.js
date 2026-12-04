// Practice tools for musicians, around what's playing:
//   Practice sheet   speed with or without pitch change, key shift, exact
//                    A-B loop with nudges, a speed trainer (+x% every loop up
//                    to full speed), a click at the song's tempo, vocal reduce
//   Key & chords     (Tools tab) the song's key, Camelot code and a chord
//                    timeline from on-device chroma analysis (keydetect.js);
//                    tap a chord to jump there.
import { h, clear, dialog, toast, fmt, rangeFill } from "../core/core.js";
import * as P from "./player.js";
import { db, on, onWhile, isStream, isSpoken } from "./store.js";
import { loadLibrary } from "./library.js";
import { getFx, setFx } from "./effects.js";
import { audioBuffer, detectBPM, metronomeSet, metronomeStart, metronomeStop, metronomeState } from "./tools.js";
import { analyzeKey } from "./keydetect.js";
import { btn } from "./ui.js";

const canPractice = (t) => t && !isStream(t) && !isSpoken(t);

/* ---------------------------------------------------- key / chord analysis */
const cache = new Map(); // track id -> Promise<result>
export function keyFor(t) {
  if (!cache.has(t.id)) {
    cache.set(t.id, (async () => {
      const buf = await audioBuffer(t);
      const chans = [...Array(Math.min(2, buf.numberOfChannels)).keys()].map((c) => buf.getChannelData(c));
      // Let the page paint first; the analysis takes a moment on long songs.
      await new Promise((r) => setTimeout(r, 30));
      const r = analyzeKey(chans, buf.sampleRate);
      if (t.kind === "local") {
        const L = await loadLibrary(), rec = L.get(t.id);
        if (rec) { const nr = { ...rec, key: r.key.name, camelot: r.key.camelot }; L.set(t.id, nr); db.put("tracks", t.id, nr).catch(() => {}); }
      }
      return r;
    })().catch((e) => { cache.delete(t.id); throw e; }));
  }
  return cache.get(t.id);
}

export function keyView(page) {
  const out = h("div.stack.key-view");
  const draw = async () => {
    const t = P.player.current;
    if (!canPractice(t)) {
      clear(out).append(h("div.empty", h("p", "Play a song from your library, your downloads or the Internet Archive, then find its key and chords here.")));
      return;
    }
    clear(out).append(h("div.card.stack", h("p", h("strong", t.title), t.artist ? h("span.muted", " · " + t.artist) : null), h("div.row", h("span.spinner"), h("span.muted", "Listening for the key and chords on this device…"))));
    let r;
    try { r = await keyFor(t); } catch (e) { clear(out).append(h("p.note", (e && e.message) || "Couldn't analyse this song.")); return; }
    if (P.player.current !== t && P.player.current && P.player.current.id !== t.id) return draw();
    const chips = r.chords.map((c) => h("button.chip.chord-chip", { type: "button", dataset: { t: c.t }, title: fmt.time(c.t), onclick: () => P.seek(c.t) }, c.chord === "N" ? "–" : c.chord));
    const now = h("div.chord-now", "–");
    const unique = [...new Set(r.chords.map((c) => c.chord).filter((c) => c !== "N"))];
    clear(out).append(
      h("div.card.key-hero",
        h("div", h("p.eyebrow", "Key"), h("h2", r.key.name), h("p.muted", `Camelot ${r.key.camelot} · confidence ${Math.round(r.key.confidence * 100)}%`)),
        h("div", h("p.eyebrow", "Now"), now)),
      h("p.muted.small", "Also possible: " + r.key.ranked.slice(1, 4).map((k) => k.name).join(", ") + "."),
      h("h3", "Chords used"), h("div.chips.wrap", unique.slice(0, 24).map((c) => h("span.chip", c))),
      h("h3", "Chord timeline"), h("div.chips.wrap.chord-line", chips),
      h("p.muted.small", "Worked out from the song's pitch content on this device. Simple major / minor chords only; treat it as a starting point for playing along."),
      btn("tune", "Practice this song", () => openPractice(), "ghost sm"));
    let last = -1;
    const tick = () => {
      if (!out.isConnected) return;
      const tm = P.times().time;
      let i = -1; r.chords.forEach((c, k) => { if (c.t <= tm) i = k; });
      if (i !== last) { if (chips[last]) chips[last].classList.remove("on"); if (chips[i]) { chips[i].classList.add("on"); now.textContent = r.chords[i].chord === "N" ? "–" : r.chords[i].chord; } last = i; }
    };
    onWhile(out, "time", tick);
    tick();
  };
  draw();
  onWhile(out, "track", () => setTimeout(draw, 60));
  return out;
}

/* ------------------------------------------------------------ the sheet */
let trainer = null; // { step, target }
on("abloop", () => {
  if (!trainer) return;
  const r = Math.min(trainer.target, Math.round((P.player.rate + trainer.step) * 100) / 100);
  if (r !== P.player.rate) { P.setRate(r, false); toast(`Loop speed ${Math.round(r * 100)}%`, { ms: 1000, id: "trainer" }); }
  if (r >= trainer.target) { trainer = null; toast("Full speed reached. Nice work!", { id: "trainer" }); }
});
on("track", () => { trainer = null; });

export function openPractice() {
  const t = P.player.current;
  if (!canPractice(t)) return toast("Practice mode works for songs from your library, downloads and free music.");
  if (!P.processingFor(t)) toast("This source can't be processed: speed works, key shift and vocal reduce may not.", { ms: 5000 });
  const fx = getFx();
  const pct = (v) => Math.round(v * 100) + "%";
  // Speed
  const speedVal = h("span.fx-val", pct(P.player.rate));
  const speed = h("input.range", { type: "range", min: 0.5, max: 1.5, step: 0.05, value: P.player.rate, "aria-label": "Speed" });
  const speedFill = rangeFill(speed);
  speed.addEventListener("input", () => { P.setRate(+speed.value, false); speedVal.textContent = pct(+speed.value); });
  const keepPitch = h("input", { type: "checkbox", checked: !fx.vinyl, "aria-label": "Keep the pitch when changing speed", onchange: () => setFx({ vinyl: !keepPitch.checked }) });
  // Key
  const keyVal = h("span.fx-val");
  const keyR = h("input.range", { type: "range", min: -6, max: 6, step: 1, value: fx.pitch || 0, "aria-label": "Key shift (semitones)" });
  const keyText = (v) => (v ? `${v > 0 ? "+" : ""}${v} st` : "Original");
  keyVal.textContent = keyText(+keyR.value);
  rangeFill(keyR);
  keyR.addEventListener("input", () => { keyVal.textContent = keyText(+keyR.value); setFx({ pitch: +keyR.value }); });
  // A-B loop
  const abLine = h("div.muted.small.ab-line");
  const showAB = () => { const ab = P.abInfo(); abLine.textContent = !ab ? "No loop. Set A where the hard part starts, B where it ends." : ab.b == null ? `A at ${fmt.time(ab.a)}, now set B.` : `Looping ${fmt.time(ab.a)} → ${fmt.time(ab.b)} (${(ab.b - ab.a).toFixed(1)} s)`; };
  const nudge = (which, d) => { const ab = P.abInfo(); if (!ab) return; if (which === "a") P.setAB(Math.max(0, ab.a + d), ab.b); else if (ab.b != null) P.setAB(ab.a, ab.b + d); };
  // Trainer
  const startPct = h("select.input.sm", { "aria-label": "Trainer start speed" }, [50, 60, 70, 75, 80, 90].map((v) => h("option", { value: v / 100, selected: v === 70 }, v + "%")));
  const stepPct = h("select.input.sm", { "aria-label": "Speed added every loop" }, [2, 5, 10].map((v) => h("option", { value: v / 100, selected: v === 5 }, "+" + v + "% per loop")));
  const trainBtn = btn("speed", trainer ? "Stop trainer" : "Start trainer", () => {
    if (trainer) { trainer = null; trainBtn.lastChild.textContent = "Start trainer"; return; }
    const ab = P.abInfo();
    if (!ab || ab.b == null) return toast("Set an A-B loop first.");
    trainer = { step: +stepPct.value, target: 1 };
    P.setRate(+startPct.value, false); speed.value = P.player.rate; speedFill && speedFill(); speedVal.textContent = pct(P.player.rate);
    P.seek(ab.a);
    trainBtn.lastChild.textContent = "Stop trainer";
    toast(`Trainer: starting at ${pct(+startPct.value)}, ${pct(+stepPct.value)} faster every loop.`);
  }, "sm");
  // Click track
  const clickInfo = h("span.muted.small", "");
  const clickBtn = btn("timer", metronomeState().running ? "Stop click" : "Click at song tempo", async () => {
    if (metronomeState().running) { metronomeStop(); clickBtn.lastChild.textContent = "Click at song tempo"; return; }
    clickInfo.textContent = "Finding the tempo…";
    try {
      const bpm = await detectBPM(t);
      if (!bpm) { clickInfo.textContent = "Couldn't find a steady tempo."; return; }
      metronomeSet({ bpm: bpm * P.player.rate });
      metronomeStart();
      clickInfo.textContent = `${Math.round(bpm * P.player.rate)} BPM. Press “On the beat” on a downbeat to line it up.`;
      clickBtn.lastChild.textContent = "Stop click";
    } catch (e) { clickInfo.textContent = (e && e.message) || "Couldn't measure the tempo."; }
  }, "sm");
  const vocal = h("input", { type: "checkbox", checked: fx.vocal, "aria-label": "Vocal reduce", onchange: () => setFx({ vocal: vocal.checked }) });
  const body = h("div.stack.practice-sheet",
    h("p.muted.small", h("strong", t.title), t.artist ? " · " + t.artist : ""),
    h("div.fx-slider", h("div.row", h("span.grow", "Speed"), speedVal), speed,
      h("div.row.wrap", ...[0.5, 0.75, 0.9, 1].map((v) => h("button.chip", { type: "button", onclick: () => { P.setRate(v, false); speed.value = v; speedFill && speedFill(); speedVal.textContent = pct(v); } }, pct(v))))),
    h("label.setting", h("div.grow", h("div", "Keep the pitch"), h("div.muted.small", "Slow down without the song sounding lower.")), h("span.switch", keepPitch, h("i"))),
    h("div.fx-slider", h("div.row", h("span.grow", "Key shift"), keyVal), keyR),
    h("div.card.stack",
      h("div.row.wrap", h("strong.grow", "A-B loop"),
        btn("", "Set A", () => { const ab = P.abInfo(); P.setAB(P.times().time, ab && ab.b != null && ab.b > P.times().time ? ab.b : null); }, "sm"),
        btn("", "Set B", () => { const ab = P.abInfo(); if (!ab) return toast("Set A first."); P.setAB(ab.a, P.times().time); }, "sm"),
        btn("close", "Clear", () => { P.clearAB(); trainer = null; }, "ghost sm")),
      h("div.row.wrap", h("span.muted.small", "Nudge"), btn("", "A −0.1 s", () => nudge("a", -0.1), "ghost sm"), btn("", "A +0.1 s", () => nudge("a", 0.1), "ghost sm"), btn("", "B −0.1 s", () => nudge("b", -0.1), "ghost sm"), btn("", "B +0.1 s", () => nudge("b", 0.1), "ghost sm")),
      abLine,
      h("div.row.wrap", h("span.muted.small", "Speed trainer"), startPct, stepPct, trainBtn)),
    h("div.card.stack",
      h("div.row.wrap", clickBtn, btn("", "On the beat", () => { if (metronomeState().running) metronomeSet({ restart: true }); }, "ghost sm")),
      clickInfo),
    h("label.setting", h("div.grow", h("div", "Vocal reduce"), h("div.muted.small", "Cancels the centre of the mix (usually the singer) so you can play or sing the part.")), h("span.switch", vocal, h("i"))),
    h("div.row.wrap", btn("tune", "Key & chords", () => { close && close(); location.hash = "#/tools?tab=key"; }, "ghost sm"), h("span.grow"), btn("history", "Reset all", () => {
      P.setRate(1, false); setFx({ pitch: 0, vocal: false }); P.clearAB(); trainer = null;
      speed.value = 1; speedFill && speedFill(); speedVal.textContent = "100%"; keyR.value = 0; keyVal.textContent = "Original"; vocal.checked = false;
    }, "ghost sm")));
  showAB();
  const offAB = on("ab", showAB);
  let close;
  dialog({ title: "Practice", body, wide: true, onOpen: (_, c) => { close = c; } }).then(() => offAB());
}

