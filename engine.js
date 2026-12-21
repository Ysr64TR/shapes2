"use strict";
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.ShapeEngine = factory();
})(typeof window === "object" ? window : globalThis, function () {
  const C = typeof module === "object" && module.exports ? require("./config.js") : window.ShapeConfig;
  function createTask(width, height, random = Math.random) {
    if (!Number.isFinite(width) || !Number.isFinite(height) || width < C.minWidth || height < C.minHeight)
      throw new Error("Çizim için en az 640 × 540 piksel alan gerekiyor.");
    const value = random();
    if (!Number.isFinite(value) || value < 0 || value >= 1) throw new Error("Geçersiz rastgele sayı.");
    return { center_x_css: width / 2, center_y_css: height / 2,
      radius_css: C.radiusMin + Math.floor(value * (C.radiusMax - C.radiusMin + 1)),
      radius_min_css: C.radiusMin, radius_max_css: C.radiusMax, radius_rule: "uniform-integer-inclusive",
      viewport_width_css: width, viewport_height_css: height };
  }
  function createDrawing() {
    const state = { strokes: [], active: null, nextId: 1, generation: 0 };
    // İsteğe bağlı hedef, aynı örneğin kayıt satırıdır. Farklı örnekler nesne paylaşmaz.
    function effect(accepted, action, stroke, reason, point, out = {}) {
      out.accepted = accepted; out.draw_action = action; out.stroke_id = stroke?.id ?? null;
      out.generation = state.generation; out.reason = reason;
      out.draw_x = point?.x ?? null; out.draw_y = point?.y ?? null;
      return out;
    }
    function cancel(reason, out) {
      const stroke = state.active; state.active = null;
      if (stroke) stroke.end_reason = reason;
      return effect(Boolean(stroke), stroke ? "cancel" : null, stroke, reason, null, out);
    }
    function pointer(p, out) {
      if (p.pointer_type !== "mouse" || !p.is_primary) return effect(false, null, null, "unsupported-pointer", null, out);
      const same = state.active?.pointer_id === p.pointer_id;
      if (p.kind === "pointercancel" || p.kind === "lostpointercapture")
        return same ? cancel(p.kind, out) : effect(false, null, null, "no-active-stroke", null, out);
      if (!Number.isFinite(p.client_x) || !Number.isFinite(p.client_y)) return effect(false, null, null, "invalid-position", null, out);
      if (p.kind === "pointerdown" && p.button === 0) {
        if (!p.on_surface || !p.input_enabled || state.active || !(p.buttons & 1))
          return effect(false, null, null, "drawing-unavailable", null, out);
        const point = { x: p.client_x, y: p.client_y };
        const stroke = { id: state.nextId++, generation: state.generation, pointer_id: p.pointer_id,
          points: [point], end_reason: null };
        state.strokes.push(stroke); state.active = stroke;
        return effect(true, "start", stroke, "left-down", point, out);
      }
      if (!same) return effect(false, null, null, "not-drawing", null, out);
      if (!p.input_enabled) return cancel("input-disabled", out);
      if (p.kind === "pointerup" && p.button === 0) {
        const point = { x: p.client_x, y: p.client_y };
        const stroke = state.active; stroke.points.push(point); stroke.end_reason = "release"; state.active = null;
        return effect(true, "end", stroke, "release", point, out);
      }
      if (p.kind === "pointermove") {
        if (!(p.buttons & 1)) return cancel("left-button-lost", out);
        const point = { x: p.client_x, y: p.client_y };
        state.active.points.push(point);
        return effect(true, "append", state.active, "move", point, out);
      }
      return effect(false, null, state.active, "no-drawing-change", null, out);
    }
    function clear() {
      cancel("clear"); state.strokes = []; state.generation++;
      return effect(true, "clear", null, "clear");
    }
    function summary() {
      return { generation: state.generation, visible_stroke_ids: state.strokes.map(s => s.id),
        visible_point_count: state.strokes.reduce((n, s) => n + s.points.length, 0), active_stroke_id: state.active?.id ?? null };
    }
    return { state, pointer, clear, cancel, summary,
      canComplete: () => state.strokes.length > 0 && !state.active };
  }
  return Object.freeze({ createTask, createDrawing });
});
