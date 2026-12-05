// Voice picker UI for core/voice.js, built with core.js h().
//   import { voicePicker, openVoicePicker } from "../core/voice-picker.js";
//   el = voicePicker({ value, onPick(id), filter?: (v) => bool, lang?: "en" })   -> HTMLElement
//   id = await openVoicePicker({ value, title })                                 -> dialog, resolves with the id
import { h, clear, dialog, toast, fmt } from "./core.js";
import { listVoices, ensureVoice, previewVoice, stopPreview, deleteDownloadedVoices, voiceStorage, voiceEngineInfo, voiceOptions, setVoiceOptions } from "./voice.js";

const CSS_ID = "fc-voice-picker-css";
function css() {
  if (document.getElementById(CSS_ID)) return;
  const s = document.createElement("style");
  s.id = CSS_ID;
  s.textContent = `
.fc-vp{display:flex;flex-direction:column;gap:10px;min-width:min(520px,100%)}
.fc-vp .chips{display:flex;flex-wrap:wrap;gap:6px}
.fc-vp-list{display:flex;flex-direction:column;gap:2px;max-height:min(60vh,520px);overflow:auto;padding-right:2px}
.fc-vp-h{font-size:.8em;text-transform:uppercase;letter-spacing:.06em;opacity:.7;margin:10px 0 4px}
.fc-vp-row{display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:10px;border:1px solid transparent;cursor:pointer}
.fc-vp-row:hover,.fc-vp-row:focus-within{background:var(--panel-2,rgba(127,127,127,.08))}
.fc-vp-row[aria-checked="true"]{border-color:var(--accent);background:color-mix(in srgb,var(--accent) 10%,transparent)}
.fc-vp-meta{flex:1;min-width:0}
.fc-vp-name{font-weight:600;display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.fc-vp-sub{font-size:.85em;opacity:.75}
.fc-vp-badge{font-size:.7em;font-weight:600;padding:1px 7px;border-radius:99px;background:var(--accent);color:var(--on-accent,#fff)}
.fc-vp-badge.alt{background:transparent;border:1px solid currentColor;color:inherit;opacity:.75}
.fc-vp-bar{height:4px;border-radius:2px;background:var(--line,rgba(127,127,127,.25));overflow:hidden;margin-top:4px}
.fc-vp-bar>i{display:block;height:100%;width:0;background:var(--accent);transition:width .2s}
.fc-vp-foot{display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap;font-size:.85em;opacity:.85}
`;
  document.head.append(s);
}

const FILTERS = [["all", "All"], ["natural", "Natural"], ["female", "Female"], ["male", "Male"], ["American", "American"], ["British", "British"], ["system", "This device"]];

