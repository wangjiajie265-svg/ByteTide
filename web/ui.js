"use strict";
const $=s=>document.getElementById(s);
const fixed=(v,k=2)=>v.toLocaleString("zh-CN",{minimumFractionDigits:k,maximumFractionDigits:k});
const bytes=v=>v>=1e9?fixed(v/1e9)+" GB":v>=1e6?fixed(v/1e6)+" MB":v>=1e3?fixed(v/1e3)+" KB":Math.round(v)+" B";
const rate=v=>bytes(v)+"/s";
function duration(seconds){
  if(seconds<60)return Math.floor(seconds)+" 秒";
  if(seconds<3600)return Math.floor(seconds/60)+" 分 "+Math.floor(seconds%60)+" 秒";
  if(seconds<86400)return Math.floor(seconds/3600)+" 时 "+Math.floor(seconds/60%60)+" 分";
  return fixed(seconds/86400,1)+" 天";
}
function sample(index){
  // Fictional data. Quantized writes and folder totals intentionally diverge.
  const rows=[],size=64e9;
  let value=32e9,written=0,posted=value,seed=369;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let i=0;i<=240;i++){
    const v=5.6+2.3*Math.sin(i*.077)+1.6*Math.cos(i*.16)+1.4*rand();
    const step=Math.round(i&&!(i>=100&&i<125)&&!(i>164&&i<178)?v*1e7:0);
    value+=step;written+=step+Math.floor(rand()*1.1e6);
    if(index===0||index===2||(i%8===0&&i<=193))posted=value;
    if(index===2&&i>=150)posted-=9e9;
    rows.push([i*10,posted,size,written,Math.floor(posted/4e9)*4e9,2,Math.ceil((size-posted)/4e9)]);
  }
  return rows;
}
const payload=JSON.parse($("payload").textContent);
const choices=["波动下载","延迟记账","进度回退"];
if(payload.rows)choices.unshift("本机快照");
let current,mode="bytes",custom=false,tipIndex=null;
let originalRows;
function choose(i){
  custom=false;
  const isLocal=payload.rows&&i===0;
  load(isLocal?payload.rows:sample(i-(payload.rows?1:0)),isLocal?"本机下载快照":"下载进度分析",i);
}
function load(rows,title,tab){
  const result=Tide.analyze(rows);current=result;originalRows=rows;tipIndex=null;
  const local=payload.rows&&tab===0;
  $("title").textContent=title;
  $("intro").textContent=local?"只读采样 · 截至 "+payload.time+" · 打开后不会自动更新":custom?"已载入 CSV，仅在此页面分析。":"模拟记录 · 可导入自己的日志，检查下载进度与剩余时间。";
  Array.from($("datasets").children).forEach((el,i)=>el.classList.toggle("active",i===tab));
  const {done,total,gap,age,finished,io,updates,unchanged,pending,active,model,eta,stale}=result;
  $("percent").textContent=gap&&done/total>.999?">99.9":fixed(100*done/total,1);
  $("got").textContent=bytes(done);$("total").textContent=bytes(total);$("left").textContent=bytes(gap);
  $("done").style.width=(100*(finished??done)/total)+"%";
  $("part").style.width=100*(finished!=null?done-finished:0)/total+"%";
  $("type").textContent="已记录进度";
  $("badge").textContent=!gap?"已完成":result.discarded?"已截去回退前记录":!model?"等待有效增量":"进度有更新";
  $("speed").textContent=updates>=2?rate(result.overall):"样本不足";
  $("eta").textContent=!gap?"已完成":eta?duration(eta):"暂不推算";
  $("use").disabled=!model;
  $("hours").value=6;$("deadline").value=60;
  $("what").value=model?Math.max(.001,model.speed/1e6).toFixed(3):"";
  $("what").placeholder="输入网速";
  $("writing").hidden=io==null;
  $("count").textContent=result.rows.length+" 次采样";
  $("range").textContent="覆盖 "+duration(age);
  const notes=[];
  if(result.discarded)notes.push("检测到总量变化或进度回退，已跳过前 "+result.discarded+" 条记录。");
  if(pending!=null)notes.push("剩余 "+pending+" 个文件，其中 "+active+" 个处于活动状态。");
  if(finished!=null)notes.push("已完成文件 "+bytes(finished)+"，未完成分卷已记录 "+bytes(done-finished)+"。");
  if(model)notes.push("近期估算 "+rate(model.speed)+"，若维持这一速度，还需约 "+duration(eta)+"。");
  else if(gap)notes.push(stale?"最近 "+duration(unchanged)+" 没有进度更新，可能存在延迟记账。":"有效更新不足，暂不外推完成时间。");
  if(io!=null)notes.push("本次进程写入 "+bytes(io)+"，可能含缓存及其他任务，未计入下载进度。");
  $("message").textContent=notes.join("");
  $("time").textContent="记录增加 "+bytes(result.gain)+"　·　计数更新 "+updates+" 次";
  plan();draw();
}
function plan(){
  const hours=$("hours").valueAsNumber,speed=$("what").valueAsNumber,valid=Number.isFinite(speed)&&speed>=.001&&speed<=10000;
  $("slack").className="";
  if(!(hours>=.1&&hours<=720)){
    $("need").textContent="—";$("slack").textContent="请输入 0.1 到 720 小时。";return;
  }
  const p=Tide.plan(current.gap,hours*3600,valid?speed*1e6:0);
  $("need").textContent=rate(p.required);
  if(!current.gap){$("slack").textContent="任务已完成，无需继续下载。";return}
  if(!valid){$("slack").textContent="填入假设网速，试算可暂停的时长。";return}
  $("slack").className=p.margin<0?"warn":"";
  $("slack").textContent=p.margin<0?"按此速度到时还差 "+bytes(p.deficit):"按此速度最多可暂停 "+duration(p.margin);
}
const chart=$("graph");
function draw(){
  if(!current||!chart.clientWidth)return;
  const {rows,age,io}=current,w=chart.clientWidth,h=chart.clientHeight,r=Math.max(1,window.devicePixelRatio||1);
  chart.width=Math.round(w*r);chart.height=Math.round(h*r);
  const g=chart.getContext("2d");g.scale(r,r);
  const width=w-74,top=12,height=h-40,left=66;
  const x=t=>left+width*(t-rows[0][0])/Math.max(age,.01);
  const lines=[[],[]];
  const colors=["#255be8","#ee8b38"];
  let max=1;
  for(let k=0;k<2;k++){
    const col=k===0?1:3;
    if(k===1&&io==null)continue;
    let sum=0;
    for(let i=0;i<rows.length;i++){
      const a=rows[i],b=rows[Math.max(0,i-1)];
      const delta=a[col]==null||b[col]==null?0:Math.max(0,a[col]-b[col]);
      sum+=delta;
      const v=mode==="rate"?delta/(a[0]-b[0]||1):sum;
      max=Math.max(max,v);lines[k].push(v);
    }
  }
  const base=10**Math.floor(Math.log10(max/4)),step=[1,1.5,2,2.5,3,4,5,6,8,10].find(n=>n*base>=max/4)*base;
  const y=v=>top+height*(1-v/(step*4));
  g.fillStyle="#7887a3";g.font="11px Segoe UI, sans-serif";g.textAlign="right";g.textBaseline="middle";
  for(let i=0;i<5;i++){
    const yy=y(step*i),v=step*i;
    const unit=v>=1e9?"GB":v>=1e6?"MB":v>=1000?"KB":"B",div={GB:1e9,MB:1e6,KB:1e3,B:1}[unit];
    g.fillText(i?+(v/div).toFixed(2)+" "+unit+(mode==="rate"?"/s":""):"0",left-9,yy);
    g.beginPath();g.moveTo(left,yy);g.lineTo(w-8,yy);g.strokeStyle="#e5ebf4";g.lineWidth=1;g.stroke();
  }
  const ticks=w>780?8:w>400?4:2;
  for(let i=0;i<=ticks;i++){
    const t=i*age/ticks;
    g.textAlign=i===0?"left":i===ticks?"right":"center";
    if(!age&&i!==0)continue;
    g.fillText(age>=3600?(t/3600).toFixed(1)+" h":age>=120?+(t/60).toFixed(1)+" min":Math.round(t)+" s",left+i*width/ticks,h-9);
  }
  for(const k of [1,0]){
    const a=lines[k];if(!a.length)continue;
    const color=colors[k];
    const line=new Path2D();
    for(let i=0;i<rows.length;i++)line.lineTo(x(rows[i][0]),y(a[i]));
    const area=new Path2D(line);
    area.lineTo(w-8,y(0));area.lineTo(left,y(0));area.closePath();
    const shade=g.createLinearGradient(0,top,0,height+top);
    shade.addColorStop(0,color+"2a");shade.addColorStop(1,color+"02");g.fillStyle=shade;g.fill(area);
    g.lineJoin="round";g.strokeStyle=color;g.lineWidth=k?1.65:2.2;g.setLineDash(k?[6,4]:[]);g.stroke(line);g.setLineDash([]);
  }
  function point(cx,cy,color){
    g.fillStyle=color;g.strokeStyle="white";g.lineWidth=1.8;
    g.beginPath();g.arc(cx,cy,4,0,2*Math.PI);g.fill();g.stroke();
  }
  const show=tipIndex!=null,i=show?tipIndex:rows.length-1,cx=x(rows[i][0]);
  $("tip").hidden=!show;
  if(show){
    g.strokeStyle="#9daec9";g.lineWidth=1;g.beginPath();g.moveTo(cx,top);g.lineTo(cx,h-28);g.stroke();
    const pretty=mode==="rate"?rate:bytes;
    $("tip").textContent="第 "+(i+1)+" 个采样 · "+duration(rows[i][0]-rows[0][0])+"\n已记录　"+pretty(lines[0][i])+(io==null?"":"\n进程写入　"+pretty(lines[1][i]));
    $("tip").style.left=Math.max(0,Math.min(w-$("tip").offsetWidth,cx+14))+"px";
  }
  for(const k of [1,0])if(lines[k].length)point(cx,y(lines[k][i]),colors[k]);
  chart.onpointermove=e=>{
    const t=(e.offsetX-left)/width*age+rows[0][0];
    let a=0,b=rows.length-1;
    while(b-a>1){const m=(a+b)>>1;if(rows[m][0]<t)a=m;else b=m}
    tipIndex=Math.abs(rows[a][0]-t)<Math.abs(rows[b][0]-t)?a:b;draw();
  };
}
chart.onpointerleave=chart.onblur=()=>{tipIndex=null;draw()};
chart.onkeydown=e=>{
  if(!["ArrowLeft","ArrowRight"].includes(e.key))return;
  e.preventDefault();tipIndex=Math.max(0,Math.min(current.rows.length-1,(tipIndex??current.rows.length-1)+(e.key==="ArrowLeft"?-1:1)));draw();
};
for(const key of ["bytes","rate"])$(key).onclick=()=>{
  mode=key;$("bytes").classList.toggle("active",key==="bytes");$("rate").classList.toggle("active",key==="rate");draw();
};
$("deadline").oninput=e=>{$("hours").value=e.target.value/10;plan()};
$("hours").oninput=e=>{$("deadline").value=e.target.value*10;plan()};
$("what").oninput=plan;
$("use").onclick=()=>{$("what").value=Math.max(.001,current.model.speed/1e6).toFixed(3);plan()};
$("save").onclick=()=>{
  const name="seconds,done,total,writes,finished,active,pending".split(",").slice(0,originalRows[0].length).join(",");
  const body=name+"\n"+originalRows.map(r=>r.join(",")).join("\n")+"\n";
  const a=document.createElement("a");a.download="ByteTide.csv";
  a.href=URL.createObjectURL(new Blob([body],{type:"text/csv"}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),6000);
};
$("load").onclick=()=>{$("file").value="";$("file").click()};
$("file").onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  try{
    if(file.size>10*1024*1024)throw Error("请使用小于 10 MB 的记录。");
    const rows=Tide.parse(await file.text());Tide.inspect(rows);custom=true;load(rows,"导入的下载记录",-1);
  }catch(e){$("error").textContent=e.message;$("error").hidden=false;setTimeout(()=>$("error").hidden=true,6000)}
};
$("help").onclick=()=>$("about").showModal();$("ok").onclick=()=>$("about").close();
choices.forEach((name,i)=>{
  const b=document.createElement("button");b.textContent=name;b.onclick=()=>choose(i);$("datasets").append(b);
});
coast();choose(0);
new ResizeObserver(draw).observe(chart);
