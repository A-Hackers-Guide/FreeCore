// Markup renderer (see engine/contract.js sections 4 and 7). Pure: returns strings.
//   md(markup, opts)      -> HTML (paragraphs, lists, quotes, code, headings, inline maths)
//   inline(markup, opts)  -> HTML without paragraph wrappers (choices, buttons, table cells)
//   tex(src)              -> HTML for one maths expression (no $ delimiters)
//   speak(markup)         -> plain spoken English for read-aloud (fractions as "3 over 4"...)
//   plain(markup)         -> plain text ("3/4", "x^2", "sqrt(2)") for copy/share/aria
// opts: { blankHtml } custom HTML for an answer blank.

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/* ------------------------------------------------------------ TeX parser */

const SYM = {
  times: "×", div: "÷", cdot: "·", pm: "±", mp: "∓", le: "≤", leq: "≤", ge: "≥", geq: "≥", ne: "≠", neq: "≠", approx: "≈", equiv: "≡",
  to: "→", rightarrow: "→", leftarrow: "←", Rightarrow: "⇒", Leftarrow: "⇐", Leftrightarrow: "⇔", iff: "⇔", implies: "⇒", mapsto: "↦",
  infty: "∞", circ: "°", degree: "°", pi: "π", theta: "θ", alpha: "α", beta: "β", gamma: "γ", delta: "δ", Delta: "Δ", epsilon: "ε", varepsilon: "ε",
  sigma: "σ", Sigma: "Σ", mu: "μ", lambda: "λ", Lambda: "Λ", phi: "φ", varphi: "φ", Phi: "Φ", omega: "ω", Omega: "Ω", rho: "ρ", tau: "τ", eta: "η",
  kappa: "κ", nu: "ν", xi: "ξ", psi: "ψ", Psi: "Ψ", chi: "χ", zeta: "ζ", Gamma: "Γ", Theta: "Θ", Pi: "Π",
  angle: "∠", measuredangle: "∡", triangle: "△", parallel: "∥", perp: "⊥", cong: "≅", sim: "∼", simeq: "≃", propto: "∝",
  cup: "∪", cap: "∩", in: "∈", notin: "∉", subset: "⊂", subseteq: "⊆", supset: "⊃", supseteq: "⊇", emptyset: "∅", varnothing: "∅", setminus: "∖",
  land: "∧", wedge: "∧", lor: "∨", vee: "∨", neg: "¬", lnot: "¬", forall: "∀", exists: "∃", therefore: "∴", because: "∵", oplus: "⊕", otimes: "⊗",
  ldots: "…", cdots: "⋯", dots: "…", vdots: "⋮", prime: "′", partial: "∂", nabla: "∇", hbar: "ħ", ell: "ℓ", star: "⋆", ast: "∗", bullet: "•",
  "%": "%", "$": "$", "{": "{", "}": "}", "#": "#", "&": "&", "_": "_", langle: "⟨", rangle: "⟩", lfloor: "⌊", rfloor: "⌋", lceil: "⌈", rceil: "⌉",
  mid: "∣", vert: "|", lvert: "|", rvert: "|", Vert: "‖", "|": "‖", uparrow: "↑", downarrow: "↓", leftrightarrow: "↔", gets: "←", checkmark: "✓",
};
const SPOKEN = {
  "×": " times ", "÷": " divided by ", "·": " times ", "±": " plus or minus ", "≤": " is less than or equal to ", "≥": " is greater than or equal to ",
  "≠": " is not equal to ", "≈": " is approximately ", "→": " approaches ", "∞": " infinity ", "°": " degrees", "π": " pi ", "θ": " theta ",
  "<": " is less than ", ">": " is greater than ", "=": " equals ", "+": " plus ", "−": " minus ", "∠": " angle ", "△": " triangle ",
  "∥": " is parallel to ", "⊥": " is perpendicular to ", "≅": " is congruent to ", "∼": " is similar to ", "∪": " union ", "∩": " intersect ",
  "∈": " is in ", "∉": " is not in ", "⊂": " is a subset of ", "⊆": " is a subset of ", "∅": " the empty set ", "∧": " and ", "∨": " or ", "¬": " not ",
  "⇒": " implies ", "⇔": " if and only if ", "∀": " for all ", "∃": " there exists ", "∴": " therefore ", "…": " and so on ", "%": " percent",
  "Δ": " delta ", "α": " alpha ", "β": " beta ", "μ": " mu ", "σ": " sigma ", "λ": " lambda ", "ω": " omega ", "∂": " partial ",
};
const FUNCS = new Set(["sin", "cos", "tan", "sec", "csc", "cot", "arcsin", "arccos", "arctan", "sinh", "cosh", "tanh", "log", "ln", "exp", "det", "max", "min", "gcd", "lcm", "mod", "deg", "arg", "dim", "ker", "sgn", "Pr", "lim", "sup", "inf"]);
const BB = { R: "ℝ", Z: "ℤ", N: "ℕ", Q: "ℚ", C: "ℂ", P: "ℙ" };
const COLORS = { red: "#e5484d", green: "#1fa463", blue: "#2f6fed", orange: "#e67e22", purple: "#7a4dff", accent: "var(--accent)", muted: "var(--muted)", gray: "var(--muted)", grey: "var(--muted)" };
const BIGOPS = { sum: "∑", prod: "∏", int: "∫", iint: "∬", oint: "∮", bigcup: "⋃", bigcap: "⋂" };

