// Market Sails — a trading voyage between five harbour towns. Buy low, sail, sell high, and grow
// your purse before the season ends. Prices move when you trade and drift back day by day.
import { GOODS, PORTS, DIFFS, newGame, buyPrice, sellPrice, maxBuy, buy, sell, upgrade, upgradeCost, wait, sail, sailDays, worth, finish, room, used, avgPaid, bestRun, canSailAnywhere, validState, MAX_UPGRADES, HOLD_STEP } from "../logic/market.js";
import { text, fillRR, rr, circle, focusRing, clamp, TAU } from "../lib/draw.js";

const ACTIONS = [["upgrade", "Bigger hold"], ["wait", "Wait a day"], ["sail", "Set sail…"], ["finish", "End the voyage"]];
const GOOD_ICON = ["▦", "≋", "✦", "■"]; // shapes so goods don't rely on colour

export default {
  size: (aspect) => (aspect >= 1.15 ? [1100, clamp(Math.round(1100 / aspect), 660, 820)] : [660, clamp(Math.round(660 / aspect), 1000, 1400)]),
  touch: "none",
  create(ctx, saved) {
    const W = ctx.W, H = ctx.H, wide = W > H;
    let s;
    if (saved) { if (!validState(saved.s)) throw new Error("market: bad save"); s = saved.s; }
    else s = newGame(ctx.seed >>> 0, ctx.diff);
    const goal = (DIFFS[s.diff] ?? DIFFS[1]).goal;

    /* ---------------------------------------------------------- layout */
    const fz = (n) => Math.round(wide ? n : n * 1.2); // bigger text on phones (the canvas is scaled down more)
    const map = wide ? { x: 20, y: 70, w: Math.round(W * 0.42), h: H - 90 } : { x: 20, y: 80, w: W - 40, h: Math.round(H * 0.3) };
    const tbl = wide ? { x: map.x + map.w + 24, y: 70, w: W - (map.x + map.w + 24) - 20 } : { x: 20, y: map.y + map.h + 20, w: W - 40 };
    const portXY = (p) => [map.x + 30 + PORTS[p].x * (map.w - 60), map.y + 24 + PORTS[p].y * (map.h - 60)];
    const rowH = wide ? 62 : 70, headH = 34;
    const goodRow = (k) => ({ x: tbl.x, y: tbl.y + headH + k * rowH, w: tbl.w, h: rowH - 8 });
    const actY0 = tbl.y + headH + GOODS.length * rowH + 14;
    const actRect = (a) => (wide ? { x: tbl.x + (a % 2) * (tbl.w / 2 + 4), y: actY0 + Math.floor(a / 2) * 64, w: tbl.w / 2 - 4, h: 56 } : { x: tbl.x + (a % 2) * (tbl.w / 2 + 4), y: actY0 + Math.floor(a / 2) * 70, w: tbl.w / 2 - 4, h: 62 });
    // per-good buttons: sell all, sell 1, buy 1, buy max
    const BTN = [["sellall", "Sell all"], ["sell", "−1"], ["buy", "+1"], ["max", "Max"]];
    const bw = wide ? 58 : 62;
    const goodBtn = (k, j) => { const r = goodRow(k), w = j === 0 || j === 3 ? bw + 18 : bw; let x = r.x + r.w - 4; for (let q = 3; q >= j; q--) x -= (q === 0 || q === 3 ? bw + 18 : bw) + 6; return { x: x + 6, y: r.y + 6, w, h: r.h - 12 }; };
    const inside = (b, x, y) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
    const logBox = wide ? { x: tbl.x, y: actY0 + 140, w: tbl.w, h: H - (actY0 + 140) - 16 } : { x: 20, y: actY0 + 150, w: W - 40, h: H - (actY0 + 150) - 16 };

    /* ------------------------------------------------------------ state */
    let focus = 0, chart = false, dest = -1, cursorOn = !!ctx.tv, log = [], anim = null, ended = false, profitBest = 0;
    const NROWS = GOODS.length + ACTIONS.length;
    const fmt = (v) => Math.round(v).toLocaleString();
    function hud() { ctx.hud({ Day: `${s.day}/${s.days}`, Gold: fmt(s.gold), Worth: fmt(worth(s)) }); }
    function note(t, say = true) { log.unshift(t); log = log.slice(0, 6); if (say) ctx.announce(t); ctx.dirty(); }
    const goodWord = (k) => GOODS[k].name.toLowerCase();
    function describeGood(k) {
      const tag = priceTag(k);
      return `${GOODS[k].name}: buy ${buyPrice(s, k)}, sell ${sellPrice(s, k)}${tag ? ", " + tag.word : ""}. You hold ${s.cargo[k]}${s.cargo[k] ? `, paid about ${avgPaid(s, k)} each` : ""}.`;
    }
    function priceTag(k) {
      const base = s.mid[s.port][k] / GOODS[k].base;
      if (base < 0.8) return { word: "cheap here", shape: "▼", col: ctx.pal.good };
      if (base > 1.25) return { word: "fetches a good price here", shape: "▲", col: ctx.pal.warn };
      return null;
    }
    function describeRow(i) {
      if (i < GOODS.length) return describeGood(i);
      const a = ACTIONS[i - GOODS.length][0];
      if (a === "upgrade") return s.upgrades >= MAX_UPGRADES ? "Hold fully upgraded." : `Bigger hold: plus ${HOLD_STEP} space for ${upgradeCost(s)} gold.`;
      if (a === "wait") return s.day >= s.days ? "Last day: you can't wait any longer." : "Wait a day in port while prices drift.";
      if (a === "sail") return canSailAnywhere(s) ? "Set sail: choose a harbour." : "No harbour is close enough before the season ends.";
      return `End the voyage now: sell your cargo and count your gold. Goal ${fmt(goal)}.`;
    }
    function situation() {
      return `Day ${s.day} of ${s.days} in ${PORTS[s.port].name}. Gold ${fmt(s.gold)}. Hold ${used(s)} of ${s.hold}. ${GOODS.map((g, k) => describeGood(k)).join(" ")}`;
    }
    const busy = () => !!anim || ended;
    function changed() { hud(); ctx.save(); ctx.dirty(); }

    function doBuy(k, qty) {
      if (busy()) return;
      if (qty === "max") qty = maxBuy(s, k);
      if (!qty || qty > maxBuy(s, k)) { ctx.sfx("error"); ctx.announce(room(s) ? `Not enough gold for ${goodWord(k)}.` : "Your hold is full."); return; }
      const paid = buy(s, k, qty);
      ctx.sfx("coin");
      note(`Bought ${qty} ${goodWord(k)} for ${fmt(paid)}. Gold ${fmt(s.gold)}, hold ${used(s)} of ${s.hold}.`);
      changed();
    }
    function doSell(k, qty) {
      if (busy()) return;
      if (qty === "all") qty = s.cargo[k];
      if (!qty || qty > s.cargo[k]) { ctx.sfx("error"); ctx.announce(`You have no ${goodWord(k)} to sell.`); return; }
      const cost = avgPaid(s, k) * qty, got = sell(s, k, qty);
      if (got - cost > profitBest) profitBest = got - cost;
      if (got - cost >= 500) ctx.badge("haul");
      ctx.sfx("coin", { pitch: 1.2 });
      note(`Sold ${qty} ${goodWord(k)} for ${fmt(got)}${cost ? ` (${got >= cost ? "profit" : "loss"} ${fmt(Math.abs(got - cost))})` : ""}. Gold ${fmt(s.gold)}.`);
      changed();
    }
    function act(a) {
      if (busy()) return;
      if (a === "upgrade") {
        if (s.upgrades >= MAX_UPGRADES) { ctx.sfx("error"); ctx.announce("Your hold is as big as it gets."); return; }
        const c = upgradeCost(s);
        if (!upgrade(s)) { ctx.sfx("error"); ctx.announce(`A bigger hold costs ${c} gold.`); return; }
        ctx.sfx("power");
        if (s.upgrades === MAX_UPGRADES) ctx.badge("hold");
        note(`The shipwright fits a bigger hold for ${c} gold: ${s.hold} spaces now.`);
        changed();
      } else if (a === "wait") {
        if (!wait(s)) { ctx.sfx("error"); ctx.announce("It's the last day of the season."); return; }
        ctx.sfx("tick");
        note(`You wait a day in ${PORTS[s.port].name}. Day ${s.day} of ${s.days}.`);
        changed();
      } else if (a === "sail") {
        if (!canSailAnywhere(s)) { ctx.sfx("error"); ctx.announce("No harbour is close enough before the season ends. Sell up and end the voyage."); return; }
        chart = true; dest = nearestDest(0);
        ctx.sfx("select");
        ctx.announce(`Choose a harbour. ${destText(dest)}. Left and right to choose, OK to sail, Back to stay.`);
        ctx.dirty();
      } else if (a === "finish") endVoyage();
    }
    const reachable = (p) => p !== s.port && s.day + sailDays(s.port, p) <= s.days;
    function nearestDest(dir) {
      const order = PORTS.map((_, p) => p).filter(reachable);
      if (!order.length) return -1;
      if (dest < 0 || !order.includes(dest)) return order[0];
      return order[(order.indexOf(dest) + dir + order.length) % order.length];
    }
    const destText = (p) => (p < 0 ? "No harbour in reach" : `${PORTS[p].name}, ${sailDays(s.port, p)} day${sailDays(s.port, p) === 1 ? "" : "s"} away. ${GOODS.map((g, k) => (s.cargo[k] ? `${g.name} sells for about ${sellPrice(s, k, p)} there` : null)).filter(Boolean).join(", ")}`);
    function setSail(p) {
      if (busy() || !reachable(p)) { ctx.sfx("error"); return; }
      const fromP = s.port, d0 = s.day;
      const r = sail(s, p);
      if (!r.ok) { ctx.sfx("error"); return; }
      chart = false; dest = -1;
      anim = { from: fromP, to: p, t: 0, dur: ctx.reducedMotion ? 0.01 : Math.min(2.2, 0.6 + r.days * 0.35) };
      ctx.sfx("whoosh");
      const evs = r.events.map((e) => e.text);
      note(`Sailed to ${PORTS[p].name} in ${s.day - d0} day${s.day - d0 === 1 ? "" : "s"}. Day ${s.day} of ${s.days}.${evs.length ? " " + evs.join(" ") : ""}`);
      changed();
    }
    function endVoyage() {
      if (ended) return;
      const gold = finish(s);
      ended = true;
      const won = gold >= goal;
      if (won) ctx.badge("goal");
      if (gold >= 4000) ctx.badge("rich");
      ctx.sfx(won ? "win" : "lose");
      ctx.announce(`The season is over. You finish with ${fmt(gold)} gold.${won ? " Goal reached!" : ` The goal was ${fmt(goal)}.`}`, { assertive: true });
      hud(); ctx.save();
      ctx.later(() => ctx.end({ won, score: gold, title: won ? "A fine season's trading!" : "The season is over", detail: `${fmt(gold)} gold · goal ${fmt(goal)} · hold ${s.hold}` }), ctx.reducedMotion ? 400 : 900);
    }
    function hint() {
      const b = bestRun(s);
      if (!b) { ctx.announce(s.cargo.some((q) => q) ? "Sell what you carry where it fetches the most." : "No good run from here right now. Try waiting a day."); ctx.sfx("select"); return; }
      note(`Tip: buy ${goodWord(b.k)} here (${buyPrice(s, b.k)}), sail to ${PORTS[b.to].name} (${b.days} day${b.days === 1 ? "" : "s"}) and sell for about ${sellPrice(s, b.k, b.to)}.`);
      ctx.sfx("select");
    }

    hud();
    if (!saved) note(`You start in ${PORTS[s.port].name} with ${fmt(s.gold)} gold and an empty hold of ${s.hold}. Goal: ${fmt(goal)} gold in ${s.days} days.`);

    return {
      get animating() { return !!anim || cursorOn || chart; },
      update(dt) {
        if (anim) { anim.t += dt / anim.dur; if (anim.t >= 1) { anim = null; if (s.day >= s.days && !canSailAnywhere(s)) note("This is the last day of the season. Sell up and end the voyage."); ctx.dirty(); } }
      },
      button(b, p, repeat) {
        if (busy()) return;
        cursorOn = true;
        if (chart) {
          if (b === "left" || b === "up") { dest = nearestDest(-1); ctx.sfx("move"); ctx.announce(destText(dest)); }
          else if (b === "right" || b === "down") { dest = nearestDest(1); ctx.sfx("move"); ctx.announce(destText(dest)); }
          else if (b === "a" && !repeat) setSail(dest);
          else if (b === "b" && !repeat) { chart = false; ctx.sfx("flip"); ctx.announce("Staying in port."); }
          ctx.dirty();
          return;
        }
        if (b === "up" || b === "down") { focus = (focus + (b === "up" ? -1 : 1) + NROWS) % NROWS; ctx.sfx("move"); ctx.announce(describeRow(focus)); ctx.dirty(); return; }
        if (b === "c" && !repeat) { hint(); return; }
        if (focus < GOODS.length) {
          if (b === "right") doBuy(focus, 1);
          else if (b === "left") doSell(focus, 1);
          else if (b === "a" && !repeat) doBuy(focus, "max");
          else if (b === "b" && !repeat) doSell(focus, "all");
        } else if (b === "a" && !repeat) act(ACTIONS[focus - GOODS.length][0]);
      },
      key(e) {
        const k = e.key.toLowerCase();
        if (k === "i") { ctx.announce(situation(), { assertive: true }); return true; }
        if (k === "h") { hint(); return true; }
        if (k === "s" && !chart) { act("sail"); return true; }
        if (k === "w") { act("wait"); return true; }
        if (/^[1-5]$/.test(k) && chart) { setSail(Number(k) - 1); return true; }
        return false;
      },
      pointer(type, x, y) {
        if (type !== "down" || busy()) return;
        cursorOn = false;
        // ports on the chart
        for (let p = 0; p < PORTS.length; p++) {
          const [px, py] = portXY(p);
          if (Math.hypot(x - px, y - py) < 34) {
            if (p === s.port) { ctx.announce(`You are in ${PORTS[p].name}.`); return; }
            if (!reachable(p)) { ctx.sfx("error"); ctx.announce(`${PORTS[p].name} is too far before the season ends.`); return; }
            if (chart && dest === p) { setSail(p); return; }
            chart = true; dest = p; ctx.sfx("select"); ctx.announce(`${destText(p)}. Tap again or press Sail to go.`); ctx.dirty();
            return;
          }
        }
        if (chart) {
          const sb = sailBtn();
          if (sb && inside(sb, x, y)) { setSail(dest); return; }
          if (inside(cancelBtn(), x, y)) { chart = false; ctx.dirty(); return; }
        }
        for (let k = 0; k < GOODS.length; k++) for (let j = 0; j < 4; j++) if (inside(goodBtn(k, j), x, y)) {
          focus = k;
          const id = BTN[j][0];
          if (id === "sellall") doSell(k, "all"); else if (id === "sell") doSell(k, 1); else if (id === "buy") doBuy(k, 1); else doBuy(k, "max");
          return;
        }
        for (let a = 0; a < ACTIONS.length; a++) if (inside(actRect(a), x, y)) { focus = GOODS.length + a; act(ACTIONS[a][0]); return; }
      },
      serialize: () => (ended ? null : { s }),
      get debug() { return { s, focus, chart, dest, anim: !!anim, ended, goal, ports: PORTS.map((_, p) => portXY(p)), goodBtn: GOODS.map((_, k) => BTN.map((_, j) => goodBtn(k, j))), acts: ACTIONS.map((_, a) => actRect(a)), sail: sailBtn() }; },
      draw(g) { drawAll(g); },
    };

    function sailBtn() { if (!chart || dest < 0) return null; return { x: map.x + map.w - 230, y: map.y + map.h - 66, w: 210, h: 52 }; }
    function cancelBtn() { return { x: map.x + 16, y: map.y + map.h - 66, w: 120, h: 52 }; }

    /* ------------------------------------------------------------ draw */
    function drawAll(g) {
      const t = performance.now() / 1000;
      g.fillStyle = "#f3ead7"; g.fillRect(0, 0, W, H);
      // header
      text(g, `Day ${s.day} / ${s.days}`, 24, 36, { size: fz(22), color: "#3b2a14", align: "left", weight: 800 });
      text(g, `${fmt(s.gold)} gold`, W / 2, 36, { size: fz(24), color: "#3b2a14", weight: 800 });
      text(g, `Goal ${fmt(goal)}`, W - 24, 36, { size: fz(18), color: "#6b5434", align: "right" });
      // the sea chart
      fillRR(g, map.x, map.y, map.w, map.h, 18, "#7fb7d6");
      g.save(); rr(g, map.x, map.y, map.w, map.h, 18).clip();
      if (!ctx.reducedMotion && !ctx.lowFx) { g.strokeStyle = "rgba(255,255,255,.18)"; g.lineWidth = 2; for (let k = 0; k < 9; k++) { const yy = map.y + 20 + k * (map.h / 9), xx = map.x + ((k * 97 + t * 14) % map.w); g.beginPath(); g.moveTo(xx, yy); g.quadraticCurveTo(xx + 12, yy - 6, xx + 24, yy); g.stroke(); } }
      // routes from here
      for (let p = 0; p < PORTS.length; p++) {
        if (p === s.port) continue;
        const [x0, y0] = portXY(s.port), [x1, y1] = portXY(p), ok = reachable(p);
        g.strokeStyle = chart && dest === p ? "#1d3b5a" : ok ? "rgba(29,59,90,.45)" : "rgba(29,59,90,.15)";
        g.lineWidth = chart && dest === p ? 4 : 2; g.setLineDash([8, 7]);
        g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.setLineDash([]);
        text(g, `${sailDays(s.port, p)}d`, (x0 + x1) / 2, (y0 + y1) / 2 - 10, { size: fz(14), color: ok ? "#1d3b5a" : "rgba(29,59,90,.4)", weight: 700 });
      }
      for (let p = 0; p < PORTS.length; p++) {
        const [x, y] = portXY(p), here = p === s.port, pick = chart && dest === p;
        circle(g, x, y, 22, "#d9c08f"); circle(g, x, y, 14, here ? "#b5442e" : "#8a6a3a");
        g.fillStyle = "#fff"; g.fillRect(x - 3, y - 10, 6, 14);
        if (pick) { g.strokeStyle = "#1d3b5a"; g.lineWidth = 4; g.beginPath(); g.arc(x, y, 28, 0, TAU); g.stroke(); }
        if (pick && (cursorOn || ctx.tv)) focusRing(g, x - 32, y - 32, 64, 64, "#1d3b5a", t, 32);
        text(g, `${p + 1} · ${PORTS[p].name}`, x, y + 38, { size: fz(15), color: "#11263a", weight: 700, shadow: "rgba(255,255,255,.6)" });
      }
      // the ship
      let sx, sy;
      if (anim) { const [x0, y0] = portXY(anim.from), [x1, y1] = portXY(anim.to), k = Math.min(1, anim.t); const e = k * k * (3 - 2 * k); sx = x0 + (x1 - x0) * e; sy = y0 + (y1 - y0) * e; }
      else { [sx, sy] = portXY(s.port); sx += 26; sy -= 22; }
      drawShip(g, sx, sy);
      g.restore();
      if (chart) {
        const sb = sailBtn(), cb = cancelBtn();
        if (sb) { fillRR(g, sb.x, sb.y, sb.w, sb.h, 14, "#1d3b5a"); text(g, `Sail to ${PORTS[dest].name.split(" ")[0]}`, sb.x + sb.w / 2, sb.y + sb.h / 2, { size: fz(18), color: "#fff" }); }
        fillRR(g, cb.x, cb.y, cb.w, cb.h, 14, "rgba(29,59,90,.6)"); text(g, "Stay", cb.x + cb.w / 2, cb.y + cb.h / 2, { size: fz(18), color: "#fff" });
      }
      // market table
      text(g, `${PORTS[s.port].name} market`, tbl.x, tbl.y + 12, { size: fz(20), color: "#3b2a14", align: "left", weight: 800 });
      text(g, `Hold ${used(s)} / ${s.hold}`, tbl.x + tbl.w, tbl.y + 12, { size: fz(17), color: "#3b2a14", align: "right" });
      GOODS.forEach((gd, k) => {
        const r = goodRow(k), foc = (cursorOn || ctx.tv) && !chart && focus === k;
        fillRR(g, r.x, r.y, r.w, r.h, 12, foc ? "#fff7e2" : "rgba(255,255,255,.55)");
        if (foc) { g.strokeStyle = "#1d4fbf"; g.lineWidth = 3; rr(g, r.x, r.y, r.w, r.h, 12).stroke(); }
        const col = ctx.pal.series[k];
        text(g, GOOD_ICON[k], r.x + 20, r.y + r.h / 2, { size: fz(22), color: col, weight: 800 });
        text(g, gd.name, r.x + 40, r.y + r.h / 2 - 9, { size: fz(18), color: "#3b2a14", align: "left", weight: 700 });
        text(g, `hold ${s.cargo[k]}`, r.x + 40, r.y + r.h / 2 + 12, { size: fz(14), color: "#6b5434", align: "left" });
        const px = r.x + (wide ? 150 : 140);
        text(g, `buy ${buyPrice(s, k)}`, px, r.y + r.h / 2 - 9, { size: fz(16), color: "#3b2a14", align: "left" });
        text(g, `sell ${sellPrice(s, k)}`, px, r.y + r.h / 2 + 12, { size: fz(16), color: "#3b2a14", align: "left" });
        const tag = priceTag(k);
        if (tag) text(g, tag.shape, px + 78, r.y + r.h / 2, { size: fz(18), color: tag.col === ctx.pal.warn ? "#b07800" : tag.col, weight: 800 });
        for (let j = 0; j < 4; j++) {
          const bt = goodBtn(k, j), off = (j < 2 && !s.cargo[k]) || (j >= 2 && !maxBuy(s, k));
          fillRR(g, bt.x, bt.y, bt.w, bt.h, 10, off ? "rgba(59,42,20,.15)" : j < 2 ? "#8a5a2b" : "#2f6b3a");
          text(g, BTN[j][1], bt.x + bt.w / 2, bt.y + bt.h / 2, { size: fz(15), color: off ? "rgba(59,42,20,.45)" : "#fff", weight: 700 });
        }
      });
      ACTIONS.forEach(([id, label], a) => {
        const r = actRect(a), foc = (cursorOn || ctx.tv) && !chart && focus === GOODS.length + a;
        const off = (id === "upgrade" && (s.upgrades >= MAX_UPGRADES || s.gold < upgradeCost(s))) || (id === "wait" && s.day >= s.days) || (id === "sail" && !canSailAnywhere(s));
        const hot = id === "finish" && s.day >= s.days && !canSailAnywhere(s);
        fillRR(g, r.x, r.y, r.w, r.h, 12, hot ? "#b5442e" : off ? "rgba(59,42,20,.15)" : "#3b5a7a");
        if (foc) { g.strokeStyle = "#1d4fbf"; g.lineWidth = 4; rr(g, r.x - 3, r.y - 3, r.w + 6, r.h + 6, 14).stroke(); }
        const sub = id === "upgrade" ? (s.upgrades >= MAX_UPGRADES ? "full size" : `+${HOLD_STEP} · ${upgradeCost(s)}g`) : id === "finish" ? `worth ${fmt(worth(s))}` : "";
        text(g, label, r.x + r.w / 2, r.y + r.h / 2 - (sub ? 9 : 0), { size: fz(17), color: off ? "rgba(59,42,20,.5)" : "#fff", weight: 700 });
        if (sub) text(g, sub, r.x + r.w / 2, r.y + r.h / 2 + 12, { size: fz(13), color: off ? "rgba(59,42,20,.5)" : "#e8eef5" });
      });
      // ship's log
      if (logBox.h > 40) {
        fillRR(g, logBox.x, logBox.y, logBox.w, logBox.h, 12, "rgba(59,42,20,.08)");
        text(g, "Ship's log", logBox.x + 14, logBox.y + 18, { size: fz(15), color: "#6b5434", align: "left", weight: 800 });
        let yy = logBox.y + 42;
        for (const line of log) { yy = wrap(g, line, logBox.x + 14, yy, logBox.w - 28, fz(14), line === log[0] ? "#3b2a14" : "rgba(59,42,20,.6)"); if (yy > logBox.y + logBox.h - 10) break; }
      }
    }
    function drawShip(g, x, y) {
      g.fillStyle = "#6b4426"; g.beginPath(); g.moveTo(x - 18, y); g.lineTo(x + 18, y); g.lineTo(x + 12, y + 9); g.lineTo(x - 12, y + 9); g.closePath(); g.fill();
      g.fillStyle = "#3b2a14"; g.fillRect(x - 1.5, y - 26, 3, 26);
      g.fillStyle = "#fffaf0"; g.beginPath(); g.moveTo(x + 2, y - 24); g.lineTo(x + 16, y - 6); g.lineTo(x + 2, y - 6); g.closePath(); g.fill();
      g.beginPath(); g.moveTo(x - 2, y - 20); g.lineTo(x - 13, y - 6); g.lineTo(x - 2, y - 6); g.closePath(); g.fill();
    }
    function wrap(g, str, x, y, w, size, color) {
      g.font = `600 ${size}px system-ui, sans-serif`;
      const words = str.split(" ");
      let line = "";
      for (const wd of words) {
        const tst = line ? line + " " + wd : wd;
        if (g.measureText(tst).width > w && line) { text(g, line, x, y, { size, color, align: "left", weight: 600 }); y += size + 6; line = wd; }
        else line = tst;
      }
      if (line) { text(g, line, x, y, { size, color, align: "left", weight: 600 }); y += size + 10; }
      return y;
    }
  },
};
