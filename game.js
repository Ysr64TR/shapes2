"use strict";
(() => {
  const C = window.ShapeConfig, E = window.ShapeEngine, $ = id => document.getElementById(id);
  const canvas = $("surface"), ctx = canvas.getContext("2d"), consent = $("consent");
  let drawing = E.createDrawing(), recorder = null, task = null, session = null, gameIndex = 0;
  let buffered = [], pending = null, saving = false, connected = false, starting = false, opening = false, frame = 0, gameDpr = devicePixelRatio;
  const sizeOK = () => innerWidth >= C.minWidth && innerHeight >= C.minHeight;
  const enabled = () => document.hasFocus() && document.visibilityState === "visible" && sizeOK() && !pending;
  const say = text => { $("feedback").textContent = text; };
  // Tuvalde daha önce gösterilmiş son çizgi ve nokta. Ham kayıt bundan bağımsızdır.
  let generation = -1, strokeIndex = 0, drawn = 0, pointCount = 0, displayedStroke = null;
  function fit() {
    canvas.width = Math.round(innerWidth * devicePixelRatio); canvas.height = Math.round(innerHeight * devicePixelRatio);
    ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    generation = -1;
  }
  function resetSurface() {
    generation = drawing.state.generation;
    displayedStroke = null;
    strokeIndex = drawn = pointCount = 0;
    ctx.clearRect(0, 0, innerWidth, innerHeight);
    if (!task) return;
    ctx.beginPath(); ctx.arc(task.center_x_css, task.center_y_css, task.radius_css, 0, 2 * Math.PI);
    ctx.strokeStyle = C.targetColor; ctx.globalAlpha = C.targetOpacity; ctx.lineWidth = C.targetWidth; ctx.stroke(); ctx.globalAlpha = 1;
    ctx.strokeStyle = C.inkColor; ctx.fillStyle = C.inkColor; ctx.lineWidth = C.inkWidth; ctx.lineCap = C.lineCap; ctx.lineJoin = C.lineJoin;
    canvas.dataset.radius = task.radius_css; canvas.dataset.centerX = task.center_x_css; canvas.dataset.centerY = task.center_y_css;
  }
  function paintNewPoints(points) {
    if (drawn === points.length) return;
    // Önceki karenin son noktasından devam et. Yeni çizgiye geçerken drawn sıfırlanır.
    const first = points[drawn ? drawn - 1 : 0];
    ctx.beginPath(); ctx.moveTo(first.x, first.y);
    let moved = false;
    for (let i = drawn || 1; i < points.length; i++) {
      const p = points[i];
      if (p.x !== first.x || p.y !== first.y) moved = true;
      ctx.lineTo(p.x, p.y);
    }
    if (moved) ctx.stroke();
    else if (!drawn) {
      ctx.beginPath(); ctx.arc(first.x, first.y, C.inkWidth / 2, 0, 2 * Math.PI); ctx.fill();
    }
    pointCount += points.length - drawn;
    drawn = points.length;
  }
  let dirty = false;
  function render() {
    frame = 0;
    // Görünür ve odaktaki turda kare isteğini hazır tut. 12× testinde beklerken
    // görülen uzun zamanlayıcı boşluklarını azaltır. Bu döngü örnek üretmez.
    if (recorder?.active && !document.hidden && document.hasFocus()) frame = requestAnimationFrame(render);
    if (!dirty) return;
    dirty = false;
    const state = drawing.state;
    const continuing = state.active && state.active === displayedStroke && generation === state.generation;
    if (generation !== state.generation) resetSurface();
    while (strokeIndex < state.strokes.length) {
      const stroke = state.strokes[strokeIndex];
      paintNewPoints(stroke.points);
      if (stroke === state.active) break;
      strokeIndex++; drawn = 0;
    }
    // Aynı çizgi sürerken yalnız nokta sayısı değişir.
    if (continuing) { canvas.dataset.pointCount = pointCount; return; }
    displayedStroke = state.active;
    const disabled = !recorder?.active || !drawing.canComplete();
    for (const button of [$("clear"), $("complete")]) {
      if (button.disabled !== disabled) button.disabled = disabled;
    }
    // Yalnız görünür durumun özeti. Her karede geçmiş çizgileri tekrar sayma.
    const active = String(state.active?.id ?? ""), recording = String(Boolean(recorder?.active));
    if (canvas.dataset.activeStroke !== active) canvas.dataset.activeStroke = active;
    if (canvas.dataset.strokeCount !== String(state.strokes.length)) canvas.dataset.strokeCount = state.strokes.length;
    if (canvas.dataset.pointCount !== String(pointCount)) canvas.dataset.pointCount = pointCount;
    if (canvas.dataset.recording !== recording) canvas.dataset.recording = recording;
  }
  function changed() {
    dirty = true;
    if (!frame) frame = requestAnimationFrame(render);
  }
  canvas.addEventListener("contextrestored", () => { fit(); changed(); });
  function controlState() {
    $("size-notice").hidden = sizeOK();
    $("start").disabled = !connected || !$("consent-checkbox").checked || !$("username").value.trim() || !sizeOK() || starting;
    $("next").disabled = !sizeOK() || saving || opening;
    $("next-user").disabled = saving;
    $("end-session").disabled = saving || Boolean(pending);
  }
  // Büyük kayıtta tek bir dev JSON dizesi oluşturma. Yalnız bitmiş turlar
  // işlenir, tek HTTP isteği ve tek SQL işlemi korunur.
  async function encodeGames(games) {
    const chunk = 256;
    const rows = games.reduce((n, g) => n + g.events.length + g.samples.length, 0);
    if (rows <= chunk) return JSON.stringify({ games });
    const parts = ['{"games":['], encoder = new TextEncoder();
    let since = performance.now();
    for (const [index, game] of games.entries()) {
      if (index) parts.push(",");
      parts.push("{");
      let comma = "";
      for (const [key, value] of Object.entries(game)) {
        parts.push(comma, JSON.stringify(key), ":");
        comma = ",";
        if (!Array.isArray(value)) { parts.push(JSON.stringify(value)); continue; }
        parts.push("[");
        for (let i = 0; i < value.length; i += chunk) {
          if (i) parts.push(",");
          // UTF-8 dönüşümünü de böl, son Blob oluşturulurken toplu dönüşüm yapılmasın.
          parts.push(encoder.encode(JSON.stringify(value.slice(i, i + chunk)).slice(1, -1)));
          if (performance.now() - since >= 8) {
            if (window.scheduler?.yield) await window.scheduler.yield();
            else await new Promise(resolve => setTimeout(resolve, 0));
            since = performance.now();
          }
        }
        parts.push("]");
      }
      parts.push("}");
    }
    parts.push("]}");
    return new Blob(parts, { type: "application/json" });
  }
  async function saveToSupabase(games) {
    const client = await window.supabaseReady;
    const { data, error } = await client.rpc("save_shape_games", {
      p_username: session.username, p_session_id: session.session_id,
      p_started_utc: session.started_utc, p_games: games
    });
    if (error) throw new Error(`Supabase kayıt hatası: ${error.message}`);
    return data;
  }
  function showConsent(message = "Hazır. Veriler kullanıcı adıyla Supabase veritabanına kaydedilir.") {
    task = null; drawing = E.createDrawing(); generation = -1; recorder = null; session = null; buffered = []; pending = null; gameIndex = 0;
    $("game-controls").hidden = true; $("instruction").hidden = true; $("session-info").hidden = true; $("result").hidden = true;
    $("consent-checkbox").checked = false; $("connection").textContent = message; say("");
    if (!consent.open) consent.showModal(); controlState(); changed();
  }
  async function beginGame() {
    if (!session || !sizeOK() || pending || recorder?.active || opening || gameIndex >= C.totalGames) return;
    opening = true;
    $("result").hidden = true; $("game-controls").hidden = false; $("instruction").hidden = false; $("session-info").hidden = false;
    $("game-number").textContent = `Oyun ${gameIndex + 1}/${C.totalGames}`;
    $("recording-label").textContent = gameIndex < C.minGames ? "İlk 10 tur bellekte" : "Kayıt açık"; say("");
    // rAF içinde geometri/çizim/giriş aynı uygulama başlangıcında hazır olur. Fiziksel ekran zamanı ölçülmez.
    await new Promise(resolve => requestAnimationFrame(() => {
      fit(); gameDpr = devicePixelRatio; task = E.createTask(innerWidth, innerHeight); drawing = E.createDrawing();
      recorder = window.createShapeRecorder({ drawing, changed, focused: () => document.hasFocus(), visible: () => document.visibilityState === "visible" });
      const rect = canvas.getBoundingClientRect();
      const meta = { ...task, game_version: C.version, generator_version: "1.0.0", renderer_version: C.rendererVersion,
        performance_time_origin: performance.timeOrigin, started_utc: new Date().toISOString(), time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        device_pixel_ratio: devicePixelRatio, canvas_width_px: canvas.width, canvas_height_px: canvas.height,
        surface_rect_css: { x: rect.x, y: rect.y, width: rect.width, height: rect.height }, coordinate_transform: "client-css-identity",
        movement_source: "pointermove", coalesced_supported: typeof PointerEvent.prototype.getCoalescedEvents === "function",
        secure_context: isSecureContext, sample_interval_ms: C.sampleIntervalMs, pointer_scope: "mouse-only",
        renderer: { target_color: C.targetColor, target_opacity: C.targetOpacity, target_width_css: C.targetWidth,
          ink_color: C.inkColor, ink_width_css: C.inkWidth, line_cap: C.lineCap, line_join: C.lineJoin,
          background: C.background, smoothing: false, predictions: false, closure: false, zero_length: "round-dot" } };
      if (frame) cancelAnimationFrame(frame);
      dirty = true;
      recorder.start(meta, crypto.randomUUID(), gameIndex); render(); resolve();
    }));
    opening = false; controlState();
  }
  function showCompleted(saved) {
    const done = gameIndex >= C.totalGames;
    $("result").hidden = false; $("retry").hidden = true; $("download").hidden = true;
    $("next").hidden = done; $("next-user").hidden = !done;
    $("result-kicker").textContent = done ? "KATILIMIN İÇİN TEŞEKKÜRLER." : "BİR ÇEMBER DAHA.";
    $("result-title").textContent = done ? "Teşekkürler! 80 turu tamamladın." : saved ? "Çizimin kaydedildi." : "Tur tamamlandı.";
    $("result-message").textContent = done ? "80 turun tamamı Supabase veritabanına kaydedildi. Hazır olduğunda sonraki kullanıcıya geçebilirsin." : saved ?
      `${gameIndex}/80 tur kaydedildi. Hazır olduğunda yeni bir çembere geçebilirsin.` :
      `${gameIndex}/10 tur tamamlandı. İlk 10 tur tamamlanana kadar veriler yalnız bu sayfanın belleğinde tutulur.`;
    $("recording-label").textContent = saved ? "Kaydedildi" : "Yalnız bellekte";
    $(done ? "next-user" : "next").focus();
  }
  async function savePending() {
    if (!pending || saving) return;
    saving = true; $("result").hidden = false; $("result-kicker").textContent = "ÇİZGİN KORUNUYOR.";
    $("result-title").textContent = "Çizimin kaydediliyor…"; $("result-message").textContent = "Bir sonraki şekil birazdan hazır olacak.";
    $("retry").hidden = true; $("download").hidden = true; $("next").hidden = true; $("next-user").hidden = true; controlState();
    try {
      await saveToSupabase(pending);
      pending = null; buffered = []; showCompleted(true);
    } catch (error) {
      $("recording-label").textContent = "Kayıt bekliyor"; $("result-kicker").textContent = "ÇİZİMİN BU SAYFADA BEKLİYOR.";
      $("result-title").textContent = "Kayıt tamamlanamadı."; $("result-message").textContent = error.message;
      $("retry").hidden = false; $("download").hidden = false; $("retry").focus();
    } finally { saving = false; controlState(); changed(); }
  }
  function finish(status, reason) {
    if (!recorder?.active) return;
    const record = recorder.finish(status, reason); say(""); changed();
    if (status !== "completed") {
      // Demo yalnız tamamlanan turları sayar/saklar. Önceki tamamlanan RAM turları korunur.
      recorder = null; $("result").hidden = false; $("next").hidden = false; $("next-user").hidden = true;
      $("retry").hidden = true; $("download").hidden = true;
      $("result-kicker").textContent = "TUR YARIM KALDI."; $("result-title").textContent = "Bu tur sayılmadı.";
      $("result-message").textContent = "Yarım kalan çizim kaydedilmedi. Yeni bir çemberle aynı turdan devam edebilirsin.";
      $("recording-label").textContent = "Tur kaydedilmedi"; controlState(); return;
    }
    buffered.push(record); gameIndex++;
    if (gameIndex < C.minGames) showCompleted(false);
    else { pending = buffered; savePending(); }
  }
  $("consent-checkbox").addEventListener("change", controlState);
  $("username").addEventListener("input", controlState);
  $("start").addEventListener("click", async () => {
    if (starting || !connected || !$("consent-checkbox").checked || !$("username").reportValidity() || !sizeOK()) return;
    starting = true; controlState();
    try {
      await window.supabaseReady;
      const username = $("username").value.trim().toLowerCase();
      if (!/^[a-z0-9_-]{3,24}$/.test(username)) throw new Error("Kullanıcı adı 3–24 karakter olmalı; yalnız harf, rakam, alt çizgi ve tire kullanılabilir.");
      session = { username, session_id: crypto.randomUUID(), started_utc: new Date().toISOString() };
      consent.close(); await beginGame();
    } catch (error) { $("connection").textContent = error.message; }
    finally { starting = false; controlState(); }
  });
  consent.addEventListener("cancel", event => event.preventDefault());
  $("decline").addEventListener("click", () => { $("consent-checkbox").checked = false; $("connection").textContent = "Katılım onayı verilmedi; veri kaydı başlamadı."; controlState(); });
  $("clear").addEventListener("click", e => { if (recorder?.active) { recorder.action("clear", "clear", e.detail ? recorder.lastSeq : null); say(""); changed(); } });
  $("complete").addEventListener("click", e => {
    if (!recorder?.active) return;
    const result = recorder.action("submit", "submit", e.detail ? recorder.lastSeq : null);
    if (result.accepted) finish("completed", "submitted"); else say("Önce çemberi çizip fare tuşunu bırak.");
  });
  $("next").addEventListener("click", beginGame); $("retry").addEventListener("click", savePending);
  $("next-user").addEventListener("click", () => { if (!saving && !pending && gameIndex === C.totalGames) showConsent("Sonraki kullanıcı için hazır. Yeni onayla 1/80 turdan başlanır."); });
  $("end-session").addEventListener("click", e => {
    if (saving || pending) return;
    if (recorder?.active) { recorder.action("control", "end-session", e.detail ? recorder.lastSeq : null); recorder.finish("abandoned", "session-end"); }
    showConsent(gameIndex < C.minGames ? "Oturum bitti. İlk 10 tur tamamlanmadığı için bu oturum kaydedilmedi." : "Oturum bitti. Tamamlanan ve kaydedilen turlar korundu; yarım tur kaydedilmedi.");
  });
  $("download").addEventListener("click", () => {
    if (!pending) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify({ application: "sekil-ciz-demo", session_id: session.session_id, games: pending }, null, 2)], { type: "application/json" }));
    const link = document.createElement("a"); link.href = url; link.download = `sekil-ciz-demo-${session.session_id}.json`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  // Kayıt, çizim karelerinden bağımsızdır. Aynı kabul edilmiş noktalar motor ve ham kayıtta birlikte işlenir.
  for (const kind of ["pointerdown", "pointermove", "pointerup", "pointercancel", "pointerover", "pointerout", "gotpointercapture", "lostpointercapture"]) {
    document.addEventListener(kind, event => {
      if (!recorder?.active) return;
      recorder.pointer(event, event.target === canvas, enabled());
      if (kind === "pointerdown" && event.target === canvas && event.pointerType === "mouse" && event.button === 0 && drawing.state.active) {
        canvas.setPointerCapture(event.pointerId); event.preventDefault();
      }
      if (kind === "pointercancel") recorder.interrupt("pointercancel");
      if (kind === "pointerout" && event.relatedTarget === null) recorder.outside();
      if (recorder.pendingCount >= 450000) finish("interrupted", "record-size-limit");
    }, true);
  }
  for (const kind of ["keydown", "keyup"]) document.addEventListener(kind, event => {
    if (!recorder?.active) return;
    recorder.action("key", kind, null, JSON.stringify({ key: event.key, code: event.code, repeat: event.repeat,
      alt: event.altKey, ctrl: event.ctrlKey, shift: event.shiftKey, meta: event.metaKey }));
    if (kind === "keydown" && event.key === "Escape") { recorder.interrupt("escape"); say("Çizgi durduruldu. Yeni bir basmayla devam edebilirsin."); }
  }, true);
  window.addEventListener("blur", () => recorder?.attention("focus", false));
  function resumeFrames() {
    if (recorder?.active && !frame) frame = requestAnimationFrame(render);
  }
  window.addEventListener("focus", () => { recorder?.attention("focus", true); resumeFrames(); });
  document.addEventListener("visibilitychange", () => {
    recorder?.attention("visibility", document.visibilityState === "visible");
    if (!document.hidden) resumeFrames();
  });
  window.addEventListener("pagehide", () => recorder?.interrupt("pagehide"));
  window.addEventListener("beforeunload", event => { if (recorder?.active || pending || buffered.length) { event.preventDefault(); event.returnValue = ""; } });
  window.addEventListener("resize", () => {
    if (recorder?.active && (innerWidth !== task.viewport_width_css || innerHeight !== task.viewport_height_css || devicePixelRatio !== gameDpr)) {
      recorder.action("control", "layout-change", null, JSON.stringify({ width: innerWidth, height: innerHeight, dpr: devicePixelRatio }));
      finish("interrupted", "layout-change");
    }
    fit(); controlState(); changed();
  });
  fit(); consent.showModal(); controlState();
  window.supabaseReady.then(() => {
    connected = true;
    $("connection").textContent = "Supabase bağlantısı hazır. Kullanıcı adını girip katılım onayı verebilirsin.";
    controlState();
  }).catch(error => {
    connected = false;
    $("connection").textContent = error.message;
    controlState();
  });
})();
