const http=require('http'),crypto=require('crypto');
const R='23456789TJQKA',rooms={};
function score5(h){
  const v=h.map(c=>R.indexOf(c[0])).sort((a,b)=>b-a),n={};v.forEach(x=>n[x]=(n[x]||0)+1);
  const g=Object.keys(n).map(Number).sort((a,b)=>n[b]-n[a]||b-a);
  const fl=h.every(c=>c[1]==h[0][1]);
  let st=g.length==5&&v[0]-v[4]==4?v[0]:g.length==5&&v.join()=='12,3,2,1,0'?3:-1;
  const cat=st>=0&&fl?8:n[g[0]]==4?7:n[g[0]]==3&&n[g[1]]==2?6:fl?5:st>=0?4:n[g[0]]==3?3:n[g[1]]==2?2:n[g[0]]==2?1:0;
  const k=st>=0?[st]:g;
  return [0,1,2,3,4,5].reduce((a,i)=>a*15+(i?k[i-1]||0:cat),0);
}
function best(c){let m=0;for(let i=0;i<c.length;i++)for(let j=i+1;j<c.length;j++)m=Math.max(m,score5(c.filter((_,x)=>x!=i&&x!=j)));return m}
const NAMES=['高牌','一对','两对','三条','顺子','同花','葫芦','四条','同花顺'];

