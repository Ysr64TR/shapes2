"use strict";
const E = require("../engine.js"), C = require("../config.js"), createRecorder = require("../recorder.js");
const { randomUUID } = require("node:crypto");
function harness(index = 0) {
  let time = 1000, tick, cancelled = false;
  const drawing = E.createDrawing(), task = E.createTask(1366, 768, () => 0.5);
  const recorder = createRecorder({ drawing, clock: () => time, every: cb => { tick = cb; return 1; }, cancelTimer: () => { cancelled = true; } });
  recorder.start({ ...task, game_version: C.version, generator_version: "1.0.0", renderer_version: C.rendererVersion,
    performance_time_origin: 1793650000000, started_utc: "2026-11-03T09:00:00.000Z", time_zone: "Europe/Istanbul",
    device_pixel_ratio: 1, canvas_width_px: 1366, canvas_height_px: 768,
    surface_rect_css: { x: 0, y: 0, width: 1366, height: 768 }, coordinate_transform: "client-css-identity",
    movement_source: "pointermove", coalesced_supported: true, secure_context: true, sample_interval_ms: 50,
    pointer_scope: "mouse-only", renderer: { target_opacity: .18, ink_width_css: 3, line_cap: "round", line_join: "round" } }, randomUUID(), index);
  function pointer(type, x = 200, y = 200, buttons = 1, extra = {}, surface = true) {
    recorder.pointer({ type, timeStamp: time, pointerId: 1, pointerType: "mouse", isPrimary: true,
      button: type === "pointermove" ? -1 : 0, buttons, clientX: x, clientY: y, isTrusted: true, ...extra }, surface, true);
  }
  return { recorder, drawing, pointer, at: t => { time = 1000 + t; }, tick: () => tick(), cancelled: () => cancelled };
}
function fixture(index = 0) {
  const h = harness(index);
  h.at(10); h.pointer("pointerdown"); h.at(25); h.pointer("pointermove", 210, 210); h.at(35); h.pointer("pointerup", 220, 220, 0);
  h.at(50); h.recorder.action("clear"); h.at(100); h.tick();
  h.at(110); h.pointer("pointerdown", 300, 300); h.at(120); h.pointer("pointermove", 310.123456789, 305.75);
  h.at(135.25); h.pointer("pointerup", 320, 310, 0); h.at(200); h.tick();
  h.at(250.125); h.recorder.action("submit"); return h.recorder.finish("completed", "submitted");
}
module.exports = { harness, fixture };
