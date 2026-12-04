// Live TV: always-on channels (Pluto TV style) made from public-domain and
// Creative Commons films. The programme comes from the clock (channels.js),
// so everyone sees the same thing at the same time — with a guide grid.
import { h, fmt, dialog, device } from "../../core/core.js";
import { isKids, watchHref } from "../ctx.js";
import { channelsFor, programAt, programsBetween, upNext, channelNumber } from "../channels.js";
import { guideWindow, guideCells } from "../m3u.js";
import { thumbURL } from "../sources/archive.js";
import { vi, pageHead } from "../ui.js";

const hhmm = (t) => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
export const channelHref = (id) => watchHref("channel", id);

export function livePage(_, query) {
  const list = channelsFor({ kids: isKids() });
  let view = query.view || sessionStorage.getItem("fv.liveview") || (device.form === "phone" ? "list" : "guide");
  let shift = 0; // guide window offset in half hours
  const body = h("div.live-body");
  const segBtn = (v, icn, l) => h("button.chip" + (view === v ? ".on" : ""), { type: "button", "aria-pressed": String(view === v), onclick: () => { view = v; try { sessionStorage.setItem("fv.liveview", v); } catch {} seg.querySelectorAll(".chip").forEach((c) => c.classList.toggle("on", c.dataset.v === v)); draw(); }, dataset: { v } }, vi(icn), l);
  const seg = h("div.seg", segBtn("guide", "grid", "Guide"), segBtn("list", "listView", "Channels"));
  const root = h("div.page.live-page",
    pageHead("Live TV", seg),
    h("p.muted", "Always-on channels of public-domain classics and open movies. Tune in any time: everyone watching a channel sees the same thing at the same moment. Channel up / down (or Page Up / Down) to surf."),
    body,
    h("p.muted.small.credits", "Every programme is a public-domain or Creative Commons film from the Internet Archive. The schedule is worked out on your device from the clock; nothing is tracked."));

  function nowCard(ch) {
    const p = programAt(ch);
    const nx = upNext(ch, Date.now(), 1)[0];
    const pct = Math.min(100, ((Date.now() - p.start) / (p.stop - p.start)) * 100);
    return h("a.live-card", { href: channelHref(ch.id), style: { "--ch": ch.color }, "aria-label": `Channel ${channelNumber(list, ch.id)} ${ch.name}: now ${p.title}` },
      h("div.live-art", h("img", { src: thumbURL(p.item.id), alt: "", loading: "lazy", referrerpolicy: "no-referrer" }), h("span.live-badge", h("i"), "LIVE"), h("span.live-num", String(channelNumber(list, ch.id)))),
      h("div.live-meta",
        h("div.live-ch", ch.name),
        h("div.live-now.ellipsis", p.title),
        h("div.ch-prog", h("i", { style: { width: pct + "%" } })),
        h("div.muted.small.ellipsis", `${hhmm(p.start)}–${hhmm(p.stop)}` + (nx ? ` · Next: ${nx.title}` : ""))));
  }
  function drawList() {
    body.replaceChildren(h("div.live-grid", list.map(nowCard)));
  }
  function drawGuide() {
    const now = Date.now();
    const base = guideWindow(now, 3);
    const win = { start: base.start + shift * 1800000, end: base.end + shift * 1800000 };
    const span = win.end - win.start;
    const ticks = [];
    for (let t = win.start; t < win.end; t += 1800000) ticks.push(h("span.g-tick", { style: { left: ((t - win.start) / span) * 100 + "%" } }, hhmm(t)));
    const nowIn = now >= win.start && now < win.end;
    const nowLeft = ((now - win.start) / span) * 100 + "%";
    const nav = h("div.row.wrap.live-nav",
      h("button.btn.ghost.sm", { type: "button", disabled: shift <= 0, onclick: () => { shift = Math.max(0, shift - 3); draw(); } }, vi("prev"), "Earlier"),
      h("span.muted.small", `${new Date(win.start).toLocaleDateString([], { weekday: "short" })} ${hhmm(win.start)} – ${hhmm(win.end)}`),
      h("button.btn.ghost.sm", { type: "button", disabled: shift >= 42, onclick: () => { shift = Math.min(42, shift + 3); draw(); } }, "Later", vi("next")),
      shift ? h("button.btn.ghost.sm", { type: "button", onclick: () => { shift = 0; draw(); } }, "Now") : null);
    const grid = h("div.guide.live-guide", { role: "grid", "aria-label": "Live TV guide" },
      h("div.g-row.g-head", h("div.g-ch"), h("div.g-line", ...ticks, nowIn ? h("span.g-now", { style: { left: nowLeft } }) : null)),
      ...list.map((ch) => h("div.g-row", { role: "row" },
        h("a.g-ch", { href: channelHref(ch.id), title: ch.name, style: { "--ch": ch.color } }, h("span.live-numbox", String(channelNumber(list, ch.id))), h("span.ellipsis", ch.name)),
        h("div.g-line", ...guideCells(programsBetween(ch, win.start, win.end, 60), win).map((p) => h("button.g-cell" + (p.start <= now && now < p.stop ? ".on" : ""), {
          type: "button", style: { left: p.left * 100 + "%", width: `calc(${p.width * 100}% - 2px)` }, title: `${hhmm(p.start)}–${hhmm(p.stop)} ${p.title}`,
          onclick: () => progDialog(ch, p) }, h("strong.ellipsis", p.title), h("span.ellipsis", `${hhmm(p.start)}–${hhmm(p.stop)}`))), nowIn ? h("span.g-now", { style: { left: nowLeft } }) : null))));
    body.replaceChildren(nav, grid);
  }
  function progDialog(ch, p) {
    const now = Date.now();
    const live = p.start <= now && now < p.stop;
    const soon = p.start > now;
    dialog({
      title: p.title,
      body: h("div.stack",
        h("img.prog-art", { src: thumbURL(p.item.id), alt: "", referrerpolicy: "no-referrer" }),
        h("p.muted", `${channelNumber(list, ch.id)} ${ch.name} · ${new Date(p.start).toLocaleDateString([], { weekday: "short" })} ${hhmm(p.start)}–${hhmm(p.stop)} · ${fmt.time(p.item.dur)}`),
        soon ? h("p.small", `Starts in ${fmt.duration(Math.round((p.start - now) / 1000))}. Or watch it now, on demand:`) : null),
      actions: [
        { label: "Close", value: null },
        { label: "Watch from the start", value: () => { location.hash = watchHref("archive", p.item.id, p.item.ep).slice(1); } },
        live ? { label: "Watch live", primary: true, value: () => { location.hash = channelHref(ch.id).slice(1); } } : { label: "Details", primary: true, value: () => { location.hash = `/item/archive/${encodeURIComponent(p.item.id)}`; } },
      ],
    });
  }
  function draw() { if (view === "guide") drawGuide(); else drawList(); }
  draw();
  const t = setInterval(() => { if (!root.isConnected) clearInterval(t); else if (!document.querySelector(".backdrop")) draw(); }, 30000);
  return root;
}

// "Live now" shelf for the home page.
export function liveShelf() {
  const list = channelsFor({ kids: isKids() });
  if (!list.length) return null;
  const row = h("div.shelf.live-shelf");
  const sec = h("section.shelf-sec", h("div.section", h("h2", "Live now"), h("a.small", { href: "#/live" }, "Guide")), row);
  const draw = () => {
    row.replaceChildren(...list.map((ch) => {
      const p = programAt(ch);
      const pct = Math.min(100, ((Date.now() - p.start) / (p.stop - p.start)) * 100);
      return h("a.tile.live-tile", { href: channelHref(ch.id), title: `${ch.name}: ${p.title}` },
        h("div.art", { style: "--ratio:16/9" }, h("img", { src: thumbURL(p.item.id), alt: "", loading: "lazy", referrerpolicy: "no-referrer" }), h("span.live-badge", h("i"), "LIVE"), h("span.prog", { style: { width: pct + "%" } })),
        h("div.title", ch.name), h("div.sub", p.title));
    }));
  };
  draw();
  const t = setInterval(() => { if (!sec.isConnected) clearInterval(t); else draw(); }, 60000);
  return sec;
}
