// TV remote, keyboard and game controller polish:
// - number keys 0-9 jump to 0 %-90 % of the song (remotes have digits too);
// - the four colour keys of TV remotes: red = like, green = queue,
//   yellow = full-screen lyrics, blue = shuffle;
// - Channel up / down = next / previous (handy for radio station lists);
// - controller L3 = shuffle, R3 = mute (core maps the other buttons);
// - "Jump to a time" takes "1:23", "50%", "+30" or "-15".
import { shortcut, toast, promptDialog, gamepadMap, fmt } from "../core/core.js";
import * as P from "./player.js";
import { isStream } from "./store.js";
import { toggleLike, go } from "./ui.js";
import { digitSeek, parseSeekTarget } from "./playmath.js";

const OWN_KEYS = new Set(["quiz", "studio", "dj", "tools"]); // screens that use digits themselves
const free = () => !OWN_KEYS.has(document.documentElement.dataset.route || "");
const seekable = () => { const t = P.player.current; return !!t && !isStream(t); };

for (let d = 0; d <= 9; d++) {
  shortcut(String(d), d === 0 ? "Jump to the start (1-9: 10 %-90 %)" : "", () => {
    if (!seekable()) return;
    const { duration } = P.times();
    const at = digitSeek(d, duration);
    if (at != null) { P.seek(at); toast(`${d * 10} % · ${fmt.time(at)}`, { ms: 900, id: "digit-seek" }); }
  }, { when: free });
}

export async function jumpTo(input) {
  if (!seekable()) return toast(P.player.current ? "Live radio can't be jumped in." : "Nothing is playing.");
  const { time, duration } = P.times();
  let q = input;
  if (q == null || !String(q).trim()) {
    q = await promptDialog("Jump to a time", { label: `Time, e.g. 1:23, 50% or +30 (song length ${fmt.time(duration)})`, value: "", okLabel: "Jump" });
    if (q == null) return;
  }
  const at = parseSeekTarget(q, duration, time);
  if (at == null) return toast(`"${q}" isn't a time FreeMusic understands. Try 1:23, 50% or +30.`);
  P.seek(at);
  toast("Jumped to " + fmt.time(at), { ms: 1200 });
}

// TV remote keys (browsers on TVs send these key names).
addEventListener("keydown", (e) => {
  const t = e.target;
  if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
  const k = e.key;
  const act = {
    ColorF0Red: () => { if (P.player.current) { toggleLike(P.player.current); } },
    ColorF1Green: () => go("#/now?tab=queue"),
    ColorF2Yellow: () => P.player.current && import("./karaoke.js").then((m) => m.openKaraoke()),
    ColorF3Blue: () => { P.setShuffle(!P.player.shuffle); toast(P.player.shuffle ? "Shuffle on" : "Shuffle off", { ms: 1200 }); },
    ChannelUp: () => P.next(),
    ChannelDown: () => P.prev(),
  }[k];
  if (act) { e.preventDefault(); act(); }
});

// Controller stick clicks.
gamepadMap[10] = () => { P.setShuffle(!P.player.shuffle); toast(P.player.shuffle ? "Shuffle on" : "Shuffle off", { ms: 1200 }); };
gamepadMap[11] = () => toast(P.toggleMute() ? "Muted" : "Sound on", { ms: 1200 });
