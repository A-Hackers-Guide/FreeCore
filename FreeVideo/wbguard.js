// Screen time & wellbeing for the watch page: daily limit with a wind-down
// warning, bedtime lock, "Are you still watching?" after N autoplayed
// episodes, and break reminders. Settings live on the profile (p.wb, see
// wellbeing.js); with a PIN on the profile, adding time needs the PIN.
// A gentle guard for families, not a security boundary.
import { h, toast, promptDialog, fmt } from "../core/core.js";
import { S, profiles, pinHash } from "./ctx.js";
import { wbConfig, wbActive, wellbeingCheck, dayKey } from "./wellbeing.js";
import { vi } from "./ui.js";

const SS = { get(k, d) { try { const v = sessionStorage.getItem("fv.wb." + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { sessionStorage.setItem("fv.wb." + k, JSON.stringify(v)); } catch {} } };

// Episodes played back-to-back by autoplay (reset by any interaction).
export const markAutoNext = () => SS.set("autonext", Date.now());
function takeInARow() {
  const auto = SS.get("autonext", 0);
  SS.set("autonext", 0);
  const n = auto && Date.now() - auto < 120000 ? SS.get("inarow", 0) + 1 : 0;
  SS.set("inarow", n);
  return n;
}
const resetInARow = () => SS.set("inarow", 0);

// Continuous watching (survives page changes; a 10-minute gap counts as a break).
function cont() { const c = SS.get("cont", { sec: 0, last: 0 }); if (Date.now() - c.last > 10 * 60000) c.sec = 0; return c; }

async function askPin(profile, why) {
  if (!profile.pin) return true;
  const pin = await promptDialog("Enter the PIN", { label: why, type: "password", okLabel: "OK" });
  if (pin == null) return false;
  if (pinHash(pin) !== profile.pin) { toast("Wrong PIN"); return false; }
  return true;
}

// Attaches the guard to a player. Returns { stop() }.
export function guardPlayer(player) {
  const profile = profiles.current();
  const cfg = wbConfig(profile);
  if (!wbActive(cfg)) return { stop() {} };
  let inARow = takeInARow();
  let warned = SS.get("warned", "");
  let lastTick = performance.now();
  let pending = 0; // watched seconds not yet in the stats

  // On-screen countdown for the last minutes before the limit / bedtime.
  let chip = null, endsAt = 0, chipTimer = 0;
  const showCount = (leftSec, kind) => {
    endsAt = Date.now() + leftSec * 1000;
    if (!chip) {
      chip = h("div.wb-count", { role: "timer", "aria-live": "off" }, vi(kind === "bedtime" ? "sleep" : "timer"), h("span"));
      player.el.append(chip);
      chipTimer = setInterval(() => {
        const s = Math.max(0, Math.round((endsAt - Date.now()) / 1000));
        chip.lastChild.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} ${kind === "bedtime" ? "to bedtime" : "left"}`;
        chip.classList.toggle("last", s <= 60);
      }, 1000);
    }
  };
  const hideCount = () => { if (chip) { clearInterval(chipTimer); chip.remove(); chip = null; } };
  const interact = () => { if (!player.locked) resetInARow(); inARow = 0; };
  player.el.addEventListener("pointerdown", interact);
  player.el.addEventListener("keydown", interact);

  const extraBtns = (kind) => h("div.row.wrap.center",
    ...[15, 30].map((m) => h("button.btn" + (m === 15 ? ".primary" : ".ghost"), { type: "button", onclick: async () => {
      if (!(await askPin(profile, kind === "bedtime" ? "PIN to stay up a little longer" : "PIN to add screen time"))) return;
      if (kind === "bedtime") S.wb.allowBedtime(m); else S.wb.addExtra(dayKey(), m);
      warned = ""; SS.set("warned", "");
      player.unlock(); player.play();
      toast(`${m} more minutes`);
    } }, vi("add"), `${m} more min`)),
    h("a.btn.ghost", { href: "#/" }, "Close"));

  function blockUI(kind) {
    if (player.locked === kind) return;
    if (kind === "bedtime") player.lock("bedtime", vi("sleep"), h("h3", "It's bedtime"), h("p.muted", `Videos are paused until ${cfg.bedTo}. Sleep well!`), extraBtns("bedtime"));
    else player.lock("limit", vi("timer"), h("h3", "That's all for today"), h("p.muted", `Today's screen time (${fmt.duration(cfg.limitMin * 60)}) is used up.`), extraBtns("limit"));
  }

  function check() {
    if (player.destroyed) return stop();
    const now = performance.now();
    const playing = !player.v.paused && !player.v.ended;
    const dt = Math.min(5, (now - lastTick) / 1000);
    lastTick = now;
    const c = cont();
    if (playing) { pending += dt; c.sec += dt; c.last = Date.now(); SS.set("cont", c); }
    const r = wellbeingCheck({ now: new Date(), usedSec: S.wb.today() + (player._watchAcc || 0), cfg, continuousSec: c.sec, inARow, extraMin: S.wb.extra(dayKey()), bedOkUntil: S.wb.bedOkUntil() });
    if (r.block) { hideCount(); blockUI(r.block); return; }
    if (r.warn) showCount(r.warn.leftSec, r.warn.kind); else hideCount();
    if (player.locked === "limit" || player.locked === "bedtime") player.unlock();
    if (r.warn && playing) {
      const mins = Math.max(1, Math.ceil(r.warn.leftSec / 60));
      const tag = r.warn.kind + ":" + dayKey() + ":" + (mins <= 1 ? 1 : "w");
      if (warned !== tag) {
        warned = tag; SS.set("warned", tag);
        const msg = r.warn.kind === "bedtime" ? `Bedtime in ${mins} min` : `${mins} min of screen time left today`;
        player.flash("timer", msg, 4000);
        toast(msg + (mins > 1 ? ". Time to find a good place to stop." : "."));
      }
    }
    if (r.still && playing && !player.locked) {
      player.lock("still", vi("tv"), h("h3", "Are you still watching?"), h("p.muted", `${inARow} episodes have played in a row.`),
        h("div.row.wrap.center",
          h("button.btn.primary", { type: "button", onclick: () => { inARow = 0; resetInARow(); player.unlock(); player.play(); } }, vi("play"), "Keep watching"),
          h("a.btn.ghost", { href: "#/" }, "I'm done")));
      return;
    }
    if (r.breakDue && playing && !player.locked) {
      player.lock("break", vi("sun"), h("h3", "Time for a short break"), h("p.muted", `You've been watching for ${fmt.duration(c.sec)}. Stretch, drink some water and rest your eyes.`),
        h("div.row.wrap.center", h("button.btn.primary", { type: "button", onclick: () => { SS.set("cont", { sec: 0, last: Date.now() }); player.unlock(); player.play(); } }, vi("play"), "Continue")));
    }
  }
  const t = setInterval(check, 5000);
  // Checked straight away too (opening a video at bedtime shows the lock before it starts).
  check();
  const onPlay = () => { lastTick = performance.now(); check(); };
  player.v.addEventListener("play", onPlay);
  function stop() {
    clearInterval(t);
    hideCount();
    player.v.removeEventListener("play", onPlay);
    player.el.removeEventListener("pointerdown", interact);
    player.el.removeEventListener("keydown", interact);
  }
  return { stop };
}

// Can the current profile start a video right now? (for pages that start playback)
export function wbBlockedNow() {
  const cfg = wbConfig(profiles.current());
  if (!wbActive(cfg)) return null;
  return wellbeingCheck({ now: new Date(), usedSec: S.wb.today(), cfg, extraMin: S.wb.extra(dayKey()), bedOkUntil: S.wb.bedOkUntil() }).block;
}
