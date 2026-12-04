// A small TeX-style formula renderer: $inline$ and $$display$$ maths turned
// into plain HTML/CSS on this device (no fonts or libraries downloaded). Pure.
// Supports ^ and _ (with {groups}), \frac \dfrac \tfrac, \sqrt[n]{}, \text{},
// \mathbb/\mathrm/\mathbf/\mathit, \left( \right), \overline, \hat \bar \vec \dot,
// Greek letters, common operators/relations/arrows, \sum \prod \int with limits,
// \begin{matrix|pmatrix|bmatrix|Bmatrix|vmatrix|Vmatrix|cases|aligned|array}…\end,
// \binom, \boxed, \cancel, \pmod, \color{name}{…} and \overbrace/\underbrace.

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const SYM = {
  alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ε", varepsilon: "ε", zeta: "ζ", eta: "η", theta: "θ", vartheta: "ϑ", iota: "ι", kappa: "κ",
  lambda: "λ", mu: "μ", nu: "ν", xi: "ξ", omicron: "ο", pi: "π", varpi: "ϖ", rho: "ρ", sigma: "σ", varsigma: "ς", tau: "τ", upsilon: "υ", phi: "φ", varphi: "φ",
  chi: "χ", psi: "ψ", omega: "ω", Gamma: "Γ", Delta: "Δ", Theta: "Θ", Lambda: "Λ", Xi: "Ξ", Pi: "Π", Sigma: "Σ", Upsilon: "Υ", Phi: "Φ", Psi: "Ψ", Omega: "Ω",
  times: "×", cdot: "·", div: "÷", pm: "±", mp: "∓", ast: "∗", star: "⋆", circ: "∘", bullet: "•", oplus: "⊕", otimes: "⊗",
  leq: "≤", le: "≤", geq: "≥", ge: "≥", neq: "≠", ne: "≠", approx: "≈", equiv: "≡", sim: "∼", simeq: "≃", cong: "≅", propto: "∝", ll: "≪", gg: "≫",
  in: "∈", notin: "∉", ni: "∋", subset: "⊂", supset: "⊃", subseteq: "⊆", supseteq: "⊇", cup: "∪", cap: "∩", emptyset: "∅", varnothing: "∅", setminus: "∖",
  forall: "∀", exists: "∃", nexists: "∄", neg: "¬", lnot: "¬", land: "∧", wedge: "∧", lor: "∨", vee: "∨", implies: "⟹", iff: "⟺",
  to: "→", rightarrow: "→", leftarrow: "←", gets: "←", leftrightarrow: "↔", Rightarrow: "⇒", Leftarrow: "⇐", Leftrightarrow: "⇔", mapsto: "↦", uparrow: "↑", downarrow: "↓",
  infty: "∞", partial: "∂", nabla: "∇", hbar: "ℏ", ell: "ℓ", Re: "ℜ", Im: "ℑ", aleph: "ℵ", angle: "∠", perp: "⊥", parallel: "∥", degree: "°", prime: "′",
  ldots: "…", cdots: "⋯", vdots: "⋮", ddots: "⋱", dots: "…", quad: " ", qquad: "  ", ",": " ", ";": " ", ":": " ", "!": "", " ": " ",
  langle: "⟨", rangle: "⟩", lceil: "⌈", rceil: "⌉", lfloor: "⌊", rfloor: "⌋", "{": "{", "}": "}", "|": "‖", "%": "%", "$": "$", "#": "#", "&": "&", _: "_",
  therefore: "∴", because: "∵", top: "⊤", bot: "⊥", checkmark: "✓",
};
const BIG = { sum: "∑", prod: "∏", coprod: "∐", int: "∫", iint: "∬", iiint: "∭", oint: "∮", bigcup: "⋃", bigcap: "⋂", lim: "lim", max: "max", min: "min", sup: "sup", inf: "inf" };
const FUNCS = new Set(["sin", "cos", "tan", "cot", "sec", "csc", "arcsin", "arccos", "arctan", "sinh", "cosh", "tanh", "log", "ln", "lg", "exp", "det", "dim", "ker", "gcd", "deg", "arg", "mod", "Pr"]);
const BB = { R: "ℝ", N: "ℕ", Z: "ℤ", Q: "ℚ", C: "ℂ", P: "ℙ", H: "ℍ", E: "𝔼" };
const ACCENT = { hat: "̂", bar: "̄", vec: "⃗", dot: "̇", ddot: "̈", tilde: "̃", check: "̌", acute: "́", grave: "̀" };

