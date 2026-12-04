// Code formatters for FreeTools: SQL format/minify, CSS beautify/minify,
// JavaScript beautify/minify-lite and HTML beautify/minify. All are
// tokenizer-based (strings, comments, regex and template literals are kept
// intact). The JS minifier only removes comments and whitespace: it never
// renames anything, and keeps line breaks wherever automatic semicolon
// insertion could matter.

/* =================================================================== SQL */
const SQL_KW = new Set(("select from where and or not in is null like ilike between as on join inner left right full outer cross natural group by order having limit offset " +
  "union all distinct insert into values update set delete create table view index drop alter add column primary key foreign references default unique check constraint " +
  "case when then else end exists asc desc with recursive returning fetch first next rows row only top over partition window if replace truncate begin commit rollback " +
  "transaction grant revoke cast coalesce count sum avg min max nullif interval true false using except intersect lateral materialized temporary temp database schema " +
  "procedure function trigger return returns language declare to of for nulls varchar char text integer int bigint smallint boolean numeric decimal real float double " +
  "serial date time timestamp auto_increment engine charset collate").split(" "));
const SQL_FUNCS = new Set("count sum avg min max coalesce cast nullif replace left right substring trim upper lower round abs now concat length date time timestamp if row_number rank dense_rank lag lead first_value last_value extract greatest least".split(" "));
const CLAUSES = [["left", "outer", "join"], ["right", "outer", "join"], ["full", "outer", "join"], ["left", "join"], ["right", "join"], ["inner", "join"], ["full", "join"], ["cross", "join"],
  ["natural", "join"], ["join"], ["group", "by"], ["order", "by"], ["insert", "into"], ["delete", "from"], ["union", "all"], ["union"], ["except"], ["intersect"], ["select"], ["from"],
  ["where"], ["having"], ["limit"], ["offset"], ["values"], ["update"], ["set"], ["with"], ["returning"], ["window"]];
const BREAK_AFTER = new Set(["select", "from", "where", "group by", "order by", "having", "set", "with", "returning", "values", "update", "window"]);