const can=p=>!p.fold&&!p.allin;
function next(g,i){const L=g.P.length;for(let k=1;k<=L;k++){const j=(i+k)%L;if(can(g.P[j]))return j}return -1}
function put(g,p,a){a=Math.min(a,p.chips);p.chips-=a;p.bet+=a;p.total+=a;g.pot+=a;if(!p.chips)p.allin=true}
function deal(r){
  r.users.forEach(p=>{if(p.chips==null)p.chips=r.cfg.start});
  const P=r.users.filter((p,i)=>p.chips>0&&!(r.spec&&i==0)).slice(0,9);if(P.length<2)throw'至少需要 2 个有筹码的玩家';
  const deck=[];for(const c of R)for(let s=0;s<4;s++)deck.push(c+s);
  for(let i=51;i>0;i--){const j=crypto.randomInt(i+1);[deck[i],deck[j]]=[deck[j],deck[i]]}
  P.forEach(p=>{Object.assign(p,{bet:0,total:0,fold:false,allin:false,acted:false,last:'',show:false,hole:[deck.pop(),deck.pop()]})});
  const L=P.length,last=r.users.findIndex(p=>p.id==r.dealer),d=Math.max(0,P.findIndex(p=>r.users.indexOf(p)>last)),sb=L==2?d:(d+1)%L,bb=(sb+1)%L;
  r.dealer=P[d].id;
  const g=r.g={spec:!!r.spec,P,deck,pot:0,board:[],cur:r.cfg.bb,min:r.cfg.bb,street:0,result:'',turn:0,hand:(r.g?.hand||0)+1};
  put(g,P[sb],r.cfg.sb);put(g,P[bb],r.cfg.bb);g.turn=next(g,bb);
  if(g.turn<0)advance(r,g);
}
function advance(r,g){
  const live=g.P.filter(p=>!p.fold);
  if(live.length==1){live[0].chips+=g.pot;g.result=live[0].name+' 赢得 '+g.pot;g.turn=-1;return}
  const open=g.P.filter(can);
  if(!open.every(p=>p.bet==g.cur&&(p.acted||open.length==1))){g.turn=next(g,g.turn);return}
  g.P.forEach(p=>{p.bet=0;p.acted=false});g.cur=0;g.min=r.cfg.bb;
  while(g.street<3){
    g.street++;
    for(let i=0;i<(g.street==1?3:1);i++)g.board.push(g.deck.pop());
    if(open.length>1){g.turn=next(g,g.P.findIndex(p=>p.id==r.dealer));return}
  }
  const sc=g.P.map(p=>p.fold?-1:best([...p.hole,...g.board]));
  g.P.forEach((p,i)=>{if(!p.fold){p.show=true;p.last=NAMES[Math.floor(sc[i]/759375)]}});
  const won={};let prev=0;
  for(const lv of [...new Set(g.P.map(p=>p.total))].sort((a,b)=>a-b)){
    if(!lv)continue;
    const pot=g.P.reduce((a,p)=>a+Math.max(0,Math.min(p.total,lv)-prev),0);
    const all=g.P.map((p,i)=>i).filter(i=>g.P[i].total>=lv);
    let el=all.filter(i=>!g.P[i].fold);if(!el.length)el=all;
    const top=Math.max(...el.map(i=>sc[i])),w=el.filter(i=>sc[i]==top);
    w.forEach((i,k)=>{const a=Math.floor(pot/w.length)+(k<pot%w.length?1:0);g.P[i].chips+=a;won[i]=(won[i]||0)+a});
    prev=lv;
  }
  g.result=Object.entries(won).map(([i,a])=>g.P[i].name+' +'+a).join('，');g.turn=-1;
}
function play(r,p,type,amt){
  const g=r.g,need=g.cur-p.bet;
  if(type=='fold'){p.fold=true;p.last='弃牌'}
  else if(type=='raise'){
    const max=p.bet+p.chips,to=Math.min(Math.floor(amt)||0,max),full=to-g.cur>=g.min;
    if(p.acted||to<=g.cur||(!full&&to!=max))throw'加注金额无效，最少 '+Math.min(g.cur+g.min,max);
    put(g,p,to-p.bet);
    if(full){g.min=to-g.cur;g.P.forEach(q=>q.acted=false)}
    g.cur=to;p.last=p.allin?'全下':'加注';
  }else{put(g,p,need);p.last=need?(p.allin?'全下':'跟注'):'过牌'}
  p.acted=true;advance(r,g);
}
function view(r,u){
  const g=r.g,live=g&&g.turn>=0;
  return{code:r.code,spec:!!r.spec,cfg:r.cfg,me:u.id,host:r.users[0].id,dealer:r.dealer,
    hand:g?.hand||0,pot:g?.pot||0,board:g?.board||[],result:g?.result||'',cur:g?.cur||0,min:g?.min||0,
    turn:live?g.P[g.turn].id:null,mine:g&&g.P.includes(u)?u.hole:[],
    players:r.users.map(p=>{const inG=!!g&&g.P.includes(p);return{id:p.id,name:p.name,chips:p.chips??r.cfg.start,buys:p.buys||0,req:!!p.req,inHand:inG&&!!live,bet:inG&&live?p.bet:0,fold:inG?p.fold:!!live,acted:p.acted,last:r.spec&&p===r.users[0]?'观战':inG?p.last:p.chips===0?'等待买入':'',show:inG&&((g.spec&&u===r.users[0])||(p.show&&!live))?p.hole:[]}})};
}
function api(b){
  const name=String(b.name||'').trim().slice(0,12);
  if(b.op=='create'||b.op=='join'){
    if(!name)throw'请填昵称';
    let r;
    if(b.op=='create'){
      let code;do code=String(crypto.randomInt(100000,1000000));while(rooms[code]);
      r=rooms[code]={code,users:[],cfg:{start:1000,sb:10,bb:20}};
    }else r=rooms[b.code];
    if(!r)throw'房间不存在';
    if(r.users.length>=9)throw'房间已满';
    const u={id:crypto.randomUUID().slice(0,8),token:crypto.randomUUID(),name,chips:null};
    r.users.push(u);r.t=Date.now();return{code:r.code,token:u.token};
  }
  const r=rooms[b.code],u=r?.users.find(x=>x.token==b.token);
  if(!u)throw'GONE';
  r.t=Date.now();
  const live=r.g&&r.g.turn>=0,host=u===r.users[0];
  if(['fold','call','raise'].includes(b.op)){
    if(!live||r.g.P[r.g.turn]!==u)throw'还没轮到你';
    play(r,u,b.op,b.amt);
  }else if(b.op=='req'){
    if(live&&r.g.P.includes(u))throw'本局结束后再申请';
    if((u.chips??r.cfg.start)>=r.cfg.start)throw'筹码低于初始筹码时才能买入';
    u.req=true;
  }else if(b.op!='state'){
    if(!host)throw'只有房主可以操作';
    if(b.op=='kick'){if(live)play(r,r.g.P[r.g.turn],'fold')}
    else{
      if(live)throw'请在两局之间操作';
      if(b.op=='deal')deal(r);
      if(b.op=='spec'){r.spec=!r.spec;r.g&&(r.g.spec=false,r.g.P.forEach(p=>p.hole=p.show?p.hole:[]))}
      if(b.op=='approve'){const p=r.users.find(x=>x.id==b.id);if(!p?.req)throw'没有这个申请';p.req=false;if(b.ok){p.chips+=r.cfg.start;p.buys=(p.buys||0)+1}}
      if(b.op=='cfg'){
        const[start,sb,bb]=[b.start,b.sb,b.bb].map(n=>Math.floor(+n));
        if(!(sb>0&&bb>=sb&&start>=bb))throw'需满足 0<小盲≤大盲≤初始筹码';
        r.cfg={start,sb,bb};
      }
      if(b.op=='chips'){const p=r.users.find(x=>x.id==b.id),n=Math.floor(+b.n);if(!p||!(n>0))throw'请填大于 0 的筹码';p.chips=n}
    }
  }
  return view(r,u);
}
setInterval(()=>{for(const c in rooms)if(Date.now()-rooms[c].t>36e5*6)delete rooms[c]},6e5);
const PAGE=`<!doctype html><html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>好友德州扑克</title>
<link href="https://fonts.googleapis.com/css2?family=Cinzel:wght@800&display=swap" rel="stylesheet">
<style>
:root{box-sizing:border-box;padding:env(safe-area-inset-top,0) 0 env(safe-area-inset-bottom,0);--bg:#0b0d10;--fg:#eee8da;--card:#171a20;--gold:#d4af61;--line:#d4af6140;color-scheme:dark}
@media(prefers-color-scheme:light){:root:not([data-theme=light]){color-scheme:dark}:root:not([data-theme=dark]){--bg:#f3efe6;--fg:#221d14;--card:#fffdf8;--gold:#8a6a22;color-scheme:light}}
:root[data-theme=light]{--bg:#f3efe6;--fg:#221d14;--card:#fffdf8;--gold:#8a6a22;color-scheme:light}
*{box-sizing:border-box}[hidden]{display:none!important}
body{margin:0;background:var(--bg);color:var(--fg);font:14px system-ui,sans-serif}
main{max-width:460px;margin:auto;padding:12px;text-align:center}
h2{font:800 22px Cinzel,serif;letter-spacing:3px;color:var(--gold);margin:4px 0}
#msg{opacity:.8;margin-bottom:8px;min-height:20px}
#stage{position:relative;width:100%;aspect-ratio:3/4;color:#f6f0df}
.felt{position:absolute;inset:7% 8%;border-radius:999px;background:radial-gradient(ellipse at 50% 40%,var(--f1,#17805a),var(--f2,#0d5239) 60%,var(--f3,#072c20));border:10px solid #3a2416;box-shadow:0 0 0 2px #d4af61,inset 0 0 0 2px #d4af6188,inset 0 0 40px #000a,0 18px 40px #0009}
#center{position:absolute;left:10%;right:10%;top:50%;transform:translateY(-50%)}
.pot{display:inline-block;background:#0007;border:1px solid #d4af6166;border-radius:99px;padding:4px 14px;color:#f2d48a;font-weight:700}
.c{display:inline-block;width:38px;height:54px;line-height:1.05;padding-top:8px;margin:2px;border-radius:6px;background:linear-gradient(#fff,#ece8df);color:#15171c;font:700 16px Georgia,serif;box-shadow:0 3px 8px #0008;vertical-align:middle}
.c.r{color:#b3122b}.c i{display:block;font-style:normal;font-size:18px}

.p{position:absolute;width:82px;transform:translate(-50%,-50%);background:linear-gradient(#232730,#101217);border:1px solid #d4af6155;border-radius:12px;padding:5px 2px;box-shadow:0 4px 12px #0009;font-size:12px;line-height:1.35}
.p b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.p em{display:block;font-style:normal;color:#f2d48a}
.p .c{width:28px;height:40px;margin:1px;padding-top:4px;font-size:12px}.p .c i{font-size:13px}
.p.turn{border-color:#ffd166;box-shadow:0 0 0 2px #ffd166,0 0 20px #ffd16699}.p.fold{filter:grayscale(1);opacity:.55}
#mine{min-height:80px;margin:6px}#mine .c{width:54px;height:76px;padding-top:14px;font-size:22px}#mine .c i{font-size:26px}
button,input,select{font:inherit;padding:11px 14px;border-radius:12px;border:1px solid var(--line);background:var(--card);color:var(--fg)}
button{margin:3px;cursor:pointer;font-weight:600}.go{background:linear-gradient(#f0d58c,#b98d35);color:#1a1307;border:0}
.panel{background:var(--card);border:1px solid var(--line);border-radius:16px;padding:12px;margin-top:12px}
.panel label{display:inline-block;margin:4px;font-size:12px;opacity:.9}.panel input,.panel select{display:block;width:96px;margin-top:3px;padding:8px}
</style></head><body><main><h2>♠ 好友德州扑克</h2><div>桌布 <select id="bg"></select></div><div id="msg"></div>
<div id="lobby" class="panel"><input id="name" maxlength="12" placeholder="你的昵称"><br><input id="code" inputmode="numeric" placeholder="房间号"><button id="join" class="go">加入</button><br><button id="create">创建房间（当房主）</button></div>
<div id="game" hidden><div id="eye" style="font-size:12px;opacity:.7" hidden>👁 房主可看牌</div><div id="stage"><div class="felt"></div><div id="center"></div><div id="players"></div></div><div id="mine"></div>
<div id="acts"><button id="fold">弃牌</button><button id="call" class="go"></button><button id="all"></button><div id="rz"><input id="amt" type="number" inputmode="numeric" style="width:110px"><button id="raise">加注到</button></div></div>
<button id="req">申请重新买入</button><button id="deal" class="go">发牌</button><button id="kick">让当前玩家弃牌</button>
<div class="panel" id="buys"></div><div class="panel" id="cfg"><b>房主设置</b><div><button id="spec"></button></div><div><label>初始筹码<input id="cs" type="number" value="1000"></label><label>小盲<input id="csb" type="number" value="10"></label><label>大盲<input id="cbb" type="number" value="20"></label></div><button id="save">保存设置</button><div><label>玩家<select id="who"></select></label><label>筹码改为<input id="chips" type="number"></label></div><button id="set">修改筹码</button></div></div></main>
<script>
const $=i=>document.getElementById(i);let V,ses,opts,bhOld,note='',until=0;
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const card=c=>\`<span class="c \${c[1]==1||c[1]==2?'r':''}">\${c[0]=='T'?10:c[0]}<i>\${'♠♥♦♣'[c[1]]}</i></span>\`;
try{ses=JSON.parse(localStorage.getItem('poker'))}catch(e){}
$('code').value=new URLSearchParams(location.search).get('room')||'';
if($('code').value&&ses&&ses.code!=$('code').value)ses=null;
const flash=t=>{note=t;until=Date.now()+4000;$('msg').textContent=t};
async function send(op,x){
  try{
    const r=await(await fetch('/api',{method:'POST',body:JSON.stringify({op,...ses,...x})})).json();
    if(r.error=='GONE'){ses=null;V=null;$('lobby').hidden=false;$('game').hidden=true;return flash('房间已失效，请重新创建或加入')}
    if(r.error)return flash(r.error);
    if(r.token){ses=r;try{localStorage.setItem('poker',JSON.stringify(r))}catch(e){}return send('state')}
    V=r;draw();
  }catch(e){flash('网络连接中断，正在重试…')}
}
function draw(){
  $('lobby').hidden=true;$('game').hidden=false;
  const P=V.players,me=P.find(p=>p.id==V.me),host=V.me==V.host,live=!!V.turn,my=V.turn==V.me;
  if(Date.now()>until)$('msg').textContent='房间号 '+V.code+' · '+(my?'轮到你了':live?'等待 '+P.find(p=>p.id==V.turn).name:host?'朋友到齐后点发牌':'等待房主发牌');
  $('center').innerHTML=\`<div class="pot">底池 \${V.pot}</div><div style="margin:8px 0">\${V.board.map(card).join('')}</div><div>\${esc(V.result)}</div><div style="opacity:.7">盲注 \${V.cfg.sb} / \${V.cfg.bb}</div>\`;
  const off=P.indexOf(me);
  $('players').innerHTML=P.map((p,i)=>{const a=Math.PI/2+2*Math.PI*(i-off)/P.length;return\`<div class="p \${V.turn==p.id?'turn':''} \${p.fold&&live?'fold':''}" style="left:\${50+39*Math.cos(a)}%;top:\${50+43*Math.sin(a)}%">\${p.show.map(card).join('')}<b>\${p.id==V.dealer?'Ⓓ ':''}\${esc(p.name)}</b><em>● \${p.chips}</em>\${p.bet?'下注 '+p.bet:esc(p.last||'')}</div>\`}).join('');
  $('mine').innerHTML=V.mine.map(card).join('');
  const need=V.cur-me.bet,max=me.bet+me.chips,can=max>V.cur&&!me.acted;
  $('acts').hidden=!my;$('call').textContent=need?'跟注 '+Math.min(need,me.chips):'过牌';
  $('all').textContent='全下 '+me.chips;$('all').hidden=$('rz').hidden=!can;
  if(my&&document.activeElement!=$('amt')&&$('amt').dataset.k!=V.hand+':'+V.cur){$('amt').dataset.k=V.hand+':'+V.cur;$('amt').value=Math.min(V.cur+V.min,max)}
  $('deal').hidden=!host||live;$('deal').textContent=V.hand?'下一局':'发牌';
  $('kick').hidden=!host||!live||my;$('cfg').hidden=!host||live;
  $('req').hidden=me.inHand||me.req||me.chips>=V.cfg.start;
  $('eye').hidden=!V.spec;$('spec').textContent=V.spec?'退出观战，下场打牌':'只观战（可看全部手牌）';
  if(V.spec&&host)$('req').hidden=true;
  const bh='<b>买入记录</b>'+P.map(p=>'<div>'+esc(p.name)+'：重新买入 '+p.buys+' 次'+(p.req?(host&&!live?' <button data-id="'+p.id+'" data-ok="1" class="go">同意</button><button data-id="'+p.id+'">拒绝</button>':' （申请中'+(host?'，本局结束后处理':'')+'）'):'')+'</div>').join('');
  if(bh!=bhOld)$('buys').innerHTML=bhOld=bh;
  const o=P.map(p=>\`<option value="\${p.id}">\${esc(p.name)}</option>\`).join('');
  if(o!=opts){const v=$('who').value;$('who').innerHTML=opts=o;if(v)$('who').value=v}
}
$('create').onclick=()=>{ses=null;send('create',{name:$('name').value})};
$('join').onclick=()=>{ses=null;send('join',{name:$('name').value,code:$('code').value.trim()})};
for(const i of ['fold','call','deal','kick'])$(i).onclick=()=>send(i);
$('all').onclick=()=>{const m=V.players.find(p=>p.id==V.me);send('raise',{amt:m.bet+m.chips})};
$('raise').onclick=()=>send('raise',{amt:$('amt').value});
$('save').onclick=async()=>{await send('cfg',{start:$('cs').value,sb:$('csb').value,bb:$('cbb').value});if(Date.now()>until)flash('设置已保存')};
$('spec').onclick=()=>send('spec');
$('req').onclick=()=>send('req');
$('buys').onclick=e=>{const d=e.target.dataset;if(d.id)send('approve',{id:d.id,ok:!!d.ok})};
$('set').onclick=()=>send('chips',{id:$('who').value,n:$('chips').value});
const BG={'经典绿':['#17805a','#0d5239','#072c20','#0b0d10'],'皇家蓝':['#2262a8','#143f73','#0a2344','#080d18'],'酒红':['#9c2f45','#6b1a2c','#3d0d18','#130809'],'贵族紫':['#6b3fa0','#46266f','#271342','#0e0916'],'黑金':['#3a3a40','#222226','#101012','#050505']};
function paint(n){const c=BG[n]||BG['经典绿'],s=document.documentElement.style;['--f1','--f2','--f3','--bg'].forEach((k,i)=>s.setProperty(k,c[i]));s.setProperty('--fg','#eee8da');s.setProperty('--card','#171a20');s.setProperty('--gold','#d4af61');$('bg').value=BG[n]?n:'经典绿'}
for(const n in BG)$('bg').add(new Option(n,n));
let saved;try{saved=localStorage.getItem('pokerbg')}catch(e){}
paint(saved);
$('bg').onchange=()=>{paint($('bg').value);try{localStorage.setItem('pokerbg',$('bg').value)}catch(e){}};
(async function loop(){if(ses)await send('state');setTimeout(loop,1200)})();
</script></body></html>`;
http.createServer((q,s)=>{
  if(q.method!='POST'){s.writeHead(200,{'content-type':'text/html;charset=utf-8'});return s.end(PAGE)}
  let body='';q.on('data',d=>{body+=d;if(body.length>2000)q.destroy()});
  q.on('end',()=>{let out;try{out=api(JSON.parse(body))}catch(e){out={error:typeof e=='string'?e:'请求无效'}}
    s.writeHead(200,{'content-type':'application/json'});s.end(JSON.stringify(out))});
}).listen(process.env.PORT||3000,()=>console.log('http://localhost:'+(process.env.PORT||3000)));
