"use strict";
const assert = require("node:assert/strict"), fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { chromium } = require("playwright"), { createApplication } = require("../server.cjs"), { exportRecords } = require("../store.cjs");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "sekil-ciz-edgecase-")), file = path.join(dir, "test.sqlite");
const artifacts = process.env.SEKIL_TEST_ARTIFACTS || path.resolve(__dirname, "../test-artifacts");
fs.mkdirSync(artifacts, { recursive: true });
(async () => {
  const app = createApplication({ dataFile: file }); let browser, context;
  try {
    await new Promise(resolve => app.server.listen(0, "127.0.0.1", resolve));
    browser = await chromium.launch({ channel: "chrome", headless: true });
    context = await browser.newContext({ viewport: { width: 640, height: 540 }, deviceScaleFactor: 1.25 });
    await context.addInitScript(() => { Math.random = () => 0.99999999; delete PointerEvent.prototype.getCoalescedEvents; });
    await context.addInitScript(() => {
      const raf = window.requestAnimationFrame;
      window.drawCalls = 0; window.gameFrames = 0;
      window.requestAnimationFrame = fn => raf(t => {
        if (fn.name === "render") window.gameFrames++;
        fn(t);
      });
      const proto = CanvasRenderingContext2D.prototype;
      for (const key of ["clearRect", "stroke", "fill"]) {
        const original = proto[key];
        proto[key] = function(...args) { window.drawCalls++; return original.apply(this, args); };
      }
    });
    const page = await context.newPage(), errors = []; page.on("pageerror", e => errors.push(e.message));
    await page.goto(`http://127.0.0.1:${app.server.address().port}`);
    await page.locator("#connection").filter({ hasText: "Hazır" }).waitFor();
    await page.locator("#consent-checkbox").check(); await page.locator("#start").click();
    await page.waitForFunction(() => document.querySelector("#surface").dataset.recording === "true");
    const checkFrames = async expected => {
      const delta = await page.evaluate(async () => {
        const frames = window.gameFrames, calls = window.drawCalls;
        for (let i = 0; i < 5; i++) await new Promise(resolve => requestAnimationFrame(resolve));
        return { frames: window.gameFrames - frames, paint: window.drawCalls - calls };
      });
      assert.equal(delta.paint, 0);
      assert.equal(delta.frames, expected);
    };
    await checkFrames(5);
    await page.evaluate(async () => {
      document.hasFocus = () => false; window.dispatchEvent(new Event("blur"));
      await new Promise(resolve => requestAnimationFrame(resolve));
    });
    await checkFrames(0);
    await page.evaluate(() => { delete document.hasFocus; window.dispatchEvent(new Event("focus")); });
    await checkFrames(5);
    const measured = await page.evaluate(() => {
      const c = document.querySelector("#surface"), { radius, centerX, centerY } = c.dataset, dpr = devicePixelRatio;
      const pixels = c.getContext("2d").getImageData(Math.round((Number(centerX) + Number(radius) - 2) * dpr), Math.round(Number(centerY) * dpr), 6, 1).data;
      return { radius: Number(radius), cx: Number(centerX), cy: Number(centerY), width: c.width, height: c.height,
        instructionBottom: document.querySelector("#instruction").getBoundingClientRect().bottom,
        controlsTop: document.querySelector("#game-controls").getBoundingClientRect().top, alpha: Math.max(...Array.from(pixels).filter((_,i) => i % 4 === 3)) };
    });
    assert.deepEqual([measured.radius, measured.cx, measured.cy, measured.width, measured.height], [180, 320, 270, 800, 675]);
    assert.ok(measured.instructionBottom < 90 && measured.controlsTop > 450); assert.ok(measured.alpha > 0 && measured.alpha < 90);
    await page.screenshot({ path: path.join(artifacts, "demo-chrome-minimum-target.png") });
    await page.evaluate(() => window.dispatchEvent(new Event("resize")));
    await page.waitForTimeout(80); assert.equal(await page.locator("#surface").getAttribute("data-recording"), "true");
    await page.locator("#surface").dispatchEvent("pointerdown", { pointerId: 99, pointerType: "touch", isPrimary: true, button: 0, buttons: 1, clientX: 320, clientY: 270 });
    await page.mouse.move(500, 270); await page.mouse.down();
    await page.waitForFunction(() => document.querySelector("#surface").dataset.activeStroke === "1");
    await page.mouse.move(490, 300, {steps: 4});
    await page.waitForFunction(() => Number(document.querySelector("#surface").dataset.pointCount) >= 5);
    assert.equal(await page.isDisabled("#clear"), true);
    assert.equal(await page.isDisabled("#complete"), true);
    await page.mouse.up();
    await page.waitForFunction(() => !document.querySelector("#clear").disabled);
    const ink = () => page.evaluate(() => {
      const ctx = document.querySelector("#surface").getContext("2d");
      return [[495,285],[320,270],[200,270],[260,270],[320,90]].map(([x,y]) =>
        ctx.getImageData(Math.floor(x * devicePixelRatio), Math.floor(y * devicePixelRatio), 1, 1).data[3] > 180);
    });
    await page.mouse.move(180,270); await page.mouse.down(); await page.mouse.move(220,270); await page.mouse.up();
    await page.mouse.click(320,270);
    await page.waitForFunction(() => document.querySelector("#surface").dataset.strokeCount === "3");
    const visible = [true,true,true,false,false];
    assert.deepEqual(await ink(),visible);
    await page.evaluate(() => { window.dispatchEvent(new Event("resize")); return new Promise(resolve => requestAnimationFrame(() => resolve())); });
    assert.deepEqual(await ink(),visible);
    await page.locator("#clear").press("Enter");
    await page.waitForFunction(() => document.querySelector("#surface").dataset.strokeCount === "0");
    assert.deepEqual(await ink(),[false,false,false,false,false]);
    await page.mouse.click(320, 90); await page.waitForFunction(() => !document.querySelector("#complete").disabled);
    assert.deepEqual(await ink(),[false,false,false,false,true]);
    await page.locator("#complete").press("Enter"); await page.locator("#next").waitFor();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(resolve)));
    await checkFrames(0);
    assert.equal(fs.existsSync(file), false);
    for (let i = 1; i < 10; i++) {
      await page.locator("#next").click(); await page.waitForFunction(() => document.querySelector("#surface").dataset.recording === "true");
      if (i === 1) assert.deepEqual(await ink(),[false,false,false,false,false]);
      await page.mouse.click(500,270); await page.waitForFunction(() => !document.querySelector("#complete").disabled);
      await page.locator("#complete").click(); await page.locator("#next").waitFor();
    }
    const r = exportRecords(file).games[0]; assert.equal(r.meta.device_pixel_ratio, 1.25); assert.equal(r.meta.coalesced_supported, false);
    assert.ok(r.events.some(e => e.pointer_type === "touch" && !e.accepted));
    assert.ok(r.events.some(e => e.kind === "pointermove" && e.source === "parent"));
    assert.ok(r.events.some(e => e.kind === "key")); assert.equal(r.final_state.visible_point_count, 2); assert.deepEqual(errors, []);
    const results = { passed: 6, scenarios: ["640×540 görünümde 180 px çember ve kontroller çakışmaz; taslak transparandır",
      "Beklemede tekrar boyama yok, simüle odak kaybında ve sonuç ekranında kare istekleri durur, odakla tek döngü sürer",
      "Ayrık çizgiler ve nokta resize sonrası korunur, Temizle ve yeni turda eski iz kalmaz",
      "1.25 piksel oranında merkez ve canvas ölçeği korunur; gereksiz resize oyunu bitirmez", "coalesced API olmadan gerçek hareket olayları saklanır; dokunma çizim yapmaz",
      "klavye ile Temizle/Tamamla ve sıfır uzunluklu çizgi kayıtta korunur"] };
    fs.writeFileSync(path.join(artifacts, "demo-edgecase-results.json"), JSON.stringify(results, null, 2)); console.log(JSON.stringify(results));
  } finally {
    await context?.close(); await browser?.close(); await app.close();
    assert.ok(path.resolve(dir).startsWith(path.resolve(os.tmpdir()) + path.sep) && path.basename(dir).startsWith("sekil-ciz-edgecase-"));
    fs.rmSync(dir, { recursive: true, force: true });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
