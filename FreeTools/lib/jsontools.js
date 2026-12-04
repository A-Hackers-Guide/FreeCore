// JSON tools: structural diff (with JSON Patch output), a JSON Schema
// validator covering the commonly used draft-07 / 2020-12 keywords, and a
// schema generator from sample data.

const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const typeOf = (v) => (v === null ? "null" : Array.isArray(v) ? "array" : typeof v);
export const pointer = (path) => (path.length ? "/" + path.map((p) => String(p).replace(/~/g, "~0").replace(/\//g, "~1")).join("/") : "");
export const dotPath = (path) => path.reduce((s, p) => (typeof p === "number" ? `${s}[${p}]` : /^[A-Za-z_$][\w$]*$/.test(p) ? (s ? `${s}.${p}` : p) : `${s}[${JSON.stringify(p)}]`), "") || "(root)";

export function deepEqual(a, b, tol = 0) {
  if (typeof a === "number" && typeof b === "number") return a === b || Math.abs(a - b) <= tol;
  if (a === b) return true;
  if (typeOf(a) !== typeOf(b)) return false;
  if (Array.isArray(a)) return a.length === b.length && a.every((x, i) => deepEqual(x, b[i], tol));
  if (isObj(a)) { const ka = Object.keys(a), kb = Object.keys(b); return ka.length === kb.length && ka.every((k) => Object.prototype.hasOwnProperty.call(b, k) && deepEqual(a[k], b[k], tol)); }
  return false;
}

// → [{ op: "add" | "remove" | "change", path: [...], from, to }]
export function diffJSON(a, b, { ignoreOrder = false, ignoreCase = false, tolerance = 0 } = {}) {
  const out = [];
  const walk = (x, y, path) => {
    if (typeof x === "number" && typeof y === "number") { if (!(x === y || Math.abs(x - y) <= tolerance)) out.push({ op: "change", path, from: x, to: y }); return; }
    if (typeOf(x) !== typeOf(y)) { out.push({ op: "change", path, from: x, to: y }); return; }
    if (Array.isArray(x)) {
      if (ignoreOrder) {
        const used = new Set();
        const unmatched = [];
        x.forEach((v, i) => { const j = y.findIndex((w, k) => !used.has(k) && deepEqual(v, w, tolerance)); if (j >= 0) used.add(j); else unmatched.push(i); });
        const extra = y.map((_, k) => k).filter((k) => !used.has(k));
        // Pair leftovers positionally as changes, the rest as adds/removes.
        const n = Math.min(unmatched.length, extra.length);
        for (let k = 0; k < n; k++) walk(x[unmatched[k]], y[extra[k]], [...path, unmatched[k]]);
        unmatched.slice(n).forEach((i) => out.push({ op: "remove", path: [...path, i], from: x[i] }));
        extra.slice(n).forEach((k) => out.push({ op: "add", path: [...path, k], to: y[k] }));
        return;
      }
      const n = Math.min(x.length, y.length);
      for (let i = 0; i < n; i++) walk(x[i], y[i], [...path, i]);
      for (let i = n; i < x.length; i++) out.push({ op: "remove", path: [...path, i], from: x[i] });
      for (let i = n; i < y.length; i++) out.push({ op: "add", path: [...path, i], to: y[i] });
      return;
    }
    if (isObj(x)) {
      const norm = (k) => (ignoreCase ? k.toLowerCase() : k);
      const ym = new Map(Object.keys(y).map((k) => [norm(k), k]));
      const seen = new Set();
      for (const k of Object.keys(x)) {
        const yk = ym.get(norm(k));
        if (yk === undefined) out.push({ op: "remove", path: [...path, k], from: x[k] });
        else { seen.add(yk); walk(x[k], y[yk], [...path, k]); }
      }
      for (const k of Object.keys(y)) if (!seen.has(k) && ![...Object.keys(x)].some((xk) => norm(xk) === norm(k))) out.push({ op: "add", path: [...path, k], to: y[k] });
      return;
    }
    if (x !== y) out.push({ op: "change", path, from: x, to: y });
  };
  walk(a, b, []);
  return out;
}
// RFC 6902 patch turning a into b (replaces first, removes from the end, then adds).
export function toPatch(diffs) {
  const rep = diffs.filter((d) => d.op === "change").map((d) => ({ op: "replace", path: pointer(d.path), value: d.to }));
  const rem = diffs.filter((d) => d.op === "remove").sort((p, q) => {
    const a = p.path, b = q.path;
    for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return typeof a[i] === "number" && typeof b[i] === "number" ? b[i] - a[i] : 0;
    return b.length - a.length;
  }).map((d) => ({ op: "remove", path: pointer(d.path) }));
  const add = diffs.filter((d) => d.op === "add").map((d) => ({ op: "add", path: pointer(d.path), value: d.to }));
  return [...rep, ...rem, ...add];
}

/* ------------------------------------------------------------ validator */
const FORMATS = {
  email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  uri: /^[a-z][a-z0-9+.-]*:[^\s]*$/i,
  date: /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/,
  "date-time": /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])[Tt ]([01]\d|2[0-3]):[0-5]\d:([0-5]\d|60)(\.\d+)?([Zz]|[+-]([01]\d|2[0-3]):?[0-5]\d)$/,
  time: /^([01]\d|2[0-3]):[0-5]\d:([0-5]\d|60)(\.\d+)?([Zz]|[+-]([01]\d|2[0-3]):?[0-5]\d)?$/,
  uuid: /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
  ipv4: /^((25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/,
  ipv6: /^(([0-9a-f]{1,4}:){7}[0-9a-f]{1,4}|(([0-9a-f]{1,4}:){0,7}[0-9a-f]{1,4})?::(([0-9a-f]{1,4}:){0,7}[0-9a-f]{1,4})?)$/i,
  hostname: /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)(\.[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$/i,
};
export const KNOWN = new Set(["$schema", "$id", "$comment", "title", "description", "default", "examples", "deprecated", "readOnly", "writeOnly", "definitions", "$defs", "$ref",
  "type", "enum", "const", "properties", "required", "additionalProperties", "patternProperties", "propertyNames", "minProperties", "maxProperties", "items", "prefixItems", "additionalItems",
  "contains", "minContains", "maxContains", "minItems", "maxItems", "uniqueItems", "minLength", "maxLength", "pattern", "minimum", "maximum", "exclusiveMinimum", "exclusiveMaximum",
  "multipleOf", "anyOf", "oneOf", "allOf", "not", "if", "then", "else", "format", "dependentRequired"]);

export function validateSchema(data, schema) {
  const errors = [];
  const ignored = new Set();
  const resolve = (ref) => {
    if (ref === "#") return schema;
    if (!ref.startsWith("#/")) throw new Error(`Only local $refs (#/…) are supported: ${ref}`);
    let cur = schema;
    for (const part of ref.slice(2).split("/").map((p) => decodeURIComponent(p).replace(/~1/g, "/").replace(/~0/g, "~"))) { cur = cur?.[part]; if (cur === undefined) throw new Error(`$ref not found: ${ref}`); }
    return cur;
  };
  const v = (inst, sch, ip, sp, errs, depth) => {
    if (depth > 200) throw new Error("Schema nests too deeply (circular $ref?)");
    if (sch === true || sch === undefined) return;
    if (sch === false) { errs.push({ path: ip, schemaPath: sp, message: "No value is allowed here" }); return; }
    if (!isObj(sch)) return;
    const err = (kw, message) => errs.push({ path: ip, schemaPath: sp + "/" + kw, message });
    for (const k of Object.keys(sch)) if (!KNOWN.has(k)) ignored.add(k);
    if (sch.$ref) v(inst, resolve(sch.$ref), ip, sp + "/$ref", errs, depth + 1);
    const t = typeOf(inst);
    if (sch.type !== undefined) {
      const types = Array.isArray(sch.type) ? sch.type : [sch.type];
      const ok = types.some((ty) => ty === t || (ty === "integer" && t === "number" && Number.isInteger(inst)) || (ty === "number" && t === "number"));
      if (!ok) err("type", `Should be ${types.join(" or ")}, got ${t === "number" && !Number.isInteger(inst) && types.includes("integer") ? "a decimal number" : t}`);
    }
    if (sch.enum && !sch.enum.some((e) => deepEqual(e, inst))) err("enum", `Should be one of: ${sch.enum.map((e) => JSON.stringify(e)).join(", ")}`);
    if ("const" in sch && !deepEqual(sch.const, inst)) err("const", `Should be exactly ${JSON.stringify(sch.const)}`);
    if (t === "string") {
      const len = [...inst].length;
      if (sch.minLength !== undefined && len < sch.minLength) err("minLength", `Should be at least ${sch.minLength} characters (has ${len})`);
      if (sch.maxLength !== undefined && len > sch.maxLength) err("maxLength", `Should be at most ${sch.maxLength} characters (has ${len})`);
      if (sch.pattern !== undefined) { let re; try { re = new RegExp(sch.pattern, "u"); } catch { re = null; } if (re && !re.test(inst)) err("pattern", `Should match the pattern ${sch.pattern}`); }
      if (sch.format && FORMATS[sch.format] && !FORMATS[sch.format].test(inst)) err("format", `Isn't a valid ${sch.format}`);
    }
    if (t === "number") {
      if (sch.minimum !== undefined && inst < sch.minimum) err("minimum", `Should be ≥ ${sch.minimum}`);
      if (sch.maximum !== undefined && inst > sch.maximum) err("maximum", `Should be ≤ ${sch.maximum}`);
      if (typeof sch.exclusiveMinimum === "number" && inst <= sch.exclusiveMinimum) err("exclusiveMinimum", `Should be > ${sch.exclusiveMinimum}`);
      if (typeof sch.exclusiveMaximum === "number" && inst >= sch.exclusiveMaximum) err("exclusiveMaximum", `Should be < ${sch.exclusiveMaximum}`);
      if (sch.multipleOf) { const q = inst / sch.multipleOf; if (Math.abs(q - Math.round(q)) > 1e-9) err("multipleOf", `Should be a multiple of ${sch.multipleOf}`); }
    }
    if (t === "array") {
      if (sch.minItems !== undefined && inst.length < sch.minItems) err("minItems", `Should have at least ${sch.minItems} items (has ${inst.length})`);
      if (sch.maxItems !== undefined && inst.length > sch.maxItems) err("maxItems", `Should have at most ${sch.maxItems} items (has ${inst.length})`);
      if (sch.uniqueItems) for (let i = 0; i < inst.length; i++) for (let j = i + 1; j < inst.length; j++) if (deepEqual(inst[i], inst[j])) { err("uniqueItems", `Items ${i} and ${j} are the same`); i = j = inst.length; }
      let start = 0;
      if (Array.isArray(sch.prefixItems)) { sch.prefixItems.forEach((s, i) => { if (i < inst.length) v(inst[i], s, `${ip}/${i}`, `${sp}/prefixItems/${i}`, errs, depth + 1); }); start = sch.prefixItems.length; }
      if (Array.isArray(sch.items)) {
        sch.items.forEach((s, i) => { if (i < inst.length) v(inst[i], s, `${ip}/${i}`, `${sp}/items/${i}`, errs, depth + 1); });
        if (sch.additionalItems !== undefined) for (let i = sch.items.length; i < inst.length; i++) v(inst[i], sch.additionalItems, `${ip}/${i}`, `${sp}/additionalItems`, errs, depth + 1);
      } else if (sch.items !== undefined) for (let i = start; i < inst.length; i++) v(inst[i], sch.items, `${ip}/${i}`, `${sp}/items`, errs, depth + 1);
      if (sch.contains !== undefined) {
        const n = inst.filter((x) => { const e = []; v(x, sch.contains, ip, sp, e, depth + 1); return !e.length; }).length;
        const min = sch.minContains ?? 1;
        if (n < min) err("contains", min === 1 ? "Should contain at least one matching item" : `Should contain at least ${min} matching items`);
        if (sch.maxContains !== undefined && n > sch.maxContains) err("maxContains", `Should contain at most ${sch.maxContains} matching items`);
      }
    }
    if (t === "object") {
      const keys = Object.keys(inst);
      if (sch.required) for (const k of sch.required) if (!keys.includes(k)) err("required", `Missing required property "${k}"`);
      if (sch.minProperties !== undefined && keys.length < sch.minProperties) err("minProperties", `Should have at least ${sch.minProperties} properties`);
      if (sch.maxProperties !== undefined && keys.length > sch.maxProperties) err("maxProperties", `Should have at most ${sch.maxProperties} properties`);
      if (sch.dependentRequired) for (const [k, need] of Object.entries(sch.dependentRequired)) if (keys.includes(k)) for (const n of need) if (!keys.includes(n)) err("dependentRequired", `"${n}" is required when "${k}" is present`);
      const props = sch.properties || {}, pats = Object.entries(sch.patternProperties || {}).map(([p, s]) => { try { return [new RegExp(p, "u"), s, p]; } catch { return null; } }).filter(Boolean);
      for (const k of keys) {
        const ipk = `${ip}/${k.replace(/~/g, "~0").replace(/\//g, "~1")}`;
        let matched = false;
        if (Object.prototype.hasOwnProperty.call(props, k)) { matched = true; v(inst[k], props[k], ipk, `${sp}/properties/${k}`, errs, depth + 1); }
        for (const [re, s, p] of pats) if (re.test(k)) { matched = true; v(inst[k], s, ipk, `${sp}/patternProperties/${p}`, errs, depth + 1); }
        if (!matched && sch.additionalProperties !== undefined) {
          if (sch.additionalProperties === false) errs.push({ path: ipk, schemaPath: sp + "/additionalProperties", message: `Property "${k}" isn't allowed` });
          else v(inst[k], sch.additionalProperties, ipk, `${sp}/additionalProperties`, errs, depth + 1);
        }
        if (sch.propertyNames !== undefined) { const e = []; v(k, sch.propertyNames, ipk, `${sp}/propertyNames`, e, depth + 1); if (e.length) err("propertyNames", `Property name "${k}" isn't allowed: ${e[0].message}`); }
      }
    }
    const sub = (s, path) => { const e = []; v(inst, s, ip, path, e, depth + 1); return e; };
    if (sch.allOf) sch.allOf.forEach((s, i) => errs.push(...sub(s, `${sp}/allOf/${i}`)));
    if (sch.anyOf && !sch.anyOf.some((s, i) => !sub(s, `${sp}/anyOf/${i}`).length)) err("anyOf", "Doesn't match any of the allowed shapes (anyOf)");
    if (sch.oneOf) { const n = sch.oneOf.filter((s, i) => !sub(s, `${sp}/oneOf/${i}`).length).length; if (n !== 1) err("oneOf", n ? `Matches ${n} shapes; should match exactly one (oneOf)` : "Doesn't match any of the shapes (oneOf)"); }
    if (sch.not !== undefined && !sub(sch.not, `${sp}/not`).length) err("not", "Matches a shape it shouldn't (not)");
    if (sch.if !== undefined) {
      if (!sub(sch.if, `${sp}/if`).length) { if (sch.then !== undefined) errs.push(...sub(sch.then, `${sp}/then`)); }
      else if (sch.else !== undefined) errs.push(...sub(sch.else, `${sp}/else`));
    }
  };
  v(data, schema, "", "#", errors, 0);
  return { valid: !errors.length, errors, ignored: [...ignored] };
}

/* ------------------------------------------------------------ generator */
// Keys from the sample (even "__proto__") become ordinary properties, never the prototype.
const setOwn = (o, k, v) => Object.defineProperty(o, k, { value: v, enumerable: true, writable: true, configurable: true });
export function generateSchema(sample, { required = true } = {}) {
  const gen = (v) => {
    const t = typeOf(v);
    if (t === "null") return { type: "null" };
    if (t === "boolean") return { type: "boolean" };
    if (t === "number") return { type: Number.isInteger(v) ? "integer" : "number" };
    if (t === "string") {
      const s = { type: "string" };
      for (const f of ["date-time", "date", "email", "uuid", "uri"]) if (FORMATS[f].test(v) && (f !== "uri" || /^https?:\/\//.test(v))) { s.format = f; break; }
      return s;
    }
    if (t === "array") { if (!v.length) return { type: "array" }; return { type: "array", items: v.map(gen).reduce(merge) }; }
    const props = {};
    for (const [k, x] of Object.entries(v)) setOwn(props, k, gen(x));
    const o = { type: "object", properties: props };
    if (required && Object.keys(v).length) o.required = Object.keys(v);
    return o;
  };
  const merge = (a, b) => {
    if (deepEqual(a, b)) return a;
    if (a.type === "object" && b.type === "object") {
      const props = { ...a.properties };
      for (const [k, s] of Object.entries(b.properties)) setOwn(props, k, Object.prototype.hasOwnProperty.call(props, k) ? merge(props[k], s) : s);
      const o = { type: "object", properties: props };
      const req = (a.required || []).filter((k) => (b.required || []).includes(k));
      if (req.length) o.required = req;
      return o;
    }
    if (a.type === "array" && b.type === "array") return a.items && b.items ? { type: "array", items: merge(a.items, b.items) } : { type: "array", ...(a.items || b.items ? { items: a.items || b.items } : {}) };
    const ta = [].concat(a.type), tb = [].concat(b.type);
    if (ta.length === 1 && tb.length === 1 && [ta[0], tb[0]].sort().join() === "integer,number") return { type: "number" };
    if (a.type === b.type) { const { format, ...rest } = a; return rest; }
    return { type: [...new Set([...ta, ...tb])] };
  };
  return { $schema: "https://json-schema.org/draft/2020-12/schema", ...gen(sample) };
}
