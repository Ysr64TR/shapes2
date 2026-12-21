"use strict";
const fs = require("node:fs"), path = require("node:path"), { createHash, randomUUID } = require("node:crypto");
const C = require("./config.js");
const { DatabaseSync } = require("node:sqlite");
const { validateRecord, EVENT_FIELDS, SAMPLE_FIELDS } = require("./validation.cjs");
const APP_ID = 0x53435a31;
function openChecked(filename, readOnly = false) {
  const db = new DatabaseSync(filename, { readOnly });
  try {
    db.exec("PRAGMA foreign_keys=ON; PRAGMA busy_timeout=2000;");
    const id = db.prepare("PRAGMA application_id").get().application_id;
    if (id !== APP_ID && (readOnly || id !== 0 || db.prepare("SELECT count(*) AS n FROM sqlite_master WHERE type='table'").get().n))
      throw new Error("Bu dosya Şekil-Çiz veritabanı değil.");
    if (id === APP_ID && db.prepare("PRAGMA user_version").get().user_version !== 1) throw new Error("Desteklenmeyen SQLite sürümü.");
    return db;
  } catch (error) { db.close(); throw error; }
}
function createStore(filename) {
  let db;
  function open(target = filename) {
    if (db) return db;
    fs.mkdirSync(path.dirname(target), { recursive: true }); db = openChecked(target);
    db.exec(`BEGIN IMMEDIATE;
      PRAGMA application_id=${APP_ID}; PRAGMA user_version=1;
      CREATE TABLE IF NOT EXISTS kullanicilar(user_index INTEGER PRIMARY KEY);
      CREATE TABLE IF NOT EXISTS oturumlar(session_id TEXT PRIMARY KEY, user_index INTEGER NOT NULL REFERENCES kullanicilar,
        started_utc TEXT NOT NULL, consent_version TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS oyunlar(game_id TEXT PRIMARY KEY, session_id TEXT NOT NULL REFERENCES oturumlar,
        game_index INTEGER NOT NULL, schema_version INTEGER NOT NULL, radius_css REAL NOT NULL, center_x_css REAL NOT NULL,
        center_y_css REAL NOT NULL, duration_ms REAL NOT NULL, status TEXT NOT NULL, end_reason TEXT NOT NULL,
        meta_json TEXT NOT NULL, quality_json TEXT NOT NULL, final_state_json TEXT NOT NULL, data_hash TEXT NOT NULL,
        UNIQUE(session_id,game_index));
      CREATE TABLE IF NOT EXISTS olaylar(game_id TEXT NOT NULL REFERENCES oyunlar, ${EVENT_FIELDS.map(k => `"${k}" ${["kind", "source", "pointer_type", "draw_action", "reason", "detail"].includes(k) ? "TEXT" : "REAL"}`).join(",")}, PRIMARY KEY(game_id,seq));
      CREATE TABLE IF NOT EXISTS durum_ornekleri(game_id TEXT NOT NULL REFERENCES oyunlar, ${SAMPLE_FIELDS.map(k => `"${k}" REAL`).join(",")}, PRIMARY KEY(game_id,seq),
        FOREIGN KEY(game_id,last_pointer_event_seq) REFERENCES olaylar(game_id,seq));
      COMMIT;`);
    return db;
  }
  function save(session, records) {
    if (!Array.isArray(records) || !records.length || records.length > C.totalGames) throw new Error("Oyun listesi geçersiz.");
    records.forEach((record, i) => {
      validateRecord(record);
      if (record.status !== "completed") throw new Error("Yalnız tamamlanan turlar kaydedilir.");
      if (record.game_index >= C.totalGames) throw new Error("80 tur sınırı aşılamaz.");
      if (i && record.game_index !== records[i - 1].game_index + 1) throw new Error("Oyun sırası uyuşmuyor.");
    });
    const fresh = !db && !fs.existsSync(filename);
    if (fresh && (records.length < C.minGames || records[0].game_index !== 0)) throw new Error("İlk kayıt için sıralı en az 10 tamamlanmış tur gerekir.");
    // İlk dosya ancak ilk on turun tamamı başarıyla yazıldıktan sonra görünür olur.
    const staged = fresh ? filename + "." + randomUUID() + ".tmp" : null;
    let database, transaction = false;
    try {
      database = open(staged || filename);
      database.exec("BEGIN IMMEDIATE"); transaction = true;
      let user = database.prepare("SELECT user_index FROM oturumlar WHERE session_id=?").get(session.id);
      let next = database.prepare("SELECT coalesce(max(game_index),-1)+1 AS n FROM oyunlar WHERE session_id=?").get(session.id).n;
      if (!user) {
        if (records.length < C.minGames) throw new Error("İlk kayıt için en az 10 tamamlanmış tur gerekir.");
        user = database.prepare("SELECT coalesce(max(user_index),-1)+1 AS user_index FROM kullanicilar").get();
        database.prepare("INSERT INTO kullanicilar VALUES(?)").run(user.user_index);
        database.prepare("INSERT INTO oturumlar VALUES(?,?,?,?)").run(session.id, user.user_index, session.startedUtc, C.version);
      }
      let added = 0;
      for (const record of records) {
        const hash = createHash("sha256").update(JSON.stringify(record)).digest("hex");
        const old = database.prepare("SELECT session_id,data_hash FROM oyunlar WHERE game_id=?").get(record.game_id);
        if (old) {
          if (old.session_id !== session.id || old.data_hash !== hash) throw new Error("Önceki oyun kaydı değiştirilemez.");
          continue;
        }
        if (record.game_index !== next) throw new Error("Oyun sırası uyuşmuyor.");
        const m = record.meta;
        database.prepare("INSERT INTO oyunlar VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)").run(record.game_id, session.id, record.game_index,
          record.schema_version, m.radius_css, m.center_x_css, m.center_y_css, record.duration_ms, record.status, record.end_reason,
          JSON.stringify(m), JSON.stringify(record.quality), JSON.stringify(record.final_state), hash);
        for (const [table, fields, rows] of [["olaylar", EVENT_FIELDS, record.events], ["durum_ornekleri", SAMPLE_FIELDS, record.samples]]) {
          const insert = database.prepare(`INSERT INTO ${table}(game_id,${fields.map(k => `"${k}"`).join(",")}) VALUES(${Array(fields.length + 1).fill("?").join(",")})`);
          for (const row of rows) insert.run(record.game_id, ...fields.map(k => typeof row[k] === "boolean" ? Number(row[k]) : row[k]));
        }
        next++; added++;
      }
      database.exec("COMMIT"); transaction = false;
      if (staged) { db.close(); db = null; fs.renameSync(staged, filename); }
      return { saved: true, repeated: added === 0, user_index: user.user_index, saved_games: next };
    } catch (error) {
      if (transaction) database.exec("ROLLBACK");
      if (staged) { db?.close(); db = null; if (fs.existsSync(staged)) fs.unlinkSync(staged); }
      throw error;
    }
  }
  return { save, close() { db?.close(); db = null; } };
}
function exportRecords(filename) {
  if (!fs.existsSync(filename)) throw new Error("Henüz kaydedilmiş oyun yok; veritabanı oluşturulmadı.");
  const db = openChecked(filename, true);
  try {
    db.exec("BEGIN");
    const users = db.prepare("SELECT * FROM kullanicilar ORDER BY user_index").all();
    const sessions = db.prepare("SELECT * FROM oturumlar ORDER BY user_index,started_utc").all();
    const games = db.prepare("SELECT o.*,s.user_index FROM oyunlar o JOIN oturumlar s USING(session_id) ORDER BY s.user_index,game_index").all().map(row => {
      const convert = (r, flags) => {
        delete r.game_id; for (const k of flags) if (r[k] !== null) r[k] = Boolean(r[k]); return { ...r };
      };
      return { schema_version: row.schema_version, user_index: row.user_index, session_id: row.session_id,
        game_id: row.game_id, game_index: row.game_index, meta: JSON.parse(row.meta_json), status: row.status,
        end_reason: row.end_reason, duration_ms: row.duration_ms,
        events: db.prepare("SELECT * FROM olaylar WHERE game_id=? ORDER BY seq").all(row.game_id).map(r => convert(r, ["is_primary", "is_trusted", "on_surface", "input_enabled", "accepted"])),
        samples: db.prepare("SELECT * FROM durum_ornekleri WHERE game_id=? ORDER BY seq").all(row.game_id).map(r => convert(r, ["position_known", "focused", "visible"])),
        quality: JSON.parse(row.quality_json), final_state: JSON.parse(row.final_state_json) };
    });
    db.exec("COMMIT"); return { application: "sekil-ciz-demo", schema_version: 1, users, sessions, games };
  } finally { db.close(); }
}
module.exports = { createStore, exportRecords, APP_ID };
