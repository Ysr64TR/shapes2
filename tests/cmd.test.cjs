"use strict";
const assert = require("node:assert/strict"), fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { spawn } = require("node:child_process"), { fixture } = require("./helpers.cjs");
const root = path.resolve(__dirname, ".."), dir = fs.mkdtempSync(path.join(os.tmpdir(), "sekil-ciz-cmd-"));
const file = path.join(dir, "test.sqlite"), output = path.join(dir, "export.json");
const env = { ...process.env, PORT: "0", SEKIL_CIZ_DATA_FILE: file, SEKIL_CIZ_EXPORT_FILE: output };
function command(name) {
  const child = spawn(process.env.ComSpec || "cmd.exe", ["/d", "/s", "/c", `""${path.join(root, name)}""`],
    { cwd: root, env, windowsHide: true, windowsVerbatimArguments: true, stdio: ["pipe", "pipe", "pipe"] });
  let text = ""; child.stdout.on("data", b => { text += b.toString("utf8"); }); child.stderr.on("data", b => { text += b.toString("utf8"); });
  return { child, text: () => text, done: new Promise((resolve, reject) => { child.once("error", reject); child.once("close", code => code === 0 ? resolve() : reject(new Error(`${name} (${code}): ${text}`))); }) };
}
async function waitUntil(predicate, milliseconds = 10000) {
  const start = Date.now(); while (!predicate()) { if (Date.now() - start > milliseconds) throw new Error("Windows komutu zaman aşımına uğradı."); await new Promise(r => setTimeout(r, 40)); }
}
(async () => {
  let running, base;
  try {
    for (const name of ["BASLAT.cmd", "KAPAT.cmd", "JSON_AKTAR.cmd", "NODE_CALISTIR.cmd"]) {
      const bytes = fs.readFileSync(path.join(root, name)); assert.equal(bytes.toString().replaceAll("\r\n", "").includes("\n"), false);
    }
    running = command("BASLAT.cmd"); running.done.catch(() => {});
    await waitUntil(() => /Şekil-Çiz: http:\/\/127\.0\.0\.1:(\d+)/.test(running.text()));
    env.PORT = /Şekil-Çiz: http:\/\/127\.0\.0\.1:(\d+)/.exec(running.text())[1]; base = `http://127.0.0.1:${env.PORT}`;
    assert.equal(fs.existsSync(file), false);
    const post = (url, body, token) => fetch(base + url, { method: "POST", headers: { "Content-Type": "application/json", Origin: base, ...(token ? { "X-Session-Token": token } : {}) }, body: JSON.stringify(body) });
    const session = await (await post("/api/session", { consent: true })).json(); const games = Array.from({ length: 10 }, (_, i) => fixture(i));
    assert.equal((await post("/api/games", { games }, session.token)).status, 200);
    const transfer = command("JSON_AKTAR.cmd"); await transfer.done; assert.equal(JSON.parse(fs.readFileSync(output)).games[0].game_id, games[0].game_id);
    const stopping = command("KAPAT.cmd"); await stopping.done; await running.done; running = null;
    console.log("Windows BASLAT → ilk 10 tur kaydı → JSON_AKTAR → KAPAT geçti. CRLF doğru; veriler yalnız geçici test klasörüne yazıldı.");
  } finally {
    if (running && base) await fetch(base + "/api/health").then(r => r.json()).then(h => fetch(base + "/api/shutdown", { method: "POST", headers: { "X-Shutdown-Instance": h.instance_id } })).catch(() => {});
    if (running) { running.child.stdin.end(); await Promise.race([running.done.catch(() => {}), new Promise(r => setTimeout(r, 3000))]); }
    const resolved = path.resolve(dir); assert.ok(resolved.startsWith(path.resolve(os.tmpdir()) + path.sep) && path.basename(resolved).startsWith("sekil-ciz-cmd-"));
    fs.rmSync(resolved, { recursive: true, force: true });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
