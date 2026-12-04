// FreeArithmetic simulation: How a bill becomes a law (step through the U.S. federal lawmaking process with
// committees, vote counters, the president's choices, veto overrides and judicial review).
// Purely procedural and nonpartisan: invented bill topics, no real parties or people.
// Pure at import time (no DOM) so node tests can import `model`. See engine/contract.js section 8.

/* ---------- shared sim helpers (inlined so each sim stays a single file) ---------- */
const SVGNS = "http://www.w3.org/2000/svg";
function h(tag, attrs, ...kids) {
  const svg = tag.startsWith("svg:");
  const e = svg ? document.createElementNS(SVGNS, tag.slice(4)) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith("on") && typeof v === "function") e.addEventListener(k.slice(2), v);
    else if (k === "text") e.textContent = v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c instanceof Node ? c : String(c));
  return e;
}
function injectCss(id, css) { if (!document.querySelector(`style[data-sim="${id}"]`)) document.head.append(h("style", { "data-sim": id }, css)); }
// Multiple choice helper: correct appears exactly once (wrongs de-duplicated against it).
function mc(r, q, correct, wrongs, hints, steps, data, extra = {}) {
  const seen = new Set([String(correct)]);
  const opts = [String(correct)];
  for (const w of wrongs) { const s = String(w); if (!seen.has(s) && opts.length < 4) { seen.add(s); opts.push(s); } }
  r.shuffle(opts);
  return { q, a: { kind: "choice", index: opts.indexOf(String(correct)) }, choices: opts, hints, steps, data, keypad: "choice", ...extra };
}

/* ---------- data ---------- */
const BILLS = ["National Park Trail Repair Act", "Rural Library Broadband Act", "Coastal Lighthouse Preservation Act", "School Bus Safety Lights Act",
  "Weather Satellite Upgrade Act", "Community Garden Grants Act", "Bridge Inspection Schedule Act", "Wildfire Lookout Tower Act",
  "Public Pool Lifeguard Training Act", "Postal Route Mapping Act", "River Cleanup Volunteers Act", "Museum Night Hours Act"];
const CHAMBERS = {
  house: { name: "House of Representatives", short: "House", seats: 435, quorum: 218 },
  senate: { name: "Senate", short: "Senate", seats: 100, quorum: 51 },
};
// stage order for the progress board
const BOARD = [["introduce", "Introduce"], ["committee1", "Committee"], ["floor1", "Floor vote"], ["committee2", "Other chamber committee"], ["floor2", "Other chamber vote"],
  ["conference", "Reconcile"], ["president", "President"], ["override", "Override?"], ["done", "Result"]];