function lex(src) {
  const out = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i];
    if (c === "\\") {
      const m = /^\\([a-zA-Z]+|.)/.exec(src.slice(i));
      if (!m) { i++; continue; }
      out.push({ k: "cmd", v: m[1] });
      i += m[0].length;
      continue;
    }
    if (c === "{" || c === "}" || c === "^" || c === "_") { out.push({ k: c }); i++; continue; }
    if (/\s/.test(c)) { out.push({ k: "sp" }); i++; while (/\s/.test(src[i] || "")) i++; continue; }
    if (/[0-9]/.test(c)) { const m = /^[0-9]+(\.[0-9]+)?/.exec(src.slice(i)); out.push({ k: "num", v: m[0] }); i += m[0].length; continue; }
    out.push({ k: "ch", v: c });
    i++;
  }
  return out;
}

// Node types: {t:"seq", items}, {t:"txt", v, cls}, {t:"frac", a, b}, {t:"sqrt", a, n}, {t:"sup", base, sup, sub},
// {t:"text", v}, {t:"mat", rows, bars}, {t:"over", a, kind}, {t:"color", c, a}, {t:"box", a}, {t:"blank"},
// {t:"big", op, sub, sup}, {t:"fn", name, sub}, {t:"binom", a, b}, {t:"sp", w}
function parseTex(src) {
  const toks = lex(src);
  let p = 0;
  const peek = () => toks[p];
  function group() {
    // returns seq up to matching }
    const items = [];
    while (p < toks.length && toks[p].k !== "}") items.push(...piece());
    if (toks[p] && toks[p].k === "}") p++;
    return { t: "seq", items };
  }
  function arg() {
    while (peek() && peek().k === "sp") p++;
    const t = toks[p];
    if (!t) return { t: "seq", items: [] };
    if (t.k === "{") { p++; return group(); }
    if (t.k === "num") {
      // TeX: x^23 means x^{2}3 - take one digit, leave the rest
      if (t.v.length > 1) { const d = t.v[0]; toks[p] = { k: "num", v: t.v.slice(1) }; return { t: "txt", v: d, cls: "num" }; }
      p++; return { t: "txt", v: t.v, cls: "num" };
    }
    return { t: "seq", items: piece() };
  }
  function optArg() {
    if (peek() && peek().k === "ch" && peek().v === "[") {
      p++;
      const items = [];
      while (p < toks.length && !(toks[p].k === "ch" && toks[p].v === "]")) items.push(...piece());
      p++;
      return { t: "seq", items };
    }
    return null;
  }
  function textArg() {
    // raw text inside \text{...}
    while (peek() && peek().k === "sp") p++;
    if (!peek() || peek().k !== "{") return "";
    p++;
    let depth = 1, s = "";
    while (p < toks.length) {
      const t = toks[p++];
      if (t.k === "{") { depth++; s += "{"; continue; }
      if (t.k === "}") { depth--; if (!depth) break; s += "}"; continue; }
      if (t.k === "sp") s += " ";
      else if (t.k === "cmd") s += SYM[t.v] || (t.v === "\\" ? " " : t.v);
      else s += t.v != null ? t.v : t.k;
    }
    return s;
  }
  function scripts(base) {
    let sup = null, sub = null;
    for (;;) {
      const t = peek();
      if (t && t.k === "^" && !sup) { p++; sup = arg(); continue; }
      if (t && t.k === "_" && !sub) { p++; sub = arg(); continue; }
      if (t && t.k === "ch" && t.v === "'" ) { p++; base = { t: "seq", items: [base, { t: "txt", v: "′" }] }; continue; }
      break;
    }
    if (!sup && !sub) return base;
    return { t: "sup", base, sup, sub };
  }
  function piece() {
    const t = toks[p++];
    if (!t) return [];
    switch (t.k) {
      case "sp": return [{ t: "sp", w: 0 }];
      case "{": return [scripts(group())];
      case "}": return [];
      case "^": case "_": { p--; return [scripts({ t: "seq", items: [] })]; }
      case "num": return [scripts({ t: "txt", v: t.v, cls: "num" })];
      case "ch": {
        const v = t.v;
        if ("+-=<>".includes(v) || v === "*") return [{ t: "txt", v: v === "-" ? "−" : v === "*" ? "·" : v, cls: "op" }];
        if (v === "," ) return [{ t: "txt", v: ",", cls: "punct" }];
        if (/[a-zA-Z]/.test(v)) return [scripts({ t: "txt", v, cls: "var" })];
        return [scripts({ t: "txt", v })];
      }
      case "cmd": {
        const c = t.v;
        if (c === "frac" || c === "dfrac" || c === "tfrac") { const a = arg(), b = arg(); return [scripts({ t: "frac", a, b })]; }
        if (c === "binom") { const a = arg(), b = arg(); return [scripts({ t: "binom", a, b })]; }
        if (c === "sqrt") { const n = optArg(); const a = arg(); return [scripts({ t: "sqrt", a, n })]; }
        if (c === "text" || c === "mathrm" || c === "textrm" || c === "operatorname" || c === "textbf" || c === "mathbf") { const v = textArg(); return [scripts({ t: "text", v, bold: c === "textbf" || c === "mathbf" })]; }
        if (c === "mathbb") { const v = textArg(); return [scripts({ t: "txt", v: [...v].map((ch) => BB[ch] || ch).join("") })]; }
        if (c === "overline" || c === "bar") return [scripts({ t: "over", a: arg(), kind: "bar" })];
        if (c === "overrightarrow" || c === "vec") return [scripts({ t: "over", a: arg(), kind: "→" })];
        if (c === "overleftrightarrow") return [scripts({ t: "over", a: arg(), kind: "↔" })];
        if (c === "hat") return [scripts({ t: "over", a: arg(), kind: "^" })];
        if (c === "underline") return [{ t: "over", a: arg(), kind: "under" }];
        if (c === "boxed") return [{ t: "box", a: arg() }];
        if (c === "blank") return [{ t: "blank" }];
        if (c === "color" || c === "textcolor") { const col = textArg(); return [{ t: "color", c: col, a: arg() }]; }
        if (c === "mat" || c === "vmat" || c === "pmat") {
          const raw = textArg();
          const rows = raw.split(";").map((r) => r.split(",").map((x) => parseTex(x.trim())));
          return [scripts({ t: "mat", rows, bars: c === "vmat" ? "v" : c === "pmat" ? "p" : "b" })];
        }
        if (c === "left" || c === "right" || c === "big" || c === "Big" || c === "bigg" || c === "Bigg" || c === "displaystyle" || c === "limits" || c === "nolimits") {
          // next token is a delimiter: "." means none
          if ((c === "left" || c === "right") && peek()) {
            const d = toks[p++];
            if (d.k === "ch") return d.v === "." ? [] : [{ t: "txt", v: d.v, cls: "delim" }];
            if (d.k === "cmd") return [{ t: "txt", v: SYM[d.v] || d.v, cls: "delim" }];
          }
          return [];
        }
        if (c === "quad") return [{ t: "sp", w: 1 }];
        if (c === "qquad") return [{ t: "sp", w: 2 }];
        if (c === "," || c === ";" || c === ":" || c === "!" || c === " ") return [{ t: "sp", w: 0.2 }];
        if (c === "\\") return [{ t: "br" }];
        if (BIGOPS[c]) {
          let sub = null, sup = null;
          for (;;) { const k = peek(); if (k && k.k === "_" && !sub) { p++; sub = arg(); } else if (k && k.k === "^" && !sup) { p++; sup = arg(); } else break; }
          return [{ t: "big", op: BIGOPS[c], sub, sup, int: c.includes("int") }];
        }
        if (FUNCS.has(c)) {
          if (c === "lim" || c === "max" || c === "min" || c === "sup" || c === "inf") {
            let sub = null;
            if (peek() && peek().k === "_") { p++; sub = arg(); }
            return [{ t: "fn", name: c, sub, under: true }];
          }
          return [scripts({ t: "fn", name: c })];
        }
        if (c === "pmod") { const a = arg(); return [{ t: "seq", items: [{ t: "txt", v: " (mod " }, a, { t: "txt", v: ")" }] }]; }
        if (SYM[c] != null) {
          const v = SYM[c];
          const op = "×÷·±∓≤≥≠≈≡→←⇒⇐⇔∥⊥≅∼∪∩∈∉⊂⊆⊃⊇∧∨⇒↦∝∖".includes(v);
          return [scripts({ t: "txt", v, cls: op ? "op" : v === "°" ? "deg" : "sym" })];
        }
        return [{ t: "txt", v: c }];
      }
    }
    return [];
  }
  const items = [];
  while (p < toks.length) items.push(...piece());
  return { t: "seq", items };
}

