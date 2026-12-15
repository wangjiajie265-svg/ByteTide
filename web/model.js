/* Cumulative counter estimator. Inputs use seconds and decimal bytes. */
"use strict";
const Tide=(()=>{
  function parse(text){
    const lines=text.replace(/^\uFEFF/,"").trim().split(/\r?\n/);
    if(!/^seconds,done,total(,writes(,finished,active,pending)?)?$/.test(lines.shift().trim()))
      throw Error("首行应为 seconds,done,total，可选 writes 或完整采集列。");
    const width=text.replace(/^\uFEFF/,"").trim().split(/\r?\n/,1)[0].split(",").length;
    return lines.map(line=>{
      const row=line.split(",");
      if(row.length!==width)throw Error("CSV 列数与表头不符。");
      return row.map(v=>v.trim()===""?null:Number(v));
    });
  }
  function inspect(rows){
    if(!Array.isArray(rows)||!rows.length||rows.length>100000)throw Error("记录需包含 1 至 100,000 行。");
    let first=0;
    for(let i=0;i<rows.length;i++){
      const [time,done,total,writes,finished,active,pending]=rows[i];
      if(![3,4,7].includes(rows[i].length)||!Number.isFinite(time)||time<0||
        !Number.isSafeInteger(done)||!Number.isSafeInteger(total)||total<=0||done<0||done>total||
        (writes!=null&&(!Number.isSafeInteger(writes)||writes<0))||
        (rows[i].length===7&&(![finished,active,pending].every(v=>Number.isSafeInteger(v)&&v>=0)||finished>done||active>pending)))
        throw Error("第 "+(i+1)+" 行的时间、字节数或任务数不合法。");
      if(i&&time-rows[i-1][0]<.000001)throw Error("采样时间必须严格递增。");
      if(i&&(done<rows[i-1][1]||total!==rows[i-1][2]))first=i;
    }
    return {rows:rows.slice(first),discarded:first};
  }
  // Piecewise linear interpolation of the OBSERVED prefix only.
  function value(rows,t,column=1){
    if(t<=rows[0][0])return rows[0][column];
    if(t>=rows.at(-1)[0])return rows.at(-1)[column];
    let a=0,b=rows.length-1;
    while(b-a>1){
      const j=(a+b)>>1;
      if(rows[j][0]<=t)a=j;else b=j;
    }
    const f=(t-rows[a][0])/(rows[b][0]-rows[a][0]);
    return rows[a][column]*(1-f)+rows[b][column]*f;
  }
  function quantile(values,p){
    const a=values.slice().sort((x,y)=>x-y),k=(a.length-1)*p,j=Math.floor(k);
    return a[j]+(a[Math.ceil(k)]-a[j])*(k-j);
  }
  function rate(rows,t,window){
    const left=Math.max(rows[0][0],t-window);
    return t>left?(value(rows,t)-value(rows,left))/(t-left):0;
  }
  function forecast(rows,horizon){
    const end=rows.at(-1)[0],age=end-rows[0][0];
    if(age<horizon*2)return null;
    const windows=[.25,.75,2,6,Infinity].map(v=>v*horizon);
    const losses=windows.map(()=>0),history=[];
    const overall=rate(rows,end,Infinity);
    let weight=0;
    // Score trailing-window estimators only on completed historical blocks.
    // Half-overlapping replay blocks are descriptive, not independent trials.
    for(let j=0;j<32;j++){
      const t=end-(1+.5*j)*horizon;
      if(t<rows[0][0]+horizon)break;
      const actual=rate(rows,t+horizon,horizon),w=Math.pow(.9,j);
      history.push(actual);weight+=w;
      windows.forEach((win,i)=>losses[i]+=Math.abs(rate(rows,t,win)-actual)*w);
    }
    const weights=losses.map(l=>1/(l/weight+overall*.15+1)**2);
    const rates=windows.map(w=>rate(rows,end,w));
    const speed=rates.reduce((s,v,i)=>s+v*weights[i],0)/weights.reduce((a,b)=>a+b);
    const low=quantile(history,.1),high=quantile(history,.9);
    // A batch increment spans the quiet observations before it. Estimate
    // rate across completed increments only. The UI separately rejects
    // stale traces. Never charge host writes to this counter.
    const recent=[];
    for(let i=rows.length-1;i>0&&recent.length<80;i--){
      if(rows[i][1]!==rows[i-1][1])recent.push(rows[i]);
    }
    recent.reverse();
    const intervals=recent.slice(1).map((r,i)=>r[0]-recent[i][0]);
    if(intervals.length<3)return {speed,low,high,history};
    const step=(end-rows[0][0])/(rows.length-1);
    const cadence=quantile(intervals,.5),batched=cadence>=2*step;
    const tau=Math.max(cadence*1.4,.23*horizon);
    let ewma=0;
    for(let j=0;j<intervals.length;j++){
      const dt=intervals[j],v=(recent[j+1][1]-recent[j][1])/dt;
      const a=j?1-Math.exp(-dt/tau):1;
      ewma+=a*(v-ewma);
    }
    return {speed:batched?ewma:.8*ewma+.2*speed,low,high,history,batched};
  }
  function analyze(input){
    const {rows,discarded}=inspect(input);
    const [end,done,total,writes,finished,active,pending]=rows.at(-1);
    let last=rows[0][0],positive=[],gaps=[],io=0;
    for(let i=1;i<rows.length;i++){
      const prev=rows[i-1],cur=rows[i];
      gaps.push(cur[0]-prev[0]);
      if(cur[1]>prev[1]){positive.push(cur[0]-last);last=cur[0]}
      if(prev[3]!=null&&cur[3]!=null&&cur[3]>=prev[3])io+=cur[3]-prev[3];
    }
    const age=end-rows[0][0],step=gaps.length?quantile(gaps,.5):1;
    const cadence=positive.length?quantile(positive,.5):0;
    const horizon=Math.max(15,step*3,cadence*2);
    const stale=end-last>=Math.max(3*step,2.5*cadence,15);
    const usable=!stale&&positive.length>=5&&age>=3*horizon&&total>done;
    const model=usable?forecast(rows,horizon):null;
    const gap=total-done;
    return {rows,discarded,age,done,total,end,step,cadence,stale,gap,finished,active,pending,
      gain:done-rows[0][1],updates:positive.length,unchanged:end-last,io:writes==null?null:io,
      horizon,model,eta:model?.speed>0?gap/model.speed:null,overall:age?rate(rows,end,Infinity):null};
  }
  function plan(remaining,deadline,assumed){
    if(![remaining,deadline,assumed].every(Number.isFinite)||deadline<=0||remaining<0||assumed<0)
      throw Error("请输入有效时间和速度。");
    return {required:remaining/deadline,margin:assumed?deadline-remaining/assumed:null,
      deficit:Math.max(0,remaining-assumed*deadline)};
  }
  return {parse,inspect,value,quantile,rate,forecast,analyze,plan};
})();
if(typeof module!=="undefined")module.exports=Tide;
