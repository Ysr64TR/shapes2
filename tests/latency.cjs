"use strict";
// 12× altında uygulama, çizimsiz uygulama ve boş Canvas için eşlenik ölçüm.
// Uygulama koduna ölçüm kancası eklemez, geçici sunucuda yalnız bir RAM turu çalıştırır.
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), os = require("node:os");
const {chromium} = require("playwright");
const {observe, stats, gaps} = require("./performance.cjs");
const root = path.resolve(__dirname,"..");
const previous = path.resolve(process.argv[2] || root);
const trace = process.env.TRACE === "1";
const short = process.env.SHORT === "1";
const nativeOnly = process.env.NATIVE_ONLY === "1";
// Sürekli rAF sayacı zamanlayıcı davranışını değiştirir. Sadece tanı için aç.
const trackFrames = process.env.NO_TICK === "0";
const rate = Number(process.env.RATE || 12);
const modes = (process.env.MODES || "before,control,after,after,control,before").split(",");
const viewport = {width:1366,height:768};

function probe(mode) {
  if (mode === "lowLatency") {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type, options) {
      return getContext.call(this, type, {...options, desynchronized:true});
    };
  }
  // Kontrol de aynı rAF sayacı ve aynı sentetik hareket üreticisini çalıştırır.
  window.controlTimes = [];
  document.addEventListener("DOMContentLoaded", () => {
    if (mode === "control") {
      setInterval(()=>controlTimes.push(performance.now()),50);
      return;
    }
    const create = window.createShapeRecorder;
    window.createShapeRecorder = opts => {
      if (mode === "noPaint") opts.changed = () => {};
      const rec = create(opts), finish = rec.finish;
      rec.finish = (...args) => window.completed = finish(...args);
      return rec;
    };
  });
}

async function endTrace(cdp, events) {
  const done = new Promise(resolve=>cdp.once("Tracing.tracingComplete",resolve));
  await cdp.send("Tracing.end"); await done;
  const timer = events.find(e=>e.name==="TimerInstall" && e.args.data?.timeout===50 && !e.args.data.singleShot);
  assert.ok(timer, "50 ms zamanlayıcı izi yok");
  const main = events.filter(e=>e.pid===timer.pid && e.tid===timer.tid && e.ts>=timer.ts).sort((a,b)=>a.ts-b.ts);
  const ticks = main.filter(e=>e.name==="TimerFire" && e.args.data.timerId===timer.args.data.timerId);
  const tasks = main.filter(e=>e.name==="RunTask" && e.dur);
  const late = [];
  for(let i=1;i<ticks.length;i++) {
    const a=ticks[i-1].ts, b=ticks[i].ts;
    if (b-a<=75000) continue;
    const inside = main.filter(e=>e.ts>=a && e.ts<b && e.dur>0 && e.name!=="RunTask");
    const cursorTasks = tasks.filter(t=>t.ts<b && t.ts+t.dur>a);
    const busy = cursorTasks.reduce((sum,t)=>sum+Math.min(t.ts+t.dur,b)-Math.max(t.ts,a),0);
    const longest = inside.sort((x,y)=>y.dur-x.dur).slice(0,4);
    const ms = name => +(inside.filter(e=>e.name===name).reduce((sum,e)=>sum+e.dur,0)/1000).toFixed(2);
    late.push({gap:+((b-a)/1000).toFixed(1),taskMs:+(busy/1000).toFixed(1),tick:i,
      elapsed:+((a-timer.ts)/1000).toFixed(1),gc:ms("MinorGC")+ms("MajorGC"),commit:ms("Commit"),
      input:ms("EventDispatch"),raf:ms("FireAnimationFrame"),
      scripts:inside.filter(e=>e.name==="EvaluateScript").map(e=>(e.args?.data?.url||"").split("/").pop().slice(0,80)),
      longest:longest.map(e=>[e.name,e.args?.data?.functionName||e.args?.data?.type||"",+(e.dur/1000).toFixed(1)])});
  }
  const totals = {};
  for(const name of ["RunTask","FireAnimationFrame","EventDispatch","Commit","Paint","Layout","UpdateLayoutTree","MinorGC","MajorGC","TimerFire"]) {
    const list = main.filter(e=>e.name===name && e.dur>0 && e.ts<=ticks.at(-1).ts);
    totals[name]=stats(list.map(e=>e.dur/1000));
  }
  return {ticks:ticks.length,timerCallback:stats(ticks.map(e=>e.dur/1000)),taskCount:tasks.length,late,totals};
}

