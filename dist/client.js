import {Planet} from './planet.js';
import {mountLobby} from './lobby.js';
import {factions,costs,pop,times,norm,roles} from './sim.mjs';
const $=id=>document.getElementById(id),canvas=$('world'),planet=new Planet(canvas);
const showcase={seed:71,time:60,players:[{id:'a',race:'Humans',color:'#e8ba69',home:norm([.25,.45,1])}],entities:[{id:'castle',type:'city',owner:'a',pos:norm([.25,.45,1]),hp:460,maxHp:460}]};
let session=JSON.parse(sessionStorage.getItem('pray-session')||'null'),state,previous=new Map(),received=0,selected=[],mode='',toast='',toastUntil=0,aim=null,watched=false,matched=false,low=localStorage.getItem('pray-quality')==='low',pollGeneration=0;
planet.setQuality(low?'low':'normal');
const self=()=>state?.players.find(p=>p.id===session?.me), own=()=>state?.entities.filter(e=>e.owner===session?.me)||[],hero=()=>own().find(e=>e.type==='champion');
const tell=msg=>{toast=msg;toastUntil=performance.now()+3800;if(!matched)lobby.error(msg);};
async function request(path,body){const response=await fetch('/api/'+path,{method:body===undefined?'GET':'POST',headers:{'Content-Type':'application/json',...(session&&{Authorization:'Bearer '+session.token})},body:JSON.stringify(body)});const data=await response.json();if(!response.ok)throw Object.assign(Error(data.error),{status:response.status});return data;}
async function action(fn){try{await fn()}catch(e){tell(e.message)}}
function command(c){if(!self()?.alive)return;return action(()=>request('order',c));}
async function leave(){const old=session;if(old)await request('leave',{});reset();}
function reset(){pollGeneration++;session=null;sessionStorage.removeItem('pray-session');state=null;matched=false;watched=false;selected=[];mode='';aim=null;toast='';canvas.dataset.view='lobby';planet.magnification=1;planet.focus(norm([.24,.24,1]));$('hud').hidden=true;for(const d of ['menu','result'])if($(d).open)$(d).close();lobby.update(null,null);lobby.show();}
const lobby=mountLobby($('lobby'),{
 preview(faction){Object.assign(showcase.players[0],{race:faction.name,color:faction.color});showcase.entities[0].kind=faction.name;},
 async enter(opts){session=await request('enter',opts);sessionStorage.setItem('pray-session',JSON.stringify(session));watched=false;poll(++pollGeneration);},
 ready:()=>action(()=>request('ready',{})),leave:()=>action(leave),
 invite:()=>action(async()=>{const url=new URL(location.href);url.searchParams.set('room',session.code);try{await navigator.clipboard.writeText(url.href);lobby.error('Invite link copied.')}catch{lobby.error(url.href)}})
});
function apply(data){const overlap=state?.code===data.code;previous=new Map((overlap?state.entities:[]).map(e=>[e.id,e.pos]));state=data;received=performance.now();
 if(data.phase==='lobby'){lobby.update(data,session.me);lobby.show();return}
 if(!matched){matched=true;lobby.hide();delete canvas.dataset.view;$('hud').hidden=false;planet.focus(self().home);planet.magnification=1.3;selected=hero()?[hero().id]:[];buildSummons();}
 selected=selected.filter(id=>state.entities.some(e=>e.id===id));
 const p=self(),ended=data.phase==='finished';
 if((!p.alive||ended)&&(!watched||ended&&!$('result').dataset.ended)){
 $('outcome').textContent=ended?(data.winner===p.id?'Victory':'Match complete'):'Your citadel has fallen';
 $('resultDetail').textContent=ended?((data.players.find(o=>o.id===data.winner)?.name||'Nobody')+' held the last city.'):'Watch the remaining cities fight for survival.';
 $('watch').hidden=ended;if(ended)$('result').dataset.ended='1';if(!$('result').open)$('result').showModal();
 } hud();}