/* ---------------------------------------------------------- TeX -> HTML */

function texHtml(n) {
  switch (n.t) {
    case "seq": {
      // A minus/plus at the start, or straight after an operator, "(" or ",", is unary: no spacing.
      let prev = null;
      return n.items.map((it) => {
        let out;
        if (it.t === "txt" && it.cls === "op" && /^[−+±∓]$/.test(it.v) && (!prev || (prev.t === "txt" && (prev.cls === "op" || prev.cls === "punct" || /^[([{,|]$/.test(prev.v))))) out = `<span class="m-un">${esc(it.v)}</span>`;
        else out = texHtml(it);
        if (it.t !== "sp") prev = it;
        return out;
      }).join("");
    }
    case "txt": {
      const v = esc(n.v) + (n.rest ? esc(n.rest) : "");
      if (n.cls === "var") return `<i class="m-v">${v}</i>`;
      if (n.cls === "op") return `<span class="m-op">${v}</span>`;
      if (n.cls === "punct") return `,<span class="m-sp"></span>`;
      return `<span>${v}</span>`;
    }
    case "sp": return n.w ? `<span class="m-sp" style="width:${n.w}em"></span>` : `<span class="m-sp0"> </span>`;
    case "br": return "<br>";
    case "text": return `<span class="m-text${n.bold ? " b" : ""}">${esc(n.v)}</span>`;
    case "frac": return `<span class="m-frac"><span class="m-num">${texHtml(n.a)}</span><span class="m-den">${texHtml(n.b)}</span></span>`;
    case "binom": return `<span class="m-paren">(</span><span class="m-frac m-binom"><span class="m-num">${texHtml(n.a)}</span><span class="m-den">${texHtml(n.b)}</span></span><span class="m-paren">)</span>`;
    case "sqrt": return `<span class="m-sqrt">${n.n ? `<sup class="m-idx">${texHtml(n.n)}</sup>` : ""}<span class="m-rad">√</span><span class="m-sqin">${texHtml(n.a)}</span></span>`;
    case "sup": return `${texHtml(n.base)}${n.sub && n.sup ? `<span class="m-ss"><sup>${texHtml(n.sup)}</sup><sub>${texHtml(n.sub)}</sub></span>` : n.sup ? `<sup>${texHtml(n.sup)}</sup>` : `<sub>${texHtml(n.sub)}</sub>`}`;
    case "over": return n.kind === "under" ? `<span class="m-under">${texHtml(n.a)}</span>` : n.kind === "bar" ? `<span class="m-bar">${texHtml(n.a)}</span>` : `<span class="m-arrow" data-a="${esc(n.kind)}">${texHtml(n.a)}</span>`;
    case "color": return `<span style="color:${COLORS[n.c] || "inherit"}">${texHtml(n.a)}</span>`;
    case "box": return `<span class="m-box">${texHtml(n.a)}</span>`;
    case "blank": return `<span class="m-blank" aria-label="blank"></span>`;
    case "mat": {
      const cols = Math.max(...n.rows.map((r) => r.length));
      return `<span class="m-mat m-mat-${n.bars}"><span class="m-mat-g" style="grid-template-columns:repeat(${cols},auto)">${n.rows.map((r) => r.map((c) => `<span>${texHtml(c)}</span>`).join("")).join("")}</span></span>`;
    }
    case "big": return `<span class="m-big${n.int ? " int" : ""}">${n.int ? `<span class="m-bigop">${n.op}</span><span class="m-ss">${n.sup ? `<sup>${texHtml(n.sup)}</sup>` : "<sup></sup>"}${n.sub ? `<sub>${texHtml(n.sub)}</sub>` : "<sub></sub>"}</span>` : `<span class="m-lims">${n.sup ? `<span class="m-l">${texHtml(n.sup)}</span>` : ""}<span class="m-bigop">${n.op}</span>${n.sub ? `<span class="m-l">${texHtml(n.sub)}</span>` : ""}</span>`}</span>`;
    case "fn": return n.under && n.sub ? `<span class="m-lims m-fnl"><span class="m-fn">${n.name}</span><span class="m-l">${texHtml(n.sub)}</span></span>` : `<span class="m-fn">${n.name}</span>`;
  }
  return "";
}

/* ------------------------------------------------------- TeX -> speech */

const POW = { 2: "squared", 3: "cubed" };
function texSpeak(n) {
  switch (n.t) {
    case "seq": return n.items.map(texSpeak).join("");
    case "txt": { const v = n.v + (n.rest || ""); return SPOKEN[v] || (n.cls === "var" ? " " + v + " " : v); }
    case "sp": return " ";
    case "br": return ". ";
    case "text": return " " + n.v + " ";
    case "frac": { const a = texSpeak(n.a).trim(), b = texSpeak(n.b).trim(); return ` ${a} over ${b} `; }
    case "binom": return ` ${texSpeak(n.a).trim()} choose ${texSpeak(n.b).trim()} `;
    case "sqrt": return n.n ? ` the ${texSpeak(n.n).trim() === "3" ? "cube" : texSpeak(n.n).trim() + "th"} root of ${texSpeak(n.a).trim()} ` : ` the square root of ${texSpeak(n.a).trim()} `;
    case "sup": {
      let s = texSpeak(n.base);
      if (n.sub) s += " sub " + texSpeak(n.sub).trim() + " ";
      if (n.sup) {
        const e = texSpeak(n.sup).trim();
        if (e === "degrees" || e === "°") s += " degrees ";
        else if (e === "′" || e === "prime") s += " prime ";
        else s += POW[e] ? " " + POW[e] + " " : ` to the power of ${e} `;
      }
      return s;
    }
    case "over": return " " + texSpeak(n.a) + (n.kind === "bar" ? " " : " ");
    case "color": case "box": return texSpeak(n.a);
    case "blank": return " blank ";
    case "mat": return " the matrix " + n.rows.map((r) => r.map(texSpeak).join(", ")).join("; next row ") + " ";
    case "big": return ` ${n.int ? "the integral" : n.op === "∑" ? "the sum" : "the product"}${n.sub ? " from " + texSpeak(n.sub).trim() : ""}${n.sup ? " to " + texSpeak(n.sup).trim() : ""} of `;
    case "fn": return n.under && n.sub ? ` the ${n.name === "lim" ? "limit" : n.name} as ${texSpeak(n.sub).trim()} of ` : ` ${{ sin: "sine", cos: "cosine", tan: "tangent", ln: "natural log", log: "log" }[n.name] || n.name} of `;
  }
  return "";
}

/* -------------------------------------------------------- TeX -> plain */

function texPlain(n) {
  const wrapIf = (s) => (/^[\w.√π]+$/.test(s) ? s : `(${s})`);
  switch (n.t) {
    case "seq": {
      // A whole number right before a fraction is a mixed number: "1 1/5", never "11/5".
      let out = "";
      for (const it of n.items) { const s = texPlain(it); if (it.t === "frac" && /\d$/.test(out)) out += " "; out += s; }
      return out;
    }
    case "txt": return n.v === "−" ? "-" : n.v + (n.rest || "");
    case "sp": return " ";
    case "br": return "\n";
    case "text": return n.v;
    case "frac": return `${wrapIf(texPlain(n.a))}/${wrapIf(texPlain(n.b))}`;
    case "binom": return `C(${texPlain(n.a)}, ${texPlain(n.b)})`;
    case "sqrt": return n.n ? `root(${texPlain(n.n)}, ${texPlain(n.a)})` : `√${wrapIf(texPlain(n.a))}`;
    case "sup": { let s = texPlain(n.base); if (n.sub) s += "_" + wrapIf(texPlain(n.sub)); if (n.sup) { const e = texPlain(n.sup); s += e === "°" ? "°" : "^" + wrapIf(e); } return s; }
    case "over": return texPlain(n.a);
    case "color": case "box": return texPlain(n.a);
    case "blank": return "___";
    case "mat": return "[" + n.rows.map((r) => r.map(texPlain).join(", ")).join("; ") + "]";
    case "big": return n.op + (n.sub ? "_" + wrapIf(texPlain(n.sub)) : "") + (n.sup ? "^" + wrapIf(texPlain(n.sup)) : "") + " ";
    case "fn": return n.name + (n.sub ? "_" + wrapIf(texPlain(n.sub)) : "") + " ";
  }
  return "";
}

const texCache = new Map();
export function tex(src) {
  if (texCache.has(src)) return texCache.get(src);
  let out;
  try {
    const ast = parseTex(String(src).replace(/\{,\}/g, ","));
    const spoken = texSpeak(ast).replace(/\s+/g, " ").trim();
    out = `<span class="math" role="img" aria-label="${esc(spoken)}"><span class="m-in" aria-hidden="true">${texHtml(ast)}</span></span>`;
  } catch {
    out = `<span class="math">${esc(src)}</span>`;
  }
  if (texCache.size > 4000) texCache.clear();
  texCache.set(src, out);
  return out;
}
export const texToSpeech = (src) => { try { return texSpeak(parseTex(String(src).replace(/\{,\}/g, ","))).replace(/\s+/g, " ").trim(); } catch { return src; } };
export const texToPlain = (src) => { try { return texPlain(parseTex(String(src).replace(/\{,\}/g, ","))).replace(/\s+/g, " ").trim(); } catch { return src; } };

/* --------------------------------------------------------------- inline */

// Split text into [{ math: false, s }, { math: true, s }] honouring \$ escapes.
function splitMath(s) {
  const out = [];
  let cur = "", math = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === "\\" && s[i + 1] === "$") { cur += math ? "\\$" : "\u0000DOLLAR\u0000"; i++; continue; }
    if (c === "$") { out.push({ math, s: cur }); cur = ""; math = !math; continue; }
    cur += c;
  }
  if (math) { out.push({ math: false, s: "$" + cur }); } // unbalanced: show literally
  else out.push({ math, s: cur });
  return out;
}
const LANG_NAMES = { es: "Spanish", fr: "French", de: "German", it: "Italian", pt: "Portuguese", ja: "Japanese", zh: "Chinese", ko: "Korean", en: "English", la: "Latin" };
function textInline(s, opts) {
  let h = esc(s);
  h = h.replace(/\[\[blank\]\]|\\_\\_\\_|_{3,}/g, () => opts.blankHtml || `<span class="m-blank" aria-label="blank"></span>`);
  h = h.replace(/\[\[say:([a-zA-Z-]+)\|([^\]]+)\]\]/g, (_, lang, txt) =>
    `<button type="button" class="say-btn" data-say="${txt}" data-lang="${lang}" aria-label="Listen: ${txt}"><span aria-hidden="true">🔊</span><span class="say-t">${txt}</span></button>`);
  h = h.replace(/\[\[img:([^\]]+)\]\]/g, (_, e) => `<span class="pic" role="img" aria-label="picture">${e}</span>`);
  h = h.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>").replace(/(^|[^*\w])\*([^*\s][^*]*?)\*(?!\w)/g, "$1<em>$2</em>");
  h = h.replace(/`([^`]+)`/g, "<code>$1</code>");
  return h.replace(/\u0000DOLLAR\u0000/g, "$").replace(/\n/g, "<br>");
}
export function inline(markup, opts = {}) {
  if (markup == null) return "";
  return splitMath(String(markup)).map((part) => (part.math ? tex(part.s) : textInline(part.s, opts))).join("");
}

/* ---------------------------------------------------------------- blocks */

export function md(markup, opts = {}) {
  if (markup == null) return "";
  const src = String(markup).replace(/\r/g, "");
  const lines = src.split("\n");
  const out = [];
  let para = [];
  const flush = () => { if (para.length) { out.push(`<p>${inline(para.join("\n"), opts)}</p>`); para = []; } };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^\s*```/.test(line)) {
      flush();
      const code = [];
      i++;
      while (i < lines.length && !/^\s*```/.test(lines[i])) code.push(lines[i++]);
      out.push(`<pre class="code"><code>${esc(code.join("\n"))}</code></pre>`);
      continue;
    }
    if (/^\s*$/.test(line)) { flush(); continue; }
    if (/^#{1,3}\s/.test(line)) { flush(); out.push(`<h4 class="md-h">${inline(line.replace(/^#+\s*/, ""), opts)}</h4>`); continue; }
    if (/^>\s?/.test(line)) {
      flush();
      const q = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) q.push(lines[i++].replace(/^>\s?/, ""));
      i--;
      out.push(`<blockquote class="passage">${q.map((l) => (l.trim() ? `<p>${inline(l, opts)}</p>` : "")).join("")}</blockquote>`);
      continue;
    }
    if (/^\s*([-•*]|\d+[.)])\s+/.test(line) && !/^\s*\*\*/.test(line)) {
      flush();
      const ordered = /^\s*\d/.test(line);
      const items = [];
      while (i < lines.length && /^\s*([-•*]|\d+[.)])\s+/.test(lines[i]) && !/^\s*\*\*/.test(lines[i])) items.push(lines[i++].replace(/^\s*([-•*]|\d+[.)])\s+/, ""));
      i--;
      out.push(`<${ordered ? "ol" : "ul"} class="md-list">${items.map((it) => `<li>${inline(it, opts)}</li>`).join("")}</${ordered ? "ol" : "ul"}>`);
      continue;
    }
    if (/^\|.*\|\s*$/.test(line)) {
      flush();
      const rows = [];
      while (i < lines.length && /^\|.*\|\s*$/.test(lines[i])) rows.push(lines[i++]);
      i--;
      const cells = rows.filter((r) => !/^\|[\s:|-]+\|$/.test(r)).map((r) => r.replace(/^\||\|\s*$/g, "").split("|").map((c) => c.trim()));
      out.push(`<table class="md-table">${cells.map((r, ri) => `<tr>${r.map((c) => (ri === 0 ? `<th>${inline(c, opts)}</th>` : `<td>${inline(c, opts)}</td>`)).join("")}</tr>`).join("")}</table>`);
      continue;
    }
    para.push(line);
  }
  flush();
  return out.join("");
}

