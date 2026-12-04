// Skip silence at the start and end of songs (off by default). Uses the
// waveform FreeMusic already measured on this device (analysis.js), so it
// works for your library, downloads and anything else that has been
// analysed; songs not measured yet play untrimmed (and get measured in the
// background). Never applies to podcasts, audiobooks or radio.
import * as P from "./player.js";
import { store, isStream, isSpoken } from "./store.js";
import { cachedAnalysis, canAnalyze, analyze } from "./analysis.js";
import { silenceTrim } from "./playmath.js";

export const trimOn = () => store.get("trimSilence", false);
export function setTrim(on) { store.set("trimSilence", !!on); }

export async function trimFor(t) {
  if (!trimOn() || !t || isStream(t) || isSpoken(t) || t.start != null) return null;
  const a = await cachedAnalysis(t);
  if (!a) { if (canAnalyze(t)) analyze(t, { slot: "trim" }); return null; } // measured for next time
  if (!a.peaks || !a.dur) return null;
  const peaks = a.peaks instanceof Uint8Array ? a.peaks : new Uint8Array(a.peaks);
  const r = silenceTrim(peaks, a.dur);
  return r.start || r.end != null ? r : null;
}
P.setTrimProvider(trimFor);