async function poll(gen){while(session&&gen===pollGeneration){try{const data=await request('state');if(gen!==pollGeneration)return;$('net').textContent='';apply(data);}
 catch(e){if(gen!==pollGeneration)return;if(e.status===401){reset();lobby.error('Your previous session has ended.');return}
 $('net').textContent='Reconnecting…';if(!matched)lobby.error('Reconnecting to lobby…');}
 await new Promise(resolve=>setTimeout(resolve,state?.phase==='playing'?200:600));}}
function choose(which){const group=own().filter(e=>which==='hero'?e.type==='champion':['champion','unit'].includes(e.type));selected=group.map(e=>e.id);if(which==='hero'&&group[0])planet.focus(group[0].pos);hud();}

function buildSummons(){delete $('result').dataset.ended;const p=self();$('summons').replaceChildren(...costs.map((cost,i)=>{const b=document.createElement('button');b.append(document.createTextNode(factions[p.race][i+1]));const s=document.createElement('small');s.textContent=roles[p.race][i]+' · '+cost+' soul'+(cost>1?'s':'')+' · '+times[i]+'s · '+pop[i]+' pop';b.append(s);b.onclick=()=>command({action:'summon',slot:i});return b;}));}
function hud(){const p=self();if(!p||!matched)return;const city=own().find(e=>e.type==='city');
 $('identity').textContent=p.name+' · '+p.race;$('identity').style.color=p.color;$('health').value=city?.hp||0;$('health').title=Math.ceil(city?.hp||0)+' / 460';$('souls').textContent=p.souls;$('pop').textContent=p.pop+'/12';$('clock').textContent=state.players.filter(p=>p.alive).length+' cities   ·   '+Math.floor(state.time/60)+':'+String(Math.floor(state.time%60)).padStart(2,'0');
 $('selection').textContent=selected.length===1?(state.entities.find(e=>e.id===selected[0])?.type==='champion'?'Champion':state.entities.find(e=>e.id===selected[0])?.kind):selected.length+' selected';
 $('ability').textContent=factions[p.race][0]+(p.cooldown>0?' '+Math.ceil(p.cooldown)+'s':' [Q]');$('ability').disabled=p.cooldown>0||!hero();
 $('queue').textContent=p.queue.length?'Summoning '+factions[p.race][p.queue[0].slot+1]+' · '+Math.ceil(p.queue[0].left)+'s'+(p.queue.length>1?' · '+(p.queue.length-1)+' queued':''):'Summons ready';
 [...$('summons').children].forEach((b,i)=>b.disabled=!p.alive||p.souls<costs[i]||p.pop+pop[i]>12);
 $('alert').hidden=!p.alert||state.time-p.alert.time>6;$('hint').textContent=performance.now()<toastUntil?toast:mode==='ability'?'Choose a landing point':mode==='rally'?'Choose a rally point':mode==='attackMove'?'Choose an attack-move destination':p.respawn>state.time?'Champion returns in '+Math.ceil(p.respawn-state.time)+'s':state.time<120&&!p.harvested?(state.entities.some(e=>e.type==='soul')?'Right-click the glowing soul to harvest it.':'Right-click a creature to hunt with your champion.'):p.harvested&&!p.pop?'Spend your soul on a unit below.':'';
}
function ability(){if(self()?.race==='Dragons'){mode='ability';hud()}else command({action:'ability'});}
$('ability').onclick=ability;$('army').onclick=()=>choose('army');$('hero').onclick=()=>choose('hero');$('home').onclick=()=>planet.focus(self()?.home);$('alert').onclick=()=>planet.focus(self()?.alert?.pos);
$('rally').onclick=()=>{mode='rally';hud()};$('options').onclick=()=>$('menu').showModal();$('resume').onclick=()=>$('menu').close();$('exit').onclick=()=>action(leave);$('rematch').onclick=()=>action(leave);$('watch').onclick=()=>{watched=true;$('result').close()};
function quality(){planet.setQuality(low?'low':'normal');$('quality').textContent='Graphics · '+(low?'Low':'Standard');}quality();$('quality').onclick=()=>{low=!low;localStorage.setItem('pray-quality',low?'low':'normal');quality()};
window.addEventListener('keydown',e=>{if(!matched||$('menu').open||$('result').open||e.repeat)return;const k=e.key.toLowerCase();if([' ','1','2','h','q','a','s','escape'].includes(k))e.preventDefault();
 if(k==='1')choose('hero');if(k==='2')choose('army');if(k==='h')$('home').click();if(k==='q')ability();if(k==='a'){mode='attackMove';hud()}if(k==='s')command({action:'hold',ids:selected});if(k===' ')$('alert').click();if(k==='escape'){mode='';hud();}});