export function sqlTokens(s) {
  const re = /\s+|--[^\n]*|#[^\n]*|\/\*[\s\S]*?(?:\*\/|$)|'(?:[^'\\]|''|\\.)*(?:'|$)|"(?:[^"]|"")*(?:"|$)|`[^`]*(?:`|$)|\[[^\]\n]*\]|\d+(?:\.\d*)?(?:[eE][-+]?\d+)?|\.\d+|[A-Za-z_À-￿][\w$À-￿]*|[@:$?][\w]*|<=|>=|<>|!=|\|\||::|->>|->|\S/gy;
  const out = [];
  let m;
  re.lastIndex = 0;
  while (re.lastIndex < s.length && (m = re.exec(s))) {
    const v = m[0], c = v[0];
    const type = /\s/.test(c) ? "ws" : v.startsWith("--") || v.startsWith("/*") || (c === "#" && v.length > 1 && !/^#\w+$/.test(v)) ? "comment" : c === "'" ? "string" :
      c === '"' || c === "`" || (c === "[" && v.length > 2) ? "ident" : /[\d.]/.test(c) && /\d/.test(v) ? "number" : /[A-Za-z_À-￿]/.test(c) ? "word" : /[@:$?]/.test(c) && v.length > 1 ? "param" : "punct";
    out.push({ type, v });
  }
  return out;
}

export function formatSQL(src, { indent = 2, upper = true, commaFirst = false } = {}) {
  const toks = sqlTokens(String(src)).filter((t) => t.type !== "ws");
  const I = " ".repeat(indent);
  const kw = (w) => (upper ? w.toUpperCase() : w.toLowerCase());
  let out = "", depth = 0, clause = "", between = false;
  const stack = [];
  const nl = (extra = 0) => { out = out.replace(/[ \t]+$/, ""); if (out && !out.endsWith("\n")) out += "\n"; out += I.repeat(Math.max(0, depth + extra)); };
  const space = () => { if (out && !/[\s(.]$/.test(out) && !out.endsWith("::")) out += " "; };
  const inlineParen = () => stack.length && stack[stack.length - 1].type === "inline";
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i], w = t.type === "word" ? t.v.toLowerCase() : null;
    const wordAt = (k) => (toks[i + k] && toks[i + k].type === "word" ? toks[i + k].v.toLowerCase() : null);
    if (t.type === "comment") { space(); out += t.v; if (t.v.startsWith("--") || t.v.startsWith("#")) nl(1); continue; }
    if (w && !inlineParen()) {
      const phrase = CLAUSES.find((c) => c.every((x, k) => wordAt(k) === x));
      if (phrase) {
        const name = phrase.join(" ");
        nl(0);
        out += phrase.map(kw).join(" ");
        i += phrase.length - 1;
        clause = name;
        if (name === "select" && ["distinct", "all"].includes(wordAt(1))) { out += " " + kw(wordAt(1)); i++; }
        if (BREAK_AFTER.has(name)) nl(1);
        if (name.startsWith("union") || name === "except" || name === "intersect") nl(0);
        continue;
      }
      if ((w === "and" || w === "or") && !between && ["where", "having"].includes(clause) || ((w === "and" || w === "or") && !between && clause.endsWith("join"))) { nl(1); out += kw(w); continue; }
      if (w === "on" && clause.endsWith("join")) { nl(1); out += kw(w); continue; }
    }
    if (w === "between") between = true;
    else if (w === "and" && between) between = false;
    if (t.v === "(") {
      const sub = ["select", "with"].includes(wordAt(1));
      const prev = toks[i - 1];
      const fn = prev && prev.type === "word" && (!SQL_KW.has(prev.v.toLowerCase()) || SQL_FUNCS.has(prev.v.toLowerCase())) && clause !== "insert into";
      if (!fn) space();
      out += "(";
      if (sub) { stack.push({ type: "sub", depth, clause }); depth += 2; }
      else stack.push({ type: "inline" });
      continue;
    }
    if (t.v === ")") {
      const top = stack.pop();
      if (top && top.type === "sub") { depth = top.depth; clause = top.clause; nl(1); }
      else out = out.replace(/ +$/, "");
      out += ")";
      continue;
    }
    if (t.v === ",") {
      out = out.replace(/ +$/, "");
      if (inlineParen() || !["select", "group by", "order by", "set", "values", "returning", "with"].includes(clause)) { out += ", "; continue; }
      if (commaFirst) { nl(1); out += ", "; } else { out += ","; nl(1); }
      continue;
    }
    if (t.v === ";") { out = out.replace(/\s+$/, "") + ";"; depth = 0; stack.length = 0; clause = ""; if (i < toks.length - 1) out += "\n\n"; continue; }
    if (t.v === "." || t.v === "::") { out = out.replace(/ +$/, "") + t.v; continue; }
    space();
    out += w && SQL_KW.has(w) ? kw(t.v) : t.v;
  }
  return out.replace(/[ \t]+$/gm, "").trim();
}
export function minifySQL(src) {
  let out = "";
  for (const t of sqlTokens(String(src))) {
    if (t.type === "ws" || t.type === "comment") continue;
    const a = out[out.length - 1] || "", b = t.v[0];
    if (out && (/[\w$@'"`\]]/.test(a) && /[\w$@'"`[]/.test(b) || (a === "-" && b === "-") || (a === "/" && b === "*"))) out += " ";
    out += t.v;
  }
  return out;
}

/* =================================================================== CSS */
function cssScan(src, keepComments) {
  // Collapse whitespace and drop comments (kept with keepComments, or /*! ... */).
  const s = String(src);
  let out = "", i = 0, paren = 0, pend = false;
  const tightAfter = (c) => "{};,(".includes(c) || (paren === 0 && ">~+".includes(c)) || c === ":";
  const tightBefore = (c) => "{};,)".includes(c) || (paren === 0 && ">~+".includes(c));
  const emit = (x) => {
    if (pend && out && !tightAfter(out[out.length - 1]) && !tightBefore(x[0])) out += " ";
    pend = false;
    if (x === "}" && out.endsWith(";")) out = out.slice(0, -1);
    out += x;
  };
  while (i < s.length) {
    const c = s[i];
    if (c === "/" && s[i + 1] === "*") {
      const e = s.indexOf("*/", i + 2), end = e < 0 ? s.length : e + 2;
      if (keepComments || s[i + 2] === "!") { emit(s.slice(i, end)); if (keepComments) out += "\n"; }
      i = end; continue;
    }
    if (c === '"' || c === "'") { let j = i + 1; while (j < s.length && s[j] !== c) { if (s[j] === "\\") j++; j++; } emit(s.slice(i, j + 1)); i = j + 1; continue; }
    if (/\s/.test(c)) { pend = true; i++; continue; }
    if (c === "(") paren++; else if (c === ")") paren = Math.max(0, paren - 1);
    if (c === ":" && pend && paren === 0) { const m = /[{;}]/.exec(s.slice(i)); if (!m || m[0] !== "{") pend = false; }
    emit(c); i++;
  }
  return out.trim();
}
export const minifyCSS = (src) => cssScan(src, false);
export function beautifyCSS(src, { indent = 2 } = {}) {
  const s = cssScan(src, true), I = " ".repeat(indent);
  let out = "", d = 0, i = 0, paren = 0;
  const nextOf = (from) => { for (let k = from; k < s.length; k++) { const c = s[k]; if (c === '"' || c === "'") { k = s.indexOf(c, k + 1); if (k < 0) break; continue; } if ("{;}".includes(c)) return c; } return "}"; };
  const line = () => { out = out.replace(/[ \t]+$/, ""); out += "\n" + I.repeat(d); };
  while (i < s.length) {
    const c = s[i];
    if (c === "/" && s[i + 1] === "*") { const e = s.indexOf("*/", i + 2), end = e < 0 ? s.length : e + 2; if (out.trim()) line(); out += s.slice(i, end); line(); i = end; while (s[i] === "\n") i++; continue; }
    if (c === '"' || c === "'") { let j = i + 1; while (j < s.length && s[j] !== c) { if (s[j] === "\\") j++; j++; } out += s.slice(i, j + 1); i = j + 1; continue; }
    if (c === "\n") { i++; continue; }
    if ((c === " " || c === "\t") && /(^|\n)[ \t]*$/.test(out)) { i++; continue; }
    if (c === "(") paren++; else if (c === ")") paren--;
    if (c === "{") { out = out.replace(/\s+$/, "") + " {"; d++; line(); }
    else if (c === "}") { d = Math.max(0, d - 1); out = out.replace(/\s+$/, ""); if (!/[{};]$/.test(out) && !out.endsWith("*/")) out += ";"; out = out.replace(/\{;$/, "{").replace(/;;$/, ";").replace(/\*\/;$/, "*/"); line(); out += "}"; if (d === 0) out += "\n"; line(); }
    else if (c === ";" && paren <= 0) { out += ";"; line(); }
    else if (c === ",") { if (paren <= 0 && nextOf(i) === "{") { out += ","; line(); } else out += ", "; }
    else if (c === ":" && paren <= 0 && nextOf(i) !== "{") { out += ": "; }
    else if (paren <= 0 && ">~+".includes(c) && nextOf(i) === "{") out = out.replace(/ $/, "") + " " + c + " ";
    else out += c;
    i++;
  }
  return out.replace(/[ \t]+$/gm, "").replace(/\n{3,}/g, "\n\n").replace(/\{\n\s*\n/g, "{\n").trim() + "\n";
}

/* ==================================================================== JS */
const KEYWORDS_BEFORE_REGEX = new Set("return typeof instanceof in of new delete void throw case do else yield await".split(" "));
function scanString(s, i) { const q = s[i]; i++; while (i < s.length && s[i] !== q) { if (s[i] === "\\") i++; else if (s[i] === "\n") break; i++; } return i + 1; }
function scanTemplate(s, i) {
  i++;
  while (i < s.length) {
    const c = s[i];
    if (c === "\\") { i += 2; continue; }
    if (c === "`") return i + 1;
    if (c === "$" && s[i + 1] === "{") { i = scanExpr(s, i + 2); continue; }
    i++;
  }
  return i;
}
function scanExpr(s, i) {
  let depth = 1;
  while (i < s.length) {
    const c = s[i];
    if (c === "'" || c === '"') { i = scanString(s, i); continue; }
    if (c === "`") { i = scanTemplate(s, i); continue; }
    if (c === "/" && s[i + 1] === "/") { const e = s.indexOf("\n", i); i = e < 0 ? s.length : e; continue; }
    if (c === "/" && s[i + 1] === "*") { const e = s.indexOf("*/", i + 2); i = e < 0 ? s.length : e + 2; continue; }
    if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return i + 1;
    i++;
  }
  return i;
}
function scanRegex(s, i) {
  let j = i + 1, cls = false;
  while (j < s.length) {
    const c = s[j];
    if (c === "\n") return -1;
    if (c === "\\") { j += 2; continue; }
    if (cls) { if (c === "]") cls = false; }
    else if (c === "[") cls = true;
    else if (c === "/") { j++; while (/[a-z]/i.test(s[j] || "")) j++; return j; }
    j++;
  }
  return -1;
}
const PUNCT = [">>>=", "...", "===", "!==", "**=", "<<=", ">>=", ">>>", "&&=", "||=", "??=", "=>", "==", "!=", "<=", ">=", "&&", "||", "??", "?.", "++", "--", "+=", "-=", "*=", "/=", "%=", "&=", "|=", "^=", "**", "<<", ">>"];
export function jsTokens(src) {
  const s = String(src), out = [];
  let i = 0, nl = 0;
  const lastSig = () => { for (let k = out.length - 1; k >= 0; k--) if (out[k].type !== "comment") return out[k]; return null; };
  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) { const st = i; while (i < s.length && /\s/.test(s[i])) i++; nl = (s.slice(st, i).match(/\n/g) || []).length; continue; }
    const push = (type, v) => { out.push({ type, v, nl }); nl = 0; };
    if (c === "/" && s[i + 1] === "/") { const e = s.indexOf("\n", i); const end = e < 0 ? s.length : e; push("comment", s.slice(i, end)); i = end; continue; }
    if (c === "/" && s[i + 1] === "*") { const e = s.indexOf("*/", i + 2); const end = e < 0 ? s.length : e + 2; push("comment", s.slice(i, end)); i = end; continue; }
    if (c === "'" || c === '"') { const e = scanString(s, i); push("string", s.slice(i, e)); i = e; continue; }
    if (c === "`") { const e = scanTemplate(s, i); push("template", s.slice(i, e)); i = e; continue; }
    if (c === "/") {
      const prev = lastSig();
      const regexOk = !prev || (prev.type === "punct" && !/^[)\]]$/.test(prev.v)) || (prev.type === "word" && KEYWORDS_BEFORE_REGEX.has(prev.v));
      if (regexOk) { const e = scanRegex(s, i); if (e > 0) { push("regex", s.slice(i, e)); i = e; continue; } }
    }
    if (/[\d]/.test(c) || (c === "." && /\d/.test(s[i + 1] || ""))) { const m = /^(0[xob][\da-f_]+n?|(\d[\d_]*)?\.?[\d_]*(e[-+]?\d+)?n?)/i.exec(s.slice(i)); push("number", m[0]); i += m[0].length; continue; }
    if (/[\w$\\À-￿#]/.test(c)) { const m = /^#?[\w$À-￿\\]+/.exec(s.slice(i)); push("word", m[0]); i += m[0].length; continue; }
    const p = PUNCT.find((x) => s.startsWith(x, i)) || c;
    push("punct", p); i += p.length;
  }
  return out;
}
const isWordChar = (c) => /[\w$\\À-￿#]/.test(c || "");
export function minifyJS(src) {
  const toks = jsTokens(src);
  let out = "", prev = null;
  for (const t of toks) {
    if (t.type === "comment") { if (/^\/\*[!*]?\s*(@license|@preserve|!)/.test(t.v) || t.v.startsWith("/*!")) { out += t.v + "\n"; prev = null; } continue; }
    if (prev && t.nl) {
      const safeAfter = prev.type === "punct" && !/^(\)|\]|\}|\+\+|--)$/.test(prev.v);
      const safeBefore = t.type === "punct" && /^(\)|\]|\}|,|;|\.|\?\.|:|\?|=|==|===|!=|!==|&&|\|\||\?\?|\*|\/|%|<|>|<=|>=|\||&|\^|=>|\+=|-=|\*=|\/=)$/.test(t.v);
      if (!safeAfter && !safeBefore) { out += "\n"; prev = t; out += t.v; continue; }
    }
    if (prev) {
      const a = out[out.length - 1], b = t.v[0];
      if ((isWordChar(a) && isWordChar(b)) || (a === "+" && b === "+") || (a === "-" && b === "-") || (a === "/" && (b === "/" || b === "*")) ||
        (prev.type === "number" && b === ".") || (prev.type === "regex" && isWordChar(b))) out += " ";
    }
    out += t.v; prev = t;
  }
  return out.trim();
}
const BIN_OPS = new Set(["=", "==", "===", "!=", "!==", "<", ">", "<=", ">=", "&&", "||", "??", "+=", "-=", "*=", "/=", "%=", "**=", "&=", "|=", "^=", "<<=", ">>=", ">>>=", "&&=", "||=", "??=", "=>", "*", "/", "%", "**", "|", "&", "^", "<<", ">>", ">>>", "?", "instanceof"]);
const SPACE_KW = new Set("if for while switch catch return typeof new delete void throw case await yield else do try finally const let var function class extends of in instanceof async import export from default static get set".split(" "));
export function beautifyJS(src, { indent = 2 } = {}) {
  const toks = jsTokens(src), I = " ".repeat(indent);
  let out = "", d = 0, paren = 0;
  const stack = []; // "{" kinds
  const line = (blank = false) => { out = out.replace(/[ \t]+$/, ""); if (blank && !/\n\s*\n$/.test(out)) out += "\n"; out += "\n" + I.repeat(d); };
  let glue = false;
  const sp = () => { if (glue) { glue = false; return; } if (out && !/[\s([{.!~]$/.test(out) && !out.endsWith("?.") && !out.endsWith("...")) out += " "; };
  let prev = null, ternary = 0;
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i], next = toks[i + 1];
    if (prev && t.nl > 1 && paren === 0 && /\n\s*$/.test(out)) line(true);
    const prevEnds = prev && (["word", "number", "string", "template", "regex"].includes(prev.type) || /^(\)|\]|\}|\+\+|--)$/.test(prev.v));
    if (t.nl && paren === 0 && prevEnds && !/\n\s*$/.test(out) && (["word", "number", "string", "template", "regex"].includes(t.type) || /^(\+\+|--|!|~)$/.test(t.v)) &&
      !(t.type === "word" && /^(else|catch|finally|instanceof|in|of)$/.test(t.v))) line();
    if (t.type === "comment") {
      if (t.nl && out.trim() && !/\n\s*$/.test(out)) line();
      else if (out && !/\s$/.test(out)) out += " ";
      out += t.v;
      if (t.v.startsWith("//") || t.nl) line();
      prev = t; continue;
    }
    const v = t.v;
    if (t.type === "punct") {
      if (v === "{") {
        sp(); out += "{";
        if (next && next.v === "}") { out += "}"; i++; prev = next; continue; }
        stack.push(paren); paren = 0; d++; line();
      } else if (v === "}") {
        d = Math.max(0, d - 1); line(); out += "}"; paren = stack.pop() ?? 0;
        if (next && next.v !== "}" && !/^(;|,|\)|\]|\.|\?\.)$/.test(next.v) && !(next.type === "word" && /^(else|catch|finally|while)$/.test(next.v)) && paren === 0) line();
      } else if (v === ";") { out = out.replace(/ +$/, "") + ";"; if (paren > 0) out += " "; else if (next && next.v !== "}") line(); }
      else if (v === ",") { out = out.replace(/ +$/, "") + ", "; }
      else if (v === "(" || v === "[") {
        const pv = prev ? prev.v : "";
        if (prev && prev.type === "word" && SPACE_KW.has(pv) && v === "(" && !/^(function|async|import)$/.test(pv)) sp();
        else if (prev && (prev.type === "punct" && !/^[)\]]$/.test(pv) && pv !== "?." && pv !== "}")) sp();
        out += v; paren++;
      } else if (v === ")" || v === "]") { out = out.replace(/ +$/, "") + v; paren = Math.max(0, paren - 1); }
      else if (v === "." || v === "?.") { out = out.replace(/ +$/, "") + v; }
      else if (v === "...") { sp(); out += v; }
      else if (v === "!" || v === "~") { sp(); out += v; }
      else if (v === "++" || v === "--") { if (prev && !t.nl && (prev.type === "word" || prev.type === "number" || /^[)\]]$/.test(prev.v))) out = out.replace(/ +$/, ""); else { sp(); glue = true; } out += v; }
      else if (v === "+" || v === "-") {
        const unary = !prev || (prev.type === "punct" && !/^[)\]}]$/.test(prev.v) && prev.v !== "++" && prev.v !== "--") || (prev.type === "word" && SPACE_KW.has(prev.v));
        sp(); out += v; if (!unary) out += " "; else glue = true;
      } else if (v === ":") { if (ternary > 0) { ternary--; sp(); out += ": "; } else { out = out.replace(/ +$/, "") + ": "; } }
      else if (v === "?") { ternary++; sp(); out += "? "; }
      else if (BIN_OPS.has(v)) { sp(); out += v + " "; }
      else { sp(); out += v; }
    } else {
      if (t.type === "word" && /^(else|catch|finally)$/.test(v) && /\}\s*$/.test(out)) out = out.replace(/\s+$/, "") + " ";
      else if (t.type === "word" && v === "while" && /\}\s*$/.test(out) && prev && prev.v === "}") out = out.replace(/\s+$/, "") + " ";
      else sp();
      out += v;
    }
    prev = t;
  }
  return out.replace(/[ \t]+$/gm, "").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

