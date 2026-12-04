// TV remotes and game controllers (no DOM, unit-tested in tests/v7.test.mjs).
// Media keys (play, pause, stop, fast-forward, rewind, track skip) and the
// four colour keys on TV remotes, by key name or by the key codes smart-TV
// browsers send; plus right-stick scrubbing speeds for game controllers.

// Key codes sent by TV browsers that have no key names for these buttons.
const CODES = {
  415: "play", 19: "pause", 10252: "playPause", 179: "playPause", 413: "stop", 178: "stop",
  417: "forward", 412: "rewind", 425: "next", 424: "prev", 176: "next", 177: "prev",
  403: "red", 404: "green", 405: "yellow", 406: "blue", 457: "info",
};
const NAMES = {
  MediaPlay: "play", MediaPause: "pause", MediaPlayPause: "playPause", MediaStop: "stop",
  MediaFastForward: "forward", MediaRewind: "rewind", MediaTrackNext: "next", MediaTrackPrevious: "prev",
  ColorF0Red: "red", ColorF1Green: "green", ColorF2Yellow: "yellow", ColorF3Blue: "blue", Info: "info",
};
// keydown event-like { key, keyCode } -> action name or "".
export function remoteAction(e = {}) {
  if (e.key && NAMES[e.key]) return NAMES[e.key];
  // Only "Unidentified" (or missing) keys fall back to codes: 19 / 176-179 are
  // ordinary keys (Pause/Break, media keys) on computer keyboards with names.
  if ((!e.key || e.key === "Unidentified") && CODES[e.keyCode]) return CODES[e.keyCode];
  return "";
}
// What each action does in the player, for the help text.
export const REMOTE_HELP = [
  ["Play / pause / stop", "media keys"], ["Fast-forward / rewind", "±10 s (hold to keep going)"], ["Next / previous", "next or previous video"],
  ["Red", "subtitles on / off"], ["Green", "audio only"], ["Yellow", "chapters"], ["Blue", "playback speed"], ["Info", "stats for nerds"],
];

// Game controller right stick (x in -1..1) -> seconds of video per second of
// holding: a dead zone, then a curve from 5 s/s up to 120 s/s at full tilt.
export function stickSeekRate(x, { dead = 0.25, min = 5, max = 120 } = {}) {
  const a = Math.abs(+x || 0);
  if (a < dead) return 0;
  const f = Math.min(1, (a - dead) / (1 - dead));
  return Math.sign(x) * (min + (max - min) * f * f);
}