async function trial(browser,mode) {
  const base = mode==="before" || mode==="noPaint" ? previous : root;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(),"sekil-latency-")), file=path.join(dir,"test.sqlite");
  const app = require(path.join(base,"server.cjs")).createApplication({dataFile:file});
  const page=await browser.newPage({viewport}), errors=[], events=[];
  try {
    page.on("pageerror",e=>errors.push(e.message));
    await new Promise((ok,fail)=>app.server.once("error",fail).listen(0,"127.0.0.1",ok));
    const cdp=await page.context().newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate",{rate});
    if (trace) {
      cdp.on("Tracing.dataCollected",({value})=>events.push(...value));
      await cdp.send("Tracing.start",{categories:"-*,devtools.timeline,disabled-by-default-devtools.timeline,toplevel,v8,blink.user_timing"});
    }
    await page.addInitScript(observe, trackFrames);
    await page.addInitScript(probe,mode);
    const url="http://127.0.0.1:"+app.server.address().port;
    if (mode==="control") {
      await page.route(url+"/",route=>route.fulfill({contentType:"text/html",body:'<body style="margin:0"><canvas id="surface" width="1366" height="768"></canvas><button hidden id="next"></button></body>'}));
    }
    await page.goto(url);
    if(mode!=="control"){
      await page.check("#consent-checkbox"); await page.click("#start");
      await page.waitForSelector('#surface[data-recording="true"]');
    }
    if (short) await page.evaluate(async()=>{
      phase("idle");
      await new Promise(resolve=>setTimeout(resolve,2200));
      phase(null);
    });
    await page.mouse.move(823,384); await page.mouse.down();
    await page.evaluate(()=>phase("native"));
    for(let i=1;i<=(nativeOnly ? 360 : 120);i++){
      const angle=i*2*Math.PI/120;
      await page.mouse.move(683+140*Math.cos(angle),384+140*Math.sin(angle));
    }
    if (nativeOnly) await page.evaluate(()=>phase(null));
    else await page.evaluate(async quick=>{
      phase("dense"); await packets(quick ? 96 : 256,16,16);
      phase("burst"); await packets(quick ? 24 : 48,128,16);
      phase(null);
    },short);
    await page.mouse.up();
    await page.evaluate(()=>phase("hover"));
    await page.mouse.move(210,320,{steps:60});
    await page.evaluate(()=>phase(null));
    if(mode!=="control"){
      if(mode==="noPaint") await page.evaluate(()=>{document.querySelector("#complete").disabled=false;});
      await page.click("#complete");
      await page.waitForSelector("#next:visible");
    }
    const timeline = trace ? await endTrace(cdp,events) : undefined;
    assert.deepEqual(errors,[]); assert.ok(!fs.existsSync(file));
    const data=await page.evaluate(()=>{
      const g=window.completed, origin=g?.meta.game_origin_perf_ms || 0;
      const times=g?g.samples.map(e=>e.timestamp_ms+origin):controlTimes;
      const moves=g?g.events.filter(e=>e.kind==="pointermove" && !e.is_trusted):[];
      return {times,phases,version:g?.meta.game_version,moves:moves.filter(e=>e.draw_action==="append").length,
        costs:moves.map(e=>[e.received_t_ms+origin,e.applied_t_ms-e.received_t_ms,e.batch_sample_index])};
    });
    if(mode!=="control") assert.equal(data.moves,nativeOnly ? 0 : short ? 96*16+24*128 : 256*16+48*128);
    const result={mode,version:data.version,chrome:browser.version(),rate,timeline,
      trackFrames,short,nativeOnly,
      desynchronized:await page.evaluate(()=>document.querySelector("#surface").getContext("2d").getContextAttributes().desynchronized)};
    for(const [key,p] of Object.entries(data.phases)){
      const within=t=>t>=p.start && t<p.end;
      const times=data.times.filter(within),sampleGaps=times.slice(1).map((t,i)=>+(t-times[i]).toFixed(4));
      const cost=data.costs.filter(([t,,i])=>within(t)&&i===(key==="dense"?16:128)).map(e=>e[1]);
      result[key]={ms:Math.round(p.end-p.start),samples:stats(sampleGaps),sampleGaps,frames:gaps(p.frames),render:stats(p.render),packet:stats(cost)};
    }
    return result;
  } finally {
    await page.close(); await app.close();
    fs.rmSync(dir,{recursive:true,force:true});
  }
}
(async()=>{
  const browser=await chromium.launch({channel:"chrome",headless:true,args:["--disable-gpu"]});
  try {
    for(const mode of modes){
      const row=await trial(browser,mode);
      console.log(JSON.stringify(row));
    }
  } finally { await browser.close(); }
})().catch(e=>{ console.error(e); process.exitCode=1; });