/* ---------- model (pure) ---------- */
const other = (c) => (c === "house" ? "senate" : "house");
export const model = {
  BILLS, CHAMBERS, BOARD, other,
  // a simple majority of members voting; Senate ties can be broken by the Vice President
  majorityNeeded: (voting) => Math.floor(voting / 2) + 1,
  overrideNeeded: (voting) => Math.ceil((2 * voting) / 3),
  hasQuorum: (chamber, present) => present >= CHAMBERS[chamber].quorum,
  // result of an ordinary vote. yes/notVoting are counts; no = seats - yes - notVoting. vp = "yes"|"no" tie-break (Senate only)
  vote(chamber, yes, notVoting = 0, vp = "none") {
    const C = CHAMBERS[chamber];
    notVoting = Math.max(0, Math.min(C.seats, Math.round(notVoting)));
    yes = Math.max(0, Math.min(C.seats - notVoting, Math.round(yes)));
    const no = C.seats - notVoting - yes, voting = yes + no;
    const quorum = model.hasQuorum(chamber, voting);
    const tie = yes === no;
    const tieBroken = chamber === "senate" && tie && quorum && vp === "yes";
    const passed = quorum && (yes > no || tieBroken);
    return { chamber, yes, no, notVoting, voting, quorum, needed: model.majorityNeeded(voting), tie, tieBroken, passed };
  },
  // override needs two-thirds of members voting in BOTH chambers
  overrideVote(chamber, yes, notVoting = 0) {
    const C = CHAMBERS[chamber];
    notVoting = Math.max(0, Math.min(C.seats, Math.round(notVoting)));
    yes = Math.max(0, Math.min(C.seats - notVoting, Math.round(yes)));
    const no = C.seats - notVoting - yes, voting = yes + no, quorum = model.hasQuorum(chamber, voting);
    return { chamber, yes, no, notVoting, voting, quorum, needed: model.overrideNeeded(voting), passed: quorum && yes >= model.overrideNeeded(voting) };
  },
  initialState: () => ({ bill: 0, origin: null, stage: "introduce", amended: false, outcome: null, last: null, log: [], judicial: null,
    totals: { signed: 0, noSignature: 0, overrides: 0, pocketVetoes: 0, vetoSustained: 0, died: 0, tieBreaks: 0, conferences: 0, courtChecks: 0 } }),
  newBill: (s, bill) => ({ ...model.initialState(), bill: ((bill % BILLS.length) + BILLS.length) % BILLS.length, totals: { ...s.totals } }),
  chamberAt(s) { return s.stage === "committee1" || s.stage === "floor1" ? s.origin : s.stage === "committee2" || s.stage === "floor2" ? other(s.origin) : null; },
  addLog: (s, line) => [...s.log, line],
  end(s, outcome, line) {
    const t = { ...s.totals };
    const key = { signed: "signed", noSignature: "noSignature", override: "overrides", pocket: "pocketVetoes", sustained: "vetoSustained", died: "died" }[outcome];
    t[key]++;
    return { ...s, stage: "done", outcome, totals: t, log: model.addLog(s, line) };
  },
  introduce(s, origin) {
    if (s.stage !== "introduce" || !CHAMBERS[origin]) return s;
    return { ...s, origin, stage: "committee1", log: model.addLog(s, `Introduced in the ${CHAMBERS[origin].name} and sent to a committee.`) };
  },
  // committee action: "report" (send to the floor), "amend" (change it, then report; only in the second chamber this
  // creates a different version), "table" (set aside; the bill dies)
  committee(s, action) {
    if (s.stage !== "committee1" && s.stage !== "committee2") return s;
    const c = CHAMBERS[model.chamberAt(s)].short;
    if (action === "table") return model.end(s, "died", `The ${c} committee set the bill aside. It died in committee.`);
    const next = s.stage === "committee1" ? "floor1" : "floor2";
    const amended = s.amended || (action === "amend" && s.stage === "committee2");
    return { ...s, stage: next, amended, log: model.addLog(s, action === "amend" ? `The ${c} committee held hearings, amended the bill and reported it to the floor.` : `The ${c} committee held hearings and reported the bill to the floor.`) };
  },
  floor(s, yes, notVoting = 0, vp = "none") {
    if (s.stage !== "floor1" && s.stage !== "floor2") return s;
    const ch = model.chamberAt(s), v = model.vote(ch, yes, notVoting, vp), C = CHAMBERS[ch];
    const tally = `${v.yes} yes, ${v.no} no${v.notVoting ? `, ${v.notVoting} not voting` : ""}`;
    const totals = { ...s.totals, tieBreaks: s.totals.tieBreaks + (v.tieBroken ? 1 : 0) };
    const st = { ...s, last: v, totals };
    if (!v.quorum) return { ...st, log: model.addLog(s, `${C.short}: only ${v.voting} members voting, fewer than the ${C.quorum} needed for a quorum. Vote again.`) };
    if (!v.passed) return model.end(st, "died", `${C.short} vote failed (${tally}; ${v.tie ? "a tie fails unless the Vice President breaks it in the Senate" : `${v.needed} needed`}). The bill died.`);
    const line = `${C.short} passed the bill (${tally}${v.tieBroken ? "; the Vice President broke the tie" : ""}).`;
    if (s.stage === "floor1") return { ...st, stage: "committee2", log: model.addLog(st, line + ` It goes to the ${CHAMBERS[other(s.origin)].name}.`) };
    if (s.amended) return { ...st, stage: "conference", log: model.addLog(st, line + " The two chambers passed different versions.") };
    return { ...st, stage: "president", log: model.addLog(st, line + " Both chambers passed the same text; it goes to the President.") };
  },
  // reconcile different versions: "agree" (conference committee or amendments back and forth produce one text that
  // both chambers pass) or "deadlock" (no agreement; the bill dies)
  reconcile(s, action) {
    if (s.stage !== "conference") return s;
    if (action === "deadlock") return model.end(s, "died", "The chambers could not agree on one version. The bill died.");
    return { ...s, stage: "president", amended: false, totals: { ...s.totals, conferences: s.totals.conferences + 1 },
      log: model.addLog(s, "A conference committee wrote one compromise text, and both chambers passed it. It goes to the President.") };
  },
  // president: "sign", "veto", or "wait" (no action for 10 days, Sundays excepted). adjourned: Congress adjourns during those 10 days.
  president(s, action, adjourned = false) {
    if (s.stage !== "president") return s;
    if (action === "sign") return model.end(s, "signed", "The President signed the bill. It is now a law.");
    if (action === "veto") return { ...s, stage: "override", log: model.addLog(s, "The President vetoed the bill and sent it back with objections.") };
    if (adjourned) return model.end(s, "pocket", "The President did not sign it and Congress adjourned within the 10 days: a pocket veto. The bill died.");
    return model.end(s, "noSignature", "The President did not act for 10 days (Sundays excepted) while Congress was in session, so the bill became law without a signature.");
  },
  override(s, houseYes, houseNV, senateYes, senateNV) {
    if (s.stage !== "override") return s;
    const hv = model.overrideVote("house", houseYes, houseNV), sv = model.overrideVote("senate", senateYes, senateNV);
    const st = { ...s, last: { house: hv, senate: sv } };
    const txt = `House ${hv.yes} of ${hv.voting} (needs ${hv.needed}); Senate ${sv.yes} of ${sv.voting} (needs ${sv.needed})`;
    if (hv.passed && sv.passed) return model.end(st, "override", `Veto overridden: ${txt}. The bill is a law without the President's signature.`);
    return model.end(st, "sustained", `Override failed: ${txt}. The veto stands and the bill died.`);
  },
  // judicial review is a separate, later check: a court case can test whether a law fits the Constitution
  court(s, result) {
    if (s.stage !== "done" || !["signed", "noSignature", "override"].includes(s.outcome) || s.judicial) return s;
    const res = result === "struck" ? "struck" : "upheld";
    return { ...s, judicial: res, totals: { ...s.totals, courtChecks: s.totals.courtChecks + 1 },
      log: model.addLog(s, res === "upheld" ? "Years later, a person affected by the law challenged it in court; the Supreme Court ruled it fits the Constitution." : "Years later, a court case challenged the law; the Supreme Court ruled part of it unconstitutional, so that part cannot be enforced.") };
  },
  snapshot(s) {
    const isLaw = ["signed", "noSignature", "override"].includes(s.outcome);
    return { bill: BILLS[s.bill], origin: s.origin, stage: s.stage, amended: s.amended, outcome: s.outcome, isLaw, judicial: s.judicial,
      last: s.last ? JSON.parse(JSON.stringify(s.last)) : null, steps: s.log.length, ...s.totals };
  },
};

