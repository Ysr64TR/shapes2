"use strict";
// Kullanım: node tests/record-equivalence.cjs <önceki-demo-klasörü>
// Tek fark olarak beklenen uygulama sürümü dışında, kayıtların tümünü karşılaştır.
const assert = require("node:assert/strict"), path = require("node:path");
const current = path.resolve(__dirname, ".."), previous = path.resolve(process.argv[2]);
const {randomUUID} = require("node:crypto");
const id = randomUUID();

function run(root) {
  const C = require(path.join(root,"config.js")), E = require(path.join(root,"engine.js"));
  const create = require(path.join(root,"recorder.js")), drawing = E.createDrawing();
  const { validateRecord } = require(path.join(root,"validation.cjs"));
  let t=1000, tick, stopped=false;
  const r=create({drawing,clock:()=>t,every:(cb,ms)=>{assert.equal(ms,50);tick=cb;return 1;},cancelTimer:()=>{stopped=true;}});
  r.start({...E.createTask(1366,768,()=>0.6),game_version:C.version,renderer_version:C.rendererVersion,
    performance_time_origin:1793650000000,started_utc:"2026-11-03T09:00:00.000Z",time_zone:"Europe/Istanbul",
    device_pixel_ratio:1,movement_source:"pointermove",coalesced_supported:true,sample_interval_ms:50},id,0);
  function send(type,buttons,extra={},on=true,enabled=true) {
    r.pointer({type,timeStamp:t,pointerId:1,pointerType:"mouse",isPrimary:true,isTrusted:true,
      clientX:601.25,clientY:145.125,buttons,button:type==="pointermove"?-1:0,...extra},on,enabled);
  }
  function packet(buttons) {
    t+=20;
    const points=Array.from({length:128},(_,i)=>({
      timeStamp:t-16+i/8,pointerId:1,pointerType:"mouse",isPrimary:true,buttons,button:-1,
      clientX:400+i/8,clientY:200.1+i/16
    }));
    send("pointermove",buttons,{getCoalescedEvents:()=>points});
  }
  for(let i=0;i<80;i++) {
    packet(0); send("pointerdown",1); packet(1); t+=10; tick();
    switch(i%8) {
      case 0: send("pointercancel",0);r.interrupt("pointercancel");break;
      case 1: send("lostpointercapture",0);break;
      case 2: send("pointermove",0);break;
      case 3: r.attention("focus",false);r.attention("focus",true);break;
      case 4: send("pointermove",1,{},true,false);break;
      case 5: send("pointermove",1,{clientX:-1.25,getCoalescedEvents:()=>[]});break;
      case 6: send("pointermove",1,{pointerType:"touch",pointerId:2});break;
      case 7: send("pointermove",1,{timeStamp:999});break;
    }
    send("pointerup",0);send("pointerdown",1,{},false);r.outside();
    if(i%10===0) r.action("clear");
  }
  r.action("submit");const game=r.finish("completed","submitted");
  assert.ok(stopped);validateRecord(game);
  return game;
}
const a=run(previous),b=run(current);
const before=a.meta.game_version,after=b.meta.game_version;
assert.notEqual(before,after);
a.meta.game_version=after;
assert.deepEqual(a,b);
console.log(JSON.stringify({before,after,events:b.events.length,samples:b.samples.length,quality:b.quality,equalExceptGameVersion:true}));