function tokenize(src) {
  const t = [];
  for (let i = 0; i < src.length;) {
    const c = src[i];
    if (c === "\\") {
      const m = /^\\([A-Za-z]+|.)/.exec(src.slice(i));
      if (!m) { i++; continue; }
      t.push({ k: "cmd", v: m[1] }); i += m[0].length;
      if (/^[A-Za-z]/.test(m[1])) while (src[i] === " ") i++;
    } else if (c === "{" || c === "}" || c === "^" || c === "_" || c === "[" || c === "]") { t.push({ k: c }); i++; }
    else if (/\s/.test(c)) { i++; }
    else if (/\d/.test(c)) { const m = /^\d+(?:\.\d+)?/.exec(src.slice(i)); t.push({ k: "num", v: m[0] }); i += m[0].length; }
    else { t.push({ k: "ch", v: c }); i++; }
  }
  return t;
}

function parse(tokens) {
  let p = 0;
  const peek = () => tokens[p];
  const group = () => {
    // one "atom": {…}, a command with args, or a single char
    const tk = tokens[p++];
    if (!tk) return "";
    if (tk.k === "{") { const inner = seq("}"); p++; return inner; }
    return atom(tk);
  };
  const optArg = () => {
    if (peek() && peek().k === "[") { p++; const v = seq("]"); p++; return v; }
    return null;
  };
  const rawGroup = () => {
    // text inside {…} kept as-is (for \text)
    if (!peek() || peek().k !== "{") return "";
    p++;
    let depth = 1, out = "";
    while (p < tokens.length) {
      const tk = tokens[p++];
      if (tk.k === "{") depth++;
      if (tk.k === "}" && !--depth) break;
      out += tk.k === "cmd" ? (SYM[tk.v] ?? tk.v) : tk.v ?? tk.k;
    }
    return out;
  };
  function atom(tk) {
    if (tk.k === "num") return `<span class="mn">${esc(tk.v)}</span>`;
    if (tk.k === "ch") {
      const v = tk.v;
      if (/[A-Za-z]/.test(v)) return `<i class="mi">${esc(v)}</i>`;
      if ("+-=<>".includes(v)) return `<span class="mo">${esc(v === "-" ? "−" : v)}</span>`;
      if (v === "'") return "′";
      return esc(v);
    }
    if (tk.k === "[" || tk.k === "]") return tk.k;
    if (tk.k === "}") return "";
    if (tk.k !== "cmd") return "";
    const c = tk.v;
    if (c === "begin") return env(rawGroup());
    if (c === "binom" || c === "dbinom" || c === "tbinom") { const a = group(), b = group(); return `<span class="mdelim mstretch" style="--rows:2">(</span><span class="mfrac mbinom"><span class="mnum">${a}</span><span class="mden">${b}</span></span><span class="mdelim mstretch" style="--rows:2">)</span>`; }
    if (c === "boxed" || c === "fbox") return `<span class="mboxed">${group()}</span>`;
    if (c === "cancel" || c === "bcancel" || c === "xcancel") return `<span class="mcancel">${group()}</span>`;
    if (c === "pmod") return `<span class="mo">(</span><span class="mfn">mod</span> ${group()}<span class="mo">)</span>`;
    if (c === "bmod") return `<span class="mfn">mod</span>`;
    if (c === "color" || c === "textcolor") {
      const col = rawGroup().trim();
      const safe = /^(?:[a-z]{3,20}|#[0-9a-f]{3}|#[0-9a-f]{6})$/i.test(col) ? col : "";
      const body = group();
      return safe ? `<span style="color:${safe}">${body}</span>` : body;
    }
    if (c === "overbrace" || c === "underbrace") {
      const a = group();
      let note = "";
      const want = c === "overbrace" ? "^" : "_";
      if (peek() && peek().k === want) { p++; note = group(); }
      const over = c === "overbrace";
      return `<span class="mbrace ${over ? "over" : "under"}">${over && note ? `<span class="mbnote">${note}</span>` : ""}<span class="mbbody">${a}</span>${!over && note ? `<span class="mbnote">${note}</span>` : ""}</span>`;
    }
    if (c === "frac" || c === "dfrac" || c === "tfrac") { const a = group(), b = group(); return `<span class="mfrac"><span class="mnum">${a}</span><span class="mden">${b}</span></span>`; }
    if (c === "sqrt") { const n = optArg(); const a = group(); return `<span class="msqrt">${n ? `<sup class="mroot">${n}</sup>` : ""}<span class="mrad">√</span><span class="mrbody">${a}</span></span>`; }
    if (c === "text" || c === "textrm" || c === "mathrm" || c === "operatorname") return `<span class="mtext">${esc(rawGroup())}</span>`;
    if (c === "mathbf" || c === "textbf" || c === "boldsymbol") return `<b>${group()}</b>`;
    if (c === "mathit" || c === "textit") return `<i>${group()}</i>`;
    if (c === "mathbb") { const s = rawGroup(); return [...s].map((ch) => BB[ch] || ch).join(""); }
    if (c === "mathcal" || c === "mathscr") return `<span class="mcal">${group()}</span>`;
    if (c === "overline") return `<span class="mover">${group()}</span>`;
    if (c === "underline") return `<span class="munder">${group()}</span>`;
    if (ACCENT[c]) { const a = group(); return `<span class="macc">${a}${ACCENT[c]}</span>`; }
    if (c === "left" || c === "right" || c === "big" || c === "Big" || c === "bigg" || c === "Bigg") {
      const d = tokens[p++];
      if (!d) return "";
      const ch = d.k === "cmd" ? (SYM[d.v] ?? "") : d.k === "ch" ? (d.v === "." ? "" : d.v) : d.k;
      return `<span class="mdelim">${esc(ch)}</span>`;
    }
    if (BIG[c]) return `<span class="mbig${BIG[c].length > 1 ? " mlim" : ""}">${BIG[c]}</span>`;
    if (FUNCS.has(c)) return `<span class="mfn">${c}</span>`;
    if (c === "\\") return "<br>";
    if (SYM[c] != null) return `<span class="mo">${esc(SYM[c])}</span>`;
    return `<span class="merr">\\${esc(c)}</span>`;
  }
  function seq(until) {
    let out = "";
    const stop = typeof until === "function" ? until : (tk) => !!until && tk.k === until;
    while (p < tokens.length && !stop(peek())) {
      const tk = tokens[p++];
      if (tk.k === "^" || tk.k === "_") {
        // attach to previous output: find limits for big operators
        const first = group();
        let sup = tk.k === "^" ? first : null, sub = tk.k === "_" ? first : null;
        if (peek() && (peek().k === "^" || peek().k === "_") && peek().k !== tk.k) { const k2 = tokens[p++].k; const g2 = group(); if (k2 === "^") sup = g2; else sub = g2; }
        const big = /<span class="mbig[^"]*">[^<]*<\/span>$/.exec(out);
        if (big) {
          out = out.slice(0, big.index) + `<span class="mlimits">${sup != null ? `<span class="mup">${sup}</span>` : ""}${big[0]}${sub != null ? `<span class="mlow">${sub}</span>` : ""}</span>`;
        } else if (sup != null && sub != null) out += `<span class="msubsup"><sup>${sup}</sup><sub>${sub}</sub></span>`;
        else out += sup != null ? `<sup>${sup}</sup>` : `<sub>${sub}</sub>`;
        continue;
      }
      if (tk.k === "{") { out += seq("}"); p++; continue; }
      out += atom(tk);
    }
    return out;
  }
  // \begin{env} … \end{env}: cells split by & and rows by \\.
  function env(nameRaw) {
    const name = String(nameRaw || "").replace(/\*$/, "").trim();
    if (name === "array") rawGroup(); // the column spec ({cc|c}) is ignored
    const rows = [[]];
    const cellStop = (tk) => (tk.k === "ch" && tk.v === "&") || (tk.k === "cmd" && (tk.v === "\\" || tk.v === "cr" || tk.v === "end"));
    let guard = 0;
    while (p < tokens.length && guard++ < 5000) {
      rows[rows.length - 1].push(seq(cellStop));
      const tk = tokens[p++];
      if (!tk) break;
      if (tk.k === "cmd" && tk.v === "end") { rawGroup(); break; }
      if (tk.k === "cmd" && (tk.v === "\\" || tk.v === "cr")) rows.push([]);
    }
    if (rows.length > 1 && rows[rows.length - 1].every((x) => x === "")) rows.pop();
    return envHTML(name, rows);
  }
  return seq(null);
}