/* ---------- view ---------- */
const ID = "bill-to-law";
const CSS = `
.sim-${ID}-wrap{display:grid;gap:12px;color:var(--text)}
.sim-${ID}-wrap :focus-visible{outline:3px solid var(--accent);outline-offset:2px}
.sim-${ID}-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
.sim-${ID}-row .btn{white-space:normal;text-align:center}
.sim-${ID}-svg{width:100%;height:auto;display:block;background:var(--panel);border:1px solid var(--line);border-radius:12px}
.sim-${ID}-svg text{font:600 13px system-ui,sans-serif;fill:var(--text)}
.sim-${ID}-grid{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(min(100%,300px),1fr))}
.sim-${ID}-box{background:var(--panel-2);border:1px solid var(--line);border-radius:12px;padding:10px;display:grid;gap:8px;align-content:start}
.sim-${ID}-box h4{margin:0}
.sim-${ID}-sl{display:grid;gap:2px}
.sim-${ID}-sl input[type=range]{width:100%}
.sim-${ID}-tally{display:grid;grid-template-columns:repeat(auto-fit,minmax(80px,1fr));gap:6px;text-align:center}
.sim-${ID}-tally div{background:var(--panel);border-radius:8px;padding:6px}
.sim-${ID}-tally b{display:block;font-size:1.3em}
.sim-${ID}-log{margin:0;padding-left:1.4em;display:grid;gap:4px;line-height:1.45}
.sim-${ID}-big{font-size:1.15em;font-weight:800}
.sim-${ID}-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);clip-path:inset(50%);white-space:nowrap}
`;

