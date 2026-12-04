// SVG optimiser: parses with the strict XML parser (so a broken SVG is
// reported, never silently mangled), cleans the tree and writes it back
// compactly. Only removes things that don't affect rendering.

import { parseXML } from "./xml.js";

const EDITOR_NS = ["inkscape", "sodipodi", "sketch", "serif", "figma", "illustrator", "i", "x", "graph", "a", "adobe", "ns", "dc", "cc", "rdf", "osb", "krita"];
const EDITOR_URIS = /inkscape|sodipodi|bohemiancoding|serif\.com|figma|adobe|purl\.org\/dc|creativecommons|w3\.org\/1999\/02\/22-rdf|openswatchbook|krita/i;
const KEEP_WS = new Set(["text", "tspan", "textPath", "style", "script", "title", "desc"]);
const NUM_ATTRS = new Set(["x", "y", "x1", "y1", "x2", "y2", "cx", "cy", "r", "rx", "ry", "fx", "fy", "width", "height", "stroke-width", "stroke-dashoffset", "stroke-miterlimit", "font-size",
  "opacity", "fill-opacity", "stroke-opacity", "stop-opacity", "offset", "dx", "dy", "letter-spacing", "word-spacing", "refX", "refY", "markerWidth", "markerHeight", "stdDeviation", "stroke-dasharray"]);
const LIST_ATTRS = new Set(["d", "points", "transform", "gradientTransform", "patternTransform"]);
// Attribute defaults that are safe to drop when no ancestor sets the same attribute.
const DEFAULTS = { "fill-opacity": "1", "stroke-opacity": "1", opacity: "1", "fill-rule": "nonzero", "clip-rule": "nonzero", "stroke-dasharray": "none", "stroke-dashoffset": "0",
  "stroke-linecap": "butt", "stroke-linejoin": "miter", "stroke-miterlimit": "4", "stroke": "none", visibility: "visible", display: "inline", "font-style": "normal", "font-weight": "normal" };

export function roundNumbers(str, decimals) {
  return str.replace(/-?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/gi, (m) => {
    if (/e/i.test(m)) return m;
    let n = Number(m);
    if (!Number.isFinite(n)) return m;
    n = Math.round(n * 10 ** decimals) / 10 ** decimals;
    let s = String(n);
    if (s === "-0") s = "0";
    return s.replace(/^(-?)0\./, "$1.");
  }).replace(/(\d|\.)(\s+)(?=-)/g, "$1").replace(/\s{2,}/g, " ");
}

export function optimizeSVG(src, { decimals = 3, comments = true, metadata = true, editor = true, dataName = false, removeSize = false, title = false } = {}) {
  const tree = parseXML(src);
  const root = tree.children.find((c) => c.type === "el");
  if (!root || !/(^|:)svg$/.test(root.name)) throw new Error("This doesn't look like an SVG (the root element isn't <svg>).");
  const usedPrefixes = new Set();
  const prefixOf = (n) => (n.includes(":") ? n.split(":")[0] : null);
  const editorPrefix = (p) => p && EDITOR_NS.includes(p);
  const clean = (el, inherited) => {
    // attributes
    el.attrs = el.attrs.filter(([k, v]) => {
      const p = prefixOf(k);
      if (editor && editorPrefix(p) && !/^xmlns:/.test(k)) return false;
      if (editor && /^xmlns:/.test(k) && (EDITOR_URIS.test(v) || editorPrefix(k.slice(6)))) return false;
      if (dataName && (k === "data-name" || /^data-figma/.test(k))) return false;
      if (editor && k === "enable-background") return false;
      if (v.trim() === "" && !/^(alt|title|aria-)/.test(k)) return false;
      if (el === root && (k === "version" || (k === "x" && v === "0") || (k === "y" && v === "0") || k === "baseProfile")) return false;
      if (DEFAULTS[k] !== undefined && v.trim() === DEFAULTS[k] && !inherited.has(k) && k !== "stroke") return false;
      return true;
    });
    if (removeSize && el === root) {
      const get = (n) => el.attrs.find(([k]) => k === n)?.[1];
      const w = get("width"), h = get("height");
      if (!get("viewBox") && w && h && /^[\d.]+(px)?$/.test(w) && /^[\d.]+(px)?$/.test(h)) el.attrs.push(["viewBox", `0 0 ${parseFloat(w)} ${parseFloat(h)}`, '"']);
      if (get("viewBox")) el.attrs = el.attrs.filter(([k]) => k !== "width" && k !== "height");
    }
    el.attrs = el.attrs.map(([k, v, q]) => {
      if (decimals >= 0 && (LIST_ATTRS.has(k) || (NUM_ATTRS.has(k) && /^[\s\d.eE+\-,]+(px)?$/.test(v)))) v = roundNumbers(v, decimals).trim();
      else if (k === "style") v = v.replace(/\s*([;:])\s*/g, "$1").replace(/;$/, "").trim();
      return [k, v, q];
    });
    const inh = new Set(inherited);
    for (const [k] of el.attrs) inh.add(k);
    for (const [k] of el.attrs) { const p = prefixOf(k); if (p && p !== "xmlns") usedPrefixes.add(p); }
    { const p = prefixOf(el.name); if (p) usedPrefixes.add(p); }
    // children
    const keepWs = KEEP_WS.has(el.name.replace(/^.*:/, ""));
    el.children = el.children.filter((c) => {
      if (c.type === "comment") return !comments;
      if (c.type === "pi" || c.type === "doctype") return false;
      if (c.type === "text") { if (!keepWs && !c.value.trim()) return false; return true; }
      if (c.type === "el") {
        const local = c.name.replace(/^.*:/, ""), p = prefixOf(c.name);
        if (metadata && local === "metadata") return false;
        if (title && (local === "title" || local === "desc")) return false;
        if (editor && editorPrefix(p)) return false;
        clean(c, inh);
        if ((local === "g" || local === "defs") && !c.children.length && !c.attrs.some(([k]) => k === "id")) return false;
      }
      return true;
    });
    if (!keepWs) for (const c of el.children) if (c.type === "text") c.value = c.value.replace(/\s+/g, " ");
    // Unwrap attribute-less groups.
    el.children = el.children.flatMap((c) => (c.type === "el" && c.name === "g" && !c.attrs.length ? c.children : [c]));
  };
  clean(root, new Set());
  // Drop xmlns:prefix declarations nothing uses any more (keep xlink if used).
  root.attrs = root.attrs.filter(([k]) => !/^xmlns:/.test(k) || usedPrefixes.has(k.slice(6)));
  const ser = (n) => {
    if (n.type === "text") return n.value;
    if (n.type === "cdata") return `<![CDATA[${n.value}]]>`;
    if (n.type === "comment") return `<!--${n.value}-->`;
    const a = n.attrs.map(([k, v, q]) => ` ${k}=${q}${v}${q}`).join("");
    return n.children.length ? `<${n.name}${a}>${n.children.map(ser).join("")}</${n.name}>` : `<${n.name}${a}/>`;
  };
  return ser(root);
}
