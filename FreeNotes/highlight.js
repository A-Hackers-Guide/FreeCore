// A tiny code highlighter for fenced code blocks. Pure (no DOM): returns
// escaped HTML with <span class="hl-…"> tokens. Covers the common families —
// C-like (js/ts/java/c/c++/c#/go/rust/swift/kotlin/php/dart), Python, Ruby,
// shell, SQL, CSS, HTML/XML, JSON, YAML, INI/TOML, diff and Markdown.
const escapeHtml = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const words = (s) => new Set(s.split(/\s+/).filter(Boolean));
const KW = {
  js: words("await break case catch class const continue debugger default delete do else export extends finally for from function get if import in instanceof let new of return set static super switch this throw try typeof var void while with yield async as interface type enum implements private protected public readonly declare namespace abstract keyof"),
  py: words("and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case self"),
  rb: words("alias and begin break case class def defined do else elsif end ensure false for if in module next nil not or redo rescue retry return self super then true undef unless until when while yield require attr_accessor"),
  c: words("auto break case char const continue default do double else enum extern float for goto if inline int long register return short signed sizeof static struct switch typedef union unsigned void volatile while bool class namespace template typename public private protected virtual override new delete using std nullptr this throw try catch final package import interface extends implements boolean byte var val fun fn let mut impl trait pub use mod match where loop go func defer chan map range select struct type string int64 float64 crate self Self async await dyn ref move unsafe guard func protocol extension init deinit some any echo function foreach elseif"),
  sh: words("if then else elif fi for while until do done case esac in function return local export readonly declare unset shift exit break continue source alias echo cd ls cat grep sed awk sudo set"),
  sql: words("select from where and or not insert into values update set delete create table drop alter add column index primary key foreign references join left right inner outer full on as group by order having limit offset distinct union all null is in exists between like case when then else end count sum avg min max default unique view with returning asc desc integer text varchar boolean date timestamp"),
  css: words("important"),
};
const LITERALS = words("true false null undefined None True False nil NaN Infinity");
const ALIASES = {
  javascript: "js", mjs: "js", cjs: "js", jsx: "js", ts: "js", tsx: "js", typescript: "js", json5: "js",
  python: "py", py3: "py", ruby: "rb", rb: "rb",
  bash: "sh", shell: "sh", zsh: "sh", console: "sh", ps1: "sh", powershell: "sh", fish: "sh",
  java: "c", cpp: "c", "c++": "c", h: "c", hpp: "c", cs: "c", csharp: "c", go: "c", golang: "c", rust: "c", rs: "c", swift: "c", kotlin: "c", kt: "c", php: "c", dart: "c", scala: "c", objc: "c",
  postgres: "sql", mysql: "sql", sqlite: "sql", plsql: "sql",
  scss: "css", less: "css", html: "xml", xml: "xml", svg: "xml", vue: "xml",
  yml: "yaml", toml: "ini", conf: "ini", patch: "diff", md: "markdown",
};
export const langOf = (lang) => { const l = String(lang || "").toLowerCase(); return ALIASES[l] || l; };

