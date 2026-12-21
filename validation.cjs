"use strict";
const { isDeepStrictEqual } = require("node:util");
const C = require("./config.js");
const EVENT_FIELDS = ["seq", "kind", "batch_id", "batch_sample_index", "source", "sample_t_ms", "received_t_ms", "applied_t_ms",
  "pointer_id", "pointer_type", "is_primary", "is_trusted", "button", "buttons", "client_x", "client_y", "on_surface", "input_enabled",
  "accepted", "draw_action", "stroke_id", "generation", "reason", "draw_x", "draw_y", "related_seq", "detail"];
const SAMPLE_FIELDS = ["seq", "sample_index", "timestamp_ms", "mouse_x", "mouse_y", "position_known", "buttons",
  "last_pointer_event_seq", "position_observed_t_ms", "active_stroke_id", "generation", "focused", "visible"];
const POINTERS = ["pointerdown", "pointermove", "pointerup", "pointercancel", "pointerover", "pointerout", "gotpointercapture", "lostpointercapture"];
const ACTIONS = ["game_start", "game_end", "clear", "submit", "interrupt", "attention", "outside", "key", "control"];
function check(value, message) { if (!value) throw new Error(message); }
function number(n, min = 0, max = 86400000) { return typeof n === "number" && Number.isFinite(n) && n >= min && n <= max; }
function integer(n, min = 0) { return Number.isSafeInteger(n) && n >= min; }
function validateRecord(r) {
  check(r && r.schema_version === 1, "Desteklenmeyen kayıt sürümü.");
  check(typeof r.game_id === "string" && /^[a-f0-9-]{36}$/i.test(r.game_id) && integer(r.game_index), "Geçersiz oyun kimliği.");
  check(["completed", "interrupted", "abandoned"].includes(r.status) && typeof r.end_reason === "string", "Geçersiz bitiş.");
  check(number(r.duration_ms), "Geçersiz süre.");
  const m = r.meta;
  check(m && m.game_version === C.version && m.renderer_version === C.rendererVersion, "Geçersiz oyun sürümü.");
  check(number(m.viewport_width_css, C.minWidth, 50000) && number(m.viewport_height_css, C.minHeight, 50000), "Geçersiz görünüm.");
  check(m.center_x_css === m.viewport_width_css / 2 && m.center_y_css === m.viewport_height_css / 2, "Merkez ekranın ortasında değil.");
  check(integer(m.radius_css) && m.radius_css >= C.radiusMin && m.radius_css <= C.radiusMax &&
    m.radius_min_css === C.radiusMin && m.radius_max_css === C.radiusMax, "Geçersiz yarıçap.");
  check(number(m.game_origin_perf_ms) && number(m.performance_time_origin, 0, 1e15) && number(m.device_pixel_ratio, 0.1, 20), "Geçersiz saat/ölçek.");
  check(typeof m.started_utc === "string" && Number.isFinite(Date.parse(m.started_utc)) && typeof m.time_zone === "string", "Geçersiz takvim zamanı.");
  check(m.movement_source === "pointermove" && typeof m.coalesced_supported === "boolean" && m.sample_interval_ms === 50, "Geçersiz örnekleme modu.");
  check(Array.isArray(r.events) && Array.isArray(r.samples) && r.events.length >= 2 && r.samples.length >= 2 &&
    r.events.length + r.samples.length <= 500000, "Kayıt boyutu geçersiz.");
  const all = [...r.events, ...r.samples].sort((a, b) => a.seq - b.seq);
  all.forEach((row, i) => check(row.seq === i + 1, "Eksik veya tekrar eden kayıt sırası."));
  const strokes = new Map(), pointers = new Map(); let active = null, generation = 0, previousApplied = -1, previousEventSeq = 0;
  for (const e of r.events) {
    check(EVENT_FIELDS.every(k => Object.hasOwn(e, k)), "Eksik olay alanı.");
    check(e.seq > previousEventSeq && number(e.applied_t_ms, 0, r.duration_ms) && e.applied_t_ms >= previousApplied, "Geçersiz olay sırası/zamanı.");
    previousApplied = e.applied_t_ms; previousEventSeq = e.seq;
    check([...POINTERS, ...ACTIONS].includes(e.kind) && typeof e.accepted === "boolean" && integer(e.generation), "Geçersiz olay türü.");
    if (POINTERS.includes(e.kind)) {
      check(number(e.sample_t_ms, 0, r.duration_ms + 5) && number(e.received_t_ms, 0, r.duration_ms) &&
        e.sample_t_ms <= e.received_t_ms + 5 && e.received_t_ms <= e.applied_t_ms, "Geçersiz işaretçi zamanı.");
      check(number(e.client_x, -1e6, 1e6) && number(e.client_y, -1e6, 1e6) && integer(e.buttons) &&
        Number.isSafeInteger(e.button) && Number.isSafeInteger(e.pointer_id) && typeof e.pointer_type === "string" &&
        typeof e.is_primary === "boolean" && typeof e.is_trusted === "boolean" && typeof e.on_surface === "boolean" && typeof e.input_enabled === "boolean" &&
        integer(e.batch_id, 1) && integer(e.batch_sample_index, 1) && ["coalesced", "parent"].includes(e.source), "Geçersiz işaretçi alanı.");
      pointers.set(e.seq, e);
    } else check(e.sample_t_ms === null && e.source === "application", "Geçersiz uygulama olayı.");
    if (e.related_seq !== null) check(pointers.has(e.related_seq) && e.related_seq < e.seq, "Geçersiz olay ilişkisi.");
    if (e.draw_action === "start" || e.draw_action === "append" || e.draw_action === "end") {
      check(e.accepted && e.pointer_type === "mouse" && e.is_primary && e.input_enabled && integer(e.stroke_id, 1) &&
        e.draw_x === e.client_x && e.draw_y === e.client_y, "Çizim noktası olayla uyuşmuyor.");
      if (e.draw_action === "start") {
        check(e.kind === "pointerdown" && e.button === 0 && (e.buttons & 1) && e.on_surface && active === null && !strokes.has(e.stroke_id), "Geçersiz çizgi başlangıcı.");
        strokes.set(e.stroke_id, 1); active = e.stroke_id;
      } else {
        check(active === e.stroke_id && strokes.has(active), "Eksik çizgi başlangıcı.");
        check(e.draw_action === "end" ? e.kind === "pointerup" && e.button === 0 : e.kind === "pointermove" && (e.buttons & 1), "Geçersiz çizim eylemi.");
        strokes.set(active, strokes.get(active) + 1);
        if (e.draw_action === "end") active = null;
      }
    } else if (e.draw_action === "cancel") {
      check(active === e.stroke_id, "Geçersiz çizgi iptali."); active = null;
    } else if (e.draw_action === "clear") {
      check(e.kind === "clear" && e.accepted, "Geçersiz temizleme."); strokes.clear(); active = null; generation++;
    } else check(e.draw_action === null, "Bilinmeyen çizim işlemi.");
    check(e.generation === generation, "Çizim nesli uyuşmuyor.");
  }
  let previousTime = -1, previousSeq = 0;
  r.samples.forEach((s, i) => {
    check(SAMPLE_FIELDS.every(k => Object.hasOwn(s, k)) && s.sample_index === i + 1 && s.seq > previousSeq &&
      number(s.timestamp_ms, 0, r.duration_ms) && s.timestamp_ms >= previousTime, "Geçersiz durum örneği.");
    previousTime = s.timestamp_ms; previousSeq = s.seq;
    check(typeof s.focused === "boolean" && typeof s.visible === "boolean" && typeof s.position_known === "boolean" &&
      integer(s.generation) && (s.buttons === null || integer(s.buttons)), "Geçersiz durum alanı.");
    if (s.last_pointer_event_seq !== null) {
      const p = pointers.get(s.last_pointer_event_seq);
      check(p && p.seq < s.seq && p.sample_t_ms === s.position_observed_t_ms, "Durumun işaretçi kaynağı eksik.");
      if (s.position_known) check(s.mouse_x === p.client_x && s.mouse_y === p.client_y, "Durum konumu kaynağıyla uyuşmuyor.");
    } else check(s.position_observed_t_ms === null && !s.position_known, "Bilinmeyen konuma kaynak atanmış.");
    if (!s.position_known) check(s.mouse_x === null && s.mouse_y === null, "Bilinmeyen konum null olmalı.");
  });
  const first = r.events[0], end = r.events.at(-1);
  check(first.kind === "game_start" && first.applied_t_ms === 0 && end.kind === "game_end" && end.detail === r.status &&
    end.applied_t_ms === r.duration_ms && end.reason === r.end_reason && r.samples[0].timestamp_ms === 0 &&
    r.samples.at(-1).timestamp_ms === r.duration_ms && active === null, "Başlangıç/bitiş kaydı uyuşmuyor.");
  if (r.status === "completed") {
    const submit = r.events.at(-2);
    check(submit.kind === "submit" && submit.accepted && strokes.size > 0, "Tamamlanmış oyunun onayı eksik.");
  }
  const expected = { generation, visible_stroke_ids: [...strokes.keys()], visible_point_count: [...strokes.values()].reduce((a, b) => a + b, 0), active_stroke_id: active };
  check(isDeepStrictEqual(r.final_state, expected), "Kayıttan kurulan son çizim uyuşmuyor.");
  check(r.quality && Object.values(r.quality).every(n => integer(n)), "Geçersiz kalite bilgisi.");
  return r;
}
module.exports = { validateRecord, EVENT_FIELDS, SAMPLE_FIELDS };
