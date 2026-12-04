// FreeTools round 4: tool-page conveniences that work for every tool without
// changing it: capture/restore a tool's inputs (for "copy link with inputs" and
// "recent inputs"), encode them into the URL hash (never sent to a server:
// browsers don't send the #fragment), and print-friendly output.
// The pure helpers (fieldKey, encodeState/decodeState, summarize) are tested in
// tests/ux4.test.mjs.

import { inflateCapped } from "./lib/guard.js";

// Tools whose inputs may be secret or personal: never put them in links or on-device input history (and
// their free-text inputs aren't kept in localStorage either; tests/security.test.mjs checks the tools).
// Net worth, invoices and resumes hold finances, addresses and work history: they keep their own drafts
// in the on-device database (that's the point of those tools) but never in a link or the input history.
export const NO_STATE = new Set(["password", "pwcheck", "jwt", "jwtsign", "totp", "clipboard", "snippets", "qr", "recipe", "pdfsign", "ciphers", "checkdigit", "secretsanta", "encrypt",
  "networth", "invoice", "resume"]);
const SKIP_TYPES = new Set(["password", "file", "hidden", "button", "submit", "reset", "image"]);

// A stable key for a form field: tag, type and its label, plus how many came before it.
export function fieldKey(f) {
  return [f.tag, f.type || "", (f.label || "").slice(0, 60)].join("|");
}

function fieldsOf(root) {
  return [...root.querySelectorAll("input, textarea, select")].filter((el) =>
    !SKIP_TYPES.has((el.type || "").toLowerCase()) && !el.closest("[data-noshare], .r4-noshare") && el.autocomplete !== "new-password" && !el.disabled);
}
const describe = (el) => ({ tag: el.tagName.toLowerCase(), type: (el.type || "").toLowerCase(), label: el.getAttribute("aria-label") || el.name || el.placeholder || (el.labels && el.labels[0] ? el.labels[0].textContent.trim() : "") });

// Snapshot of a tool's inputs: { f: [[key, value]...], g: [segIndex...] }.
export function captureState(root) {
  const seen = new Map(), f = [];
  for (const el of fieldsOf(root)) {
    const base = fieldKey(describe(el)), n = seen.get(base) || 0;
    seen.set(base, n + 1);
    const v = el.type === "checkbox" || el.type === "radio" ? el.checked : el.value;
    if (typeof v === "string" && v.length > 20000) continue;
    f.push([base + "#" + n, v]);
  }
  const g = [...root.querySelectorAll(".chips.seg")].map((s) => [...s.children].findIndex((c) => c.classList.contains("on")));
  return { f, g };
}

// Apply a snapshot: segmented controls first (they can rebuild the form), then values.
export async function applyState(root, st) {
  if (!st) return 0;
  const segs = [...root.querySelectorAll(".chips.seg")];
  (st.g || []).forEach((i, k) => { const s = segs[k], b = s && s.children[i]; if (b && !b.classList.contains("on")) b.click(); });
  await new Promise((r) => setTimeout(r, 30));
  const map = new Map(st.f || []), seen = new Map();
  let n = 0;
  for (const el of fieldsOf(root)) {
    const base = fieldKey(describe(el)), i = seen.get(base) || 0;
    seen.set(base, i + 1);
    const k = base + "#" + i;
    if (!map.has(k)) continue;
    const v = map.get(k);
    if (el.type === "checkbox" || el.type === "radio") { if (el.checked === !!v) continue; el.checked = !!v; }
    else { if (el.value === String(v)) continue; el.value = String(v); }
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    n++;
  }
  return n;
}

export const sameState = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Short human summary for the recent-inputs list.
export function summarize(st, max = 90) {
  const parts = [];
  for (const [k, v] of st.f || []) {
    if (typeof v !== "string") continue;
    const t = v.replace(/\s+/g, " ").trim();
    if (!t || /^#[0-9a-f]{6}$/i.test(t) && parts.length) continue;
    parts.push(t.length > 40 ? t.slice(0, 40) + "…" : t);
    if (parts.join(" · ").length > max) break;
  }
  const s = parts.join(" · ");
  return s.length > max ? s.slice(0, max) + "…" : s || "(no text)";
}

/* ------------------------------------------------------------- encoding */
const b64u = (bytes) => { let s = ""; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
const unb64u = (s) => { const b = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)); return Uint8Array.from(b, (c) => c.charCodeAt(0)); };
async function pipe(bytes, stream) { const out = new Blob([bytes]).stream().pipeThrough(stream); return new Uint8Array(await new Response(out).arrayBuffer()); }

// "z" + base64url(deflate-raw(JSON)) when CompressionStream exists, else "j" + base64url(JSON).
export async function encodeState(st) {
  const json = new TextEncoder().encode(JSON.stringify(st));
  if (typeof CompressionStream === "function") { try { return "z" + b64u(await pipe(json, new CompressionStream("deflate-raw"))); } catch {} }
  return "j" + b64u(json);
}
// A link comes from anyone: its packed inputs may unpack to at most MAX_STATE bytes (a few KB of deflate can
// otherwise expand to gigabytes and crash the tab), and like captureState no single value may pass 20,000
// characters, so a link can't fill a tool with a giant input that makes it slow.
export const MAX_STATE = 1 << 20, MAX_VALUE = 20000, MAX_FIELDS = 500;
export async function decodeState(s) {
  if (!s || s.length < 2 || s.length > 4 * MAX_STATE) return null;
  try {
    const kind = s[0], bytes = unb64u(s.slice(1));
    const raw = kind === "z" ? await inflateCapped(bytes, "deflate-raw", MAX_STATE) : kind === "j" ? bytes : null;
    if (!raw || raw.length > MAX_STATE) return null;
    const st = JSON.parse(new TextDecoder().decode(raw));
    if (!st || !Array.isArray(st.f)) return null;
    st.f = st.f.filter((x) => Array.isArray(x) && x.length === 2 && typeof x[0] === "string" && x[0].length < 300 && ["string", "boolean", "number"].includes(typeof x[1]) && !(typeof x[1] === "string" && x[1].length > MAX_VALUE)).slice(0, MAX_FIELDS);
    st.g = Array.isArray(st.g) ? st.g.filter((x) => Number.isInteger(x)).slice(0, 100) : [];
    return st;
  } catch { return null; }
}
