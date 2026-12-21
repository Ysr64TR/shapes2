"use strict";
const assert = require("node:assert/strict"), fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { pathToFileURL } = require("node:url"), { chromium, firefox, webkit } = require("playwright");
const { createApplication } = require("../server.cjs"), { exportRecords } = require("../store.cjs");
const artifacts = process.env.SEKIL_TEST_ARTIFACTS || path.resolve(__dirname, "../test-artifacts");
const names = (process.env.BROWSERS || "chrome,edge,firefox,webkit").split(",");
const launchers = { chrome: () => chromium.launch({ channel: "chrome", headless: true }),
  edge: () => chromium.launch({ channel: "msedge", headless: true }), firefox: () => firefox.launch({ headless: true }), webkit: () => webkit.launch({ headless: true }) };
const flush = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
async function info(page) {
  return page.locator("#surface").evaluate(el => ({ x: Number(el.dataset.centerX), y: Number(el.dataset.centerY), radius: Number(el.dataset.radius),
    strokes: Number(el.dataset.strokeCount), points: Number(el.dataset.pointCount), active: el.dataset.activeStroke }));
}
async function draw(page, count = 6) {
  const c = await info(page); await page.mouse.move(c.x + c.radius, c.y); await page.mouse.down();
  for (let i = 1; i <= count; i++) {
    const a = i * Math.PI * 2 / count;
    await page.mouse.move(c.x + c.radius * Math.cos(a), c.y + c.radius * Math.sin(a));
  }
  await page.mouse.up(); await flush(page);
}
async function ready(page) { await page.waitForFunction(() => document.querySelector("#surface").dataset.recording === "true"); await flush(page); }
async function saved(page) { await page.locator("#next").waitFor({ state: "visible", timeout: 15000 }); assert.equal(await page.locator("#retry").isVisible(), false); }
async function start(page) { await page.locator("#consent-checkbox").check(); await page.locator("#start").click(); await ready(page); }
async function complete(page) { await draw(page); await page.locator("#complete").click(); await saved(page); }
async function next(page) { await page.locator("#next").click(); await ready(page); }
async function run(name) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sekil-ciz-browser-")), file = path.join(dir, "test.sqlite");
  const app = createApplication({ dataFile: file }); await new Promise(resolve => app.server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  let browser, context; const errors = [], sent = [], results = [];
  try {
    browser = await launchers[name](); context = await browser.newContext({ viewport: { width: 1366, height: 900 } });
    const page = await context.newPage(); page.on("pageerror", e => errors.push(e.message));
    // Bazı motorlarda Playwright postDataJSON() Blob gövdesini göstermiyor.
    // 503 ile kesilen deneme dahil, gerçek fetch gövdesini göndermeden önce oku.
    await page.exposeFunction("inspectGames", json => { sent.push(JSON.parse(json).games); });
    await page.addInitScript(() => {
      const send = window.fetch;
      window.fetch = async (url, options) => {
        if (url === "/api/games") {
          const body = options.body;
          await window.inspectGames(typeof body === "string" ? body : await body.text());
        }
        return send(url, options);
      };
    });
    await page.goto(base); await page.locator("#connection").filter({ hasText: "Hazır" }).waitFor();
    assert.equal(await page.locator("#start").isDisabled(), true); assert.equal(fs.existsSync(file), false);
    await page.locator("#decline").click(); assert.equal(fs.existsSync(file), false);
    await page.screenshot({ path: path.join(artifacts, `demo-${name}-welcome.png`) });
    results.push("onay olmadan kayıt yok");
    await start(page);
    for (let i = 0; i < 9; i++) { await complete(page); if (i < 8) await next(page); }
    assert.equal(fs.existsSync(file), false); assert.equal(sent.length, 0);
    await page.locator("#end-session").click(); await page.locator("#consent[open]").waitFor();
    assert.match(await page.locator("#connection").textContent(), /kaydedilmedi/);
    await start(page); await complete(page); page.once("dialog", d => d.accept()); await page.reload();
    await page.locator("#consent[open]").waitFor(); assert.equal(await page.locator("#consent-checkbox").isChecked(), false);
    assert.equal(fs.existsSync(file), false); assert.equal(sent.length, 0);
    results.push("9 turla ayrılma ve eşik öncesi yenileme dosya/indeks oluşturmaz");
    await start(page); const c = await info(page); assert.deepEqual([c.x, c.y], [683,450]);
    // Büyük gövde yolunu ve parça sınırındaki karakterleri kurtarma JSON'u ile karşılaştır.
    await page.evaluate(() => {
      for (let i = 0; i < 300; i++) document.dispatchEvent(new KeyboardEvent("keydown", { key: 'ç"\\ğ', code: "KeyC" }));
    });
    await page.mouse.move(150, 200); await page.waitForTimeout(160);
    await draw(page, 20); await page.locator("#clear").click(); await flush(page); assert.equal((await info(page)).strokes, 0);
    await draw(page, 20); await page.screenshot({ path: path.join(artifacts, `demo-${name}-drawing.png`) });
    await page.locator("#complete").click(); await saved(page); assert.match(await page.locator("#result-message").textContent(), /1\/10/);
    await next(page); assert.equal(await page.locator("#game-number").textContent(), "Oyun 2/80");
    await page.mouse.move(500,400); await page.mouse.down(); await page.mouse.move(510,410);
    await page.evaluate(() => window.dispatchEvent(new Event("blur"))); await flush(page); assert.equal((await info(page)).active, "");
    await page.evaluate(() => window.dispatchEvent(new Event("focus"))); await page.mouse.up();
    await page.setViewportSize({ width: 1024, height: 768 }); await saved(page);
    assert.match(await page.locator("#result-title").textContent(), /sayılmadı/);
    await next(page); assert.equal(await page.locator("#game-number").textContent(), "Oyun 2/80");
    for (let i = 1; i < 9; i++) { await complete(page); if (i < 8) await next(page); }
    assert.equal(fs.existsSync(file), false); assert.equal(sent.length, 0);
    results.push("yarım/kesintili tur sayacı ilerletmez; ilk 9 tamamlanmış tur yalnız bellekte");
    let failed = false;
    await page.route("**/api/games", route => { if (!failed) { failed = true; return route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "Geçici test hatası" }) }); } return route.continue(); });
    await next(page); await draw(page); await page.locator("#complete").click(); await page.locator("#retry").waitFor({ state: "visible" });
    assert.equal(sent[0].length, 10); assert.equal(fs.existsSync(file), false); assert.equal(await page.locator("#next").isVisible(), false);
    assert.equal(await page.locator("#end-session").isDisabled(), true);
    const downloadPromise = page.waitForEvent("download"); await page.locator("#download").click();
    const download = await downloadPromise, savedPath = await download.path();
    assert.deepEqual(JSON.parse(fs.readFileSync(savedPath, "utf8")).games, sent[0]);
    await page.locator("#retry").click(); await saved(page); await page.unroute("**/api/games");
    assert.deepEqual(sent[1], sent[0]); const firstTen = exportRecords(file).games;
    assert.deepEqual(firstTen.map(({user_index,session_id,...r}) => r), sent[1]);
    assert.deepEqual(firstTen.map(g => g.game_index), Array.from({length:10},(_,i)=>i)); assert.equal(firstTen[0].user_index, 0);
    const first = firstTen[0]; assert.equal(first.meta.radius_css, c.radius); assert.ok(first.events.some(e => e.kind === "clear"));
    const firstDown = first.events.find(e => e.draw_action === "start"); assert.ok(first.samples.filter(s => s.timestamp_ms < firstDown.sample_t_ms).length >= 3);
    assert.equal(first.final_state.visible_stroke_ids.length, 1); assert.equal(first.samples.at(-1).timestamp_ms, first.duration_ms);
    await page.mouse.move(100, 100); await page.waitForTimeout(100); assert.deepEqual(exportRecords(file).games, firstTen);
    await page.screenshot({ path: path.join(artifacts, `demo-${name}-saved.png`) });
    results.push("10. turda ilk on birlikte; kayıt hatası/JSON kurtarma/aynı grubu yeniden deneme", "ham hareket/Temizle/geometri korunur; bitiş sonrası bekleme eski kayda girmez");
    if (name === "chrome") {
      let lost = false;
      await page.route("**/api/games", async route => {
        if (!lost) { lost = true; await route.fetch(); return route.fulfill({status:503,contentType:"application/json",body:JSON.stringify({error:"Kaydedildi; test yanıtı kayboldu"})}); }
        return route.continue();
      });
      await next(page); await draw(page); await page.locator("#complete").click(); await page.locator("#retry").waitFor({state:"visible"});
      assert.equal(exportRecords(file).games.length,11); assert.equal(sent.at(-1).length,1);
      await page.locator("#retry").click(); await saved(page); assert.equal(exportRecords(file).games.length,11); await page.unroute("**/api/games");
      for (let i = 11; i < 80; i++) {
        await next(page); assert.equal(await page.locator("#game-number").textContent(), `Oyun ${i+1}/80`);
        await draw(page, 4); await page.locator("#complete").click();
        if (i < 79) await saved(page); else await page.locator("#next-user").waitFor({state:"visible"});
        assert.equal(exportRecords(file).games.length, i+1);
      }
      assert.equal(await page.locator("#next").isVisible(),false); assert.match(await page.locator("#result-title").textContent(), /80/);
      assert.equal(await page.locator("#complete").isEnabled(),false);
      await page.screenshot({path:path.join(artifacts,"demo-chrome-thanks.png")});
      results.push("11. turda kaybolan yanıt sonrası yeniden gönderim çoğaltmaz", "1/80–80/80; 80 sonrası yeni tur açılamaz ve teşekkür gösterilir");
      await page.locator("#next-user").click();
    } else await page.locator("#end-session").click();
    await page.locator("#consent[open]").waitFor(); await start(page); assert.equal(await page.locator("#game-number").textContent(), "Oyun 1/80");
    const beforeSecond = exportRecords(file);
    for(let i=0;i<10;i++) { await complete(page); if(i<9) { assert.deepEqual(exportRecords(file),beforeSecond); await next(page); } }
    const data = exportRecords(file), second = data.games.filter(g=>g.user_index===1);
    assert.equal(second.length,10); assert.equal(second[0].game_index,0); assert.notEqual(second[0].session_id,first.session_id);
    assert.deepEqual(data.games.filter(g=>g.user_index===0).slice(0,10),firstTen);
    results.push("sonraki kullanıcı 0 tabanlı yeni indekslerle başlar; önceki kayıtlar korunur");
    for (const size of [{ width: 640, height: 540 }, { width: 768, height: 640 }]) {
      await page.setViewportSize(size); await flush(page); assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    }
    await page.setViewportSize({ width: 390, height: 844 }); await page.locator("#size-notice").waitFor({state:"visible"});
    await page.screenshot({path:path.join(artifacts,`demo-${name}-small.png`)}); results.push("dar ekran ve minimum görünümde yatay taşma yok");
    const filePage=await context.newPage(); await filePage.goto(pathToFileURL(path.resolve(__dirname,"../index.html")).href);
    assert.match(await filePage.locator("#connection").textContent(),/4176/); assert.equal(await filePage.locator("#start").isDisabled(),true); await filePage.close();
    results.push("dosyadan açılış demo sunucusunu tarif eder"); assert.deepEqual(errors,[]);
    const result={browser:name,version:browser.version(),passed:results.length,scenarios:results,synthetic_games:data.games.length,errors};
    fs.writeFileSync(path.join(artifacts,`demo-${name}-results.json`),JSON.stringify(result,null,2)); console.log(JSON.stringify(result));
  } catch(error) {
    console.error(`${name}: ${error.stack}`);
    if(context?.pages()[0]) { await context.pages()[0].screenshot({path:path.join(artifacts,`demo-${name}-failure.png`)}).catch(()=>{}); console.error(await context.pages()[0].locator("#result-message").textContent().catch(()=>"")); }
    throw error;
  } finally {
    await context?.close(); await browser?.close(); await app.close();
    assert.ok(path.resolve(dir).startsWith(path.resolve(os.tmpdir())+path.sep)&&path.basename(dir).startsWith("sekil-ciz-browser-")); fs.rmSync(dir,{recursive:true,force:true});
  }
}
fs.mkdirSync(artifacts,{recursive:true});
(async()=>{for(const name of names) await run(name);})().catch(()=>{process.exitCode=1;});