const DELIMS = { pmatrix: ["(", ")"], bmatrix: ["[", "]"], Bmatrix: ["{", "}"], vmatrix: ["|", "|"], Vmatrix: ["‖", "‖"], cases: ["{", ""], dcases: ["{", ""], rcases: ["", "}"] };
// Rows of HTML cells → a CSS grid between stretched delimiters (exported for tests).
export function envHTML(name, rows) {
  const cols = Math.max(1, ...rows.map((r) => r.length));
  const n = rows.length;
  const kind = /^(aligned|align|alignat|split|eqnarray|gathered)$/.test(name) ? "align" : /cases/.test(name) ? "cases" : "matrix";
  const cells = rows.map((r) => [...Array(cols)].map((_, j) => `<span class="mcell${kind === "align" ? (j % 2 ? " l" : " r") : kind === "cases" ? " l" : ""}">${r[j] ?? ""}</span>`).join("")).join("");
  const [l, r] = DELIMS[name] || ["", ""];
  const d = (ch) => (ch ? `<span class="mdelim mstretch" style="--rows:${n}">${esc(ch)}</span>` : "");
  return `<span class="mmat m-${kind}">${d(l)}<span class="mtable" style="grid-template-columns:repeat(${cols},auto)">${cells}</span>${d(r)}</span>`;
}

// renderMath(tex, display) → HTML string.
export function renderMath(tex, display = false) {
  const src = String(tex || "").trim();
  if (!src) return "";
  if (src.length > 4000) return `<code>${esc(src)}</code>`;
  let html;
  try { html = parse(tokenize(src)); } catch { html = esc(src); }
  return `<span class="math${display ? " math-display" : ""}" title="${esc(src)}">${html}</span>`;
}
