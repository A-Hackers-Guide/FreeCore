// TV dashboard place cycling: move to the next saved place once a minute.
// Round 6 restarted the minute on every redraw (a forecast update redraws
// the TV), so a place whose data kept arriving never moved on, and a timer
// that fired while the screen was hidden was lost for good. This keeps one
// deadline per place across redraws and, when hidden at the deadline, steps
// as soon as the screen is visible again. Timers are injectable for tests.

export function makeCycler({ every = 60e3, now = () => Date.now(), setT = (f, ms) => setTimeout(f, ms), clearT = (t) => clearTimeout(t),
  visible = () => true, onVisible = null, step } = {}) {
  let timer = 0, due = 0, placeId = null, waiting = false, enabled = false;
  const fire = () => {
    timer = 0;
    if (!enabled) return;
    if (!visible()) { waiting = true; return; }
    due = 0; placeId = null;
    step();
  };
  const arm = () => {
    clearT(timer);
    timer = setT(fire, Math.max(0, due - now()));
  };
  onVisible?.(() => { if (waiting && enabled) { waiting = false; fire(); } });
  return {
    // Called on every TV redraw: on = cycling wanted (and ≥ 2 places), id = place shown.
    sync(on, id) {
      enabled = !!on;
      if (!enabled) { clearT(timer); timer = 0; due = 0; waiting = false; placeId = null; return; }
      if (id !== placeId || !due) { placeId = id; due = now() + every; waiting = false; }
      if (!waiting) arm();
    },
    stop() { enabled = false; clearT(timer); timer = 0; due = 0; waiting = false; placeId = null; },
    get due() { return due; },
    get waiting() { return waiting; },
  };
}
