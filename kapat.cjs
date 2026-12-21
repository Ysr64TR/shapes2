"use strict";
const { directoryId } = require("./server.cjs");
async function stop(port = Number(process.env.PORT || 4176)) {
  const base = `http://127.0.0.1:${port}`;
  const health = await fetch(base + "/api/health", { signal: AbortSignal.timeout(3000) });
  const data = await health.json();
  if (!health.ok || data.application !== "sekil-ciz-demo" || data.directory_id !== directoryId) throw new Error("Bu adreste bu klasörün Şekil-Çiz demo sunucusu yok; kapatılmadı.");
  const res = await fetch(base + "/api/shutdown", { method: "POST", headers: { "X-Shutdown-Instance": data.instance_id }, signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error("Kapatma isteği kabul edilmedi.");
}
if (require.main === module) stop().then(() => console.log("Şekil-Çiz sunucusu kapatılıyor.")).catch(error => { console.error(error.message); process.exitCode = 1; });
module.exports = { stop };
