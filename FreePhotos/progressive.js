// Progressive editor preview: when a recipe needs the slow CPU pixel stage
// (clarity, sharpening, noise reduction, masks, healing...), the editor asks
// this scheduler for a frame instead of rendering on the main thread. It runs
// a quick low-resolution pass first (shown at once, scaled up), then the full
// preview, both in the pixel worker (pixjob.js), so sliders keep moving.
//
//   const p = makeProgressive({ low, full, show, cancel, drop, onError });
//   p.request({ lowKey, wantFull })   // lowKey: the look being rendered (same look → same key)
//
// low(job) / full(job) → Promise<frame>; show(frame, job, "low" | "full");
// cancel() stops a running full pass (its promise rejects with { cancelled });
// drop(frame) frees a frame nobody will show. Only the newest request counts:
// older ones are skipped, a stale low pass finishes (it is short) and is
// dropped, a stale full pass is cancelled. Pure logic, no DOM: tested in node.
export function makeProgressive({ low, full, show, cancel = () => {}, drop = () => {}, onError = () => {} }) {
  let gen = 0, pending = null, run = null, closed = false;
  let shownKey = null, shownStage = null;

  function request(job) {
    if (closed) return;
    job = { ...job, gen: ++gen };
    pending = job;
    if (run && run.stage === "full") { const r = run; run = null; r.cancelled = true; cancel(); }
    pump();
  }

  async function pump() {
    if (closed || run || !pending) return;
    const job = pending; pending = null;
    const me = { stage: null, cancelled: false };
    run = me;
    try {
      if (shownKey !== job.lowKey) {
        me.stage = "low";
        const f = await low(job);
        if (me.cancelled || closed || job.gen !== gen) { drop(f); return; }
        show(f, job, "low"); shownKey = job.lowKey; shownStage = "low";
      }
      if (job.wantFull && !(shownKey === job.lowKey && shownStage === "full")) {
        me.stage = "full";
        const f = await full(job);
        if (me.cancelled || closed || job.gen !== gen) { drop(f); return; }
        show(f, job, "full"); shownKey = job.lowKey; shownStage = "full";
      }
    } catch (e) {
      if (!(e && e.cancelled) && !me.cancelled) onError(e, job);
    } finally {
      if (run === me) run = null;
      if (!closed) queueMicrotask(pump);
    }
  }

  return {
    request,
    // The frame on screen no longer matches anything we rendered (e.g. the editor
    // drew it synchronously): the next request must render again.
    forget() { shownKey = shownStage = null; },
    busy: () => !!(run || pending),
    stage: () => (run ? run.stage : null),
    close() { closed = true; pending = null; if (run && run.stage === "full") { run.cancelled = true; cancel(); } run = null; },
  };
}

// Size of the low-resolution first pass for a preview of w×h: about `side`
// pixels on the long edge, never bigger than the preview itself.
export function lowSize(w, h, side = 640) {
  const k = Math.min(1, side / Math.max(w, h, 1));
  return { w: Math.max(1, Math.round(w * k)), h: Math.max(1, Math.round(h * k)) };
}
// Same picture shape (within 1 %)? Then an old frame can stand in while the new one renders.
export const sameShape = (a, b) => !!(a && b && a.w > 0 && b.w > 0 && Math.abs(a.w / a.h - b.w / b.h) <= 0.01 * (b.w / b.h));