/* ================================================================== HTML */
const VOID = new Set("area base br col embed hr img input link meta param source track wbr".split(" "));
const RAW = new Set(["script", "style", "pre", "textarea", "title"]);
const INLINE = new Set("a abbr b bdi bdo br button cite code data dfn em i img input kbd label mark q s samp select small span strong sub sup time u var wbr del ins svg math".split(" "));
export function htmlTokens(src) {
  const s = String(src), out = [];
  let i = 0;
  while (i < s.length) {
    if (s.startsWith("<!--", i)) { const e = s.indexOf("-->", i + 4); const end = e < 0 ? s.length : e + 3; out.push({ type: "comment", v: s.slice(i, end) }); i = end; continue; }
    if (/^<![a-z]/i.test(s.slice(i, i + 3))) { const e = s.indexOf(">", i); const end = e < 0 ? s.length : e + 1; out.push({ type: "doctype", v: s.slice(i, end) }); i = end; continue; }
    const m = /^<(\/?)([a-zA-Z][\w:-]*)((?:\s+[^\s"'>/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>/.exec(s.slice(i));
    if (m) {
      const name = m[2].toLowerCase();
      const tag = { type: m[1] ? "close" : "open", name, v: m[0], self: !!m[4] || VOID.has(name) };
      out.push(tag); i += m[0].length;
      if (tag.type === "open" && RAW.has(name)) {
        const re = new RegExp(`</${name}\\s*>`, "i");
        const rest = s.slice(i), e = rest.search(re);
        const end = e < 0 ? rest.length : e;
        out.push({ type: "raw", v: rest.slice(0, end), name });
        i += end;
      }
      continue;
    }
    const e = s.indexOf("<", i + 1);
    const end = e < 0 ? s.length : e;
    out.push({ type: "text", v: s.slice(i, end) });
    i = end;
  }
  return out;
}
const isBlockTok = (t) => (t.type === "open" || t.type === "close") && !INLINE.has(t.name) || t.type === "doctype" || t.type === "comment";
export function beautifyHTML(src, { indent = 2 } = {}) {
  const toks = htmlTokens(src), I = " ".repeat(indent), lines = [];
  let d = 0, buf = "";
  const flush = () => { const b = buf.replace(/\s+/g, " ").trim(); if (b) lines.push(I.repeat(d) + b); buf = ""; };
  for (let k = 0; k < toks.length; k++) {
    const t = toks[k];
    if (t.type === "raw") {
      if (t.name === "script" || t.name === "style") {
        const body = t.v.replace(/^\s*\n|\s+$/g, "");
        if (body.trim()) { const ls = body.split("\n"); const min = Math.min(...ls.filter((l) => l.trim()).map((l) => /^\s*/.exec(l)[0].length)); ls.forEach((l) => lines.push(l.trim() ? I.repeat(d) + l.slice(min).trimEnd() : "")); }
      } else lines[lines.length - 1] += t.v; // pre / textarea / title: verbatim
      continue;
    }
    if (t.type === "text") { buf += t.v; continue; }
    if (!isBlockTok(t)) { buf += t.v; continue; }
    flush();
    if (t.type === "close") { d = Math.max(0, d - 1); if (toks[k - 1] && toks[k - 1].type === "raw" && !["script", "style"].includes(t.name)) { lines[lines.length - 1] += t.v; continue; } lines.push(I.repeat(d) + t.v); continue; }
    const open = t.v.replace(/\s+/g, " ").replace(/\s+>$/, ">");
    if (t.type === "open" && !t.self && !RAW.has(t.name)) {
      // Keep short elements with only inline content on one line: <p>Hello <b>you</b></p>
      let depth = 0, j = k + 1, ok = false, txt = "";
      for (; j < toks.length && j < k + 60; j++) {
        const u = toks[j];
        if (u.type === "open" && u.name === t.name && !u.self) depth++;
        if (u.type === "close" && u.name === t.name) { if (depth === 0) { ok = true; break; } depth--; }
        if (isBlockTok(u) || u.type === "raw") break;
        txt += u.v;
      }
      txt = txt.replace(/\s+/g, " ").trim();
      if (ok && (open + txt).length < 100) { lines.push(I.repeat(d) + open + txt + toks[j].v); k = j; continue; }
    }
    lines.push(I.repeat(d) + open);
    if (t.type === "open" && !t.self) d++;
  }
  flush();
  return lines.join("\n").replace(/(<(\w+)[^>]*>)\n\s*(<\/\2>)/g, "$1$3") + "\n";
}
export function minifyHTML(src, { comments = false } = {}) {
  const toks = htmlTokens(src);
  let out = "";
  toks.forEach((t, k) => {
    if (t.type === "comment") { if (comments || /^<!--\[if/.test(t.v)) out += t.v; return; }
    if (t.type === "raw") { out += t.name === "style" ? minifyCSS(t.v) : t.name === "script" ? t.v.trim() : t.v; return; }
    if (t.type === "text") {
      let v = t.v.replace(/\s+/g, " ");
      const p = toks[k - 1], n = toks[k + 1];
      if (!p || isBlockTok(p)) v = v.replace(/^ /, "");
      if (!n || isBlockTok(n)) v = v.replace(/ $/, "");
      out += v; return;
    }
    out += t.type === "open" ? t.v.replace(/\s+/g, " ").replace(/\s+(\/?)>$/, "$1>") : t.v;
  });
  return out.trim();
}
