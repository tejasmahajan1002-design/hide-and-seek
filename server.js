const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const rooms = new Map();
const W = 1000, H = 650, R = 13;
const walls = [
  [110,90,150,32],[340,55,32,150],[470,105,105,38],[700,70,170,32],
  [85,240,35,135],[190,220,95,65],[415,270,145,35],[650,195,35,135],
  [795,165,45,125],[875,345,65,65],[175,380,145,35],[365,365,35,140],
  [505,395,95,65],[700,380,115,35],[90,490,130,40],[270,535,35,65],
  [450,550,150,35],[680,490,35,110],[815,500,110,35]
];
const spawns = [[45,45],[955,45],[45,605],[955,605],[610,350],[300,315],[620,600],[950,300]];
const id = () => crypto.randomBytes(18).toString('hex');
function blocked(x,y) {
  return x<R || x>W-R || y<R || y>H-R ||
    walls.some(([a,b,w,h]) => x+R>a && x-R<a+w && y+R>b && y-R<b+h);
}
function reset(room) {
  room.phase='playing'; room.ends=Date.now()+90000; room.shot=null;
  const ps=[...room.players.values()];
  room.seeker=ps[room.turn % ps.length].id;
  ps.forEach((p,i)=>{[p.x,p.y]=spawns[i%spawns.length]; p.tagged=false; p.input={}; p.lastShot=0;});
}
function publicState(room, me) {
  return {code:room.code, phase:room.phase, ends:room.ends, seeker:room.seeker,
    host:room.host, me, shot:room.shot, walls,
    players:[...room.players.values()].map(({id,name,x,y,tagged,score,color})=>{
      const viewer=room.players.get(me);
      const hidden=room.phase==='playing' && me===room.seeker && id!==me && !tagged && !visible(viewer.x,viewer.y,x,y);
      return {id,name,x:hidden?null:x,y:hidden?null:y,tagged,score,color};
    })};
}
function send(res,status,obj) {
  res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'});
  res.end(JSON.stringify(obj));
}
function body(req) {
  return new Promise((resolve,reject)=>{
    let s=''; req.on('data',c=>{s+=c; if(s.length>4096) req.destroy();});
    req.on('end',()=>{try{resolve(JSON.parse(s||'{}'));}catch(e){reject(e);}});
    req.on('error',reject);
  });
}
function visible(x,y,tx,ty) {
  const n=Math.ceil(Math.hypot(tx-x,ty-y)/5);
  for(let i=1;i<n;i++){
    const a=x+(tx-x)*i/n,b=y+(ty-y)*i/n;
    if(walls.some(([wx,wy,w,h])=>a>=wx&&a<=wx+w&&b>=wy&&b<=wy+h)) return false;
  }
  return true;
}
const colors=['#ffbc68','#70d7ef','#c6a1ff','#ff83ae','#8be0ad','#ffe078','#93b1ff','#f6a582'];
const server=http.createServer(async(req,res)=>{
  try {
    const url=new URL(req.url,'http://localhost');
    if(req.method==='GET' && url.pathname==='/api/map') return send(res,200,{walls});
    if(req.method==='GET' && ['/','/app.js','/style.css'].includes(url.pathname)){
      const file=url.pathname==='/'?'index.html':url.pathname.slice(1);
      const types={ 'index.html':'text/html; charset=utf-8','app.js':'text/javascript','style.css':'text/css'};
      res.writeHead(200,{'Content-Type':types[file]}); fs.createReadStream(path.join(__dirname,file)).pipe(res); return;
    }
    if(req.method!=='POST') return send(res,404,{error:'Not found'});
    const b=await body(req);
    if(url.pathname==='/api/join'){
      let room;
      if(b.create){
        if(rooms.size>=100) return send(res,503,{error:'Server is full'});
        let code; do{code=crypto.randomBytes(3).toString('hex').toUpperCase();}while(rooms.has(code));
        room={code,players:new Map(),phase:'lobby',turn:0,ends:0}; rooms.set(code,room);
      } else room=rooms.get(String(b.code||'').trim().toUpperCase());
      if(!room) return send(res,404,{error:'Room not found'});
      if(room.players.size>=8) return send(res,409,{error:'Room is full'});
      const pid=id(), token=id(), p={id:pid,token,name:String(b.name||'Player').trim().slice(0,18)||'Player',
        x:45,y:45,score:0,tagged:room.phase==='playing',input:{},seen:Date.now(),
        color:colors[room.players.size],lastShot:0};
      room.players.set(pid,p); if(!room.host) room.host=pid;
      return send(res,200,{token,state:publicState(room,pid)});
    }
    const room=rooms.get(String(b.code||'').toUpperCase()), p=room&&[...room.players.values()].find(q=>q.token===b.token);
    if(!p) return send(res,404,{error:'Room expired. Join again.'});
    p.seen=Date.now();
    if(url.pathname==='/api/update'){
      p.input={x:Math.max(-1,Math.min(1,Number(b.x)||0)),y:Math.max(-1,Math.min(1,Number(b.y)||0))};
    } else if(url.pathname==='/api/start'){
      if(room.host!==p.id || room.phase==='playing' || room.players.size<2)
        return send(res,400,{error:'Only the host can start with at least two players.'});
      reset(room);
    } else if(url.pathname==='/api/shot'){
      const now=Date.now(), tx=Number(b.x),ty=Number(b.y);
      if(room.phase==='playing' && room.seeker===p.id && now-p.lastShot>450 && Number.isFinite(tx)&&Number.isFinite(ty)){
        p.lastShot=now;
        const dx=tx-p.x,dy=ty-p.y,len=Math.hypot(dx,dy)||1;
        let hit=null, best=Infinity;
        for(const q of room.players.values()){
          if(q.id===p.id || q.tagged) continue;
          const along=((q.x-p.x)*dx+(q.y-p.y)*dy)/len;
          const off=Math.abs((q.x-p.x)*dy-(q.y-p.y)*dx)/len;
          if(along>0 && off<=R && along<best && visible(p.x,p.y,q.x,q.y)){hit=q;best=along;}
        }
        let ex=p.x+dx/len*Math.min(len,1200),ey=p.y+dy/len*Math.min(len,1200);
        if(hit){hit.tagged=true;p.score++;ex=hit.x;ey=hit.y;}
        room.shot={x:p.x,y:p.y,ex,ey,at:now,hit:!!hit};
        if([...room.players.values()].every(q=>q.id===p.id||q.tagged)) finish(room);
      }
    } else if(url.pathname==='/api/leave'){
      remove(room,p.id); return send(res,200,{ok:true});
    } else return send(res,404,{error:'Unknown action'});
    send(res,200,{state:publicState(room,p.id)});
  }catch(e){if(!res.headersSent) send(res,400,{error:'Invalid request'});}
});
function finish(room){room.phase='results';room.ends=0;room.turn++;}
function remove(room,pid){
  room.players.delete(pid);
  if(!room.players.size){rooms.delete(room.code);return;}
  if(room.host===pid) room.host=room.players.keys().next().value;
  if(room.phase==='playing' && (room.seeker===pid || room.players.size<2)) finish(room);
}
let last=Date.now();
setInterval(()=>{
  const now=Date.now(), dt=Math.min(0.06,(now-last)/1000); last=now;
  for(const room of rooms.values()){
    for(const p of room.players.values()) if(now-p.seen>20000) remove(room,p.id);
    if(room.phase!=='playing') continue;
    if(now>=room.ends){finish(room);continue;}
    for(const p of room.players.values()){
      if(p.tagged) continue;
      let {x=0,y=0}=p.input, n=Math.hypot(x,y); if(n>1){x/=n;y/=n;}
      const speed=p.id===room.seeker?205:185;
      const nx=p.x+x*speed*dt,ny=p.y+y*speed*dt;
      if(!blocked(nx,p.y)) p.x=nx;
      if(!blocked(p.x,ny)) p.y=ny;
    }
  }
},30);
const port=Number(process.env.PORT)||3000;
server.listen(port,'0.0.0.0',()=>console.log('Hide & Seek Arena running on http://localhost:'+port));
