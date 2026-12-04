// Text helpers for the snippets and typing-test tools.

// Fill {date} {time} {datetime} {weekday} {clipboard} {ask:Label} in a snippet.
export function fillSnippet(text, { now = new Date(), clipboard = "", answers = {}, locale } = {}) {
  return String(text).replace(/\{(date|time|datetime|weekday|clipboard|ask:([^}]+))\}/g, (m, k, label) => {
    if (label != null) return answers[label.trim()] ?? "";
    if (k === "date") return now.toLocaleDateString(locale);
    if (k === "time") return now.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
    if (k === "datetime") return now.toLocaleString(locale, { dateStyle: "medium", timeStyle: "short" });
    if (k === "weekday") return now.toLocaleDateString(locale, { weekday: "long" });
    if (k === "clipboard") return clipboard;
    return m;
  });
}
export const askLabels = (text) => [...new Set([...String(text).matchAll(/\{ask:([^}]+)\}/g)].map((m) => m[1].trim()))];

// Typing results: WPM counts correct characters / 5 per minute.
// net = (all typed / 5 − uncorrected errors) per minute, never below 0.
export function typingStats(typed, target, ms) {
  typed = String(typed ?? ""); target = String(target ?? "");
  if (!(ms > 0)) ms = 0;
  let correct = 0;
  for (let i = 0; i < typed.length; i++) if (typed[i] === target[i]) correct++;
  const min = ms / 60000;
  const r1 = (x) => Math.round(x * 10) / 10;
  return {
    typed: typed.length, correct, errors: typed.length - correct,
    wpm: min > 0 ? r1(correct / 5 / min) : 0,
    raw: min > 0 ? r1(typed.length / 5 / min) : 0,
    net: min > 0 ? r1(Math.max(0, (typed.length / 5 - (typed.length - correct)) / min)) : 0,
    accuracy: typed.length ? Math.round((correct / typed.length) * 100) : 100,
  };
}

export const COMMON_WORDS = `the be to of and a in that have it for not on with he as you do at this but his by from they we say her she or an will my one all would there their what so up out if about who get which go me when make can like time no just him know take people into year your good some could them see other than then now look only come its over think also back after use two how our work first well way even new want because any these give day most us great man find here thing many right long little where much through
small own last while still place world house home hand school city night water story fact month lot room mother area money point line answer letter open bring early music river table light voice paper ready happy green plant garden window market simple weather follow better travel always friend change number question study picture between under clear across moment real minute strong carry learn listen dance smile winter summer morning yellow orange purple bread apple coffee train bridge island forest mountain ocean planet rocket engine kitchen pencil basket jacket candle ladder button pocket ticket thunder rabbit turtle castle dragon`.split(/\s+/);

// Original practice passages (written for FreeTools).
export const PASSAGES = [
  "A quiet morning is the best time to learn something new. Make a cup of tea, open a window, and let the day start slowly before the world gets loud.",
  "The little red boat drifted past the harbour lights while the gulls argued over the last of the fishing nets. Nobody on the pier was in a hurry.",
  "Good tools do one job well and then get out of the way. They start fast, work offline, and never ask you to sign up before you can use them.",
  "Practice a little every day. Accuracy comes first; speed follows on its own once your fingers know where every key lives without looking down.",
  "On the hill above the village there is an old stone wall, and on clear nights you can sit there and count more stars than you have names for.",
  "Seven bright kites climbed into the windy sky over the park, their tails dancing as the children ran below, laughing and pulling on the strings.",
];
