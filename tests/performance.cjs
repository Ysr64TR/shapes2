"use strict";
// Yalnız sentetik veri. Çıktı JSON'u stdout'a, geçici veritabanı OS dizinine gider.
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const { chromium } = require("playwright");
const root = path.resolve(process.argv[2] || path.join(__dirname, ".."));
const { createApplication } = require(path.join(root, "server.cjs"));
const { exportRecords } = require(path.join(root, "store.cjs"));

function stats(values) {
  const sorted = values.slice().sort((a,b) => a-b);
  const at = p => +(sorted[Math.ceil(p * sorted.length) - 1] || 0).toFixed(2);
  return { n: values.length, p50: at(.5), p95: at(.95), max: at(1),
    over50: values.filter(v => v > 50).length, over75: values.filter(v => v > 75).length };
}
function gaps(times) { return stats(times.slice(1).map((v,i) => v-times[i])); }

function observe(trackFrames = true) {
  // Her iki sürümde aynı ölçüm. lineTo çağrılarını sarmalamak eski sürümü yapay olarak yavaşlatır.
  Math.random = () => .6;
  const raf = window.requestAnimationFrame, proto = CanvasRenderingContext2D.prototype;
  const clear = proto.clearRect;
  let current;
  proto.clearRect = function(...args) {
    if (current) current.clears++;
    return clear.apply(this,args);
  };
  window.requestAnimationFrame = callback => raf(t => {
    const start = performance.now();
    callback(t);
    if (current && callback.name === "render") current.render.push(performance.now()-start);
  });
  function tick() {
    if (current) current.frames.push(performance.now());
    raf(tick);
  }
  if (trackFrames) raf(tick);
  window.phases = {};
  const sendRequest = window.fetch;
  window.fetch = (...args) => {
    const before = performance.now(), promise = sendRequest(...args);
    if (current === phases.save && current) {
      current.beforeFetch = before - current.start;
      current.fetchCall = performance.now() - before;
    }
    return promise;
  };
  window.phase = name => {
    if (current) current.end = performance.now();
    current = name ? phases[name] = { start:performance.now(), frames:[], render:[], clears:0 } : null;
  };
  let completed = 0;
  document.addEventListener("click", e => { if (e.target.id === "complete" && ++completed === 10) phase("save"); }, true);
  addEventListener("DOMContentLoaded", () => {
    new MutationObserver(() => { if (!document.querySelector("#next").hidden) phase(null); })
      .observe(document.querySelector("#next"), {attributes:true,attributeFilter:["hidden"]});
  });
  // Birleştirilmiş paket baskısı. Basma ve bırakma gerçek tarayıcı giriş yolundandır.
  window.packets = (count, size, delay) => new Promise(resolve => {
    const canvas = document.querySelector("#surface");
    let i = 0;
    function send() {
      const points = [];
      for (let j=0; j<size; j++) {
        const a = 2*Math.PI*(i*size+j+1)/1024;
        points.push({pointerId:1, pointerType:"mouse", isPrimary:true, buttons:1, button:-1,
          timeStamp:performance.now(), clientX:683+140*Math.cos(a), clientY:384+140*Math.sin(a)});
      }
      const e = new PointerEvent("pointermove", {...points.at(-1),bubbles:true});
      e.getCoalescedEvents = () => points;
      canvas.dispatchEvent(e);
      if (++i === count) resolve();
      else setTimeout(send, delay);
    }
    send();
  });
}

// Tarayıcı/zamanlayıcı sapmasını aynı fare yolu ile oyunsuz ölç.
async function control(browser, rate) {
  const page = await browser.newPage({viewport:{width:1366,height:768}});
  try {
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate",{rate});
    await page.setContent('<canvas width="1366" height="768"></canvas>');
    await page.evaluate(() => {
      window.times = []; window.frameTimes = []; window.input = [];
      setInterval(() => times.push(performance.now()),50);
      requestAnimationFrame(function tick(){frameTimes.push(performance.now());requestAnimationFrame(tick);});
      document.addEventListener("pointermove",e=>input.push(performance.now()-e.timeStamp));
    });
    await page.mouse.move(823,384); await page.mouse.down();
    for (let i=1; i<=270; i++) {
      const a = i*2*Math.PI/90;
      await page.mouse.move(683+140*Math.cos(a),384+140*Math.sin(a));
    }
    await page.mouse.up();
    const d = await page.evaluate(() => ({times,frames:frameTimes,input}));
    return {rate,control:true,frames:gaps(d.frames),samples:gaps(d.times),input:stats(d.input)};
  } finally { await page.close(); }
}

