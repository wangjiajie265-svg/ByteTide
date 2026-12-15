const t=require("node:test"),a=require("node:assert/strict"),T=require("../web/model");
const dense=Array.from({length:121},(_,i)=>[i,1000*i,2e6]);
t("a steady counter produces a steady estimate",()=>{
  const m=T.analyze(dense);
  a.ok(Math.abs(m.model.speed-1000)<1e-7);a.ok(Math.abs(m.eta-1880)<1e-6);
});
t("batch writes are divided over the full update interval",()=>{
  const rows=dense.map(([time,,size])=>[time,Math.floor(time/10)*10000,size]);
  const m=T.analyze(rows);
  a.equal(m.model.batched,true);a.ok(Math.abs(m.model.speed-1000)<.1);
});
t("process writes cannot advance progress or trigger ETA",()=>{
  const rows=dense.map(([time,,size])=>[time,200,size,8000*time]);
  const m=T.analyze(rows);a.equal(m.gain,0);a.equal(m.io,960000);
  a.equal(m.model,null);a.equal(m.stale,true);
});
t("a single late update cannot become download speed",()=>{
  const rows=dense.map(([time,,size])=>[time,time>110?20000:0,size]);
  a.equal(T.analyze(rows).model,null);
});
t("discard history after progress resets or changes size",()=>{
  const m=T.analyze([...dense,[121,0,2e6],[122,5000,3e6],[123,6000,3e6]]);
  a.equal(m.gain,1000);a.equal(m.discarded,122);a.equal(m.age,1);
});
t("completed task, no time, or recent long plateau",()=>{
  a.equal(T.analyze([[0,10,10]]).gap,0);
  a.equal(T.analyze([...dense,[200,120000,2e6]]).eta,null);
});
t("deadline required rate and pause budget",()=>{
  a.deepEqual(T.plan(6000,60,150),{required:100,margin:20,deficit:0});
  a.deepEqual(T.plan(6000,60,50),{required:100,margin:-60,deficit:3000});
  a.throws(()=>T.plan(1,0,100));
});
t("CSV rejects non-monotone time, malformed rows and unsafe values",()=>{
  for(const body of ["0,2,4\n0,3,4","0,10,7","0,0,0","0,42","0,NaN,10","-10,4,8","0,9,1e18"]){
    a.throws(()=>T.analyze(T.parse("seconds,done,total\n"+body)));
  }
  a.deepEqual(T.parse("\uFEFFseconds,done,total\r\n0,2,9\r\n"),[[0,2,9]]);
});
t("a valid gain can survive a reset of the IO helper",()=>{
  const m=T.analyze([[0,1,100,100],[1,2,100,30],[2,3,100,60]]);
  a.equal(m.io,30);a.equal(m.gain,2);
});
