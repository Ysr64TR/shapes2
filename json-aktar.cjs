"use strict";
const fs = require("node:fs"), path = require("node:path"), { randomUUID } = require("node:crypto");
const { exportRecords } = require("./store.cjs");
function exportJson(source, destination) {
  if (path.resolve(source).toLowerCase() === path.resolve(destination).toLowerCase()) throw new Error("Çıktı kaynak veritabanıyla aynı olamaz.");
  const result = exportRecords(source), temp = destination + "." + randomUUID() + ".tmp";
  try {
    fs.writeFileSync(temp, JSON.stringify(result, null, 2) + "\n", { flag: "wx", encoding: "utf8" });
    fs.renameSync(temp, destination);
  } finally { if (fs.existsSync(temp)) fs.unlinkSync(temp); }
  return result;
}
if (require.main === module) {
  try {
    const source = process.env.SEKIL_CIZ_DATA_FILE || path.join(__dirname, "veri_tabani.sqlite");
    const destination = process.argv[2] || process.env.SEKIL_CIZ_EXPORT_FILE || path.join(__dirname, "veri_tabani_export.json");
    const data = exportJson(source, destination);
    console.log(`${data.users.length} kullanıcı / ${data.games.length} oyun aktarıldı: ${destination}`);
  } catch (error) { console.error("JSON aktarımı yapılamadı:", error.message); process.exitCode = 1; }
}
module.exports = { exportJson };