// Each family: a list of [className, regex source]. Earlier rules win.
const STR = `"(?:[^"\\\\\\n]|\\\\.)*"|'(?:[^'\\\\\\n]|\\\\.)*'`;
const NUM = `\\b(?:0x[\\da-fA-F_]+|0b[01_]+|\\d[\\d_]*(?:\\.\\d+)?(?:[eE][+-]?\\d+)?)[a-zA-Z]{0,3}\\b`;
const RULES = {
  js: [["c", `\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/`], ["s", "`(?:[^`\\\\]|\\\\.)*`|" + STR], ["r", `\\/(?![*/])(?:[^/\\\\\\n[]|\\\\.|\\[(?:[^\\]\\\\\\n]|\\\\.)*\\])+\\/[gimsuyd]*(?=\\s*[,;)\\].]|\\s*$)`], ["n", NUM], ["w", `[A-Za-z_$][\\w$]*`]],
  c: [["c", `\\/\\/[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/|#[^\\n]*`], ["s", `"(?:[^"\\\\\\n]|\\\\.)*"|'(?:[^'\\\\\\n]|\\\\.){0,4}'|\`[^\`]*\``], ["n", NUM], ["w", `[A-Za-z_$@][\\w$]*`]],
  py: [["c", `#[^\\n]*`], ["s", `[rbfRBF]{0,2}(?:"""[\\s\\S]*?"""|'''[\\s\\S]*?'''|${STR})`], ["d", `@[\\w.]+`], ["n", NUM], ["w", `[A-Za-z_][\\w]*`]],
  rb: [["c", `#[^\\n]*`], ["s", STR + `|:[A-Za-z_]\\w*`], ["n", NUM], ["v", `@{1,2}\\w+|\\$\\w+`], ["w", `[A-Za-z_][\\w]*[?!]?`]],
  sh: [["c", `(?:^|\\s)#[^\\n]*`], ["s", STR], ["v", `\\$\\{[^}]*\\}|\\$[\\w@#?$!*-]`], ["n", `\\b\\d+\\b`], ["o", `\\s--?[\\w-]+`], ["w", `[A-Za-z_][\\w-]*`]],
  sql: [["c", `--[^\\n]*|\\/\\*[\\s\\S]*?\\*\\/`], ["s", STR], ["n", NUM], ["w", `[A-Za-z_][\\w]*`]],
  css: [["c", `\\/\\*[\\s\\S]*?\\*\\/`], ["s", STR], ["a", `@[\\w-]+`], ["p", `[\\w-]+(?=\\s*:(?!:))`], ["n", `#[\\da-fA-F]{3,8}\\b|-?\\d*\\.?\\d+(?:px|em|rem|%|vh|vw|s|ms|deg|fr|ch)?\\b`], ["t", `[.#]?[A-Za-z_][\\w-]*`]],
  xml: [["c", `<!--[\\s\\S]*?-->`], ["t", `<\\/?[\\w:-]+|\\/?>`], ["s", STR], ["p", `\\b[\\w:-]+(?==)`], ["e", `&[#\\w]+;`]],
  json: [["p", `"(?:[^"\\\\\\n]|\\\\.)*"(?=\\s*:)`], ["s", `"(?:[^"\\\\\\n]|\\\\.)*"`], ["n", `-?\\d+(?:\\.\\d+)?(?:[eE][+-]?\\d+)?`], ["w", `[A-Za-z_]\\w*`]],
  yaml: [["c", `#[^\\n]*`], ["p", `^[ \\t-]*[\\w"'. -]+(?=:(?:\\s|$))`], ["s", STR], ["n", `\\b\\d+(?:\\.\\d+)?\\b`], ["w", `[A-Za-z_]\\w*`]],
  ini: [["c", `[#;][^\\n]*`], ["t", `^\\s*\\[[^\\]\\n]*\\]`], ["p", `^[ \\t]*[\\w.-]+(?=\\s*=)`], ["s", STR], ["n", `\\b\\d+(?:\\.\\d+)?\\b`], ["w", `[A-Za-z_]\\w*`]],
  diff: [["ins", `^\\+[^\\n]*`], ["del", `^-[^\\n]*`], ["a", `^@@[^\\n]*`]],
  markdown: [["t", `^#{1,6} [^\\n]*`], ["s", "`[^`\\n]+`"], ["a", `\\[[^\\]\\n]*\\]\\([^)\\n]*\\)`], ["p", `^\\s*(?:[-*+]|\\d+\\.)\\s`], ["d", `\\*\\*[^*\\n]+\\*\\*`]],
};
const cache = new Map();
function compiled(fam) {
  if (!cache.has(fam)) cache.set(fam, new RegExp(RULES[fam].map(([, src]) => "(" + src + ")").join("|"), "gm"));
  return cache.get(fam);
}

// highlight(code, lang) → HTML (always escaped). Unknown languages are just escaped.
export function highlight(code, lang) {
  const fam = langOf(lang);
  const text = String(code ?? "");
  if (!RULES[fam] || text.length > 200000) return escapeHtml(text);
  const re = compiled(fam);
  const rules = RULES[fam];
  const kw = KW[fam === "json" || fam === "yaml" || fam === "ini" ? "none" : fam] || null;
  let out = "", last = 0, m;
  re.lastIndex = 0;
  while ((m = re.exec(text))) {
    if (m[0] === "") { re.lastIndex++; continue; }
    const k = m.findIndex((g, i) => i > 0 && g !== undefined) - 1;
    let cls = rules[k][0];
    const tok = m[0];
    if (cls === "w") {
      const lower = fam === "sql" ? tok.toLowerCase() : tok;
      if (kw && kw.has(lower)) cls = "k";
      else if (LITERALS.has(tok)) cls = "l";
      else if (/^[A-Z][a-z]\w*$/.test(tok) && fam !== "sql") cls = "y";
      else if (text[re.lastIndex] === "(") cls = "f";
      else cls = null;
    }
    out += escapeHtml(text.slice(last, m.index));
    out += cls ? `<span class="hl-${cls}">${escapeHtml(tok)}</span>` : escapeHtml(tok);
    last = re.lastIndex;
  }
  return out + escapeHtml(text.slice(last));
}
