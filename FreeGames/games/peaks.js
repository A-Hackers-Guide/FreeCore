// Pip's Peaks — a tight little platformer. Pip (a round mountain sprite with a snowy
// tuft) climbs 12 hand-made peaks across three worlds; best times leave a ghost to race.
// Editor mode: build, test, save (10 slots in localStorage) and share levels as codes.
import { LEVELS, WORLDS, TS, THEMES, parseLevel, createWorld, stepWorld, validateRows, encodeLevel, decodeLevel, blankRows, resizeRows, goalReachable, fmtTime } from "../logic/peaks.js";
import { rr, circle, text, shade, alpha, particles, shaker, clamp, lerp, TAU } from "../lib/draw.js";
import { getSave } from "../lib/data.js";

const PROG_KEY = "freegames.peaks.progress", LEVELS_KEY = "freegames.peaks.levels", SLOTS = 10;
const lsGet = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const hash2 = (x, y) => { let h = (x * 374761393 + y * 668265263) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

const TH = {
  meadow: { sky: ["#6ec2ff", "#dff4ff"], far: "#9ad8a4", near: "#6cbf73", ground: "#94603e", dark: "#6e442a", top: "#58c957", topHi: "#94ee7c", ledge: "#c08a55", ledgeDk: "#855a32", thorn: "#2f6b34", thornHi: "#7bc96f", text: "#173a4a" },
  caves: { sky: ["#120d26", "#2c1e52"], far: "#251c4a", near: "#33275f", ground: "#4a3a7a", dark: "#30265a", top: "#7f6dcc", topHi: "#b8a8ff", ledge: "#6a58ab", ledgeDk: "#43367a", thorn: "#5ce8f0", thornHi: "#d8fdff", text: "#e8e2ff" },
  summit: { sky: ["#8db8e6", "#f1f7ff"], far: "#c8d7ec", near: "#a5bcdb", ground: "#6c7c94", dark: "#525f75", top: "#f6faff", topHi: "#ffffff", ledge: "#8ea4c2", ledgeDk: "#62758f", thorn: "#bfe6ff", thornHi: "#ffffff", text: "#1f3550" },
};
const PALETTE = [["#", "Ground"], ["I", "Ice"], ["=", "Ledge"], ["C", "Crumble"], ["^", "Thorns"], ["S", "Spring"], ["o", "Berry"], ["b", "Beetle"], ["M", "Slider"], ["V", "Lift"], [":", "Stop"], ["P", "Pip"], ["F", "Flag"], [".", "Erase"]];

export default {
  size: (aspect) => (aspect < 0.9 ? [400, Math.round(clamp(400 / aspect, 560, 760))] : [960, 540]),
  realtime: true,
  touch: "dpad+ab",
  get labels() {
    let m = null;
    try { m = /[?&]mode=(\w+)/.exec(location.hash)?.[1]; if (/[?&]resume=1/.test(location.hash)) m = getSave("peaks")?.mode || m; } catch {}
    return m === "editor" ? { a: "Paint", b: "Menu" } : { a: "Jump", b: "Menu" };
  },
  create(ctx, saved) {
    const W = ctx.W, H = ctx.H, portrait = H > W, U = ctx.bigUI ? 1.18 : 1;
    const editorMode = ctx.mode === "editor";
    const fx = particles(ctx.lowFx ? 120 : 500), shake = shaker();
    const prog = lsGet(PROG_KEY, { unlocked: 0, best: {} });
    if (!prog.best) prog.best = {};
    if (saved?.prog) { prog.unlocked = Math.max(prog.unlocked || 0, saved.prog.unlocked || 0); for (const [k, v] of Object.entries(saved.prog.best || {})) if (!prog.best[k] || v.t < prog.best[k].t) prog.best[k] = v; }
    const totals = LEVELS.map((d) => parseLevel(d).berries.length);
    let screen = editorMode ? "slots" : "select";
    let sel = clamp(saved?.sel ?? Math.min(prog.unlocked || 0, LEVELS.length - 1), 0, LEVELS.length - 1);
    let run = null, menu = null, banner = null, hint = null, time = 0, jumpQ = false;
    // editor state
    let slots = loadSlots(), slot = saved?.slot ?? 0, ed = null, slotSel = slot, paintDown = false, lastCell = null;

    // Slots come back from a restored backup too: only well-formed levels within the editor's size limits.
    function slotOk(v) { return v && typeof v === "object" && Array.isArray(v.rows) && v.rows.length >= 8 && v.rows.length <= 60 && v.rows.every((r) => typeof r === "string" && r.length >= 8 && r.length <= 200) && !validateRows(v.rows).length; }
    function loadSlots() { const s = lsGet(LEVELS_KEY, []); const out = Array.from({ length: SLOTS }, (_, i) => (Array.isArray(s) && slotOk(s[i]) ? { name: `Custom ${i + 1}`, theme: THEMES.includes(s[i].theme) ? s[i].theme : THEMES[0], rows: s[i].rows.slice(), saved: Number(s[i].saved) || 0 } : null)); return out; }
    function saveSlots() { lsSet(LEVELS_KEY, slots); }
    function saveProg() { lsSet(PROG_KEY, prog); }

    /* ------------------------------------------------------------ run */
    function startRun(def, idx) {
      const lv = parseLevel(def);
      run = { def, idx, lv, w: createWorld(lv), ghost: null, rec: [], recT: 0, deaths: 0, deadT: 0, winT: 0, camX: 0, camY: 0, finished: false, ghostTag: 0 };
      snapCam();
      banner = { s: idx >= 0 ? `${def.id}  ${def.name}` : "Test play", t: 1.8 };
      if (idx === 0 && !prog.best[def.id]) hint = { t: 7 };
      if (idx >= 0) {
        const tag = run.ghostTag = Math.random();
        const r = run;
        ctx.ghost.load(def.id).then((gd) => { if (run === r && r.ghostTag === tag && gd && Array.isArray(gd.f)) r.ghost = gd; }).catch(() => {});
      }
      screen = idx >= 0 ? "level" : "test";
      ctx.sfx("select");
      hud(); ctx.save();
    }
    function resetRun() {
      run.w = createWorld(run.lv); run.rec = []; run.recT = 0; run.deadT = 0; run.finished = false; run.winT = 0;
      snapCam(); hud();
    }
    function snapCam() { const c = camTarget(); run.camX = c[0]; run.camY = c[1]; }
    function camTarget() {
      const p = run.w.p, lw = run.lv.w * TS, lh = run.lv.h * TS;
      let x = p.x + p.w / 2 - W / 2 + p.face * 36, y = p.y - H * 0.52;
      x = lw <= W ? (lw - W) / 2 : clamp(x, 0, lw - W);
      y = lh <= H ? lh - H : clamp(y, 0, lh - H);
      return [x, y];
    }
    function updateRun(dt) {
      const w = run.w;
      const inp = { left: ctx.held("left"), right: ctx.held("right"), jump: ctx.held("a") || ctx.held("up"), jumpPressed: jumpQ, down: ctx.held("down") };
      jumpQ = false;
      if (menu) { inp.left = inp.right = inp.jump = inp.down = false; inp.jumpPressed = false; }
      if (!menu || run.finished) stepWorld(w, menu ? { left: false, right: false, jump: false, jumpPressed: false, down: false } : inp, dt);
      for (const e of w.events) onEvent(e);
      w.events.length = 0;
      if (!w.dead && !w.done) {
        run.recT -= dt;
        if (run.recT <= 0) { run.recT += 0.1; run.rec.push(Math.round(w.p.x), Math.round(w.p.y)); }
      }
      if (w.dead) { run.deadT += dt; if (run.deadT > 0.75) { run.deaths++; resetRun(); } }
      if (w.done && !run.finished) { run.finished = true; finishRun(); }
      const [tx, ty] = camTarget();
      run.camX = lerp(run.camX, tx, Math.min(1, dt * 7));
      run.camY = lerp(run.camY, ty, Math.min(1, dt * 5));
    }
    function onEvent(e) {
      const p = run.w.p, cx = p.x + p.w / 2, by = p.y + p.h;
      const th = TH[run.lv.theme];
      if (e === "jump") { ctx.sfx("jump", { pitch: 1.1 }); if (!ctx.lowFx) fx.burst(cx, by, { n: 5, color: th.topHi, speed: 70, life: 0.3, size: 3, angle: -Math.PI / 2, spread: 2 }); }
      else if (e === "land") { if (!ctx.lowFx) fx.burst(cx, by, { n: 4, color: th.topHi, speed: 50, life: 0.25, size: 3, angle: -Math.PI / 2, spread: 3 }); }
      else if (e === "spring") { ctx.sfx("bounce", { pitch: 0.7 }); ctx.sfx("hop", { pitch: 1.3 }); shake.add(3); ctx.haptic("tap"); }
      else if (e === "berry") { ctx.sfx("coin"); fx.burst(cx, p.y + 6, { n: ctx.lowFx ? 6 : 16, color: ["#ff4d6d", "#ffd6e0", "#ffe066"], speed: 140, life: 0.5, size: 4 }); hud(); }
      else if (e === "stomp") { ctx.sfx("thud", { pitch: 1.4 }); ctx.sfx("hop"); ctx.haptic("tap"); shake.add(4); fx.burst(cx, by, { n: ctx.lowFx ? 6 : 14, color: ["#2e7f8e", "#9be8ef", "#fff"], speed: 150, life: 0.5, size: 4 }); }
      else if (e === "shake") ctx.sfx("tick", { pitch: 0.6 });
      else if (e === "crumble") ctx.sfx("break", { pitch: 0.8 });
      else if (e === "die") { ctx.sfx("hit"); ctx.haptic("error"); shake.add(8); fx.burst(cx, p.y + 12, { n: ctx.lowFx ? 10 : 28, color: ["#ff9f43", "#fff", "#ffd29a"], speed: 220, life: 0.7, size: 5, gravity: 400 }); }
      else if (e === "win") { ctx.sfx("power"); ctx.haptic("success"); fx.burst(run.lv.goal.x * TS + 16, run.lv.goal.y * TS - 16, { n: ctx.lowFx ? 12 : 50, color: ["#ffd166", "#ff9f43", "#fff", "#7bdff2"], speed: 260, life: 1, size: 5, gravity: 200 }); }
    }
    function finishRun() {
      const w = run.w, t = w.t, def = run.def;
      if (run.idx < 0) { // editor test play
        ctx.toast(`Cleared in ${fmtTime(t)}${run.deaths ? ` · ${run.deaths} tumble${run.deaths > 1 ? "s" : ""}` : ""}`);
        ed.tested = true;
        ctx.later(() => { if (screen === "test") { screen = "edit"; run = null; hud(); } }, 1300);
        return;
      }
      const old = prog.best[def.id];
      const newBest = !old || t < old.t;
      prog.best[def.id] = { t: newBest ? t : old.t, b: Math.max(old?.b || 0, w.got) };
      prog.unlocked = Math.max(prog.unlocked || 0, Math.min(LEVELS.length - 1, run.idx + 1));
      saveProg(); hud();
      if (newBest) { run.rec.push(Math.round(w.p.x), Math.round(w.p.y)); ctx.ghost.save(def.id, { t: Math.round(t * 100) / 100, f: run.rec }); }
      // badges
      if (run.idx === 0 && t < 11) ctx.badge("swift");
      if ([0, 1, 2, 3].every((i) => (prog.best[LEVELS[i].id]?.b || 0) >= totals[i])) ctx.badge("berries1");
      const all = LEVELS.every((d) => prog.best[d.id]);
      if (all) ctx.badge("allpeaks");
      ctx.save();
      const lines = [`Time  ${fmtTime(t)}${newBest ? (old ? "  ·  new best!" : "") : `  ·  best ${fmtTime(old.t)}`}`, `Berries  ${w.got} / ${totals[run.idx]}${run.deaths ? `  ·  tumbles ${run.deaths}` : ""}`];
      if (run.idx === LEVELS.length - 1) {
        const tot = LEVELS.reduce((a, d) => a + (prog.best[d.id]?.t || 0), 0), ber = LEVELS.reduce((a, d) => a + (prog.best[d.id]?.b || 0), 0);
        ctx.later(() => ctx.end({ won: true, title: "Summit reached!", detail: `${all ? "All 12 peaks climbed" : "Pip's Peak climbed"} · best total ${fmtTime(tot)} · berries ${ber}/${totals.reduce((a, b) => a + b, 0)}` }), 1600);
        return;
      }
      ctx.later(() => {
        if (!run || !run.finished) return;
        openMenu(`Peak ${def.id} cleared!`, [
          { label: "Next peak  ▶", fn: () => { menu = null; sel = run.idx + 1; startRun(LEVELS[sel], sel); } },
          { label: "Retry for a better time", fn: () => { menu = null; startRun(def, run.idx); } },
          { label: "Level select", fn: () => toSelect() },
        ], lines, () => {});
      }, 900);
    }
    function toSelect() { menu = null; run = null; screen = "select"; hud(); ctx.save(); }

    /* ------------------------------------------------------------ menus */
    function openMenu(title, items, sub = [], cancel) { menu = { title, items, sub, idx: 0, cancel, rects: [], top: 0 }; ctx.sfx("select"); }
    function menuButton(b) {
      const n = menu.items.length;
      if (b === "up") { menu.idx = (menu.idx + n - 1) % n; ctx.sfx("move"); }
      else if (b === "down") { menu.idx = (menu.idx + 1) % n; ctx.sfx("move"); }
      else if (b === "a") { const it = menu.items[menu.idx]; ctx.sfx("click"); it.fn(); }
      else if (b === "b") { if (menu.cancel) menu.cancel(); else menu = null; }
    }
    function playMenu() {
      if (screen === "test") openMenu("Test play", [{ label: "Resume", fn: () => { menu = null; } }, { label: "Restart", fn: () => { menu = null; resetRun(); } }, { label: "Back to editor", fn: () => { menu = null; run = null; screen = "edit"; hud(); } }]);
      else openMenu(`${run.def.id}  ${run.def.name}`, [{ label: "Resume", fn: () => { menu = null; } }, { label: "Retry level", fn: () => { menu = null; startRun(run.def, run.idx); } }, { label: "Level select", fn: () => toSelect() }]);
    }

    /* ------------------------------------------------------------ editor */
    function openEditor(i) {
      slot = i; slotSel = i;
      const s = slots[i];
      ed = { rows: s ? s.rows.slice() : blankRows(48, 15), theme: s?.theme || "meadow", tool: 0, cx: 4, cy: 10, camX: 0, camY: 0, dirty: false, tested: false };
      if (saved?.ed && saved.slot === i && !saved.used) { saved.used = true; Object.assign(ed, saved.ed); }
      ed.cx = clamp(ed.cx, 0, ed.rows[0].length - 1); ed.cy = clamp(ed.cy, 0, ed.rows.length - 1);
      screen = "edit"; hud(); ctx.save();
    }
    const ES = 24;
    function edLayout() {
      const palRows = portrait ? 2 : 1, cell = portrait ? Math.floor((W - 16) / 8) : Math.min(58, Math.floor((W - 16) / 16));
      const palH = palRows * cell + 14, top = 34;
      return { top, gridH: H - palH - top, palY: H - palH + 7, cell, palRows, perRow: portrait ? 8 : 16 };
    }
    function edPaletteItems() { return [...PALETTE.map(([c, l], i) => ({ kind: "tile", c, l, i })), { kind: "test", l: "Test" }, { kind: "menu", l: "Menu" }]; }
    function edCam() {
      const L = edLayout(), cols = Math.floor(W / ES), rowsV = Math.floor(L.gridH / ES), w = ed.rows[0].length, h = ed.rows.length;
      if (ed.cx < ed.camX + 2) ed.camX = ed.cx - 2; if (ed.cx > ed.camX + cols - 3) ed.camX = ed.cx - cols + 3;
      if (ed.cy < ed.camY + 1) ed.camY = ed.cy - 1; if (ed.cy > ed.camY + rowsV - 2) ed.camY = ed.cy - rowsV + 2;
      ed.camX = clamp(ed.camX, 0, Math.max(0, w - cols)); ed.camY = h <= rowsV ? h - rowsV : clamp(ed.camY, 0, Math.max(0, h - rowsV));
    }
    function setCell(x, y, c) {
      const rows = ed.rows;
      if (y < 0 || y >= rows.length || x < 0 || x >= rows[0].length) return;
      if (rows[y][x] === c) return;
      if (c === "P" || c === "F") for (let yy = 0; yy < rows.length; yy++) if (rows[yy].includes(c)) rows[yy] = rows[yy].replaceAll(c, ".");
      rows[y] = rows[y].slice(0, x) + c + rows[y].slice(x + 1);
      ed.dirty = true; ed.tested = false;
      ctx.sfx(c === "." ? "click" : "place", { pitch: 0.9 + hash2(x, y) * 0.3 });
      ctx.save();
    }
    function paint() { setCell(ed.cx, ed.cy, PALETTE[ed.tool][0]); }
    function edDef() { return { id: "custom", name: `Custom ${slot + 1}`, theme: ed.theme, rows: ed.rows }; }
    function edCheck() {
      const errs = validateRows(ed.rows);
      if (errs.length) { ctx.toast(errs.some((e) => /start/.test(e)) ? "Place Pip's start (P) first" : errs.some((e) => /flag/.test(e)) ? "Place a flag (F) first" : errs[0]); ctx.sfx("error"); return false; }
      return true;
    }
    function edTest() { if (!edCheck()) return; menu = null; startRun(edDef(), -1); }
    function edSave() {
      if (!edCheck()) return;
      slots[slot] = { name: `Custom ${slot + 1}`, theme: ed.theme, rows: ed.rows.slice(), saved: Date.now() };
      saveSlots(); ed.dirty = false; menu = null;
      const ok = goalReachable(parseLevel(edDef()));
      ctx.toast(ok ? `Saved to slot ${slot + 1}` : `Saved to slot ${slot + 1} · the flag may be out of reach`);
      ctx.sfx("coin"); ctx.badge("maker");
    }
    async function edExport() {
      menu = null;
      const code = encodeLevel({ rows: ed.rows, theme: ed.theme });
      let ok = false;
      try { if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(code); ok = true; } } catch {}
      if (ok) ctx.toast(`Level code copied (${code.length} characters)`);
      else { try { window.prompt("Copy this level code:", code); } catch {} }
    }
    function edImport() {
      menu = null;
      let code = null;
      try { code = window.prompt("Paste a Pip's Peaks level code:"); } catch {}
      if (!code) return;
      importCode(code);
    }
    function importCode(code) {
      try {
        const d = decodeLevel(code);
        ed.rows = d.rows; ed.theme = d.theme; ed.cx = 2; ed.cy = d.rows.length - 3; ed.camX = 0; ed.dirty = true;
        ctx.toast("Level imported · save it to keep it"); ctx.sfx("power"); ctx.save();
        return true;
      } catch (e) { ctx.toast(e.message || "That code didn't work"); ctx.sfx("error"); return false; }
    }
    function edResize(dw, dh) {
      const w = clamp(ed.rows[0].length + dw, 24, 120), h = clamp(ed.rows.length + dh, 12, 40);
      ed.rows = resizeRows(ed.rows, w, h); ed.cx = clamp(ed.cx, 0, w - 1); ed.cy = clamp(ed.cy + (dh > 0 ? dh : 0), 0, h - 1); ed.dirty = true;
      ctx.sfx("flip"); hud(); ctx.save();
    }
    function sizeMenu() {
      openMenu(`Size ${ed.rows[0].length} × ${ed.rows.length}`, [
        { label: "Wider (+8)", fn: () => { edResize(8, 0); menu.title = `Size ${ed.rows[0].length} × ${ed.rows.length}`; } },
        { label: "Narrower (−8)", fn: () => { edResize(-8, 0); menu.title = `Size ${ed.rows[0].length} × ${ed.rows.length}`; } },
        { label: "Taller (+4)", fn: () => { edResize(0, 4); menu.title = `Size ${ed.rows[0].length} × ${ed.rows.length}`; } },
        { label: "Shorter (−4)", fn: () => { edResize(0, -4); menu.title = `Size ${ed.rows[0].length} × ${ed.rows.length}`; } },
        { label: "Done", fn: () => editorMenu() },
      ], [], () => editorMenu());
    }
    function editorMenu() {
      const themeName = (t) => WORLDS[THEMES.indexOf(t)]?.name || t;
      openMenu(`Slot ${slot + 1}${ed.dirty ? " · unsaved" : ""}`, [
        { label: "Resume editing", fn: () => { menu = null; } },
        { label: "Test play", fn: edTest },
        { label: "Save to slot " + (slot + 1), fn: edSave },
        { label: "Export code (copy)", fn: edExport },
        { label: "Import code (paste)", fn: edImport },
        { label: "Look: " + themeName(ed.theme), fn: () => { ed.theme = THEMES[(THEMES.indexOf(ed.theme) + 1) % THEMES.length]; menu.items[5].label = "Look: " + themeName(ed.theme); ed.dirty = true; ctx.save(); } },
        { label: `Size: ${ed.rows[0].length} × ${ed.rows.length}…`, fn: sizeMenu },
        { label: "Clear level", fn: () => { ed.rows = blankRows(ed.rows[0].length, ed.rows.length); ed.dirty = true; menu = null; ctx.sfx("whoosh"); ctx.save(); } },
        { label: "Delete this slot", fn: () => { slots[slot] = null; saveSlots(); menu = null; toSlots(); ctx.toast(`Slot ${slot + 1} cleared`); } },
        { label: "Back to slots", fn: () => { if (ed.dirty) openMenu("Leave without saving?", [{ label: "Save and leave", fn: () => { edSave(); if (!ed.dirty) toSlots(); } }, { label: "Leave without saving", fn: () => toSlots() }, { label: "Keep editing", fn: () => { menu = null; } }]); else toSlots(); } },
      ]);
    }
    function toSlots() { menu = null; ed = null; screen = "slots"; slots = loadSlots(); hud(); ctx.save(); }
    function slotMenu(i) {
      const s = slots[i];
      if (!s) { openEditor(i); return; }
      openMenu(`Slot ${i + 1}`, [
        { label: "Edit", fn: () => { menu = null; openEditor(i); } },
        { label: "Play", fn: () => { menu = null; slot = i; ed = { rows: s.rows.slice(), theme: s.theme, tool: 0, cx: 2, cy: 2, camX: 0, camY: 0, dirty: false }; if (edCheck()) startRun(edDef(), -1); } },
        { label: "Copy level code", fn: () => { ed = { rows: s.rows.slice(), theme: s.theme }; edExport(); ed = null; } },
        { label: "Delete", fn: () => { slots[i] = null; saveSlots(); menu = null; ctx.toast(`Slot ${i + 1} cleared`); } },
        { label: "Cancel", fn: () => { menu = null; } },
      ]);
    }

    /* ------------------------------------------------------------ hud */
    function hud() {
      if (screen === "level" && run) ctx.hud({ Peak: run.def.id, Berries: `${run.w.got}/${run.lv.berries.length}`, Best: prog.best[run.def.id] ? fmtTime(prog.best[run.def.id].t) : "--" });
      else if (screen === "select") ctx.hud({ Peaks: `${LEVELS.filter((d) => prog.best[d.id]).length}/${LEVELS.length}`, Berries: `${LEVELS.reduce((a, d) => a + (prog.best[d.id]?.b || 0), 0)}/${totals.reduce((a, b) => a + b, 0)}` });
      else if (screen === "edit" && ed) ctx.hud({ Slot: slot + 1, Size: `${ed.rows[0].length}×${ed.rows.length}` });
      else if (screen === "test" && run) ctx.hud({ Test: "play", Berries: `${run.w.got}/${run.lv.berries.length}` });
      else ctx.hud({ Levels: `${slots.filter(Boolean).length}/${SLOTS}` });
    }

    /* ------------------------------------------------------------ select layout */
    function selectLayout() {
      const top = portrait ? 92 : 76, bottom = 34, pad = portrait ? 12 : 36, gap = portrait ? 8 : 16;
      const rowH = (H - top - bottom) / 3, labelH = 26;
      const cw = (W - pad * 2 - gap * 3) / 4, ch = Math.min(rowH - labelH - 10, portrait ? 150 : 130);
      return LEVELS.map((d, i) => { const r = Math.floor(i / 4), c = i % 4; return { x: pad + c * (cw + gap), y: top + r * rowH + labelH, w: cw, h: ch, row: r, labelY: top + r * rowH + 12 }; });
    }
    function slotLayout() {
      const cols = portrait ? 2 : 5, rows = SLOTS / cols, top = 70, pad = portrait ? 14 : 30, gap = 12;
      const cw = (W - pad * 2 - gap * (cols - 1)) / cols, ch = Math.min(150, (H - top - 40 - gap * (rows - 1)) / rows);
      return Array.from({ length: SLOTS }, (_, i) => ({ x: pad + (i % cols) * (cw + gap), y: top + Math.floor(i / cols) * (ch + gap), w: cw, h: ch, cols }));
    }

    // restore
    if (saved) {
      if (!editorMode && saved.screen === "level" && saved.level != null && saved.level <= prog.unlocked) startRun(LEVELS[saved.level], saved.level);
      else if (editorMode && (saved.screen === "edit" || saved.screen === "test") && saved.ed) openEditor(saved.slot || 0);
    }
    hud();

    /* ------------------------------------------------------------ instance */
    return {
      update(dt) {
        time += dt;
        fx.update(dt); shake.update(dt);
        if (banner) { banner.t -= dt; if (banner.t <= 0) banner = null; }
        if (hint) { hint.t -= dt; if (hint.t <= 0 || (run && run.w.p.x > 14 * TS)) hint = null; }
        if ((screen === "level" || screen === "test") && run) updateRun(dt);
        if (screen === "edit" && ed) edCam();
      },
      button(b, p, repeat) {
        if (menu) { if (!repeat || b === "up" || b === "down") menuButton(b); return; }
        if (screen === "level" || screen === "test") {
          if ((b === "a" || b === "up") && !repeat) jumpQ = true;
          else if (b === "b" && !repeat && run && !run.finished) playMenu();
          return;
        }
        if (screen === "select") {
          const n = LEVELS.length;
          if (b === "left") sel = (sel + n - 1) % n; else if (b === "right") sel = (sel + 1) % n;
          else if (b === "up") sel = (sel + n - 4) % n; else if (b === "down") sel = (sel + 4) % n;
          else if (b === "a" && !repeat) { if (sel <= prog.unlocked) startRun(LEVELS[sel], sel); else { ctx.sfx("error"); ctx.toast("Clear the previous peak to unlock this one"); } return; }
          else return;
          ctx.sfx("move"); ctx.save(); return;
        }
        if (screen === "slots") {
          const cols = portrait ? 2 : 5;
          if (b === "left") slotSel = (slotSel + SLOTS - 1) % SLOTS; else if (b === "right") slotSel = (slotSel + 1) % SLOTS;
          else if (b === "up") slotSel = (slotSel + SLOTS - cols) % SLOTS; else if (b === "down") slotSel = (slotSel + cols) % SLOTS;
          else if ((b === "a" || b === "b") && !repeat) { slotMenu(slotSel); return; }
          else return;
          ctx.sfx("move"); return;
        }
        if (screen === "edit" && ed) {
          const w = ed.rows[0].length, h = ed.rows.length;
          if (b === "left") ed.cx = Math.max(0, ed.cx - 1); else if (b === "right") ed.cx = Math.min(w - 1, ed.cx + 1);
          else if (b === "up") ed.cy = Math.max(0, ed.cy - 1); else if (b === "down") ed.cy = Math.min(h - 1, ed.cy + 1);
          else if (b === "a") { if (!repeat) paint(); return; }
          else if (b === "b" && !repeat) { editorMenu(); return; }
          else if (b === "c" && !repeat) { ed.tool = (ed.tool + 1) % PALETTE.length; ctx.sfx("select"); return; }
          else return;
          ed.showCursor = true;
          if (ctx.held("a")) paint(); else ctx.sfx("tick");
        }
      },
      pointer(type, x, y) {
        if (menu) {
          if (type !== "down") return;
          const r = menu.rects.findIndex((q) => x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h);
          if (r >= 0) { menu.idx = r; menuButton("a"); }
          else if (menu.box && !(x >= menu.box.x && x <= menu.box.x + menu.box.w && y >= menu.box.y && y <= menu.box.y + menu.box.h)) { if (menu.cancel) menu.cancel(); else menu = null; }
          return;
        }
        if (screen === "select" && type === "down") {
          const L = selectLayout(), i = L.findIndex((q) => x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h);
          if (i >= 0) { sel = i; if (i <= prog.unlocked) startRun(LEVELS[i], i); else { ctx.sfx("error"); ctx.toast("Clear the previous peak to unlock this one"); } }
          return;
        }
        if (screen === "slots" && type === "down") {
          const L = slotLayout(), i = L.findIndex((q) => x >= q.x && x <= q.x + q.w && y >= q.y && y <= q.y + q.h);
          if (i >= 0) { slotSel = i; slotMenu(i); }
          return;
        }
        if ((screen === "level" || screen === "test") && type === "down" && x > W - 64 && y < 58 && run && !run.finished) { playMenu(); return; }
        if (screen === "edit" && ed) {
          const L = edLayout();
          if (type === "up") { paintDown = false; lastCell = null; return; }
          if (type === "down" && y >= L.palY - 4) {
            const items = edPaletteItems(), cell = L.cell, x0 = (W - L.perRow * cell) / 2;
            const i = Math.floor((x - x0) / cell) + Math.floor((y - L.palY) / cell) * L.perRow;
            const it = items[i];
            if (!it) return;
            if (it.kind === "tile") { ed.tool = it.i; ctx.sfx("select"); }
            else if (it.kind === "test") edTest();
            else editorMenu();
            return;
          }
          if (type === "down" && y < L.top) return;
          // scroll arrows
          if (type === "down") {
            const cols = Math.floor(W / ES);
            if (x < 34 && ed.camX > 0 && Math.abs(y - (L.top + L.gridH / 2)) < 40) { ed.cx = Math.max(0, ed.camX - 4); ed.camX = Math.max(0, ed.camX - 8); return; }
            if (x > W - 34 && ed.camX + cols < ed.rows[0].length && Math.abs(y - (L.top + L.gridH / 2)) < 40) { ed.cx = Math.min(ed.rows[0].length - 1, ed.camX + cols + 3); return; }
            paintDown = true;
          }
          if (!paintDown || (type !== "down" && type !== "move")) return;
          const oy = gridOY(L), cx = Math.floor(x / ES + ed.camX), cy = Math.floor((y - oy) / ES + ed.camY);
          if (cy < 0 || cy >= ed.rows.length || cx < 0 || cx >= ed.rows[0].length || y > L.top + L.gridH) return;
          const from = lastCell || [cx, cy];
          const n = Math.max(Math.abs(cx - from[0]), Math.abs(cy - from[1]));
          for (let i = 0; i <= n; i++) { const ix = Math.round(lerp(from[0], cx, n ? i / n : 1)), iy = Math.round(lerp(from[1], cy, n ? i / n : 1)); setCell(ix, iy, PALETTE[ed.tool][0]); }
          lastCell = [cx, cy]; ed.cx = cx; ed.cy = cy; ed.showCursor = false;
        }
      },
      serialize() {
        if (editorMode) return { screen, slot, ed: ed ? { rows: ed.rows, theme: ed.theme, tool: ed.tool, cx: ed.cx, cy: ed.cy, dirty: ed.dirty } : null };
        return { screen, sel, level: screen === "level" && run ? run.idx : null, prog: { unlocked: prog.unlocked, best: prog.best } };
      },
      draw(g) {
        g.save();
        if (screen === "level" || screen === "test") drawRun(g);
        else if (screen === "select") drawSelect(g);
        else if (screen === "slots") drawSlots(g);
        else if (screen === "edit") drawEditor(g);
        g.restore();
        if (menu) drawMenu(g);
      },
      // test hooks
      _dbg: { get run() { return run; }, get screen() { return screen; }, get ed() { return ed; }, get menu() { return menu; }, prog, startRun: (i) => startRun(LEVELS[i], i), importCode: (c) => importCode(c), openEditor: (i) => openEditor(i), code: () => ed && encodeLevel({ rows: ed.rows, theme: ed.theme }) },
    };

    /* ================================================================ drawing */
    function drawBg(g, theme, camX, camY) {
      const th = TH[theme];
      const grd = g.createLinearGradient(0, 0, 0, H);
      grd.addColorStop(0, th.sky[0]); grd.addColorStop(1, th.sky[1]);
      g.fillStyle = grd; g.fillRect(0, 0, W, H);
      const t = time;
      if (theme === "meadow") {
        circle(g, W * 0.82, H * 0.18, 34, "rgba(255,247,200,.9)"); circle(g, W * 0.82, H * 0.18, 52, "rgba(255,247,200,.25)");
        for (let i = 0; i < 4; i++) { const x = ((i * 290 - camX * 0.1 + t * 8) % (W + 260) + W + 260) % (W + 260) - 130, y = 50 + i * 37 % 90; cloud(g, x, y, 1 + (i % 2) * 0.3); }
        hills(g, camX * 0.2, H * 0.62, 50, th.far, 0.006, 3);
        hills(g, camX * 0.4, H * 0.75, 40, th.near, 0.011, 7);
      } else if (theme === "caves") {
        g.fillStyle = th.far;
        for (let i = -1; i < W / 80 + 2; i++) { const off = camX * 0.15 % 80, x = i * 80 - off, k = hash2(i + Math.floor(camX * 0.15 / 80), 3); g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 40, 40 + k * 120); g.lineTo(x + 80, 0); g.fill(); }
        hills(g, camX * 0.3, H * 0.8, 50, th.near, 0.009, 5);
        const n = ctx.lowFx ? 10 : 28;
        for (let i = 0; i < n; i++) { const x = (hash2(i, 1) * W * 1.5 - camX * 0.25 % (W * 1.5) + W * 1.5) % (W * 1.5), y = (hash2(i, 2) * H + Math.sin(t * 0.7 + i) * 14); circle(g, x, y, 1.5 + hash2(i, 5) * 2, `rgba(126,249,255,${0.25 + 0.25 * Math.sin(t * 2 + i)})`); }
      } else {
        mountains(g, camX * 0.12, H * 0.6, 160, th.far, 1);
        mountains(g, camX * 0.3, H * 0.78, 120, th.near, 2);
        const n = ctx.lowFx ? 18 : 60;
        for (let i = 0; i < n; i++) { const x = ((hash2(i, 7) * W + Math.sin(t + i) * 20 - camX * 0.5) % W + W) % W, y = ((hash2(i, 8) * H + t * (20 + hash2(i, 9) * 30)) % H); circle(g, x, y, 1.2 + hash2(i, 4) * 1.8, "rgba(255,255,255,.8)"); }
      }
    }
    function cloud(g, x, y, s) { g.fillStyle = "rgba(255,255,255,.85)"; for (const [dx, dy, r] of [[0, 0, 18], [20, -8, 22], [42, 0, 17], [20, 6, 18]]) { g.beginPath(); g.arc(x + dx * s, y + dy * s, r * s, 0, TAU); g.fill(); } }
    function hills(g, off, base, amp, color, f, seed) {
      g.fillStyle = color; g.beginPath(); g.moveTo(0, H);
      for (let x = 0; x <= W; x += 12) { const X = x + off; g.lineTo(x, base - amp * (0.6 * Math.sin(X * f + seed) + 0.4 * Math.sin(X * f * 2.3 + seed * 2))); }
      g.lineTo(W, H); g.fill();
    }
    function mountains(g, off, base, amp, color, seed) {
      g.fillStyle = color; g.beginPath(); g.moveTo(0, H);
      const step = 90, i0 = Math.floor(off / step) - 1;
      for (let i = i0; i <= i0 + W / step + 2; i++) { const x = i * step - off, k = hash2(i, seed); g.lineTo(x, base - (i % 2 ? amp * (0.5 + k * 0.5) : amp * 0.15 * k)); }
      g.lineTo(W, H); g.fill();
      if (seed === 1) { g.fillStyle = "rgba(255,255,255,.7)"; for (let i = i0; i <= i0 + W / step + 2; i++) if (i % 2) { const x = i * step - off, k = hash2(i, seed), py = base - amp * (0.5 + k * 0.5); g.beginPath(); g.moveTo(x, py); g.lineTo(x + 22, py + 26); g.lineTo(x - 22, py + 26); g.fill(); } }
    }

    // world-space tile drawing (at TS scale); w = world (for crumble state) or null in editor
    function drawTiles(g, lv, grid, theme, x0, x1, y0, y1, w, editor) {
      const th = TH[theme];
      // rows above the level continue a solid ceiling (row 0) upward
      const at = (x, y) => (x < 0 || x >= lv.w ? "#" : y >= lv.h ? "." : y < 0 ? (grid[0][x] === "#" ? "#" : ".") : grid[y][x]);
      const solidC = (c) => c === "#" || c === "I";
      for (let y = Math.max(editor ? 0 : -12, y0); y <= Math.min(lv.h - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(lv.w - 1, x1); x++) {
        const c = at(x, y), X = x * TS, Y = y * TS;
        if (c === "#") {
          g.fillStyle = th.ground; g.fillRect(X, Y, TS + 0.6, TS + 0.6);
          const k = hash2(x, y);
          g.fillStyle = th.dark; g.fillRect(X + 4 + k * 16, Y + 10 + ((k * 7) % 1) * 12, 5, 4); g.fillRect(X + 18 - k * 8, Y + 22, 4, 3);
          if (!solidC(at(x, y + 1))) { g.fillStyle = th.dark; g.fillRect(X, Y + TS - 4, TS, 4); }
          if (!solidC(at(x, y - 1)) && at(x, y - 1) !== "C") {
            g.fillStyle = th.top; g.fillRect(X, Y, TS, 9);
            g.fillStyle = th.topHi; g.fillRect(X, Y, TS, 3);
            if (theme === "meadow") { g.fillStyle = th.top; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(X + 4 + i * 8, Y + 9, 4, 0, Math.PI); g.fill(); } if (k > 0.8) { circle(g, X + 10, Y - 3, 3, "#fff"); circle(g, X + 10, Y - 3, 1.4, "#ffd166"); } }
            else if (theme === "summit") { g.fillStyle = th.top; g.beginPath(); g.arc(X + 8 + k * 14, Y + 9, 5, 0, Math.PI); g.fill(); }
            else if (k > 0.75) { g.fillStyle = "#7ef9ff"; g.beginPath(); g.moveTo(X + 12, Y); g.lineTo(X + 16, Y - 12); g.lineTo(X + 20, Y); g.fill(); }
          }
          if (!solidC(at(x - 1, y))) { g.fillStyle = "rgba(255,255,255,.08)"; g.fillRect(X, Y, 3, TS); }
          if (!solidC(at(x + 1, y))) { g.fillStyle = "rgba(0,0,0,.15)"; g.fillRect(X + TS - 3, Y, 3, TS); }
          if (theme === "caves" && !solidC(at(x, y + 1)) && y > 0 && k > 0.6) { g.fillStyle = th.dark; g.beginPath(); g.moveTo(X + 8, Y + TS); g.lineTo(X + 13, Y + TS + 10); g.lineTo(X + 18, Y + TS); g.fill(); }
        } else if (c === "I") {
          g.fillStyle = "#9fdcf5"; g.fillRect(X, Y, TS, TS);
          g.fillStyle = "#c9efff"; g.fillRect(X, Y, TS, 6);
          g.strokeStyle = "rgba(255,255,255,.7)"; g.lineWidth = 2; g.beginPath(); g.moveTo(X + 6, Y + 26); g.lineTo(X + 16, Y + 12); g.moveTo(X + 16, Y + 28); g.lineTo(X + 22, Y + 20); g.stroke();
          g.fillStyle = "rgba(40,90,140,.25)"; g.fillRect(X, Y + TS - 3, TS, 3);
        } else if (c === "=") {
          g.fillStyle = th.ledgeDk; g.fillRect(X + 3, Y + 9, 4, 8); g.fillRect(X + TS - 7, Y + 9, 4, 8);
          g.fillStyle = th.ledge; rr(g, X, Y, TS, 10, 3).fill();
          g.fillStyle = "rgba(255,255,255,.25)"; g.fillRect(X + 2, Y + 2, TS - 4, 2);
        } else if (c === "C") {
          const k = y * lv.w + x, st = w?.crumbles.get(k);
          if (st && st.phase === "gone") { g.strokeStyle = alpha("#d9b77a", 0.35); g.setLineDash([4, 4]); g.lineWidth = 2; g.strokeRect(X + 3, Y + 3, TS - 6, TS - 6); g.setLineDash([]); continue; }
          const jx = st ? (Math.random() - 0.5) * 3 : 0;
          g.fillStyle = "#c99a5b"; rr(g, X + 1 + jx, Y + 1, TS - 2, TS - 2, 5).fill();
          g.fillStyle = "#e3bd80"; rr(g, X + 3 + jx, Y + 3, TS - 6, 6, 3).fill();
          g.strokeStyle = "#7d5a2c"; g.lineWidth = 2; g.beginPath(); g.moveTo(X + 8 + jx, Y + 12); g.lineTo(X + 15 + jx, Y + 19); g.lineTo(X + 12 + jx, Y + 27); g.moveTo(X + 15 + jx, Y + 19); g.lineTo(X + 24 + jx, Y + 16); g.stroke();
        } else if (c === "^") {
          g.fillStyle = th.thorn;
          for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(X + 2 + i * 10, Y + TS); g.lineTo(X + 7 + i * 10, Y + 13); g.lineTo(X + 12 + i * 10, Y + TS); g.fill(); }
          g.fillStyle = th.thornHi; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(X + 6 + i * 10, Y + 18); g.lineTo(X + 7 + i * 10, Y + 13); g.lineTo(X + 8.5 + i * 10, Y + 18); g.fill(); }
        } else if (c === "S") {
          const k = y * lv.w + x, sq = w?.springT.get(k) || 0, comp = sq > 0 ? Math.sin((sq / 0.25) * Math.PI) * 8 : 0;
          g.fillStyle = "#4b5563"; rr(g, X + 3, Y + TS - 7, TS - 6, 7, 2).fill();
          g.strokeStyle = "#cbd5e1"; g.lineWidth = 3; g.beginPath();
          const top = Y + 10 - comp * -0.5 + (sq > 0 ? -6 : 0), bot = Y + TS - 7;
          for (let i = 0; i <= 4; i++) { const yy = lerp(bot, top + 6, i / 4); g.lineTo(X + (i % 2 ? 9 : TS - 9), yy); }
          g.stroke();
          g.fillStyle = "#ff5d5d"; rr(g, X + 2, top, TS - 4, 8, 4).fill();
          g.fillStyle = "#ffb1b1"; rr(g, X + 5, top + 1, TS - 10, 2.5, 1).fill();
        } else if (c === ":" && editor) {
          g.strokeStyle = "rgba(255,255,255,.7)"; g.setLineDash([3, 3]); g.lineWidth = 2; g.strokeRect(X + 9, Y + 9, TS - 18, TS - 18); g.setLineDash([]);
        }
      }
    }
    function drawMover(g, x, y, theme, axis, arrows) {
      const th = TH[theme];
      g.fillStyle = "rgba(0,0,0,.18)"; rr(g, x + 2, y + 4, TS * 2 - 4, 14, 5).fill();
      g.fillStyle = th.ledge; rr(g, x, y, TS * 2, 14, 5).fill();
      g.fillStyle = th.ledgeDk; rr(g, x, y + 9, TS * 2, 5, 3).fill();
      g.fillStyle = "rgba(255,255,255,.3)"; rr(g, x + 4, y + 2, TS * 2 - 8, 3, 2).fill();
      circle(g, x + 8, y + 7, 2.2, th.ledgeDk); circle(g, x + TS * 2 - 8, y + 7, 2.2, th.ledgeDk);
      if (arrows) text(g, axis === "h" ? "◀ ▶" : "▲▼", x + TS, y + 26, { size: 13, color: "#fff", shadow: "rgba(0,0,0,.5)" });
    }
    function drawBerry(g, cx, cy, r = 1) {
      g.fillStyle = "#3fa34d"; g.beginPath(); g.ellipse(cx + 4 * r, cy - 9 * r, 5 * r, 2.5 * r, -0.5, 0, TAU); g.fill();
      for (const [dx, dy] of [[-4, 0], [4, 0], [0, -4], [0, 4], [0, 0]]) circle(g, cx + dx * r, cy + dy * r, 4.4 * r, dx || dy ? "#e63950" : "#ff5470");
      circle(g, cx - 2 * r, cy - 3 * r, 1.7 * r, "rgba(255,255,255,.75)");
    }
    function drawFlag(g, gx, gy, t, raised = 1) {
      const X = gx * TS + 14, base = gy * TS + TS, top = base - TS * 2 + 4;
      g.fillStyle = "#e8e2d4"; rr(g, X, top, 4, base - top, 2).fill();
      circle(g, X + 2, top, 4, "#ffd166");
      const fy = lerp(base - 18, top + 4, raised);
      g.fillStyle = "#ff9f43"; g.beginPath(); g.moveTo(X + 4, fy);
      for (let i = 0; i <= 6; i++) g.lineTo(X + 4 + i * 4, fy + 4 + Math.sin(t * 6 + i * 0.8) * 2 + i * 0.6);
      g.lineTo(X + 4, fy + 16); g.fill();
      g.fillStyle = "#fff"; g.beginPath(); g.moveTo(X + 10, fy + 11); g.lineTo(X + 14, fy + 5); g.lineTo(X + 18, fy + 11); g.fill();
    }
    function drawBeetle(g, b, t) {
      const x = b.x, y = b.y, f = b.vx > 0 ? 1 : -1;
      if (!b.alive) { if (b.squash > 0.6) return; g.globalAlpha = 1 - b.squash / 0.6; g.fillStyle = "#2e6f7e"; rr(g, x, y + b.h - 7, b.w, 7, 3).fill(); g.globalAlpha = 1; return; }
      const step = Math.sin(t * 14 + x * 0.1) * 2;
      g.strokeStyle = "#173a42"; g.lineWidth = 2; g.beginPath();
      for (const lx of [5, 12, 19]) { g.moveTo(x + lx, y + 12); g.lineTo(x + lx + step * (lx === 12 ? -1 : 1), y + b.h); }
      g.stroke();
      g.fillStyle = "#1f4c57"; g.beginPath(); g.arc(x + 12 + f * 9, y + 11, 5, 0, TAU); g.fill();
      g.fillStyle = "#2e8a9c"; g.beginPath(); g.ellipse(x + 12, y + 10, 12, 9, 0, Math.PI, 0); g.lineTo(x + 24, y + 13); g.lineTo(x, y + 13); g.fill();
      g.strokeStyle = "#1a5662"; g.lineWidth = 1.5; g.beginPath(); g.moveTo(x + 12, y + 1); g.lineTo(x + 12, y + 13); g.stroke();
      circle(g, x + 7, y + 7, 2, "#9be8ef"); circle(g, x + 17, y + 8, 1.6, "#9be8ef");
      circle(g, x + 12 + f * 11, y + 9, 1.8, "#fff");
    }
    function drawPip(g, x, y, o = {}) {
      const { face = 1, vx = 0, vy = 0, ground = true, t = time, a = 1, ghost = false } = o;
      const cx = x + 10, base = y + 24;
      let sx = 1, sy = 1;
      if (!ground) { const k = clamp(vy / 900, -0.6, 0.6); sy = 1 - k * 0.25 * Math.sign(k) + (vy < 0 ? 0.08 : -0.04); sx = 2 - sy; }
      const run = ground && Math.abs(vx) > 20;
      const bob = run ? Math.abs(Math.sin(t * 16)) * 2 : Math.sin(t * 3) * 0.6;
      g.save(); g.globalAlpha = a;
      g.translate(cx, base); g.scale(sx, sy);
      const body = ghost ? "#a9c7ff" : "#ff9f43", dark = ghost ? "#7d9bd6" : "#e07b22";
      // feet
      const ph = run ? Math.sin(t * 16) * 4 : 0;
      g.fillStyle = dark;
      g.beginPath(); g.ellipse(-5 + ph, -1.5, 4.5, 2.6, 0, 0, TAU); g.fill();
      g.beginPath(); g.ellipse(5 - ph, -1.5, 4.5, 2.6, 0, 0, TAU); g.fill();
      // ears
      g.fillStyle = dark; circle(g, -8, -22 - bob, 4.5, dark); circle(g, 8, -22 - bob, 4.5, dark);
      circle(g, -8, -22 - bob, 2.2, ghost ? "#dde8ff" : "#ffc2a8"); circle(g, 8, -22 - bob, 2.2, ghost ? "#dde8ff" : "#ffc2a8");
      // body
      const grd = g.createRadialGradient(-4, -16 - bob, 2, 0, -12 - bob, 15);
      grd.addColorStop(0, shade(body, 0.25)); grd.addColorStop(1, body);
      g.fillStyle = grd; g.beginPath(); g.ellipse(0, -12 - bob, 13, 12, 0, 0, TAU); g.fill();
      g.fillStyle = ghost ? "#e4edff" : "#fff1dc"; g.beginPath(); g.ellipse(face * 2, -8 - bob, 8, 6.5, 0, 0, TAU); g.fill();
      // snowy peak tuft
      g.fillStyle = "#fff"; g.beginPath(); g.moveTo(-6, -21 - bob); g.lineTo(-2, -29 - bob); g.lineTo(1, -25 - bob); g.lineTo(4, -31 - bob); g.lineTo(7, -21 - bob); g.closePath(); g.fill();
      // eyes
      const blink = Math.sin(t * 1.3) > 0.985;
      g.fillStyle = "#2a1a12";
      for (const ex of [-4, 4]) { if (blink) g.fillRect(ex + face * 2.5 - 2, -15 - bob, 4, 1.4); else { g.beginPath(); g.ellipse(ex + face * 2.5, -15 - bob, 1.8, 2.6, 0, 0, TAU); g.fill(); } }
      if (!blink) { circle(g, -4 + face * 2.5 + 0.6, -16 - bob, 0.7, "#fff"); circle(g, 4 + face * 2.5 + 0.6, -16 - bob, 0.7, "#fff"); }
      g.fillStyle = "rgba(255,110,110,.55)"; circle(g, -8 + face * 2, -10 - bob, 2.2, "rgba(255,110,110,.55)"); circle(g, 8 + face * 2, -10 - bob, 2.2, "rgba(255,110,110,.55)");
      g.restore();
    }

    function drawRun(g) {
      const { lv, w } = run, th = TH[lv.theme], t = time;
      drawBg(g, lv.theme, run.camX, run.camY);
      g.save();
      shake.apply(g);
      const cx = Math.round(run.camX), cy = Math.round(run.camY);
      g.translate(-cx, -cy);
      const x0 = Math.floor(cx / TS) - 1, x1 = Math.ceil((cx + W) / TS), y0 = Math.floor(cy / TS) - 1, y1 = Math.ceil((cy + H) / TS);
      drawTiles(g, lv, lv.grid, lv.theme, x0, x1, y0, y1, w, false);
      for (const m of w.movers) drawMover(g, m.x, m.y, lv.theme, m.axis, false);
      drawFlag(g, lv.goal.x, lv.goal.y, t, w.done ? Math.min(1, run.winT += 0.03) : 0.15);
      for (const be of w.berries) if (!be.got) drawBerry(g, be.x * TS + 16, be.y * TS + 16 + Math.sin(t * 3 + be.x) * 2.5);
      for (const b of w.beetles) drawBeetle(g, b, t);
      // ghost
      if (run.ghost && !w.done) {
        const f = run.ghost.f, i = w.t * 10, k = Math.floor(i) * 2;
        if (k + 1 < f.length) {
          const n = Math.min(k + 2, f.length - 2), fr = i - Math.floor(i);
          const gx = lerp(f[k], f[n], fr), gy = lerp(f[k + 1], f[n + 1], fr);
          drawPip(g, gx, gy, { face: f[n] >= f[k] ? 1 : -1, vx: (f[n] - f[k]) * 10, vy: (f[n + 1] - f[k + 1]) * 10, ground: Math.abs(f[n + 1] - f[k + 1]) < 1, a: 0.38, ghost: true });
        }
      }
      if (!w.dead) drawPip(g, w.p.x, w.p.y, { face: w.p.face, vx: w.p.vx, vy: w.p.vy, ground: w.p.onGround });
      fx.draw(g);
      g.restore();
      // on-canvas timer + menu button
      const tt = fmtTime(w.t);
      g.fillStyle = "rgba(0,0,0,.35)"; rr(g, 10, 10, 128 * U, 34 * U, 17 * U).fill();
      text(g, "⏱ " + tt, 22, 10 + 17 * U, { size: 17 * U, align: "left", color: "#fff", weight: 800 });
      const best = run.idx >= 0 ? prog.best[run.def.id] : null;
      if (run.ghost) text(g, best ? `ghost ${fmtTime(run.ghost.t)}` : "ghost", 14, 56 * U, { size: 12 * U, align: "left", color: alpha("#ffffff", 0.85), shadow: "rgba(0,0,0,.4)" });
      g.fillStyle = "rgba(0,0,0,.35)"; rr(g, W - 54, 10, 44, 38, 12).fill();
      g.fillStyle = "#fff"; for (let i = 0; i < 3; i++) rr(g, W - 43, 19 + i * 8, 22, 3.5, 2).fill();
      // berries
      for (let i = 0; i < w.berries.length; i++) { const bx = W - 70 - (w.berries.length - 1 - i) * 18, by = 29; if (w.berries[i].got) drawBerry(g, bx, by, 0.75); else { g.strokeStyle = "rgba(255,255,255,.55)"; g.lineWidth = 2; g.beginPath(); g.arc(bx, by, 6, 0, TAU); g.stroke(); } }
      if (banner) { const a = Math.min(1, banner.t * 2); text(g, banner.s, W / 2, H * 0.3, { size: 30 * U, color: alpha("#ffffff", a), shadow: `rgba(0,0,0,${0.45 * a})`, weight: 900 }); }
      if (hint) {
        const a = Math.min(1, hint.t);
        const s = portrait ? ["D-pad ◀ ▶ to run", "Jump button (or ▲) to jump · hold for higher", "Stomp beetles · grab berries · reach the flag"] : ["← → run   ·   Space / ↑ jump (hold = higher)", "↓ drops through ledges   ·   stomp beetles, reach the flag"];
        s.forEach((l, i) => { g.fillStyle = `rgba(0,0,0,${0.35 * a})`; const tw = Math.min(W - 20, l.length * 8.6 * U + 30); rr(g, W / 2 - tw / 2, H * 0.42 + i * 34 * U - 14 * U, tw, 28 * U, 14 * U).fill(); text(g, l, W / 2, H * 0.42 + i * 34 * U, { size: 15 * U, color: alpha("#ffffff", a) }); });
      }
      if (w.done) text(g, run.idx < 0 ? "Cleared!" : "Peak cleared!", W / 2, H * 0.22, { size: 34 * U, color: "#fff", shadow: "rgba(0,0,0,.5)", weight: 900 });
    }

    function drawSelect(g) {
      const theme = THEMES[Math.floor(sel / 4)];
      drawBg(g, theme, time * 20, 0);
      g.fillStyle = "rgba(10,20,40,.28)"; g.fillRect(0, 0, W, H);
      text(g, "Pip's Peaks", portrait ? W / 2 : 36, portrait ? 30 : 38, { size: 32 * U, color: "#fff", align: portrait ? "center" : "left", weight: 900, shadow: "rgba(0,0,0,.45)" });
      const tot = LEVELS.reduce((a, d) => a + (prog.best[d.id]?.t || 0), 0), done = LEVELS.filter((d) => prog.best[d.id]).length;
      const ber = LEVELS.reduce((a, d) => a + (prog.best[d.id]?.b || 0), 0), berT = totals.reduce((a, b) => a + b, 0);
      text(g, `${done}/12 peaks · berries ${ber}/${berT}${done === 12 ? " · total " + fmtTime(tot) : ""}`, portrait ? W / 2 : W - 36, portrait ? 64 : 38, { size: 15 * U, color: "#fff", align: portrait ? "center" : "right", shadow: "rgba(0,0,0,.4)" });
      drawPip(g, portrait ? W / 2 - 128 : 262, portrait ? 4 : 12, { ground: true });
      const L = selectLayout();
      L.forEach((q, i) => {
        const d = LEVELS[i], th = TH[d.theme], locked = i > prog.unlocked, best = prog.best[d.id], on = i === sel;
        if (i % 4 === 0) text(g, `World ${q.row + 1} · ${WORLDS[q.row].name}`, L[i].x, q.labelY, { size: 15 * U, align: "left", color: "#fff", shadow: "rgba(0,0,0,.5)" });
        g.save();
        if (on) { g.shadowColor = "rgba(255,209,102,.9)"; g.shadowBlur = 16; }
        const grd = g.createLinearGradient(0, q.y, 0, q.y + q.h);
        grd.addColorStop(0, locked ? "#5b6070" : th.sky[0]); grd.addColorStop(1, locked ? "#3a3e4a" : th.ground);
        g.fillStyle = grd; rr(g, q.x, q.y, q.w, q.h, 14).fill();
        g.restore();
        if (!locked) { g.fillStyle = th.top; rr(g, q.x, q.y + q.h * 0.62, q.w, 7, 3).fill(); }
        if (on) { g.strokeStyle = "#ffd166"; g.lineWidth = 4; rr(g, q.x - 2, q.y - 2, q.w + 4, q.h + 4, 16).stroke(); }
        const big = portrait ? 22 : 28;
        text(g, locked ? "🔒" : d.id, q.x + q.w / 2, q.y + q.h * 0.25, { size: big * U, color: "#fff", weight: 900, shadow: "rgba(0,0,0,.4)" });
        if (!locked) {
          text(g, d.name, q.x + q.w / 2, q.y + q.h * 0.47, { size: (portrait ? 11 : 14) * U, color: "#fff", shadow: "rgba(0,0,0,.5)" });
          text(g, best ? "⏱ " + fmtTime(best.t) : "new", q.x + q.w / 2, q.y + q.h * 0.76, { size: (portrait ? 13 : 15) * U, color: "#fff", weight: 800, shadow: "rgba(0,0,0,.5)" });
          const n = totals[i], got = best?.b || 0, r = portrait ? 3.2 : 4.2, sp = r * 2.6;
          for (let k = 0; k < n; k++) { const bx = q.x + q.w / 2 + (k - (n - 1) / 2) * sp, by = q.y + q.h * 0.9; if (k < got) circle(g, bx, by, r, "#ff5470"); else { g.strokeStyle = "rgba(255,255,255,.7)"; g.lineWidth = 1.4; g.beginPath(); g.arc(bx, by, r - 0.5, 0, TAU); g.stroke(); } }
        }
      });
      text(g, ctx.tv ? "D-pad choose · A climb" : portrait ? "Tap a peak to climb" : "Arrows choose · Space climb · or click a peak", W / 2, H - 16, { size: 13 * U, color: alpha("#ffffff", 0.85), shadow: "rgba(0,0,0,.4)" });
    }

    function drawSlots(g) {
      drawBg(g, "caves", time * 10, 0);
      text(g, "Level workshop", W / 2, 30, { size: 28 * U, color: "#fff", weight: 900, shadow: "rgba(0,0,0,.5)" });
      text(g, "Pick a slot to build in · saved levels stay on this device", W / 2, 54, { size: 13 * U, color: "#cfc6ff" });
      slotLayout().forEach((q, i) => {
        const s = slots[i], on = i === slotSel;
        g.fillStyle = s ? "rgba(255,255,255,.12)" : "rgba(255,255,255,.05)"; rr(g, q.x, q.y, q.w, q.h, 12).fill();
        if (on) { g.strokeStyle = "#ffd166"; g.lineWidth = 3.5; rr(g, q.x - 1, q.y - 1, q.w + 2, q.h + 2, 13).stroke(); }
        if (s) {
          const rows = s.rows, ph = q.h - 40, cs = Math.min((q.w - 16) / rows[0].length, ph / rows.length), ox = q.x + (q.w - cs * rows[0].length) / 2, oy = q.y + 8;
          const th = TH[s.theme] || TH.meadow;
          g.fillStyle = th.sky[0]; g.fillRect(ox, oy, cs * rows[0].length, cs * rows.length);
          for (let y = 0; y < rows.length; y++) for (let x = 0; x < rows[0].length; x++) {
            const c = rows[y][x]; if (c === "." || c === ":") continue;
            g.fillStyle = c === "#" ? th.ground : c === "I" ? "#9fdcf5" : c === "P" ? "#ff9f43" : c === "F" ? "#fff" : c === "^" ? "#e5484d" : c === "o" ? "#ff5470" : c === "b" ? "#2e8a9c" : th.ledge;
            g.fillRect(ox + x * cs, oy + y * cs, Math.ceil(cs), Math.ceil(cs));
          }
          text(g, `Slot ${i + 1}`, q.x + q.w / 2, q.y + q.h - 16, { size: 14 * U, color: "#fff" });
        } else { text(g, "+", q.x + q.w / 2, q.y + q.h / 2 - 10, { size: 34, color: "rgba(255,255,255,.6)" }); text(g, `Slot ${i + 1} · empty`, q.x + q.w / 2, q.y + q.h - 16, { size: 13 * U, color: "rgba(255,255,255,.7)" }); }
      });
      text(g, ctx.tv ? "D-pad choose · A open" : "Tap a slot · arrows + Space work too", W / 2, H - 16, { size: 13 * U, color: alpha("#ffffff", 0.8) });
    }

    function gridOY(L) { const rowsV = L.gridH / ES; return L.top + (ed.rows.length < rowsV ? 0 : 0); }
    function drawEditor(g) {
      const L = edLayout(), th = TH[ed.theme], lv = { w: ed.rows[0].length, h: ed.rows.length };
      drawBg(g, ed.theme, ed.camX * ES, 0);
      const oy = gridOY(L), s = ES / TS;
      g.save();
      g.beginPath(); g.rect(0, L.top, W, L.gridH); g.clip();
      g.translate(-ed.camX * ES, oy - ed.camY * ES);
      // grid
      g.strokeStyle = "rgba(255,255,255,.1)"; g.lineWidth = 1;
      const x0 = Math.floor(ed.camX), x1 = Math.ceil(ed.camX + W / ES), y0 = Math.floor(ed.camY), y1 = Math.ceil(ed.camY + L.gridH / ES);
      g.beginPath();
      for (let x = Math.max(0, x0); x <= Math.min(lv.w, x1); x++) { g.moveTo(x * ES, Math.max(0, y0) * ES); g.lineTo(x * ES, Math.min(lv.h, y1) * ES); }
      for (let y = Math.max(0, y0); y <= Math.min(lv.h, y1); y++) { g.moveTo(Math.max(0, x0) * ES, y * ES); g.lineTo(Math.min(lv.w, x1) * ES, y * ES); }
      g.stroke();
      g.strokeStyle = "rgba(255,255,255,.5)"; g.lineWidth = 2; g.strokeRect(0, 0, lv.w * ES, lv.h * ES);
      g.save(); g.scale(s, s);
      const grid = ed.rows.map((r) => r.split(""));
      drawTiles(g, lv, grid, ed.theme, x0, x1, y0, y1, null, true);
      for (let y = Math.max(0, y0); y <= Math.min(lv.h - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(lv.w - 1, x1); x++) drawEntity(g, grid[y][x], x * TS, y * TS, ed.theme);
      g.restore();
      // cursor
      const pulse = 0.6 + 0.4 * Math.sin(time * 6);
      g.strokeStyle = `rgba(255,209,102,${pulse})`; g.lineWidth = 3; g.strokeRect(ed.cx * ES + 1, ed.cy * ES + 1, ES - 2, ES - 2);
      g.restore();
      // scroll arrows
      const cols = Math.floor(W / ES), my = L.top + L.gridH / 2;
      if (ed.camX > 0) { g.fillStyle = "rgba(0,0,0,.4)"; rr(g, 4, my - 30, 28, 60, 10).fill(); text(g, "◀", 18, my, { size: 16, color: "#fff" }); }
      if (ed.camX + cols < lv.w) { g.fillStyle = "rgba(0,0,0,.4)"; rr(g, W - 32, my - 30, 28, 60, 10).fill(); text(g, "▶", W - 18, my, { size: 16, color: "#fff" }); }
      // top bar
      g.fillStyle = "rgba(10,14,30,.75)"; g.fillRect(0, 0, W, L.top);
      const tool = PALETTE[ed.tool];
      text(g, `Slot ${slot + 1}${ed.dirty ? "*" : ""} · ${lv.w}×${lv.h} · ${tool[1]} · (${ed.cx}, ${ed.cy})`, 12, L.top / 2, { size: 14 * U, align: "left", color: "#fff" });
      if (!portrait) text(g, ctx.tv ? "A paint · Y next tile · X menu" : "A/Space paint · C next tile · X menu · drag to paint", W - 12, L.top / 2, { size: 12.5 * U, align: "right", color: "#cfd8ff" });
      // palette
      g.fillStyle = "rgba(10,14,30,.85)"; g.fillRect(0, L.palY - 7, W, H - L.palY + 7);
      const items = edPaletteItems(), cell = L.cell, px0 = (W - L.perRow * cell) / 2;
      items.forEach((it, i) => {
        const x = px0 + (i % L.perRow) * cell, y = L.palY + Math.floor(i / L.perRow) * cell, on = it.kind === "tile" && it.i === ed.tool;
        g.fillStyle = on ? "rgba(255,209,102,.3)" : it.kind === "tile" ? "rgba(255,255,255,.07)" : it.kind === "test" ? "#2f9e5a" : "#4b5a8a";
        rr(g, x + 2, y + 2, cell - 4, cell - 4, 8).fill();
        if (on) { g.strokeStyle = "#ffd166"; g.lineWidth = 2.5; rr(g, x + 2, y + 2, cell - 4, cell - 4, 8).stroke(); }
        if (it.kind === "tile") {
          g.save(); g.translate(x + cell / 2 - (cell * 0.5) / 2, y + 4); const sc = (cell * 0.5) / TS; g.scale(sc, sc);
          if (it.c === "M" || it.c === "V") { g.scale(0.5, 1); drawMover(g, 0, 9, ed.theme, it.c === "M" ? "h" : "v", false); g.scale(2, 1); text(g, it.c === "M" ? "↔" : "↕", TS / 2, 2, { size: 14, color: "#fff", shadow: "rgba(0,0,0,.5)" }); }
          else if (it.c === "F") { g.translate(TS * 0.22, 0); g.scale(0.5, 0.5); drawFlag(g, 0, 1, time, 1); }
          else if (it.c === ".") text(g, "⌫", TS / 2, TS / 2, { size: 26, color: "#fff" });
          else if ("#I=C^S:".includes(it.c)) drawTiles(g, { w: 1, h: 1 }, [[it.c]], ed.theme, 0, 0, 0, 0, null, true);
          else drawEntity(g, it.c, 0, 0, ed.theme);
          g.restore();
          text(g, it.l, x + cell / 2, y + cell - 10, { size: Math.min(11, cell * 0.2) * U, color: "#fff", weight: 600 });
        } else text(g, it.kind === "test" ? "▶ Test" : "☰ Menu", x + cell / 2, y + cell / 2, { size: Math.min(13, cell * 0.24) * U, color: "#fff" });
      });
    }
    function drawEntity(g, c, X, Y, theme) {
      if (c === "P") drawPip(g, X + 6, Y + 8, { ground: true });
      else if (c === "F") drawFlag(g, X / TS, Y / TS, time, 1);
      else if (c === "o") drawBerry(g, X + 16, Y + 16);
      else if (c === "b") drawBeetle(g, { x: X + 4, y: Y + 14, w: 24, h: 18, vx: -1, alive: true }, 0);
      else if (c === "M" || c === "V") drawMover(g, X, Y, theme, c === "M" ? "h" : "v", true);
    }

    function drawMenu(g) {
      const m = menu, rowH = 46 * U, wBox = Math.min(W - 32, 420 * U);
      const subH = m.sub.length * 24 * U;
      const maxRows = Math.max(3, Math.floor((H - 120 - subH) / rowH));
      const vis = Math.min(m.items.length, maxRows);
      if (m.idx < m.top) m.top = m.idx; if (m.idx >= m.top + vis) m.top = m.idx - vis + 1;
      const hBox = 52 * U + subH + vis * rowH + 10;
      const x = (W - wBox) / 2, y = (H - hBox) / 2;
      g.fillStyle = "rgba(5,8,20,.55)"; g.fillRect(0, 0, W, H);
      g.fillStyle = "#1c2240"; rr(g, x, y, wBox, hBox, 18).fill();
      g.strokeStyle = "rgba(255,255,255,.15)"; g.lineWidth = 2; rr(g, x, y, wBox, hBox, 18).stroke();
      text(g, m.title, W / 2, y + 30 * U, { size: 21 * U, color: "#fff", weight: 900 });
      m.sub.forEach((s, i) => text(g, s, W / 2, y + 58 * U + i * 24 * U, { size: 15 * U, color: "#ffd166", weight: 700 }));
      m.rects = [];
      m.box = { x, y, w: wBox, h: hBox };
      for (let i = 0; i < m.items.length; i++) m.rects.push({ x: -1e4, y: -1e4, w: 0, h: 0 });
      for (let j = 0; j < vis; j++) {
        const i = m.top + j, it = m.items[i], by = y + 52 * U + subH + j * rowH;
        const on = i === m.idx;
        g.fillStyle = on ? "#ff9f43" : "rgba(255,255,255,.08)"; rr(g, x + 16, by, wBox - 32, rowH - 8, 12).fill();
        text(g, it.label, W / 2, by + (rowH - 8) / 2, { size: 16 * U, color: on ? "#1c1208" : "#fff", weight: 700 });
        m.rects[i] = { x: x + 16, y: by, w: wBox - 32, h: rowH - 8 };
      }
      if (m.top > 0) text(g, "▲", W / 2, y + 46 * U + subH, { size: 11, color: "#aaa" });
      if (m.top + vis < m.items.length) text(g, "▼", W / 2, y + hBox - 8, { size: 11, color: "#aaa" });
    }
  },
};
