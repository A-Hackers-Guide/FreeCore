// "Read question aloud" with the suite voice (core/voice.js), the same way FreeBooks/flash.js does it:
// resolveVoice() picks a voice that can speak right now, createReader() speaks, and the button
// toggles between reading and stopping. Loaded on first click, so it costs nothing until used.
import { h, icon, toast } from "../../core/core.js";
import { speak as markupSpeech } from "../engine/render.js";

let reader = null, speaking = 0;

// The question and (when it has them) its choices as speakable text.
export function questionSpeech(p) {
  if (!p) return "";
  const choices = p.choices && p.a && p.a.kind !== "order" ? ". " + p.choices.map((c, i) => String.fromCharCode(65 + i) + ": " + c).join(". ") : "";
  return markupSpeech(p.q + choices);
}

export function stopReading() {
  speaking++;
  if (reader) { try { reader.stop(true); } catch {} }
}

// Speaks `text`; resolves true when it finished, false when stopped, interrupted or failed.
export async function readAloud(text) {
  const my = ++speaking;
  try {
    if (!reader) {
      const { createReader, resolveVoice } = await import("../../core/voice.js");
      const id = await resolveVoice();
      if (!id) { toast("No reading voice is ready on this device. Pick one in a FreeBooks reader's read-aloud settings."); return false; }
      reader = createReader({ voice: id });
      reader.on("notice", (n) => toast(n.message, { ms: 6000 }));
    }
    if (my !== speaking) return false;
    const r = reader;
    return await new Promise((res) => {
      let off = () => {}, off2 = () => {};
      const fin = (ok) => { off(); off2(); res(ok && my === speaking); };
      off = r.on("state", (s) => { if (s === "ended") fin(true); else if (s === "error") fin(false); else if (s === "idle" && my !== speaking) fin(false); });
      off2 = r.on("error", () => fin(false));
      try { r.stop(true); r.load(String(text).replace(/\s+/g, " ").trim()); r.play(); } catch { fin(false); }
    });
  } catch (e) {
    toast("The voice couldn't start: " + ((e && e.message) || "try a different voice") + ".");
    return false;
  }
}

// A button that reads getText() aloud, and stops it when pressed again.
export function readAloudButton(getText, cls = "") {
  let on = false;
  const b = h("button.btn.ghost.sm.fa-readq" + (cls ? "." + cls : ""), { type: "button", "aria-pressed": "false", title: "Read the question aloud" },
    h("span", { html: icon("volume"), style: "display:contents" }), h("span.fa-readq-t", "Read question aloud"));
  // The name stays "Read question aloud" and aria-pressed carries the state (a changing name plus aria-pressed is announced twice).
  const paint = () => { b.setAttribute("aria-pressed", String(on)); b.title = on ? "Stop reading" : "Read question aloud"; };
  b.onclick = async () => {
    if (on) { on = false; stopReading(); paint(); return; }
    on = true; paint();
    await readAloud(getText());
    on = false; if (b.isConnected) paint();
  };
  return b;
}