async function run(browser, rate) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),"sekil-perf-")), file = path.join(dir,"test.sqlite");
  const app = createApplication({dataFile:file});
  const viewport = {width:1366,height:768};
  const page = await browser.newPage({viewport});
  const errors = [], sent = [];
  try {
    await new Promise((ok,fail) => app.server.once("error",fail).listen(0,"127.0.0.1",ok));
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate",{rate});
    page.on("pageerror", e => errors.push(e.message));
    const save = app.store.save;
    app.store.save = (session, games) => { sent.push(games); return save(session, games); };
    await page.addInitScript(observe);
    await page.goto("http://127.0.0.1:"+app.server.address().port);
    await page.check("#consent-checkbox");
    await page.click("#start");
    const phase = name => page.evaluate(n => window.phase(n),name);
    const flush = () => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    for (let i=0; i<11; i++) {
      if (i) await page.click("#next");
      await page.waitForSelector('#surface[data-recording="true"]');
      await page.mouse.move(823,384);
      await page.mouse.down();
      if (i === 0) {
        await phase("native");
        for (let j=1; j<=90; j++) {
          const a = j*2*Math.PI/90;
          await page.mouse.move(683+140*Math.cos(a),384+140*Math.sin(a));
        }
        await flush(); await phase(null);
      } else if (i === 1) {
        await phase("dense");
        await page.evaluate(() => packets(256,16,16));
        await flush(); await phase(null);
      } else if (i < 10) {
        await page.evaluate(() => packets(12,64,4));
      }
      await page.mouse.up(); await flush();
      if (i === 1) {
        await phase("hover");
        await page.mouse.move(210,320,{steps:60});
        await flush(); await phase(null);
      }
      await page.click("#complete");
      await page.waitForSelector("#next:visible,#retry:visible");
      assert.equal(await page.isVisible("#retry"),false,await page.textContent("#result-message"));
      if (i<9) { assert.equal(fs.existsSync(file),false); assert.equal(sent.length,0); }
    }
    assert.deepEqual(errors,[]);
    assert.deepEqual(sent.map(g => g.length),[10,1]);
    const games = exportRecords(file).games;
    assert.deepEqual(games.map(({session_id,user_index,...g}) => g),sent.flat());
    const synthetic = g => g.events.filter(e => e.kind==="pointermove" && !e.is_trusted);
    for (let i=1; i<10; i++) {
      const moves = synthetic(games[i]);
      assert.equal(moves.length,i===1 ? 4096 : 768);
      assert.ok(moves.every(e => e.draw_action==="append" && e.source==="coalesced"));
    }
    const data = await page.evaluate(() => phases);
    const result = {rate,version:games[0].meta.game_version,viewport,sqliteEqual:true,rows:games.map(g=>g.events.length+g.samples.length)};
    for (const [name,idx] of [["native",0],["dense",1],["hover",1],["save",9]]) {
      const p = data[name], g = games[idx], origin = g.meta.game_origin_perf_ms;
      const inPhase = t => t+origin>=p.start && t+origin<=p.end;
      result[name] = {elapsed:+(p.end-p.start).toFixed(1),frames:gaps(p.frames),render:stats(p.render),clears:p.clears};
      if (name === "save") {
        result.save.frames = gaps([p.start,...p.frames,p.end]);
        result.save.beforeFetch = +p.beforeFetch.toFixed(1);
        result.save.fetchCall = +p.fetchCall.toFixed(1);
      } else {
        result[name].samples = gaps(g.samples.map(s => s.timestamp_ms).filter(inPhase));
        result[name].input = stats(g.events.filter(e=>e.kind==="pointermove" && inPhase(e.received_t_ms)).map(e=>e.applied_t_ms-e.sample_t_ms));
      }
    }
    return result;
  } finally {
    await page.close(); await app.close(); fs.rmSync(dir,{recursive:true,force:true});
  }
}
module.exports = { observe, stats, gaps };
if (require.main === module) (async () => {
  const browser = await chromium.launch({channel:"chrome",headless:true,args:["--disable-gpu"]});
  try {
    for (const rate of (process.env.RATES || "6,12").split(",").map(Number)) {
      const measure = process.env.CONTROL === "1" ? control : run;
      console.log(JSON.stringify({chrome:browser.version(),...await measure(browser,rate)}));
    }
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