/* -------------------------------------------------------- speech / plain */

export function speak(markup) {
  if (markup == null) return "";
  let s = String(markup)
    .replace(/```[\s\S]*?```/g, " (code) ")
    .replace(/\[\[say:[a-zA-Z-]+\|([^\]]+)\]\]/g, "$1")
    .replace(/\[\[img:[^\]]+\]\]/g, "")
    .replace(/\[\[blank\]\]|\\_\\_\\_|_{3,}/g, " blank ")
    .replace(/\*\*|^#+\s*|^>\s?/gm, "");
  return splitMath(s).map((p) => (p.math ? " " + texToSpeech(p.s) + " " : p.s.replace(/\u0000DOLLAR\u0000/g, "$"))).join("").replace(/\s+/g, " ").trim();
}
export function plain(markup) {
  if (markup == null) return "";
  let s = String(markup)
    .replace(/\[\[say:[a-zA-Z-]+\|([^\]]+)\]\]/g, "$1")
    .replace(/\[\[img:([^\]]+)\]\]/g, "$1")
    .replace(/\[\[blank\]\]|\\_\\_\\_/g, "___")
    .replace(/\*\*/g, "");
  return splitMath(s).map((p) => (p.math ? texToPlain(p.s) : p.s.replace(/\u0000DOLLAR\u0000/g, "$"))).join("").replace(/[ \t]+/g, " ").trim();
}
