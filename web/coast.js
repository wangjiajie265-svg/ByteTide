"use strict";
// Original geometric harbour illustration. Progress and measured values
// live in the surrounding HTML, separate from this decorative skyline.
function coast(){
  let clouds="",windows="",loads="",water="";
  const palette=["#ff8954","#edbe64","#456ac4","#90d8d7","#ee6a47","#fadd87"];
  let seed=265;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(const [x,y,k] of [[370,70,.78],[508,36,.5],[704,80,.64],[284,126,.4]]){
    clouds+='<path transform="translate('+x+' '+y+')scale('+k+')" fill="#d9f7ff" opacity=".32" d="M0 13q4-14 22-12c10-26 43-25 53-6q25-3 32 11q12-3 21 7Z"/>';
  }
  for(let i=0;i<27;i++){
    const x=282+i*19,h=10+random()*27;
    windows+='<rect x="'+x+'" y="'+(181-h)+'" width="18" height="'+h+'" fill="#487fbf"/>';
  }
  for(let i=0;i<6;i++)for(let j=0;j<[2,2,3,3,2,1][i];j++){
    loads+='<g transform="translate('+(474+i*33)+' '+(160-18*j)+')"><rect width="32" height="17" rx=".8" fill="'+palette[Math.floor(random()*6)]+'"/><path d="M4 3v11m5-11v11m5-11v11m5-11v11m5-11v11m4-11v11" stroke="#182741" opacity=".19" stroke-width="1.6"/><path d="M0 1h32" stroke="white" opacity=".5"/></g>';
  }
  for(let i=0;i<124;i++){
    const x=250+random()*550,y=187+random()*70,len=random()*46;
    water+='<path stroke="'+(x>538&&x<690?"#ffce84":"#a0edff")+'" opacity="'+(.1+random()*.45)+'" stroke-width="'+(random()*1.5+.5)+'" d="M'+x+' '+y+'h'+len+'"/>';
  }
  document.getElementById("sea").innerHTML=
    '<defs><linearGradient id="sky" x2=".96" y2=".45"><stop stop-color="#1741bd"/><stop offset=".55" stop-color="#2866e2"/><stop offset="1" stop-color="#7ccce6"/></linearGradient>'+
    '<linearGradient id="ocean" x2="0" y2="1"><stop stop-color="#419cd4"/><stop offset=".58" stop-color="#133caa"/><stop offset="1" stop-color="#152d8b"/></linearGradient>'+
    '<linearGradient id="shade"><stop stop-color="#173daa"/><stop offset=".4" stop-color="#1d4ac0" stop-opacity=".88"/><stop offset=".63" stop-color="#15409c" stop-opacity="0"/></linearGradient>'+
    '<linearGradient id="sun" x2="0" y2="1"><stop stop-color="#fff1ba"/><stop offset="1" stop-color="#fec579"/></linearGradient></defs>'+
    '<rect width="800" height="336" fill="url(#sky)"/><circle cx="625" cy="107" r="69" fill="#f5ffdf" opacity=".12"/><circle cx="625" cy="107" r="55" fill="url(#sun)"/>'+clouds+
    '<path d="M180 166 345 96 399 136 444 109 513 142 591 132 629 154 780 87 820 115V226H0Z" fill="#5385c7"/>'+
    '<path d="m290 133 107 15 21-15 47 29 130 8 110-41 53 7 65-21v95H160Z" fill="#3f6bb8"/>'+windows+
    '<g stroke="#225596" stroke-linejoin="round" fill="none" stroke-width="3"><path d="M754 175V89l-27 41h70l-43-41m0 23h-12m12 21-23 43m23-43 24 43m-90-2v-62l-18 29h45l-27-29m-2 30-17 32m20-32 17 32"/><path d="M777 130v21m-4 0h8" stroke-width="1.7"/></g>'+
    '<path fill="#1c5094" d="M650 161h100v10h50v27H630Z"/><rect y="180" width="800" height="156" fill="url(#ocean)"/>'+water+
    '<g transform="translate(0,-3)"><path d="M417 166h58v13h202l37-11-9 22-24 12H451l-27-14Z" fill="#102d5a"/>'+
    '<path d="M428 190h277l-18 11H449Z" fill="#f06c40"/><path d="M418 166h54m201 13 41-11" stroke="#fbf3d4" stroke-width="3"/>'+
    '<path d="M432 166v-39h29v39" fill="#e8f3e9"/><path d="M428 125h36v11h-36z" fill="#d0efed"/><path d="M433 130h26m-23 11h7m5 0h7m-19 10h6m5 0h6" stroke="#36547b" stroke-width="3"/>'+
    '<path d="M443 125V99m-9 9h17m-10-9h4" stroke="#143861" stroke-width="2"/><path d="M424 166v-19h7v19" fill="#f87550"/>'+loads+
    '<circle cx="695" cy="181" r="2.6" fill="#e5f0eb"/><path d="M398 205h316m-338 5h82m122 1h143" fill="none" stroke="#caeff8" stroke-width="1.5" opacity=".8"/></g>'+
    '<g fill="none" stroke="#f6fcff" stroke-linecap="round" stroke-width="2"><path d="M513 80q6-2 10 4 3-6 10-6m-47 17q5-2 9 3 3-5 8-6m150-45q5-1 8 3 3-5 8-5"/></g>'+
    '<rect width="800" height="336" fill="url(#shade)"/>';
}
