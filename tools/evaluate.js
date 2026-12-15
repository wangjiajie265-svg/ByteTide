"use strict";
const fs=require("node:fs"),path=require("node:path"),T=require("../web/model");
const file=name=>path.join(process.argv[2],name);
const traces=JSON.parse(fs.readFileSync(file("traces.json"),"utf8"));
function evaluate(duration,commit=1){
  const losses={lastSecond:[],average:[],trailing15:[],ema:[],lastCommit:[],byteTide:[]};
  let brackets=0,usable=0,wins=0;
  for(const seq of Object.values(traces)){
    let made=false;
    const past=[];
    let ema=0,previous=0,commitRate=0,lastTime=0;
    for(let t=0;t+duration<=seq.at(-1)[0];t++){
      const total=T.value(seq,t-t%commit),delta=total-previous;
      past.push([t,total]);previous=total;
      ema=t===1?delta:.15*delta+.85*ema;
      if(delta>0){commitRate=delta/(t-lastTime);lastTime=t}
      if(t<Math.max(60,duration*3)||t%7)continue;
      made=true;
      const guess=T.forecast(past,duration);
      const actual=(T.value(seq,t+duration)-T.value(seq,t))/duration;
      const pred={lastSecond:delta,average:total/t,trailing15:T.rate(past,t,15),ema,lastCommit:commitRate,byteTide:guess.speed};
      for(const [method,value] of Object.entries(pred))losses[method].push(Math.abs(value-actual)/1000);
      if(actual>=guess.low&&actual<=guess.high)brackets++;
      if(Math.abs(guess.speed-actual)<Math.abs(delta-actual))wins++;
    }
    if(made)usable++;
  }
  const n=losses.average.length;
  const summary={commit,seconds:duration,traces:usable,forecasts:n,winsVsLast:wins,withinHistoricalBand:brackets,
    methods:Object.fromEntries(Object.entries(losses).map(([key,a])=>[key,{
      meanAbsoluteKBps:+(a.reduce((x,y)=>x+y,0)/n).toFixed(3),
      medianAbsoluteKBps:+T.quantile(a,.5).toFixed(3),
      p90AbsoluteKBps:+T.quantile(a,.9).toFixed(3)}]))};
  console.log(commit,duration,usable,n,Object.values(summary.methods).map(m=>m.meanAbsoluteKBps));
  return summary;
}
fs.writeFileSync(file("results.json"),JSON.stringify([1,10].flatMap(commit=>[5,15,30].map(d=>evaluate(d,commit))),null,2)+"\n");
