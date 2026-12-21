"use strict";
const { test } = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { randomUUID, createHash } = require("node:crypto"), { DatabaseSync } = require("node:sqlite");
const E = require("../engine.js"), { harness, fixture } = require("./helpers.cjs");
const { validateRecord } = require("../validation.cjs"), { createStore, exportRecords } = require("../store.cjs");
const { exportJson } = require("../json-aktar.cjs"), { createApplication } = require("../server.cjs");
const session = () => ({ id: randomUUID(), startedUtc: "2026-11-03T09:00:00.000Z" });
function temp() { return path.join(fs.mkdtempSync(path.join(os.tmpdir(), "sekil-ciz-test-")), "test.sqlite"); }
function cleanup(file) {
  const dir = path.resolve(path.dirname(file));
  assert.ok(dir.startsWith(path.resolve(os.tmpdir()) + path.sep) && path.basename(dir).startsWith("sekil-ciz-test-"));
  fs.rmSync(dir, { recursive: true, force: true });
}
const strip = ({ user_index, session_id, ...r }) => r;
test("10.000 görev merkez ve dahil yarıçap sınırlarını korur", () => {
  const radii = new Set();
  for (let i = 0; i < 10000; i++) {
    const task = E.createTask(1367, 769, i === 9999 ? () => 0.999999999 : () => i / 10000);
    assert.equal(task.center_x_css, 683.5); assert.equal(task.center_y_css, 384.5);
    assert.ok(Number.isInteger(task.radius_css) && task.radius_css >= 80 && task.radius_css <= 180); radii.add(task.radius_css);
  }
  assert.equal(radii.size, 101); assert.throws(() => E.createTask(639, 768)); assert.throws(() => E.createTask(1366, 539));
});
test("çizgi parçaları bırakmada kapanır; serbest hareket çizgi eklemez", () => {
  const h = harness(); h.at(10); h.pointer("pointermove", 1, 1, 0); assert.equal(h.drawing.state.strokes.length, 0);
  h.at(20); h.pointer("pointerdown", 10, 20); assert.equal(h.drawing.canComplete(), false);
  h.at(30); h.pointer("pointermove", 15, 25); h.at(40); h.pointer("pointerup", 20, 30, 0);
  h.at(50); h.pointer("pointermove", 50, 60, 0); h.at(60); h.pointer("pointerdown", 100, 100);
  assert.equal(h.drawing.state.strokes.length, 2); assert.equal(h.drawing.state.strokes[0].points.length, 3);
  assert.deepEqual(h.drawing.state.strokes[1].points, [{ x: 100, y: 100 }]);
});
test("desteklenmeyen girdi ve kontrollerdeki basma çizim yapmaz", () => {
  const h = harness(); h.at(10); h.pointer("pointerdown", 5, 5, 1, {}, false);
  h.at(20); h.pointer("pointerdown", 5, 5, 1, { pointerType: "touch" }); assert.equal(h.drawing.state.strokes.length, 0);
});
test("Temizle görünür çizgiyi siler, ham geçmiş ve kimlikler korunur", () => {
  const r = fixture(); assert.equal(r.final_state.generation, 1); assert.deepEqual(r.final_state.visible_stroke_ids, [2]);
  assert.equal(r.events.filter(e => e.draw_action === "start").length, 2); assert.ok(r.events.some(e => e.kind === "clear"));
  assert.equal(validateRecord(r), r);
});
test("birleştirilmiş ara örnekler kendi zamanlarıyla tek kez kaydedilir", () => {
  const h = harness(); h.at(10); h.pointer("pointerdown", 1, 1);
  h.at(50); h.pointer("pointermove", 99, 99, 1, { getCoalescedEvents: () => [
    { timeStamp: 1020.125, pointerId: 1, pointerType: "mouse", isPrimary: true, button: -1, buttons: 1, clientX: 2, clientY: 2 },
    { timeStamp: 1030.25, pointerId: 1, pointerType: "mouse", isPrimary: true, button: -1, buttons: 1, clientX: 3, clientY: 3 }] });
  h.at(60); h.pointer("pointerup", 4, 4, 0); h.at(70); h.recorder.action("submit"); const r = h.recorder.finish("completed", "submitted");
  const moves = r.events.filter(e => e.kind === "pointermove");
  assert.deepEqual(moves.map(e => e.sample_t_ms), [20.125, 30.25]); assert.deepEqual(moves.map(e => e.received_t_ms), [50, 50]);
  assert.equal(r.final_state.visible_point_count, 4); assert.equal(r.quality.coalesced_samples, 2); validateRecord(r);
});
test("boş coalesced listesi ve eşit zamanlı gerçek olaylar korunur", () => {
  const h = harness(); h.at(10); h.pointer("pointerdown"); h.pointer("pointermove", 200, 200, 1, { getCoalescedEvents: () => [] });
  h.pointer("pointermove", 200, 200); h.at(20); h.pointer("pointerup", 200, 200, 0); h.recorder.action("submit");
  const r = h.recorder.finish("completed", "submitted"); assert.equal(r.events.filter(e => e.kind === "pointermove").length, 2); validateRecord(r);
});
test("durum kaydı bilinmeyen/bayat konumu ölçülmüş gibi sunmaz", () => {
  const h = harness(); h.at(10); h.pointer("pointermove", 20, 30, 0); h.at(50); h.tick();
  h.at(100); h.recorder.outside(); h.tick(); h.at(150); const r = h.recorder.finish("abandoned", "test");
  assert.equal(r.samples[0].mouse_x, null);
  const known = r.samples.find(s => s.timestamp_ms === 50); assert.equal(known.mouse_x, 20); assert.equal(known.position_observed_t_ms, 10);
  const unknown = r.samples.find(s => s.timestamp_ms === 100); assert.equal(unknown.mouse_x, null); assert.equal(unknown.buttons, null); validateRecord(r);
});
test("kesinti ve kayıp tuş durumu çizgiyi hayalî bir yolla birleştirmez", () => {
  const h = harness(); h.at(10); h.pointer("pointerdown"); h.at(20); h.recorder.attention("focus", false);
  h.at(50); h.recorder.attention("focus", true); h.at(60); h.pointer("pointermove", 500, 500, 1);
  assert.equal(h.drawing.state.active, null); assert.equal(h.drawing.state.strokes[0].points.length, 1);
  h.at(70); h.pointer("pointerdown", 50, 50); h.at(80); h.pointer("pointermove", 60, 60, 0);
  assert.equal(h.drawing.state.active, null); h.at(90); validateRecord(h.recorder.finish("interrupted", "test"));
});
test("bitiş zamanlayıcıyı durdurur ve sonrası kayda eklenmez", () => {
  const h = harness(); h.at(50); const r = h.recorder.finish("abandoned", "test"), before = JSON.stringify(r);
  h.at(100); h.tick(); h.pointer("pointermove"); h.recorder.action("clear");
  assert.ok(h.cancelled()); assert.equal(JSON.stringify(r), before); assert.equal(r.samples.at(-1).timestamp_ms, r.duration_ms);
});
test("şema sırasız, eksik veya çizgiyle uyuşmayan kayıtları reddeder", () => {
  for (const mutate of [r => r.events[1].seq = 1, r => r.meta.center_x_css++, r => r.events.find(e => e.draw_action === "append").draw_x++,
    r => r.samples.pop(), r => r.events[0].applied_t_ms = 5, r => r.final_state.visible_point_count++, r => delete r.events[1].buttons]) {
    const r = fixture(); mutate(r); assert.throws(() => validateRecord(r));
  }
});
const batch = () => Array.from({ length: 10 }, (_, i) => fixture(i));
test("ilk 9 tur dosya/indeks oluşturmaz; 10. tur ilk onu birlikte kaydeder", t => {
  const file = temp(), store = createStore(file), games = batch(), s = session();
  t.after(() => { store.close(); cleanup(file); });
  for (let n = 1; n < 10; n++) {
    assert.throws(() => store.save(s, games.slice(0, n)), /10/);
    assert.equal(fs.existsSync(file), false);
  }
  assert.equal(store.save(s, games).user_index, 0);
  const data = exportRecords(file);
  assert.deepEqual(data.games.map(strip), games); assert.equal(data.users.length, 1);
  const db = new DatabaseSync(file, { readOnly: true });
  assert.equal(db.prepare("SELECT count(*) AS n FROM olaylar").get().n, games.reduce((n, r) => n + r.events.length, 0));
  assert.equal(db.prepare("SELECT count(*) AS n FROM durum_ornekleri").get().n, games.reduce((n, r) => n + r.samples.length, 0)); db.close();
});
test("bozuk/sırasız/yarım ilk grup dosya oluşturmaz; sonraki doğru kayıt kullanıcı 0 olur", t => {
  const file = temp(), store = createStore(file); t.after(() => { store.close(); cleanup(file); });
  const games = batch(), invalid = structuredClone(games); invalid[9].events.pop();
  assert.throws(() => store.save(session(), invalid)); assert.equal(fs.existsSync(file), false);
  const partial = batch(), h = harness(9); h.at(30); partial[9] = h.recorder.finish("interrupted", "test");
  assert.throws(() => store.save(session(), partial), /tamamlanan/); assert.equal(fs.existsSync(file), false);
  assert.throws(() => store.save(session(), games.slice().reverse()), /sırası/); assert.equal(fs.existsSync(file), false);
  const duplicate = batch(); duplicate[9].game_id = duplicate[0].game_id;
  assert.throws(() => store.save(session(), duplicate), /değiştirilemez/);
  assert.equal(fs.existsSync(file), false); assert.deepEqual(fs.readdirSync(path.dirname(file)), []);
  assert.equal(store.save(session(), games).user_index, 0);
});
test("yeniden gönderim çoğaltmaz; 11–80 tek tek eklenir; 81 ve eskiyi değiştirme reddedilir", t => {
  const file = temp(), store = createStore(file); t.after(() => { store.close(); cleanup(file); });
  const s = session(), games = batch(); store.save(s, games);
  assert.equal(store.save(s, games).repeated, true);
  const modified = structuredClone(games); modified[0].meta.started_utc = "2026-11-03T10:00:00Z";
  assert.throws(() => store.save(s, modified), /değiştirilemez/);
  assert.throws(() => store.save(session(), games), /değiştirilemez/);
  assert.throws(() => store.save(s, [fixture(11)]), /sırası/);
  for (let i = 10; i < 80; i++) {
    const r = fixture(i); assert.equal(store.save(s, [r]).saved_games, i + 1);
    assert.equal(store.save(s, [r]).repeated, true);
  }
  assert.throws(() => store.save(s, [fixture(80)]), /80/);
  const data = exportRecords(file); assert.equal(data.games.length, 80); assert.deepEqual(data.games.slice(0, 10).map(strip), games);
});
test("ilk onlu grupta SQL hatası bütün grubu ve yeni kullanıcıyı geri alır", t => {
  const file = temp(), store = createStore(file); let db; t.after(() => { db?.close(); store.close(); cleanup(file); });
  store.save(session(), batch()); const before = exportRecords(file), s = session(), games = batch();
  db = new DatabaseSync(file);
  db.exec("CREATE TRIGGER fail_test BEFORE INSERT ON olaylar WHEN (SELECT game_index FROM oyunlar WHERE game_id=NEW.game_id)=9 BEGIN SELECT RAISE(ABORT,'test failure'); END;");
  assert.throws(() => store.save(s, games), /test failure/);
  assert.deepEqual(exportRecords(file), before);
  db.exec("DROP TRIGGER fail_test"); assert.equal(store.save(s, games).user_index, 1);
  assert.equal(exportRecords(file).games.length, 20);
});
test("mevcut depoda 10'dan az yeni tur eski kullanıcıları değiştirmez/indeks tüketmez", t => {
  const file = temp(), store = createStore(file); let reopened; t.after(() => { reopened?.close(); store.close(); cleanup(file); });
  store.save(session(), batch()); const before = exportRecords(file), s = session(), games = batch();
  assert.throws(() => store.save(s, games.slice(0, 9)), /10/); assert.deepEqual(exportRecords(file), before);
  assert.equal(store.save(s, games).user_index, 1);
  store.close(); reopened = createStore(file);
  assert.equal(reopened.save(session(), batch()).user_index, 2);
});
test("salt okunur JSON aktarımı kayıpsızdır ve kaynağı değiştirmez", t => {
  const file = temp(), out = file + ".json", store = createStore(file), games = batch(); store.save(session(), games); store.close(); t.after(() => cleanup(file));
  const hash = () => createHash("sha256").update(fs.readFileSync(file)).digest("hex"), before = hash();
  exportJson(file, out); exportJson(file, out); assert.equal(hash(), before);
  assert.deepEqual(JSON.parse(fs.readFileSync(out, "utf8")).games.map(strip), games);
  assert.throws(() => exportJson(file, file)); assert.throws(() => exportRecords(file + ".missing")); assert.equal(fs.existsSync(file + ".missing"), false);
});
test("HTTP eşik ve 80 sınırını uygular; toplu yeniden gönderim güvenlidir", async t => {
  const file = temp(), app = createApplication({ dataFile: file }); await new Promise(resolve => app.server.listen(0, "127.0.0.1", resolve));
  t.after(async () => { await app.close(); cleanup(file); }); const base = `http://127.0.0.1:${app.server.address().port}`;
  const post = (url, body, token, origin = base) => fetch(base + url, { method: "POST", headers: { "Content-Type": "application/json", Origin: origin, ...(token ? { "X-Session-Token": token } : {}) }, body: JSON.stringify(body) });
  assert.equal((await fetch(base)).status, 200); assert.equal(fs.existsSync(file), false);
  assert.equal((await (await fetch(base + "/api/health")).json()).application, "sekil-ciz-demo");
  assert.equal((await fetch(base + "/veri_tabani.sqlite")).status, 404);
  assert.equal((await post("/api/session", { consent: false })).status, 400);
  assert.equal((await post("/api/session", { consent: true }, null, "https://other.example")).status, 403);
  assert.equal((await post("/api/games", { games: batch() })).status, 401);
  const s = await (await post("/api/session", { consent: true })).json(); assert.equal(fs.existsSync(file), false);
  const games = batch(); assert.equal((await post("/api/games", { games: games.slice(0, 9) }, s.token)).status, 422);
  assert.equal(fs.existsSync(file), false);
  assert.equal((await post("/api/games", { games }, s.token)).status, 200);
  assert.equal((await (await post("/api/games", { games }, s.token)).json()).repeated, true);
  assert.equal((await post("/api/games", { games: [fixture(80)] }, s.token)).status, 422);
  assert.equal(exportRecords(file).games.length, 10);
});
