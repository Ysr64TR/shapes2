"use strict";
const http = require("node:http"), fs = require("node:fs/promises"), path = require("node:path");
const { randomUUID, createHash } = require("node:crypto");
const { createStore } = require("./store.cjs");
const C = require("./config.js");
const ROOT = __dirname, APP = "sekil-ciz-demo", directoryId = createHash("sha256").update(path.resolve(ROOT).toLowerCase()).digest("hex");
const assets = new Map([["/", "index.html"], ["/index.html", "index.html"], ...["style.css", "config.js", "engine.js", "recorder.js", "game.js"].map(p => ["/" + p, p])]);
function createApplication(options = {}) {
  const store = createStore(options.dataFile || path.join(ROOT, "veri_tabani.sqlite"));
  const sessions = new Map(), instanceId = randomUUID(); let stopping = false;
  const server = http.createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store"); res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
    function json(code, body) { res.writeHead(code, { "Content-Type": "application/json; charset=utf-8" }).end(JSON.stringify(body)); }
    try {
      const port = server.address().port, host = req.headers.host;
      if (!["127.0.0.1:" + port, "localhost:" + port].includes(host)) return json(403, { error: "Geçersiz yerel adres." });
      if (req.headers.origin && req.headers.origin !== "http://" + host) return json(403, { error: "Kaynak adresine izin verilmedi." });
      if (stopping) return json(503, { error: "Sunucu kapanıyor." });
      const url = new URL(req.url, "http://" + host);
      if (req.method === "GET" && url.pathname === "/api/health") return json(200, { application: APP, version: C.version, directory_id: directoryId, instance_id: instanceId });
      if (req.method === "POST" && url.pathname === "/api/shutdown") {
        if (req.headers["x-shutdown-instance"] !== instanceId) return json(403, { error: "Sunucu kimliği uyuşmuyor." });
        stopping = true; json(200, { stopping: true }); server.close(); return;
      }
      if (req.method === "POST" && ["/api/session", "/api/games"].includes(url.pathname)) {
        if (req.headers.origin !== "http://" + host || !String(req.headers["content-type"] || "").startsWith("application/json")) return json(403, { error: "Aynı sayfadan JSON gönderilmesi gerekiyor." });
        const chunks = []; let size = 0;
        for await (const chunk of req) {
          size += chunk.length;
          if (size > 64 * 1024 * 1024) { json(413, { error: "Kayıt çok büyük; sonraki oyuna geçmeyin." }); return; }
          chunks.push(chunk);
        }
        let body; try { body = JSON.parse(Buffer.concat(chunks).toString("utf8")); } catch { return json(400, { error: "Geçersiz JSON." }); }
        if (url.pathname === "/api/session") {
          if (body.consent !== true) return json(400, { error: "Katılım onayı gerekiyor." });
          const token = randomUUID(), session = { id: randomUUID(), startedUtc: new Date().toISOString() };
          sessions.set(token, session); return json(201, { session_id: session.id, token });
        }
        const session = sessions.get(req.headers["x-session-token"]);
        if (!session) return json(401, { error: "Oturum bulunamadı. Sunucu yeniden başladıysa yeni oturum gerekir; bu oyunu JSON olarak indirin." });
        try { return json(200, store.save(session, body.games)); }
        catch (error) { console.error("Kayıt reddedildi:", error.message); return json(422, { error: error.message }); }
      }
      if (["GET", "HEAD"].includes(req.method) && assets.has(url.pathname)) {
        const file = assets.get(url.pathname), data = await fs.readFile(path.join(ROOT, file));
        res.writeHead(200, { "Content-Type": file.endsWith(".html") ? "text/html; charset=utf-8" : file.endsWith(".css") ? "text/css; charset=utf-8" : "text/javascript; charset=utf-8" });
        return res.end(req.method === "HEAD" ? undefined : data);
      }
      json(404, { error: "Bulunamadı." });
    } catch (error) { if (!res.headersSent) json(500, { error: "Sunucu işlemi tamamlayamadı." }); else res.end(); console.error(error.message); }
  });
  server.on("close", () => store.close());
  return { server, store, close: () => new Promise(resolve => server.close(resolve)) };
}
if (require.main === module) {
  const app = createApplication({ dataFile: process.env.SEKIL_CIZ_DATA_FILE });
  app.server.on("error", error => { console.error("Şekil-Çiz başlatılamadı:", error.message); process.exitCode = 1; });
  app.server.listen(Number(process.env.PORT || 4176), "127.0.0.1", () => console.log(`Şekil-Çiz: http://127.0.0.1:${app.server.address().port}`));
  for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, () => app.server.close());
}
module.exports = { createApplication, directoryId };