function mount(root, ctx = {}) {
  injectCss(ID, CSS);
  let s = model.newBill(model.initialState(), Math.floor(Math.random() * BILLS.length));
  let adjourned = false;
  const live = h("div", { class: `sim-${ID}-sr`, "aria-live": "polite" });
  const changed = () => { draw(); ctx.onChange && ctx.onChange(); const l = s.log[s.log.length - 1]; if (l) live.textContent = l; };
  const B = (label, fn, aria, cls = "btn sm") => h("button", { class: cls, type: "button", "aria-label": aria || label, onclick: fn }, label);
  const title = h("div", { class: `sim-${ID}-big` });
  const board = h("svg:svg", { class: `sim-${ID}-svg`, viewBox: "0 0 720 120", role: "img", "aria-label": "Progress board" });
  const panel = h("div", { class: `sim-${ID}-box`, "aria-label": "Current step", role: "group" });
  const log = h("ol", { class: `sim-${ID}-log` });
  // vote counter widget (yes slider + not-voting slider; no = rest)
  function counter(chamber, label, defYes, override = false) {
    const C = CHAMBERS[chamber];
    const yes = h("input", { type: "range", min: 0, max: C.seats, step: 1, value: defYes, "aria-label": `${label}: yes votes` });
    const nv = h("input", { type: "range", min: 0, max: C.seats, step: 1, value: 0, "aria-label": `${label}: members not voting` });
    const yesOut = h("span", {}), nvOut = h("span", {}), tally = h("div", { class: `sim-${ID}-tally`, "aria-live": "off" });
    const vp = chamber === "senate" && !override ? h("select", { class: "input sm", "aria-label": "Vice President's tie-breaking vote" }, h("option", { value: "none" }, "VP does not vote"), h("option", { value: "yes" }, "VP votes yes on a tie"), h("option", { value: "no" }, "VP votes no on a tie")) : null;
    const nud = (inp, d) => () => { inp.value = String(Math.max(0, Math.min(C.seats, +inp.value + d))); upd(); };
    function upd() {
      const nvv = +nv.value; if (+yes.value > C.seats - nvv) yes.value = String(C.seats - nvv);
      const v = override ? model.overrideVote(chamber, +yes.value, nvv) : model.vote(chamber, +yes.value, nvv, vp ? vp.value : "none");
      yesOut.textContent = String(v.yes); nvOut.textContent = String(v.notVoting);
      yes.setAttribute("aria-valuetext", `${v.yes} yes, ${v.no} no`);
      tally.replaceChildren(h("div", {}, h("b", {}, v.yes), "yes"), h("div", {}, h("b", {}, v.no), "no"), h("div", {}, h("b", {}, v.needed), override ? "two-thirds needed" : "needed to pass"),
        h("div", {}, h("b", { style: `color:${v.passed ? "#10b981" : "#ef4444"}` }, v.passed ? "✓" : "✗"), !v.quorum ? "no quorum" : v.passed ? (v.tieBroken ? "VP breaks tie" : "would pass") : (v.tie && chamber === "senate" ? "tie fails" : "would fail")));
    }
    yes.addEventListener("input", upd); nv.addEventListener("input", upd); if (vp) vp.addEventListener("change", upd);
    const el = h("div", { class: `sim-${ID}-box` }, h("h4", {}, `${label} (${C.seats} members, quorum ${C.quorum})`),
      h("div", { class: `sim-${ID}-sl` }, h("label", {}, "Yes votes: ", yesOut), yes,
        h("div", { class: `sim-${ID}-row` }, B("−10", nud(yes, -10), `${label} yes minus 10`), B("−1", nud(yes, -1), `${label} yes minus 1`), B("+1", nud(yes, 1), `${label} yes plus 1`), B("+10", nud(yes, 10), `${label} yes plus 10`))),
      h("div", { class: `sim-${ID}-sl` }, h("label", {}, "Not voting: ", nvOut), nv), vp, tally);
    upd();
    return { el, get: () => [+yes.value, +nv.value, vp ? vp.value : "none"] };
  }
  root.append(h("div", { class: `sim-${ID}-wrap` }, title, board,
    h("div", { class: `sim-${ID}-grid` }, panel, h("div", { class: `sim-${ID}-box` }, h("h4", {}, "What happened"), log)),
    h("div", { class: `sim-${ID}-row` }, B("New bill", () => { s = model.newBill(s, s.bill + 1); changed(); }), B("Start over (clear totals)", () => { s = model.newBill(model.initialState(), s.bill + 1); changed(); })),
    h("p", { class: "small muted" }, "A simplified model of the U.S. federal process with invented bills. Real bills can also be introduced in identical versions in both chambers, filibustered in the Senate, or changed by many amendments."),
    live));

  function draw() {
    const d = model.snapshot(s);
    title.textContent = `Bill: ${d.bill}`;
    // board
    const reached = new Set(["introduce"]);
    const order = BOARD.map((b) => b[0]);
    const cur = s.stage === "done" ? "done" : s.stage;
    const ci = order.indexOf(cur);
    order.forEach((k, i) => { if (i <= ci) reached.add(k); });
    const kids = [];
    BOARD.forEach(([k, lab], i) => {
      const x = 10 + i * 78, isCur = k === cur, done = i < ci;
      kids.push(h("svg:rect", { x, y: 30, width: 70, height: 44, rx: 8, fill: isCur ? "var(--accent)" : done ? "color-mix(in srgb,#10b981 35%,var(--panel))" : "var(--panel-2)", stroke: "var(--line)" }));
      const words = lab.split(" ");
      const lines = words.length > 2 ? [words.slice(0, 2).join(" "), words.slice(2).join(" ")] : [lab];
      lines.forEach((t, j) => kids.push(h("svg:text", { x: x + 35, y: 50 + j * 15 - (lines.length - 1) * 6, "text-anchor": "middle", style: `font-size:${t.length > 10 ? 10 : 12}px${isCur ? ";fill:var(--accent-text,#fff)" : ""}` }, t)));
      if (i < BOARD.length - 1) kids.push(h("svg:text", { x: x + 74, y: 57, "text-anchor": "middle" }, "›"));
    });
    const res = d.outcome ? (d.isLaw ? "LAW" : "DIED") : "";
    if (res) kids.push(h("svg:text", { x: 360, y: 104, "text-anchor": "middle", style: `font-size:16px;font-weight:800;fill:${d.isLaw ? "#10b981" : "#ef4444"}` }, res === "LAW" ? "Result: it became a law" : "Result: the bill did not become law"));
    kids.push(h("svg:text", { x: 10, y: 20, style: "font-size:12px;fill:var(--muted)" }, `Laws made ${d.signed + d.noSignature + d.overrides} · bills that died ${d.died + d.pocketVetoes + d.vetoSustained}`));
    board.replaceChildren(...kids);
    const stageName = (BOARD.find((b) => b[0] === cur) || ["", "Result"])[1];
    board.setAttribute("aria-label", `Progress: ${d.bill} is at the step "${stageName}"${d.origin ? `, started in the ${CHAMBERS[d.origin].name}` : ""}.${d.outcome ? (d.isLaw ? " It became a law." : " It did not become law.") : ""}`);
    log.replaceChildren(...(s.log.length ? s.log.map((l) => h("li", {}, l)) : [h("li", { class: "small muted" }, "Nothing yet: choose where to introduce the bill.")]));
    // step panel
    const P = [];
    const ch = model.chamberAt(s);
    if (s.stage === "introduce") {
      P.push(h("h4", {}, "1. Introduce the bill"), h("div", {}, "A member of Congress introduces a bill. Most bills can start in either chamber (bills to raise revenue must start in the House)."),
        h("div", { class: `sim-${ID}-row` }, B("Introduce in the House", () => { s = model.introduce(s, "house"); changed(); }, null, "btn sm primary"), B("Introduce in the Senate", () => { s = model.introduce(s, "senate"); changed(); }, null, "btn sm primary")));
    } else if (s.stage === "committee1" || s.stage === "committee2") {
      P.push(h("h4", {}, `${s.stage === "committee1" ? "2" : "4"}. ${CHAMBERS[ch].short} committee`), h("div", {}, "A small group of members studies the bill, holds hearings and can change it. Most bills never leave committee."),
        h("div", { class: `sim-${ID}-row` }, B("Report it to the floor", () => { s = model.committee(s, "report"); changed(); }, null, "btn sm primary"),
          s.stage === "committee2" ? B("Amend it, then report", () => { s = model.committee(s, "amend"); changed(); }) : null,
          B("Set it aside (table)", () => { s = model.committee(s, "table"); changed(); })));
    } else if (s.stage === "floor1" || s.stage === "floor2") {
      const C = CHAMBERS[ch], cn = counter(ch, C.short, ch === "house" ? 240 : 55);
      P.push(h("h4", {}, `${s.stage === "floor1" ? "3" : "5"}. ${C.name} floor vote`), h("div", {}, `A bill passes with a simple majority of members voting${ch === "senate" ? "; if the Senate ties, the Vice President may break the tie" : ""}. With all ${C.seats} voting, that is ${model.majorityNeeded(C.seats)}.`),
        cn.el, B("Hold the vote", () => { const [y, n, vp] = cn.get(); s = model.floor(s, y, n, vp); changed(); }, null, "btn sm primary"));
    } else if (s.stage === "conference") {
      P.push(h("h4", {}, "6. Reconcile the two versions"), h("div", {}, "Both chambers must pass exactly the same text. Members from each chamber can meet in a conference committee to write one compromise version."),
        h("div", { class: `sim-${ID}-row` }, B("Agree on one version", () => { s = model.reconcile(s, "agree"); changed(); }, null, "btn sm primary"), B("No agreement", () => { s = model.reconcile(s, "deadlock"); changed(); })));
    } else if (s.stage === "president") {
      const adj = h("input", { type: "checkbox", id: `sim-${ID}-adj` }); adj.checked = adjourned; adj.addEventListener("change", () => { adjourned = adj.checked; });
      P.push(h("h4", {}, "7. The President decides"), h("div", {}, "The President has 10 days (not counting Sundays) to sign or veto. Doing nothing has two different results depending on whether Congress is still in session."),
        h("label", { for: `sim-${ID}-adj` }, adj, " Congress adjourns during the 10 days"),
        h("div", { class: `sim-${ID}-row` }, B("Sign", () => { s = model.president(s, "sign"); changed(); }, "Sign the bill", "btn sm primary"), B("Veto", () => { s = model.president(s, "veto"); changed(); }, "Veto the bill"),
          B("Do nothing for 10 days", () => { s = model.president(s, "wait", adjourned); changed(); })));
    } else if (s.stage === "override") {
      const hc = counter("house", "House override", 280, true), sc = counter("senate", "Senate override", 62, true);
      P.push(h("h4", {}, "8. Override the veto?"), h("div", {}, `Congress can override a veto with two-thirds of members voting in BOTH chambers: ${model.overrideNeeded(435)} in the House and ${model.overrideNeeded(100)} in the Senate when every member votes.`),
        hc.el, sc.el, B("Hold the override votes", () => { const [hy, hn] = hc.get(), [sy, sn] = sc.get(); s = model.override(s, hy, hn, sy, sn); changed(); }, null, "btn sm primary"));
    } else {
      P.push(h("h4", {}, d.isLaw ? "It is a law!" : "The bill did not become law"), h("div", {}, s.log[s.log.length - 1] || ""));
      if (d.isLaw && !d.judicial) P.push(h("div", {}, "Judicial review: courts can later decide whether a law fits the Constitution, but only when a real case is brought to them. Try both possible results:"),
        h("div", { class: `sim-${ID}-row` }, B("Court case: law upheld", () => { s = model.court(s, "upheld"); changed(); }), B("Court case: part struck down", () => { s = model.court(s, "struck"); changed(); })));
      P.push(B("Try a new bill", () => { s = model.newBill(s, s.bill + 1); changed(); }, null, "btn sm primary"));
    }
    panel.replaceChildren(...P);
  }
  draw();
  return { destroy() { root.replaceChildren(); }, state: () => model.snapshot(s) };
}