export function voicePicker({ value, onPick, filter, lang = "en" } = {}) {
  css();
  let current = value || voiceOptions().lastVoice || "kokoro:af_heart";
  let which = "all";
  let voices = [];
  const progress = new Map(); // id -> fraction
  const list = h("div.fc-vp-list", { role: "radiogroup", "aria-label": "Voices" });
  const foot = h("div.fc-vp-foot");
  const chips = h("div.chips", FILTERS.map(([k, label]) => h("button.chip", { type: "button", "aria-pressed": String(k === which), onclick: (e) => { which = k; for (const c of chips.children) c.setAttribute("aria-pressed", String(c === e.currentTarget)); render(); } }, label)));
  const root = h("div.fc-vp", chips, list, foot);

  const pass = (v) => {
    if (filter && !filter(v)) return false;
    if (lang && v.engine === "system" && which !== "system" && !String(v.lang).toLowerCase().startsWith(lang)) return false;
    if (which === "natural") return v.quality === "neural";
    if (which === "female" || which === "male") return v.gender === which;
    if (which === "American" || which === "British") return v.accent === which;
    if (which === "system") return v.engine === "system";
    return true;
  };

  async function pick(v) {
    if (v.engine === "kokoro" && !v.ready) {
      if (v.sizeMB > 5 && !(await confirmBig(v))) return;
      progress.set(v.id, 0); render();
      try {
        await ensureVoice(v.id, { onProgress: (f) => { progress.set(v.id, f); const bar = list.querySelector(`[data-id="${CSS.escape(v.id)}"] .fc-vp-bar>i`); if (bar) bar.style.width = Math.round(f * 100) + "%"; } });
      } catch (e) { progress.delete(v.id); toast("Couldn't download the voice: " + (e.message || e)); render(); return; }
      progress.delete(v.id);
      voices = await listVoices();
    }
    current = v.id;
    render();
    onPick && onPick(v.id, v);
  }
  async function confirmBig(v) {
    return dialog({ title: "Download natural voices?", body: `${v.name} and the other natural voices need a one-time download of about ${Math.round(v.sizeMB)} MB. After that they work offline. Your text never leaves this device.`,
      actions: [{ label: "Not now", value: false }, { label: "Download", value: true, primary: true }] });
  }
  async function sample(v, btn) {
    btn.disabled = true;
    try {
      if (v.engine === "kokoro" && !v.ready) { await pick(v); if (!(await listVoices()).find((x) => x.id === v.id)?.ready) return; }
      await previewVoice(v.id);
    } catch (e) { toast("Couldn't play the sample: " + (e.message || e)); }
    finally { btn.disabled = false; }
  }

  function row(v) {
    const sel = v.id === current;
    const f = progress.get(v.id);
    const sub = [v.accent, v.gender !== "unknown" ? v.gender : "", v.engine === "kokoro" ? (v.ready ? "downloaded" : v.sizeMB > 1 ? `${Math.round(v.sizeMB)} MB (shared by all natural voices)` : `${Math.max(0.5, v.sizeMB)} MB`) : v.online ? "online: text is sent to a server" : "built in", v.note].filter(Boolean).join(" · ");
    const play = h("button.icon-btn", { type: "button", title: "Play a sample", "aria-label": `Play a sample of ${v.name}`, onclick: (e) => { e.stopPropagation(); sample(v, e.currentTarget); } }, "▶");
    const r = h("div.fc-vp-row", { role: "radio", tabindex: sel ? "0" : "-1", "aria-checked": String(sel), dataset: { id: v.id },
      onclick: () => pick(v), onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(v); } else if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); const rows = [...list.querySelectorAll(".fc-vp-row")]; const i = rows.indexOf(r) + (e.key === "ArrowDown" ? 1 : -1); rows[(i + rows.length) % rows.length]?.focus(); } } },
    h("div.fc-vp-meta",
      h("div.fc-vp-name", v.name, v.recommended ? h("span.fc-vp-badge", "Recommended") : null, v.quality === "neural" && v.engine === "kokoro" ? h("span.fc-vp-badge.alt", "Natural") : null),
      h("div.fc-vp-sub", sub),
      f != null ? h("div.fc-vp-bar", h("i", { style: { width: Math.round(f * 100) + "%" } })) : null),
    play);
    return r;
  }

  function render() {
    clear(list);
    const shown = voices.filter(pass);
    const groups = [["Natural voices (on this device)", shown.filter((v) => v.engine === "kokoro")], ["System voices", shown.filter((v) => v.engine === "system")]];
    for (const [title, vs] of groups) {
      if (!vs.length) continue;
      list.append(h("div.fc-vp-h", title));
      for (const v of vs) list.append(row(v));
    }
    if (!shown.length) list.append(h("p.muted", "No voices match."));
    if (!list.querySelector('[tabindex="0"]')) list.querySelector(".fc-vp-row")?.setAttribute("tabindex", "0");
    renderFoot();
  }
  async function renderFoot() {
    const st = await voiceStorage();
    const info = voiceEngineInfo();
    clear(foot);
    foot.append(
      h("span", st.bytes ? `Downloaded voices: ${fmt.bytes ? fmt.bytes(st.bytes) : Math.round(st.bytes / 1e6) + " MB"}` : "Natural voices download once, then work offline.", info ? ` · ${info.device === "webgpu" ? "GPU" : "CPU"}${info.workers > 1 ? " ×" + info.workers : ""}` : ""),
      st.bytes ? h("button.btn.sm.ghost", { type: "button", onclick: async () => {
        const ok = await dialog({ title: "Delete downloaded voices?", body: "The natural voices will need to download again before you can use them.", actions: [{ label: "Cancel", value: false }, { label: "Delete", value: true, danger: true }] });
        if (!ok) return;
        await deleteDownloadedVoices();
        voices = await listVoices(); render(); toast("Downloaded voices deleted");
      } }, "Delete downloaded voices") : null,
      h("label.row", { style: { gap: "6px" } }, h("input", { type: "checkbox", checked: voiceOptions().onlineSystemVoices, onchange: async (e) => { setVoiceOptions({ onlineSystemVoices: e.target.checked }); voices = await listVoices(); render(); } }), "Show online system voices"),
    );
  }

  listVoices().then((vs) => { voices = vs; render(); });
  root.refresh = async () => { voices = await listVoices(); render(); };
  root.addEventListener("fc-remove", () => stopPreview());
  return root;
}

export function openVoicePicker({ value, title = "Choose a voice", lang } = {}) {
  let chosen = value;
  const el = voicePicker({ value, lang, onPick: (id) => { chosen = id; } });
  return dialog({ title, body: el, wide: true, actions: [{ label: "Done", value: () => chosen, primary: true }] }).then((v) => { stopPreview(); return v ?? chosen; });
}
