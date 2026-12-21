"use strict";
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory;
  else root.createShapeRecorder = factory;
})(typeof window === "object" ? window : globalThis, function createRecorder(options) {
  const clock = options.clock || (() => performance.now());
  const every = options.every || setInterval, cancelTimer = options.cancelTimer || clearInterval;
  const drawing = options.drawing;
  let record = null, origin = 0, timer = null, seq = 0, batch = 0;
  let last = null, positionKnown = false, buttonsKnown = false, focused = true, visible = true;
  const elapsed = () => clock() - origin;
  const blank = () => ({ batch_id: null, batch_sample_index: null, source: "application", sample_t_ms: null,
    received_t_ms: null, applied_t_ms: null, pointer_id: null, pointer_type: null, is_primary: null,
    is_trusted: null, button: null, buttons: null, client_x: null, client_y: null, on_surface: null,
    input_enabled: null, accepted: false, draw_action: null, stroke_id: null, generation: drawing.state.generation,
    reason: null, draw_x: null, draw_y: null, related_seq: null, detail: null, seq: null, kind: null });
  function event(kind, fields, at = elapsed()) {
    if (!record) return null;
    const row = { ...blank(), seq: ++seq, kind, applied_t_ms: at, ...fields };
    record.events.push(row); return row;
  }
  function sample(at = elapsed()) {
    if (!record) return;
    record.samples.push({ seq: ++seq, sample_index: record.samples.length + 1, timestamp_ms: at,
      mouse_x: positionKnown ? last.client_x : null, mouse_y: positionKnown ? last.client_y : null,
      position_known: positionKnown, buttons: buttonsKnown ? last.buttons : null,
      last_pointer_event_seq: last?.seq ?? null, position_observed_t_ms: last?.sample_t_ms ?? null,
      active_stroke_id: drawing.state.active?.id ?? null, generation: drawing.state.generation, focused, visible });
  }
  function action(kind, reason = kind, relatedSeq = null, detail = null, at = elapsed()) {
    if (!record) return null;
    let result;
    if (kind === "clear") result = drawing.clear();
    else if (kind === "submit") result = { accepted: drawing.canComplete(), reason: drawing.canComplete() ? "submitted" : "empty-or-drawing" };
    else result = { accepted: true, reason };
    return event(kind, { ...result, reason: result.reason || reason, related_seq: relatedSeq, detail,
      generation: drawing.state.generation }, at);
  }
  function interrupt(reason) {
    if (!record) return;
    const at = elapsed(), result = drawing.cancel(reason);
    positionKnown = false; buttonsKnown = false;
    event("interrupt", { ...result, accepted: true, reason }, at); sample(at);
    options.changed?.();
  }
  function pointer(e, onSurface, enabled) {
    if (!record) return;
    const received = elapsed(), batchId = ++batch;
    const points = e.type === "pointermove" && typeof e.getCoalescedEvents === "function" ? e.getCoalescedEvents() : null;
    const coalesced = Boolean(points?.length);
    const count = coalesced ? points.length : 1;
    record.quality.pointer_batches++;
    if (coalesced) record.quality.coalesced_samples += points.length;
    const kind = e.type, trusted = Boolean(e.isTrusted), source = coalesced ? "coalesced" : "parent";
    const width = record.meta.viewport_width_css, height = record.meta.viewport_height_css;
    let drawingChanged = false;
    for (let i = 0; i < count; i++) {
      const p = coalesced ? points[i] : e;
      const t = p.timeStamp - origin;
      if (!Number.isFinite(t) || t < 0) { record.quality.prestart_or_invalid_samples++; continue; }
      // Her örnek için tek bağımsız satır. Motor aynı satırdaki girdiyi okur.
      const row = blank();
      row.kind = kind; row.pointer_id = p.pointerId; row.pointer_type = p.pointerType;
      row.is_primary = Boolean(p.isPrimary); row.button = p.button; row.buttons = p.buttons;
      row.client_x = p.clientX; row.client_y = p.clientY;
      row.on_surface = Boolean(onSurface); row.input_enabled = Boolean(enabled);
      drawing.pointer(row, row);
      row.applied_t_ms = elapsed();
      if (row.draw_action) drawingChanged = true;
      row.sample_t_ms = t; row.received_t_ms = received;
      row.batch_id = batchId; row.batch_sample_index = i + 1;
      row.source = source; row.is_trusted = trusted;
      row.seq = ++seq;
      record.events.push(row);
      if (row.pointer_type === "mouse") {
        last = row; buttonsKnown = true;
        positionKnown = focused && visible && row.client_x >= 0 && row.client_y >= 0 &&
          row.client_x < width && row.client_y < height;
      }
    }
    if (kind === "pointerdown" || kind === "pointerup" || kind === "pointercancel") sample();
    // Serbest hareketler de kayda girer. Yalnız görünür çizim değişirse kare iste.
    if (drawingChanged) options.changed?.();
  }
  function start(meta, gameId, gameIndex) {
    if (record) throw new Error("Önceki oyun hâlâ açık.");
    origin = clock(); seq = 0; batch = 0; last = null; positionKnown = false; buttonsKnown = false;
    focused = options.focused?.() ?? true; visible = options.visible?.() ?? true;
    record = { schema_version: 1, game_id: gameId, game_index: gameIndex,
      meta: structuredClone({ ...meta, game_origin_perf_ms: origin }), status: null, end_reason: null,
      duration_ms: null, events: [], samples: [], final_state: null,
      quality: { pointer_batches: 0, coalesced_samples: 0, prestart_or_invalid_samples: 0 } };
    event("game_start", { accepted: true, reason: "ready" }, 0); sample(0);
    timer = every(() => sample(), 50);
  }
  function finish(status, reason) {
    if (!record) throw new Error("Etkin oyun yok.");
    const at = elapsed();
    if (drawing.state.active) event("interrupt", { ...drawing.cancel(reason), reason, accepted: true }, at);
    event("game_end", { accepted: true, reason, detail: status }, at); sample(at);
    cancelTimer(timer); timer = null;
    record.status = status; record.end_reason = reason; record.duration_ms = at; record.final_state = drawing.summary();
    const finished = record; record = null; return finished;
  }
  return { start, pointer, action, sample, interrupt, finish,
    attention(kind, value) {
      if (!record) return;
      if (kind === "focus") focused = value; else visible = value;
      action("attention", kind, null, JSON.stringify({ focused, visible }));
      if (!focused || !visible) interrupt(kind); else sample();
    },
    outside() { if (record) { positionKnown = false; buttonsKnown = false; action("outside", "document-leave"); } },
    get active() { return Boolean(record); }, get lastSeq() { return last?.seq ?? null; },
    get pendingCount() { return record ? record.events.length + record.samples.length : 0; }
  };
});