/* ---------- quiz ---------- */
function quiz(r) {
  const out = [];
  {
    const ch = r.pick(["house", "senate"]), C = CHAMBERS[ch], nv = r.int(0, ch === "house" ? 30 : 8), voting = C.seats - nv, need = model.majorityNeeded(voting);
    out.push({ q: `In the ${C.name} (${C.seats} members), ${nv === 0 ? "every member votes" : `${nv} members do not vote`} on a bill. What is the smallest number of yes votes that passes it?`, a: { kind: "num", value: need }, unit: "votes",
      hints: [`${voting} members vote.`, "A simple majority is more than half of those voting."],
      steps: [`Half of ${voting} is ${voting / 2}.`, `The smallest whole number more than that is ${need}.`], data: { chamber: ch, notVoting: nv, voting } });
  }
  {
    const ch = r.pick(["house", "senate"]), C = CHAMBERS[ch], nv = r.chance(0.5) ? 0 : r.int(1, ch === "house" ? 25 : 6), voting = C.seats - nv, need = model.overrideNeeded(voting);
    out.push({ q: `The President vetoes a bill. If ${voting} members of the ${C.name} vote on overriding it, how many must vote yes for the ${C.short} to override?`, a: { kind: "num", value: need }, unit: "votes",
      hints: ["An override needs two-thirds of the members voting.", `Find $\\frac{2}{3}$ of ${voting} and round up if it is not a whole number.`],
      steps: [`$\\frac{2}{3} \\times ${voting} = ${+((2 * voting) / 3).toFixed(2)}$`, `Rounded up: ${need} yes votes (and the other chamber must also reach two-thirds).`], data: { chamber: ch, voting } });
  }
  {
    const adj = r.chance(0.5);
    out.push(mc(r, `Congress sends a bill to the President, who neither signs nor vetoes it for 10 days (Sundays excepted). ${adj ? "Congress **adjourns** during those 10 days." : "Congress **stays in session** the whole time."} What happens?`,
      adj ? "Pocket veto: the bill dies" : "It becomes law without a signature",
      adj ? ["It becomes law without a signature", "Congress must hold an override vote", "The Supreme Court decides"] : ["Pocket veto: the bill dies", "Congress must hold an override vote", "The bill goes back to committee"],
      ["The result of doing nothing depends on whether Congress is still in session.", "If Congress has adjourned, it cannot receive a veto message, so the bill cannot be returned."],
      [adj ? "With Congress adjourned, the unsigned bill does not become law: this is a pocket veto." : "With Congress in session, an unsigned bill becomes law after 10 days (Sundays excepted)."], { adjourned: adj }));
  }
  {
    const steps = ["Introduced in one chamber", "Studied by a committee", "Passed by a floor vote", "Passed by the other chamber", "Signed by the President"];
    const idx = r.shuffle([0, 1, 2, 3, 4]);
    out.push({ q: "Put these steps for a bill that becomes law in order.", choices: idx.map((i) => steps[i]), a: { kind: "order", order: [0, 1, 2, 3, 4].map((i) => idx.indexOf(i)) }, keypad: "choice",
      hints: ["A bill starts in one chamber and must pass both.", "The President acts last."], steps: steps.map((t, i) => `${i + 1}. ${t}`), data: { idx } });
  }
  {
    const right = "The Vice President may break the tie";
    out.push(mc(r, "A bill gets 50 yes and 50 no votes in the Senate. What can happen?", right,
      ["The Speaker of the House breaks the tie", "The bill passes automatically", "The Supreme Court casts the deciding vote", "The President votes in the Senate"],
      ["The Constitution names the presiding officer of the Senate.", "That officer votes only to break ties."], ["The Vice President is President of the Senate and may cast a tie-breaking vote; without it, a tie fails."], { yes: 50, no: 50 }));
  }
  return out;
}

