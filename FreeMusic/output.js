// Choose where FreeMusic plays: speakers, headphones, a USB DAC, HDMI...
// Uses the browser's own output picker where there is one, otherwise lists
// the outputs (names need a one-time microphone permission in some browsers;
// nothing is recorded, the microphone is released at once). The choice is
// remembered on this device only and applied to every player element and to
// the Web Audio graph (EQ / effects).
import { h, dialog, toast } from "../core/core.js";
import * as P from "./player.js";
import { store, on } from "./store.js";

const md = () => navigator.mediaDevices;
export const canChooseOutput = () => !!(md() && (md().selectAudioOutput || ("setSinkId" in HTMLMediaElement.prototype && md().enumerateDevices)));
export const outputId = () => store.get("outputDevice", "");
export const outputName = () => store.get("outputName", "");

async function applySink(id) {
  let ok = true;
  for (const el of P.mediaElements()) {
    if (typeof el.setSinkId !== "function") { ok = false; continue; }
    try { await el.setSinkId(id || ""); } catch { ok = false; }
  }
  if (!(await routeGraph(id))) ok = false;
  return ok;
}
// The Web Audio graph (EQ, effects, loudness levelling) plays through the
// AudioContext, not the elements. Browsers whose AudioContext can't choose an
// output get the graph through a MediaStream played by a hidden element that
// can (only once that element is allowed to play; until then the default
// output keeps working instead of going silent).
let sinkEl = null, msd = null;
async function routeGraph(id) {
  const ctx = P.audioContext();
  if (!ctx) return true;
  if (typeof ctx.setSinkId === "function") { try { await ctx.setSinkId(id || ""); return true; } catch { return false; } }
  if (!id) { if (sinkEl) { P.setOutputNode(null); sinkEl.pause(); } return true; }
  if (typeof HTMLMediaElement.prototype.setSinkId !== "function" || !ctx.createMediaStreamDestination) return false;
  if (!msd) { msd = ctx.createMediaStreamDestination(); sinkEl = new Audio(); sinkEl.srcObject = msd.stream; }
  try { await sinkEl.setSinkId(id); } catch { return false; }
  try { await sinkEl.play(); P.setOutputNode(msd); return true; } catch { P.setOutputNode(null); return false; }
}
// Re-apply the saved output when the Web Audio graph is created later, and
// retry the hidden element when playback starts (a user gesture by then).
P.onGraph(() => { if (outputId()) routeGraph(outputId()).catch(() => {}); });
on("state", (st) => { if (st && st.playing && sinkEl && sinkEl.paused && outputId()) routeGraph(outputId()).catch(() => {}); });
// And on start (ignored quietly if the browser no longer allows it).
if (outputId()) setTimeout(() => applySink(outputId()), 0);

async function choose(id, name) {
  const ok = await applySink(id);
  store.set("outputDevice", id || "");
  store.set("outputName", id ? name || "Selected output" : "");
  toast(ok ? `Playing on ${id ? name || "the selected output" : "the system default output"}.` : "This browser couldn't switch every player to that output.");
}

export async function chooseOutput() {
  if (!canChooseOutput()) return toast("This browser can't choose an audio output. Use your system's sound settings.");
  // The browser's own picker (no microphone permission needed).
  if (md().selectAudioOutput) {
    try { const d = await md().selectAudioOutput(outputId() ? { deviceId: outputId() } : undefined); return choose(d.deviceId, d.label); }
    catch (e) { if (e && e.name === "NotAllowedError") return; /* fall back to the list */ }
  }
  let outs = (await md().enumerateDevices().catch(() => [])).filter((d) => d.kind === "audiooutput");
  const body = h("div.stack.output-list");
  const fill = () => {
    const named = outs.some((d) => d.label && d.deviceId);
    body.replaceChildren(
      h("p.muted.small", "Pick where FreeMusic plays. The choice is remembered on this device."),
      h("div.list", [{ deviceId: "", label: "System default" }, ...outs.filter((d) => d.deviceId && d.deviceId !== "default")].map((d) =>
        h("button.item.output-item" + ((outputId() || "") === d.deviceId ? ".on" : ""), { type: "button", onclick: () => { choose(d.deviceId, d.label); close && close(); } },
          h("div.meta", h("div.title", d.label || "Output " + (outs.indexOf(d) + 1)), (outputId() || "") === d.deviceId ? h("div.sub", "In use") : null)))));
    if (!named) body.append(h("button.btn.ghost.sm", { type: "button", onclick: async () => {
      try { const s = await md().getUserMedia({ audio: true }); s.getTracks().forEach((t) => t.stop()); } catch { return toast("Without that permission the browser only shows the default output."); }
      outs = (await md().enumerateDevices().catch(() => [])).filter((d) => d.kind === "audiooutput");
      fill();
    } }, "Show device names (asks for microphone permission once; nothing is recorded)"));
  };
  let close = null;
  fill();
  await dialog({ title: "Audio output", body, onOpen: (_, c) => { close = c; } });
}
