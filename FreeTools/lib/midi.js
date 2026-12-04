// MIDI message decoding for the MIDI tester.
//   decodeMidi(Uint8Array|number[]) → { kind, channel?, text, note?, velocity?, ... }

const NAMES = ["C", "C♯", "D", "D♯", "E", "F", "F♯", "G", "G♯", "A", "A♯", "B"];
// Middle C (60) = C4, the most common convention (some makers call it C3).
export const noteName = (n) => (Number.isInteger(n) ? NAMES[((n % 12) + 12) % 12] + (Math.floor(n / 12) - 1) : "?");
export const noteFreq = (n) => 440 * Math.pow(2, (n - 69) / 12);

export const CC_NAMES = {
  0: "Bank select", 1: "Modulation", 2: "Breath", 4: "Foot pedal", 5: "Portamento time", 6: "Data entry", 7: "Volume", 8: "Balance",
  10: "Pan", 11: "Expression", 12: "Effect 1", 13: "Effect 2", 32: "Bank select (LSB)", 64: "Sustain pedal", 65: "Portamento", 66: "Sostenuto",
  67: "Soft pedal", 68: "Legato", 69: "Hold 2", 71: "Resonance", 72: "Release time", 73: "Attack time", 74: "Brightness (cutoff)",
  84: "Portamento control", 91: "Reverb", 92: "Tremolo", 93: "Chorus", 94: "Detune", 95: "Phaser", 96: "Data increment", 97: "Data decrement",
  98: "NRPN (LSB)", 99: "NRPN (MSB)", 100: "RPN (LSB)", 101: "RPN (MSB)", 120: "All sound off", 121: "Reset controllers", 122: "Local control",
  123: "All notes off", 124: "Omni off", 125: "Omni on", 126: "Mono mode", 127: "Poly mode",
};
const SYS = { 0xf1: "MTC quarter frame", 0xf2: "Song position", 0xf3: "Song select", 0xf6: "Tune request", 0xf8: "Clock", 0xfa: "Start", 0xfb: "Continue", 0xfc: "Stop", 0xfe: "Active sensing", 0xff: "Reset" };
export const isRealtimeNoise = (m) => m.kind === "clock" || m.kind === "active";

export function decodeMidi(data) {
  const d = Array.from(data);
  const st = d[0];
  if (st === undefined) return { kind: "empty", text: "(empty)" };
  if (st === 0xf0) return { kind: "sysex", length: d.length, text: `SysEx · ${d.length} bytes` + (d[1] === 0x7e || d[1] === 0x7f ? " (universal)" : d[1] != null ? ` · maker ${d[1].toString(16).padStart(2, "0").toUpperCase()}` : "") };
  if (st >= 0xf0) {
    const kind = st === 0xf8 ? "clock" : st === 0xfe ? "active" : "system";
    let text = SYS[st] || `System 0x${st.toString(16)}`;
    if (st === 0xf2) text += ` ${(d[1] | (d[2] << 7))}`;
    if (st === 0xf3) text += ` ${d[1]}`;
    return { kind, text };
  }
  const type = st & 0xf0, channel = (st & 0x0f) + 1;
  const a = d[1] ?? 0, b = d[2] ?? 0;
  switch (type) {
    case 0x90:
      if (b === 0) return { kind: "noteoff", channel, note: a, velocity: 0, text: `Note off ${noteName(a)} (${a})` };
      return { kind: "noteon", channel, note: a, velocity: b, text: `Note on ${noteName(a)} (${a}) · velocity ${b}` };
    case 0x80: return { kind: "noteoff", channel, note: a, velocity: b, text: `Note off ${noteName(a)} (${a})` + (b ? ` · release ${b}` : "") };
    case 0xa0: return { kind: "polyat", channel, note: a, value: b, text: `Aftertouch ${noteName(a)} · ${b}` };
    case 0xb0: return { kind: "cc", channel, cc: a, value: b, text: `CC ${a}${CC_NAMES[a] ? " " + CC_NAMES[a] : ""} · ${b}` + (a === 64 ? (b >= 64 ? " (down)" : " (up)") : "") };
    case 0xc0: return { kind: "program", channel, program: a, text: `Program change ${a + 1}` };
    case 0xd0: return { kind: "chanat", channel, value: a, text: `Channel pressure · ${a}` };
    case 0xe0: { const v = ((b << 7) | a) - 8192; return { kind: "bend", channel, value: v, text: `Pitch bend ${v > 0 ? "+" : ""}${v}` }; }
  }
  return { kind: "unknown", text: d.map((x) => x.toString(16).padStart(2, "0")).join(" ") };
}
export const hexBytes = (data) => Array.from(data).map((x) => x.toString(16).padStart(2, "0").toUpperCase()).join(" ");