let drag;canvas.oncontextmenu=e=>e.preventDefault();
canvas.onpointerdown=e=>{if(!matched)return;drag={x:e.clientX,y:e.clientY,lastX:e.clientX,lastY:e.clientY,box:e.shiftKey,button:e.button,moved:false};canvas.setPointerCapture(e.pointerId);};
canvas.onpointermove=e=>{aim=planet.pick(e.clientX,e.clientY)?.point;if(!drag)return;
 if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>4)drag.moved=true;
 if(drag.moved&&drag.box){const b=$('dragbox');b.hidden=false;Object.assign(b.style,{left:Math.min(drag.x,e.clientX)+'px',top:Math.min(drag.y,e.clientY)+'px',width:Math.abs(e.clientX-drag.x)+'px',height:Math.abs(e.clientY-drag.y)+'px'});}
 else if(drag.moved)planet.rotate(e.clientX-drag.lastX,e.clientY-drag.lastY);drag.lastX=e.clientX;drag.lastY=e.clientY;};
canvas.onpointercancel=()=>{drag=null;$('dragbox').hidden=true;};
canvas.onpointerup=e=>{if(!drag)return;const d=drag;drag=null;$('dragbox').hidden=true;if(d.moved){if(d.box){selected=own().filter(o=>['champion','unit'].includes(o.type)).filter(o=>{const s=planet.screen(o.pos);return s.visible&&(s.x-d.x)*(s.x-e.clientX)<=0&&(s.y-d.y)*(s.y-e.clientY)<=0}).map(o=>o.id);hud()}return;}
 const h=planet.pick(e.clientX,e.clientY);if(!h)return;const ent=h.entity;
 if(mode){command({action:mode,point:h.point,ids:selected});mode='';hud();return;}
 if(d.button===0&&ent?.owner===session.me){if(ent.type==='city'){planet.focus(ent.pos);return}selected=[ent.id];hud();return;}
 if(ent?.type==='soul'){command({action:'harvest',target:ent.id});return;}
 if(ent&&ent.owner!==session.me)command({action:'attack',target:ent.id,ids:selected});else command({action:'move',ids:selected,point:h.point});};
canvas.addEventListener('wheel',e=>{if(matched){e.preventDefault();planet.zoom(Math.exp(-e.deltaY*.001));}},{passive:false});
let lastDraw=0;function frame(now){requestAnimationFrame(frame);if(document.hidden||now-lastDraw<(matched?(low?32:15):65))return;lastDraw=now;
 if(!matched){planet.draw(showcase,null,[]);return;}
 const f=Math.min(1,(now-received)/200),entities=state.entities.map(e=>{const old=previous.get(e.id);return old?{...e,pos:norm(e.pos.map((n,i)=>old[i]*(1-f)+n*f))}:e;});planet.draw({...state,entities},session.me,selected);
 if(mode&&aim&&hero())planet.drawRoute(hero().pos,aim,'#faf0bccc',true);}
requestAnimationFrame(frame);if(session)poll(++pollGeneration);

