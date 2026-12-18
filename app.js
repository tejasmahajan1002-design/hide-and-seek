const $=id=>document.getElementById(id);
const canvas=$('field'), ctx=canvas.getContext('2d');
let state=null, token='', code='', walls=[], keys={}, pointer=null, lastError='', busy=false;
const directions={up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]};
fetch('/api/map').then(r=>r.json()).then(d=>walls=d.walls).catch(()=>{});
async function api(route,data={}){
  const r=await fetch('/api/'+route,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({code,token,...data})});
  const j=await r.json(); if(!r.ok) throw Error(j.error||'Connection failed'); return j;
}
function setState(s){state=s; walls=s.walls; renderUI();}
async function enter(create){
  if(busy)return; busy=true; $('error').textContent='';
  try{
    const j=await api('join',{create,name:$('name').value||'Player',code:$('code').value.trim().toUpperCase()});
    token=j.token; code=j.state.code; setState(j.state);
    $('intro').hidden=true; $('game').hidden=false; $('previewHelp').hidden=true;
    document.querySelector('main').classList.add('playing');
  }catch(e){$('error').textContent=e.message;}finally{busy=false;}
}
$('create').onclick=()=>enter(true);
$('join').onclick=()=>enter(false);
$('code').addEventListener('keydown',e=>{if(e.key==='Enter') enter(false);});
$('start').onclick=async()=>{try{setState((await api('start')).state);}catch(e){$('message').textContent=e.message;}};
$('leave').onclick=async()=>{try{await api('leave');}catch(e){} state=null;token='';code='';keys={}; $('intro').hidden=false;$('game').hidden=true;$('previewHelp').hidden=false;document.querySelector('main').classList.remove('playing');$('badge').textContent='Preview';};
$('copy').onclick=async()=>{
  const link=new URL(location.href);link.search='';link.searchParams.set('room',code);
  try{await navigator.clipboard.writeText(link.toString());$('copy').textContent='Copied';setTimeout(()=>$('copy').textContent='Copy invite',1500);}
  catch(e){$('message').textContent='Share room code '+code+' or this address: '+link.toString();}
};
const invite=new URLSearchParams(location.search).get('room');
if(invite) $('code').value=invite.slice(0,6).toUpperCase();
function renderUI(){
  if(!state)return;
  const me=state.players.find(p=>p.id===state.me), seeker=state.players.find(p=>p.id===state.seeker);
  $('roomCode').textContent=state.code;
  $('badge').textContent=state.phase==='playing'?'Round live':state.phase==='results'?'Results':'Lobby';
  $('start').hidden=state.me!==state.host || state.phase==='playing';
  $('start').disabled=state.players.length<2;
  $('start').textContent=state.phase==='results'?'Next round':'Start round';
  if(state.phase==='lobby') $('message').textContent='Waiting for players. Share the invite and start when ready.';
  else if(state.phase==='results'){
    const winner=state.players.reduce((a,b)=>a.score>=b.score?a:b);
    $('message').textContent='Round over. Leader: '+winner.name+' · '+winner.score+' points. The host can start the next round.';
  }else if(me?.tagged) $('message').textContent='Tagged! Watch the rest of this round.';
  else if(state.me===state.seeker) $('message').textContent='You are the seeker. Click or tap a visible hider to tag.';
  else $('message').textContent='You are hiding. Keep behind cover. Seeker: '+(seeker?.name||'Player');
  const roster=$('roster');roster.replaceChildren();
  for(const p of [...state.players].sort((a,b)=>b.score-a.score)){
    const el=document.createElement('span');el.className='chip';
    const dot=document.createElement('i');dot.style.background=p.color;el.append(dot);
    el.append(document.createTextNode(p.name+(p.id===state.me?' (you)':'')+(p.id===state.seeker?' · Seeker':'')+(p.tagged?' · Tagged':'')+' · '+p.score+' pt'));
    roster.append(el);
  }
}
const keyMap={w:'up',arrowup:'up',s:'down',arrowdown:'down',a:'left',arrowleft:'left',d:'right',arrowright:'right'};
window.addEventListener('keydown',e=>{const d=keyMap[e.key.toLowerCase()];if(d && state && !['INPUT','TEXTAREA'].includes(document.activeElement?.tagName)){e.preventDefault();keys[d]=true;}});
window.addEventListener('keyup',e=>{const d=keyMap[e.key.toLowerCase()];if(d) keys[d]=false;});
window.addEventListener('blur',()=>keys={});
document.querySelectorAll('[data-dir]').forEach(b=>{
  b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);keys[b.dataset.dir]=true;};
  b.onpointerup=b.onpointercancel=()=>keys[b.dataset.dir]=false;
});
function point(e){const r=canvas.getBoundingClientRect();return {x:(e.clientX-r.left)*1000/r.width,y:(e.clientY-r.top)*650/r.height};}
canvas.addEventListener('pointermove',e=>pointer=point(e));
canvas.addEventListener('pointerdown',e=>{pointer=point(e);fire(pointer);});
async function fire(pt){
  if(!state||state.phase!=='playing'||state.me!==state.seeker)return;
  try{const j=await api('shot',pt);if(state && j.state.code===code) setState(j.state);}catch(e){}
}
$('tag').onclick=()=>{const me=state?.players.find(p=>p.id===state.me);if(me) fire(pointer||{x:me.x+100,y:me.y});};
async function sync(){
  if(state){
    const current=code;
    try{
      const j=await api('update',{x:(keys.right?1:0)-(keys.left?1:0),y:(keys.down?1:0)-(keys.up?1:0)});
      if(state && current===code) setState(j.state);
      lastError='';
    }catch(e){if(state && lastError!==e.message){$('message').textContent=e.message;lastError=e.message;}}
  }
  setTimeout(sync,80);
}
sync();
function rect(x,y,w,h,r,fill){ctx.fillStyle=fill;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();}
function character(x,y,color,seeker,label){
  ctx.save();ctx.translate(x,y);
  ctx.fillStyle='#0b132780';ctx.beginPath();ctx.ellipse(0,9,17,8,0,0,Math.PI*2);ctx.fill();
  ctx.fillStyle=color;ctx.beginPath();ctx.arc(0,0,13,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle='#111a2c';ctx.lineWidth=2;ctx.stroke();
  rect(-8,-5,16,8,4,seeker?'#13283e':'#27344b');
  rect(-5,-3,4,2,1,'#d8fff4');rect(2,-3,4,2,1,'#d8fff4');
  if(seeker){
    ctx.save();
    const me=state?.players.find(p=>p.id===state.me);
    const angle=me?.id===state?.seeker && pointer ? Math.atan2(pointer.y-y,pointer.x-x) : 0;
    ctx.rotate(angle);
    rect(10,-4,18,8,3,'#ffb85c');
    rect(24,-3,5,6,2,'#71f2c5');
    ctx.restore();
  }
  if(seeker){ctx.strokeStyle='#71f2c5';ctx.lineWidth=2;ctx.beginPath();ctx.arc(0,0,17,0,Math.PI*2);ctx.stroke();}
  if(label){ctx.font='600 12px Segoe UI, sans-serif';ctx.textAlign='center';ctx.fillStyle='#101525';const w=ctx.measureText(label).width+12;ctx.beginPath();ctx.roundRect(-w/2,-36,w,18,5);ctx.fill();ctx.fillStyle='#f3f5ff';ctx.fillText(label,0,-23);}
  ctx.restore();
}
function draw(){
  ctx.clearRect(0,0,1000,650);
  ctx.fillStyle='#25324a';ctx.fillRect(0,0,1000,650);
  ctx.strokeStyle='#34435d';ctx.lineWidth=1;
  ctx.beginPath();for(let x=0;x<=1000;x+=25){ctx.moveTo(x,0);ctx.lineTo(x,650);}for(let y=0;y<=650;y+=25){ctx.moveTo(0,y);ctx.lineTo(1000,y);}ctx.stroke();
  ctx.fillStyle='#75eac51c';
  for(let x=25;x<1000;x+=100) for(let y=25;y<650;y+=100){ctx.beginPath();ctx.arc(x,y,2,0,7);ctx.fill();}
  for(const [x,y,w,h] of walls){
    rect(x+5,y+8,w,h,5,'#111b30a0');
    rect(x,y,w,h,5,'#536581');
    rect(x+3,y+3,w-6,h-9,3,'#657a98');
    ctx.fillStyle='#8497af';ctx.fillRect(x+7,y+4,w-14,2);
    ctx.strokeStyle='#485b77';ctx.lineWidth=2;
    if(w>70 && h>45){ctx.beginPath();ctx.moveTo(x+9,y+9);ctx.lineTo(x+w-9,y+h-10);ctx.moveTo(x+w-9,y+9);ctx.lineTo(x+9,y+h-10);ctx.stroke();}
  }
  if(state){
    for(const p of state.players) if(!p.tagged && p.x!==null) character(p.x,p.y,p.color,p.id===state.seeker,p.name+(p.id===state.me?' · you':''));
    const sh=state.shot;
    if(sh && Date.now()-sh.at<220){
      ctx.strokeStyle=sh.hit?'#ffcf75':'#71f2c5';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(sh.x,sh.y);ctx.lineTo(sh.ex,sh.ey);ctx.stroke();
    }
    $('timer').textContent=state.phase==='playing'?Math.floor(Math.max(0,Math.ceil((state.ends-Date.now())/1000))/60)+':'+String(Math.max(0,Math.ceil((state.ends-Date.now())/1000))%60).padStart(2,'0'):state.phase==='results'?'Results':'Lobby';
  }else{
    character(305,160,'#ffbc68',true,'Seeker');
    character(605,365,'#70d7ef',false,'Hider');
    character(450,510,'#c6a1ff',false,'Hider');
  }
  requestAnimationFrame(draw);
}
draw();