export default {
  id: ID, title: "How a bill becomes a law", area: "social", category: "civics",
  grades: ["5", "6", "7", "8", "9", "10", "11", "12"], icon: "🏛",
  desc: "Guide an invented bill through committees, House and Senate votes, a conference, the President's choices, veto overrides and judicial review, with live vote counters.",
  topics: ["how a bill becomes a law", "lawmaking", "congress", "house of representatives", "senate", "legislative branch", "veto", "pocket veto", "veto override", "checks and balances", "separation of powers", "judicial review", "majority vote", "us government"],
  lesson: `# From idea to law
In the United States, federal laws are made by **Congress**, which has two chambers: the **House of Representatives** (435 voting members) and the **Senate** (100 members). A bill must pass **both** chambers in exactly the same words before it goes to the **President**.

# The steps
1. A member **introduces** the bill in the House or the Senate.
2. A **committee** studies it, holds hearings and may change it. Many bills stop here.
3. The full chamber debates and holds a **floor vote**. A simple majority of members voting passes it: with all seats filled and everyone voting, 218 of 435 in the House and 51 of 100 in the Senate. A 50 to 50 Senate tie can be broken by the **Vice President**.
4. The **other chamber** repeats the process. If it changes the bill, the two versions must be **reconciled**, often by a conference committee, and both chambers vote again.
5. The **President** can **sign** it (law), **veto** it (send it back), or do nothing. After 10 days (Sundays excepted) an unsigned bill becomes law if Congress is in session; if Congress has adjourned, it dies in a **pocket veto**.
6. Congress can **override** a veto with two-thirds of members voting in both chambers: 290 in the House and 67 in the Senate when all vote.

# Checks and balances
Each branch checks the others. The President checks Congress with the veto, Congress checks the President with the override, and the courts can later use **judicial review** to decide whether a law fits the Constitution when a case is brought to them.`,
  mount,
  challenges: [
    { text: "Get a bill all the way to the **President's signature**.", check: (s) => s.signed >= 1, hint: "Report it from committee, win both floor votes and press Sign." },
    { text: "Pass a bill in the Senate on a **50 to 50 tie** broken by the Vice President.", check: (s) => s.tieBreaks >= 1, hint: "Set the Senate yes votes to 50 with nobody absent, and choose \"VP votes yes on a tie\"." },
    { text: "**Override** a presidential veto.", check: (s) => s.overrides >= 1, hint: "After a veto, you need two-thirds of members voting in both chambers: 290 House and 67 Senate if all vote." },
    { text: "See a **pocket veto** happen.", check: (s) => s.pocketVetoes >= 1, hint: "Tick \"Congress adjourns\" and let the President do nothing for 10 days." },
    { text: "Use a **conference** to reconcile two different versions.", check: (s) => s.conferences >= 1, hint: "In the second chamber's committee, choose \"Amend it, then report\"." },
    { text: "Make a law **without** the President's signature by waiting 10 days while Congress is in session.", check: (s) => s.noSignature >= 1, hint: "Leave \"Congress adjourns\" unticked and choose Do nothing." },
  ],
  quiz,
};
