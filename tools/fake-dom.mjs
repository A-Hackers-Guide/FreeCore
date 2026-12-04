// A deliberately small fake browser for Node tests of core.js: enough DOM for
// h(), toast(), dialog(), setHTML() and friends, plus a tiny HTML parser so
// tests can see what markup an element ended up with. Not a real browser:
// tests that need one run in headless Edge (see tools/README or the audit notes).
//   import { installFakeDom } from "./fake-dom.mjs"; installFakeDom();
const VOID = new Set(["AREA", "BASE", "BR", "COL", "EMBED", "HR", "IMG", "INPUT", "LINK", "META", "SOURCE", "TRACK", "WBR"]);

class Node {
  constructor() { this.childNodes = []; this.parentNode = null; this._listeners = {}; }
  get children() { return this.childNodes.filter((n) => n instanceof Element); }
  get firstChild() { return this.childNodes[0] || null; }
  get lastChild() { return this.childNodes[this.childNodes.length - 1] || null; }
  _adopt(n) {
    if (n instanceof DocumentFragment) { const kids = [...n.childNodes]; n.childNodes = []; return kids.flatMap((k) => this._adopt(k)); }
    if (!(n instanceof Node)) n = new Text(String(n));
    if (n.parentNode) n.remove();
    n.parentNode = this;
    return [n];
  }
  append(...ns) { for (const n of ns) this.childNodes.push(...this._adopt(n)); }
  prepend(...ns) { const add = ns.flatMap((n) => this._adopt(n)); this.childNodes.unshift(...add); }
  replaceChildren(...ns) { for (const c of this.childNodes) c.parentNode = null; this.childNodes = []; this.append(...ns); }
  remove() { if (this.parentNode) { const p = this.parentNode; p.childNodes = p.childNodes.filter((x) => x !== this); this.parentNode = null; } }
  contains(n) { for (let x = n; x; x = x.parentNode) if (x === this) return true; return false; }
  get textContent() { return this.childNodes.map((c) => c.textContent).join(""); }
  set textContent(v) { this.replaceChildren(new Text(String(v ?? ""))); }
  addEventListener(t, f) { (this._listeners[t] ||= []).push(f); }
  removeEventListener(t, f) { this._listeners[t] = (this._listeners[t] || []).filter((x) => x !== f); }
  dispatchEvent(e) { for (const f of this._listeners[e.type] || []) f.call(this, e); return true; }
  all() { const out = []; const walk = (n) => { for (const c of n.childNodes) if (c instanceof Element) { out.push(c); walk(c); } }; walk(this); return out; }
  querySelectorAll(sel) { return this.all().filter((el) => sel.split(",").some((s) => el.matches(s.trim()))); }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
}
class Text extends Node {
  constructor(t) { super(); this.data = t; }
  get textContent() { return this.data; }
  set textContent(v) { this.data = String(v); }
}
class DocumentFragment extends Node {}
class Element extends Node {
  constructor(tag) {
    super();
    this.tagName = String(tag).toUpperCase();
    this._attrs = new Map();
    const styleMap = {};
    this.style = new Proxy(styleMap, { get: (o, k) => k === "setProperty" ? (p, v) => { o[p] = String(v); } : k === "removeProperty" ? (p) => { delete o[p]; } : k === "getPropertyValue" ? (p) => o[p] || "" : o[k] ?? "" });
    this.dataset = {};
    this.hidden = false;
    if (this.tagName === "TEMPLATE") this.content = new DocumentFragment();
  }
  get attributes() { return [...this._attrs].map(([name, value]) => ({ name, value })); }
  setAttribute(k, v) { this._attrs.set(String(k).toLowerCase(), String(v)); }
  getAttribute(k) { return this._attrs.has(String(k).toLowerCase()) ? this._attrs.get(String(k).toLowerCase()) : null; }
  hasAttribute(k) { return this._attrs.has(String(k).toLowerCase()); }
  removeAttribute(k) { this._attrs.delete(String(k).toLowerCase()); }
  get id() { return this.getAttribute("id") || ""; } set id(v) { this.setAttribute("id", v); }
  get className() { return this.getAttribute("class") || ""; } set className(v) { this.setAttribute("class", v); }
  get classList() { const el = this; const list = () => el.className.split(/\s+/).filter(Boolean);
    return { contains: (c) => list().includes(c), add: (...c) => { el.className = [...new Set([...list(), ...c])].join(" "); }, remove: (...c) => { el.className = list().filter((x) => !c.includes(x)).join(" "); },
      toggle: (c, on) => { const has = list().includes(c); if (on ?? !has) { if (!has) el.className = [...list(), c].join(" "); } else el.className = list().filter((x) => x !== c).join(" "); } }; }
  // Properties that browsers reflect: assigning them is how the old h() set URLs.
  get href() { return this.getAttribute("href") || ""; } set href(v) { this.setAttribute("href", v); }
  get src() { return this.getAttribute("src") || ""; } set src(v) { this.setAttribute("src", v); }
  get title() { return this.getAttribute("title") || ""; } set title(v) { this.setAttribute("title", v); }
  get value() { return this._value ?? this.getAttribute("value") ?? ""; } set value(v) { this._value = String(v); }
  get checked() { return !!this._checked; } set checked(v) { this._checked = !!v; }
  get type() { return this.getAttribute("type") || ""; } set type(v) { this.setAttribute("type", v); }
  get disabled() { return this.hasAttribute("disabled"); } set disabled(v) { if (v) this.setAttribute("disabled", ""); else this.removeAttribute("disabled"); }
  get multiple() { return this.hasAttribute("multiple"); } set multiple(v) { if (v) this.setAttribute("multiple", ""); else this.removeAttribute("multiple"); }
  get onclick() { return null; } set onclick(v) { /* a non-function is ignored, like a browser */ }
  get innerHTML() { return this.childNodes.map(serialize).join(""); }
  set innerHTML(v) { const frag = parseHTML(String(v ?? "")); if (this.tagName === "TEMPLATE") { this.content = frag; } else this.replaceChildren(frag); }
  get outerHTML() { return serialize(this); }
  set outerHTML(v) { this._outer = String(v); }
  get offsetWidth() { return 100; } get offsetHeight() { return 20; }
  getBoundingClientRect() { return { left: 0, top: 0, right: 100, bottom: 20, width: 100, height: 20 }; }
  getClientRects() { return [this.getBoundingClientRect()]; }
  focus() { globalThis.document.activeElement = this; }
  click() { this.dispatchEvent({ type: "click", target: this, currentTarget: this, preventDefault() {}, stopPropagation() {} }); }
  scrollIntoView() {}
  closest(sel) { for (let x = this; x instanceof Element; x = x.parentNode) if (sel.split(",").some((s) => x.matches(s.trim()))) return x; return null; }
  matches(sel) {
    if (sel === "*") return true;
    const m = sel.match(/^([a-z0-9-]*)((?:\.[\w-]+)*)(?:\[([\w-]+)\])?$/i);
    if (!m) return false;
    const [, tag, cls, attr] = m;
    if (tag && tag.toUpperCase() !== this.tagName) return false;
    for (const c of cls.split(".").filter(Boolean)) if (!this.classList.contains(c)) return false;
    if (attr && !this.hasAttribute(attr)) return false;
    return true;
  }
}
function serialize(n) {
  if (n instanceof Text) return n.data.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  const tag = n.tagName.toLowerCase();
  const attrs = n.attributes.map(({ name, value }) => ` ${name}="${value.replace(/"/g, "&quot;")}"`).join("");
  return VOID.has(n.tagName) ? `<${tag}${attrs}>` : `<${tag}${attrs}>${n.childNodes.map(serialize).join("")}</${tag}>`;
}
// Minimal HTML parser: tags, quoted/unquoted/bare attributes, text, comments, void elements.
// Character references are decoded for &lt; &gt; &amp; &quot; and numeric forms only.
const decode = (s) => s.replace(/&#x([0-9a-f]+);?/gi, (_, x) => String.fromCodePoint(parseInt(x, 16))).replace(/&#(\d+);?/g, (_, x) => String.fromCodePoint(+x))
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&Tab;/g, "\t").replace(/&NewLine;/g, "\n").replace(/&colon;/g, ":").replace(/&amp;/g, "&");
export function parseHTML(html) {
  const root = new DocumentFragment();
  const stack = [root];
  const top = () => stack[stack.length - 1];
  const re = /<!--[\s\S]*?-->|<\/\s*([a-z][\w:-]*)\s*>|<([a-z][\w:-]*)((?:\s+[^\s"'>\/=]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>|([^<]+|<)/gi;
  let m;
  while ((m = re.exec(html))) {
    if (m[0].startsWith("<!--")) continue;
    if (m[1]) { const t = m[1].toUpperCase(); const i = stack.map((x) => x.tagName).lastIndexOf(t); if (i > 0) stack.length = i; continue; }
    if (m[2]) {
      const el = globalThis.document.createElement(m[2]);
      const ar = /([^\s"'>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
      let a;
      while ((a = ar.exec(m[3] || ""))) el.setAttribute(a[1], decode(a[2] ?? a[3] ?? a[4] ?? ""));
      (top().tagName === "TEMPLATE" ? top().content : top()).append(el);
      if (!VOID.has(el.tagName) && !m[4]) stack.push(el);
      continue;
    }
    (top().tagName === "TEMPLATE" ? top().content : top()).append(new globalThis.Text(decode(m[5])));
  }
  return root;
}

export function fakeStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return {
    get length() { return m.size; },
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    clear: () => m.clear(),
    dump: () => Object.fromEntries(m),
  };
}

export function installFakeDom({ url = "https://example.test/FreeCore/FreeMusic/" } = {}) {
  const g = globalThis;
  if (g.__fakeDom) return g.__fakeDom;
  const doc = new Node();
  Object.assign(doc, {
    createElement: (t) => new Element(t),
    createTextNode: (t) => new Text(t),
    createDocumentFragment: () => new DocumentFragment(),
    documentElement: new Element("html"),
    body: new Element("body"),
    head: new Element("head"),
    activeElement: null,
    fullscreenElement: null,
    visibilityState: "visible",
    title: "Test",
  });
  doc.documentElement.append(doc.head, doc.body);
  doc.querySelector = (s) => doc.documentElement.querySelector(s);
  doc.querySelectorAll = (s) => doc.documentElement.querySelectorAll(s);
  const loc = new URL(url);
  const location = { get href() { return loc.href; }, set href(v) { location.assigned = String(v); }, get origin() { return loc.origin; }, get pathname() { return loc.pathname; },
    get search() { return loc.search; }, get hash() { return loc.hash; }, set hash(v) { loc.hash = v; }, protocol: loc.protocol, hostname: loc.hostname, reload() { location.reloaded = true; }, assigned: null, _url: loc };
  const listeners = {};
  Object.assign(g, {
    window: g, self: g, document: doc, Node, Element, Text, DocumentFragment,
    HTMLElement: Element, Event: class Event { constructor(type) { this.type = type; } }, CustomEvent: class CustomEvent { constructor(type, o = {}) { this.type = type; this.detail = o.detail; } },
    location, history: { length: 1, state: null, replaceState(s, t, u) { loc.href = new URL(u, loc.href).href; }, pushState(s, t, u) { loc.href = new URL(u, loc.href).href; }, back() {} },
    localStorage: fakeStorage(), sessionStorage: fakeStorage(),
    addEventListener: (t, f) => { (listeners[t] ||= []).push(f); }, removeEventListener: () => {}, dispatchEvent: () => true,
    matchMedia: () => ({ matches: false, addEventListener() {}, addListener() {} }),
    getComputedStyle: () => ({ getPropertyValue: () => "" }),
    requestAnimationFrame: (f) => setTimeout(() => f(Date.now()), 0),
    innerWidth: 1280, innerHeight: 800, devicePixelRatio: 1, screen: { width: 1280, height: 800 },
    scrollTo() {}, scrollY: 0,
  });
  try { Object.defineProperty(g, "navigator", { value: { userAgent: "Mozilla/5.0 (Windows NT 10.0) Chrome/130", platform: "Win32", language: "en-US", maxTouchPoints: 0, onLine: true }, configurable: true }); } catch {}
  g.__fakeDom = { document: doc, location, listeners };
  return g.__fakeDom;
}

/* ------------------------------------------------------------ fake IndexedDB */
// In-memory IndexedDB with the parts core uses: versioned open + upgrade,
// out-of-line keys, get/put/delete/clear/getAll/getAllKeys/count, one
// transaction over several stores that commits all-or-nothing (abort() or an
// error rolls everything back), DataError for invalid keys, VersionError.
const idbKeyOk = (k, d = 0) => typeof k === "number" ? !Number.isNaN(k) : typeof k === "string" ? true : k instanceof Date ? !isNaN(k) : Array.isArray(k) ? d < 10 && k.every((x) => idbKeyOk(x, d + 1)) : false;
const keyStr = (k) => JSON.stringify(k instanceof Date ? { d: +k } : k);
const err = (name) => Object.assign(new Error(name), { name });
const later = (f) => setTimeout(f, 0);
export function fakeIndexedDB({ listDatabases = true } = {}) {
  const dbs = new Map(); // name -> { version, stores: Map(store -> Map(keyStr -> [key, value])) }
  const request = () => ({ result: undefined, error: null, onsuccess: null, onerror: null, onupgradeneeded: null, onblocked: null, transaction: null });
  function connection(name, rec) {
    const names = () => [...rec.stores.keys()];
    const conn = {
      name, get version() { return rec.version; }, onversionchange: null, closed: false,
      get objectStoreNames() { const n = names(); return Object.assign([...n], { contains: (s) => n.includes(s) }); },
      createObjectStore(s) { if (!conn._upgrading) throw err("InvalidStateError"); rec.stores.set(s, new Map()); return {}; },
      close() { conn.closed = true; },
      transaction(storeNames, mode = "readonly") {
        const list = [].concat(storeNames);
        for (const s of list) if (!rec.stores.has(s)) throw err("NotFoundError");
        const stage = new Map(list.map((s) => [s, new Map(rec.stores.get(s))]));
        let pending = 0, done = false, aborted = false;
        const t = { oncomplete: null, onerror: null, onabort: null, error: null, mode,
          abort() { if (done) throw err("InvalidStateError"); aborted = true; done = true; t.error = t.error || err("AbortError"); later(() => t.onabort && t.onabort({ target: t })); },
          objectStore(s) {
            if (!stage.has(s)) throw err("NotFoundError");
            const m = stage.get(s);
            const op = (fn) => {
              if (done) throw err("TransactionInactiveError");
              const r = request(); pending++;
              later(() => { pending--; if (aborted) return; try { r.result = fn(); r.onsuccess && r.onsuccess({ target: r }); } catch (e) { r.error = e; r.onerror && r.onerror({ target: r }); t.error = e; t.abort(); } settle(); });
              return r;
            };
            return {
              put(v, k) { if (mode !== "readwrite") throw err("ReadOnlyError"); if (!idbKeyOk(k)) throw err("DataError"); const c = structuredClone(v);
                const failNow = api._failPut > 0 && --api._failPut === 0;
                return op(() => { if (failNow) throw err("QuotaExceededError"); m.set(keyStr(k), [k, c]); return k; }); },
              delete(k) { return op(() => { m.delete(keyStr(k)); }); },
              clear() { if (mode !== "readwrite") throw err("ReadOnlyError"); return op(() => { m.clear(); }); },
              get(k) { return op(() => { const x = m.get(keyStr(k)); return x ? structuredClone(x[1]) : undefined; }); },
              getAll() { return op(() => [...m.values()].map((x) => structuredClone(x[1]))); },
              getAllKeys() { return op(() => [...m.values()].map((x) => x[0])); },
              count() { return op(() => m.size); },
            };
          },
        };
        const settle = () => later(() => {
          if (done || pending) return;
          done = true;
          for (const [s, m] of stage) rec.stores.set(s, m); // commit
          t.oncomplete && t.oncomplete({ target: t });
        });
        later(settle);
        return t;
      },
    };
    return conn;
  }
  const api = {
    _dbs: dbs, _failPut: 0,
    open(name, version) {
      if (version !== undefined && (!Number.isInteger(version) || version < 1)) throw new TypeError("bad version");
      const r = request();
      later(() => {
        let rec = dbs.get(name);
        const old = rec ? rec.version : 0;
        const want = version === undefined ? (old || 1) : version;
        if (want < old) { r.error = err("VersionError"); r.onerror && r.onerror({ target: r }); return; }
        const isNew = !rec;
        if (!rec) rec = { version: 0, stores: new Map() };
        const conn = connection(name, rec);
        r.result = conn;
        if (want > old) {
          const snapshot = { version: rec.version, stores: new Map(rec.stores) };
          let abortedUp = false;
          r.transaction = { abort() { abortedUp = true; } };
          conn._upgrading = true;
          rec.version = want;
          if (isNew) dbs.set(name, rec);
          try { r.onupgradeneeded && r.onupgradeneeded({ target: r, oldVersion: old, newVersion: want }); } catch (e) { abortedUp = true; }
          conn._upgrading = false;
          if (abortedUp) {
            if (isNew) dbs.delete(name); else { rec.version = snapshot.version; rec.stores = snapshot.stores; }
            r.error = err("AbortError"); r.onerror && r.onerror({ target: r }); return;
          }
        }
        r.onsuccess && r.onsuccess({ target: r });
      });
      return r;
    },
    deleteDatabase(name) { const r = request(); later(() => { dbs.delete(name); r.onsuccess && r.onsuccess({ target: r }); }); return r; },
    // Test helpers
    _seed(name, version, stores) { dbs.set(name, { version, stores: new Map(Object.entries(stores).map(([s, pairs]) => [s, new Map(pairs.map(([k, v]) => [keyStr(k), [k, v]]))])) }); },
    _dump(name) { const rec = dbs.get(name); return rec && { version: rec.version, stores: Object.fromEntries([...rec.stores].map(([s, m]) => [s, [...m.values()]])) }; },
  };
  if (listDatabases) api.databases = async () => [...dbs.keys()].map((name) => ({ name, version: dbs.get(name).version }));
  return api;
}
