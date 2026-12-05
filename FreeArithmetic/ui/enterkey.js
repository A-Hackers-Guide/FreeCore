// Enter-key rules for a practice session (pure, so tests can run them in Node).
// One Enter = submit; a second, separate Enter press = "Got it" / "Next".
// The keydown that submitted is still bubbling to the session's document
// handler when the feedback appears, and a held key auto-repeats: neither may
// dismiss the explanation before the learner has seen it.

// Enter in the typed-answer box -> "submit" | "swallow" (eat it, do nothing) | "pass" (leave it alone).
export function answerBoxEnter(e, readOnly) {
  if (!e || e.key !== "Enter") return "pass";
  if (e.isComposing || e.keyCode === 229) return "pass"; // an IME is confirming a candidate
  if (readOnly) return "pass"; // answered: the session handles it (Got it / Next)
  return e.repeat ? "swallow" : "submit";
}

// Enter reaching the session's document keydown handler once a question is
// answered -> "advance" (press Got it / Next) | "swallow" | "pass".
//   answeredAt: performance.now() when the answer was taken; onButton: focus is on a
//   button (its own native Enter activation does the job).
export function sessionEnter(e, { answered, answeredAt = 0, onButton = false } = {}) {
  if (!e || e.key !== "Enter" || !answered) return "pass";
  if (e.repeat) return "swallow"; // also stops a focused Got it button's native click
  if (answeredAt && e.timeStamp <= answeredAt) return "pass"; // the press that submitted
  return onButton ? "pass" : "advance";
}
