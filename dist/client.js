import {drawTroop} from './troops.js';
import {practiceRequest} from './practice-client.js';
import {createSoundscape} from './audio.js';
import {Planet} from './planet.js';
import {mountLobby} from './lobby.js';
import {factions,costs,times,norm,roles,dist,step,balance,pickCourier,guardCanOrder} from './sim.mjs';
import {getTerrain} from './terrain.mjs';
import {guardRoute} from './garrison.mjs';
const $=id=>document.getElementById(id),canvas=$('world'),planet=new Planet(canvas);
const showcaseHome=getTerrain(71,2).nearestLand(norm([.25,.45,1]),.10);
const showcase={seed:71,time:60,players:[{id:'a',race:'Humans',color:'#e8ba69',home:showcaseHome}],entities:[{id:'castle',type:'city',owner:'a',pos:showcaseHome,hp:460,maxHp:460}]};
let session=JSON.parse(sessionStorage.getItem('pray-session')||'null'),state,previous=new Map(),received=0,selected=[],mode='',toast='',toastUntil=0,aim=null,watched=false,matched=false,low=localStorage.getItem('pray-quality')==='low',pollGeneration=0;
let motionStart=new Map(), drawn=[], stepMs=200, visualStart=0, visualTime=0, destination=null;
let lastOrderSequence=0;
let respondingUnits=new Set();
let spottedUntil=0;
let pendingBuild=null,citySelected=false,returnedUntil=0,summonUntil=0,summonMessage="";
let context=null, lastNumber=null, lastNumberAt=0, alertStarted=null;
const audio=createSoundscape(localStorage);
planet.setQuality(low?'low':'normal');
const self=()=>state?.players.find(p=>p.id===session?.me), own=()=>state?.entities.filter(e=>e.owner===session?.me)||[],hero=()=>own().find(e=>e.type==='champion');
const tell=msg=>{toast=msg;toastUntil=performance.now()+3800;if(!matched)lobby.error(msg);else hud();};
async function request(path,body){
 const localMatch=session?.token?.startsWith('practice:');
 const newPractice=path==='enter' && body.mode==='practice' && typeof Worker!=='undefined';
 if(localMatch)return practiceRequest(path,body,session);
 if(newPractice){
   try{return await practiceRequest(path,body,session);}
   catch(e){if(e.status)throw e;} // Embedded browsers can disable module workers.
 }
 const options={method:body===undefined?'GET':'POST',headers:{...(body!==undefined&&{'Content-Type':'application/json'}),...(session&&{Authorization:'Bearer '+session.token})},body:JSON.stringify(body),signal:AbortSignal.timeout(12000)};
 let response,data;
 try{
   response=await fetch((globalThis.PRAY_NETWORK?.apiOrigin||'')+'/api/'+path,options);
   data=await response.json();
 }catch(e){
   if(options.signal.aborted)throw new TypeError('The multiplayer server timed out. Try again.');
   if(response)throw Error('The multiplayer server returned an unreadable response. Try again.');
   throw new TypeError('Multiplayer is unreachable. Check your connection and try again.');
 }
 if(!response.ok || data?.error){
   let message=data?.error||'Multiplayer is temporarily unavailable. Try again.';
   if(path==='enter' && response.status===404)message='Lobby not found. Check the code with the host and try again.';
   if(path==='enter' && message==='This lobby is full.')message+=' Join another lobby or create your own.';
   throw Object.assign(Error(message),{status:response.status});
 }
 return data;
}
async function action(fn){try{await fn()}catch(e){tell(e.message)}}
async function command(c){
  if(!self()?.alive || state.phase !== 'playing')return false;
  if(['guard','harvest','captureSoul','sacrifice','ability'].includes(c.action)){
    const pos=c.point||entity(c.target)?.pos;
    if(pos)destination={pos,at:performance.now()};
  }
  const salt=crypto.getRandomValues(new Uint32Array(4));
  const payload={...c,orderId:Array.from(salt,n=>n.toString(16).padStart(8,'0')).join('')};
  const token=session.token;
  if(!token.startsWith('practice:')){
    if(['move','attackMove','attack','hold','guard','follow'].includes(c.action)){
      lastOrderSequence=Math.max(Date.now()*1000,lastOrderSequence+1);
      payload.sequence=lastOrderSequence;
    }
    if(c.action!=='group')payload.returnState=true;
  }
  try {
    let reply;
    try {reply=await request('order',payload);}
    catch(e){
      if((!(e instanceof TypeError) && e.status!==503) || session?.token!==token)throw e;
      reply=await request('order',payload);
    }
    if(session?.token===token&&reply?.code===session.code&&Array.isArray(reply.entities))apply(reply,c.ids);
    if(session?.token===token&&['build','summon'].includes(c.action))audio.work(state.time);
    return session?.token===token;
  }catch(e){if(session?.token===token)tell(e.message);return false;}
}
async function leave(){
  if(session){
    try{await request('leave',{});}
    catch(e){if(e.status!==401 && e.status!==404)throw e;}
  }
  reset();
}
function reset(){motionStart.clear();drawn=[];destination=null;stepMs=200;citySelected=false;returnedUntil=summonUntil=0;pendingBuild=null;audio.reset();pollGeneration++;session=null;sessionStorage.removeItem('pray-session');context=null;lastNumber=null;alertStarted=null;state=null;matched=false;watched=false;selected=[];mode='';aim=null;toast='';canvas.dataset.view='lobby';planet.magnification=1;planet.focus(norm([.24,.24,1]));$('hud').hidden=true;for(const d of ['menu','result'])if($(d).open)$(d).close();lobby.update(null,null);lobby.show();}
const lobby=mountLobby($('lobby'),{
 preview(faction){Object.assign(showcase.players[0],{race:faction.name,color:faction.color});showcase.entities[0].kind=faction.name;},
 enter:enterMatch,
 ready:()=>action(()=>request('ready',{})),leave:()=>action(leave)
});
async function enterMatch(opts){
  // Keep an admitted seat if the first snapshot times out. Retry that seat on the next click.
  const entry={name:opts.name,race:opts.race,mode:opts.mode,code:opts.mode==='join'?opts.code:''};
  if(session && !Object.keys(entry).every(k=>(session.entry?.[k]??'')===entry[k]))await leave();
  if(!session){
    const entered=await request('enter',opts);
    if(!entered?.token || !entered.me || !entered.code)throw Error('The multiplayer server did not return a seat. Try again.');
    session={...entered,entry};
    sessionStorage.setItem('pray-session',JSON.stringify(session));
  }
  const gen=++pollGeneration;
  try{
    const first=await request('state');
    if(gen!==pollGeneration)return;
    if(!Array.isArray(first?.players) || !first.players.some(p=>p.id===session.me))throw Error('Unable to load your lobby. Try again.');
    watched=false;poll(gen,first);
  }catch(e){if(gen===pollGeneration&&e.status===401)reset();throw e;}
}
function replayOptions(){
  const p=self(),entry=session.entry;
  const mode=entry?.mode || (state.players.some(o=>o.bot)?'practice':'public');
  return {name:p.name,race:p.race,mode:mode==='join'?'private':mode};
}
function formatTime(seconds){
  const whole=Math.max(0,Math.floor(seconds));
  return Math.floor(whole/60)+':'+String(whole%60).padStart(2,'0');
}
function renderReport(report){
  const rows = [...report].sort((a,b)=>a.placement-b.placement).map(p=>{
    const row=document.createElement('tr');
    row.dataset.own=String(p.id===session.me);
    const cell=value=>{const td=document.createElement('td');td.textContent=String(value);row.append(td);};
    cell(p.placement);
    const identity=document.createElement('th');
    identity.scope='row';
    const name=document.createElement('span'),meta=document.createElement('span');
    name.className='report-name';name.textContent=p.name+(p.id===session.me?' (you)':'');
    meta.className='report-meta';meta.textContent=p.race+' · '+(p.bot?'Computer':'Player');
    identity.append(name,meta);
    identity.style.borderLeft='3px solid '+p.color;
    row.append(identity);
    for(const value of [p.units+' / '+p.peakUnits,p.sources+' / '+p.peakSources,(p.harvested??0)+(p.recovered??0)+(p.delivered??0),p.spent,p.souls,p.actions,formatTime(p.seconds),Number(p.apm).toFixed(1)])cell(value);
    return row;
  });
  $('standings').replaceChildren(...rows);
}
function showResult(ended){
  const dialog=$('result'),p=self();
  if(ended && dialog.dataset.ended || !ended && watched)return;
  if(!dialog.dataset.scored){
    dialog.dataset.scored='1';
    audio.cue(ended&&state.winner===p.id?'Victory Fanfare':'Defeat Melody',false,.9);
  }
  if($('menu').open)$('menu').close();
  $('hoverAction').hidden=true;
  $('outcome').textContent=ended?(state.winner===p.id?'Victory':'Match complete'):'Your citadel has fallen';
  const winner=state.players.find(o=>o.id===state.winner);
  $('resultDetail').textContent=ended?(winner?winner.name+' held the last city.':'No city survived.'):'Watch the remaining cities fight for survival.';
  $('report').hidden=!ended;
  $('watch').hidden=ended;$('rematch').hidden=!ended;
  if(ended){
    renderReport(state.report || []);
    $('rematch').textContent=replayOptions().mode==='private'?'Play again · New private lobby':'Play again';
    dialog.dataset.ended='1';
  }
  if(!dialog.open)dialog.showModal();
}
function apply(data,commandIds){
 const overlap=state?.code===data.code;
 if(overlap&&data.revision!=null&&state.revision!=null&&data.revision<state.revision)return;
 const continuing=overlap&&matched&&state.phase==='playing';
 const oldHero=continuing?hero():null;
 const oldPlayer=continuing?self():null;
 const now=performance.now();
 if(continuing && data.phase==='playing' && data.time<state.time)return;
 if(continuing && data.time!==state.time){
   const observed=Math.max(80,Math.min(1200,now-received));
   stepMs=stepMs*.25+observed*.75;
   motionStart=new Map(drawn.map(e=>[e.id,e]));visualStart=visualTime;
 }else if(!continuing){visualStart=visualTime=data.time||0;motionStart=new Map();drawn=[];stepMs=session?.token?.startsWith('practice:')?100:200;}
 if(!continuing || data.time!==state.time){
   received=now;
   respondingUnits=new Set(commandIds);
 }else if(commandIds){
   for(const id of commandIds)respondingUnits.add(id);
 }
 previous=new Map((overlap?state.entities:[]).map(e=>[e.id,e]));state=data;
 if(data.phase==='lobby'){lobby.update(data,session.me);lobby.show();return}
 if(self()?.mana?.constructionAllowance==null){reset();lobby.error('This match uses an older server. Open the updated game server to play.');return;}
 if(!matched){matched=true;lobby.hide();delete canvas.dataset.view;$('hud').hidden=false;planet.focus(self().home);planet.magnification=1.3;selected=hero()?[hero().id]:[];buildSummons();}
 if(!continuing)spottedUntil=0;
 if(data.phase==='playing'&&self()?.alive&&data.entities.some(e=>e.owner&&e.owner!==session.me&&['unit','champion','doctor'].includes(e.type)&&!previous.has(e.id))) {
  if(data.time>=spottedUntil)audio.cue('Enemy Spotted',false,.65);
  spottedUntil=data.time+3;
 }
 const arrived=hero();
 if(continuing&&data.phase==='playing'&&self()?.alive){
  const mine=own(),p=self();
  if(mine.some(e=>e.type==='conduit'&&!previous.has(e.id)))audio.cue('Mana Conduit Build',false,.8);
  if((p.harvested||0)>(oldPlayer?.harvested||0)||(p.recovered||0)>(oldPlayer?.recovered||0))audio.cue('Soul Pickup',false,.7);
  for(const e of mine){
   if(e.type==='doctor'&&e.cargo&&!previous.get(e.id)?.cargo)audio.cue('Doctor Pickup',false,.7);
  }
  if(arrived&&arrived.id!==oldHero?.id){
   if(!selected.length){clearTarget();citySelected=false;}
   selected=[...selected,arrived.id];planet.focusSmooth(arrived.pos);returnedUntil=data.time+4;
  }
  const recruits=own().filter(e=>e.type==='unit'&&e.spawnAt!=null&&!previous.has(e.id));
  if(recruits.length){
   if(selected.length)selected=[...selected,...recruits.map(e=>e.id)];
   summonUntil=data.time+4;summonMessage=recruits.map(e=>e.kind).join(', ')+' summoned';
  }
 }
 if(oldHero&&oldHero.id===arrived?.id&&Number.isFinite(arrived.arrivalAt)&&arrived.arrivalAt!==oldHero.arrivalAt)planet.focusSmooth(arrived.arrivalPos||arrived.pos);
 selected=selected.filter(id=>state.entities.some(e=>e.id===id));
 audio.update(data,session.me,planet);
 const p=self(),ended=data.phase==='finished';
 if(!p.alive||ended)showResult(ended);
 hud();}
async function poll(gen,initial){while(session&&gen===pollGeneration){const started=performance.now();let failed=false;try{const data=initial??await request('state');initial=null;if(gen!==pollGeneration)return;$('net').textContent='';apply(data);}
 catch(e){failed=true;if(gen!==pollGeneration)return;if(e.status===401){reset();lobby.error('Your previous session has ended.');return}
 $('net').textContent='Reconnecting…';if(!matched)lobby.error('Reconnecting to lobby…');}
 const elapsed=performance.now()-started;
 if(!failed && state?.phase==='finished')return;
 // Stagger online readers without increasing the average request or checkpoint rate.
 let delay=failed?800:600;
 if(!failed && state?.phase==='playing'){
   delay=session.token.startsWith('practice:')?Math.max(0,100-elapsed):180+Math.random()*40;
 }
 await new Promise(resolve=>setTimeout(resolve,delay));}}
const entity = id => state?.entities.find(e => e.id === id);
const mobile = e => e && (e.type === 'champion' || e.type === 'unit');
const selection = () => selected.map(entity).filter(Boolean);
const eligibleGuards = () => selection().filter(e => e.type === 'unit' && !e.guardPost);
const guardPost = e => e?.owner === session?.me && ['city', 'conduit'].includes(e.type);
const postName = post => post?.type === 'city' ? 'citadel' : 'conduit';
const plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');
const troopName = e => {
  const index=/^e(\d+)$/.exec(e.id);
  return (e.type==='champion'?'Commander':e.kind)+(index && e.type==='unit'?' #'+index[1]:'');
};
const postLabel = s => (s.type==='city'?'Citadel':'Conduit')+(s.type==='conduit'?' #'+s.id.replace(/^e/,''):'');
const stationed = post => own().filter(e=>e.guardPost===post.id);
const dutyLabels={
  approaching:'Moving to post',guarding:'On guard',holding:'Holding position',
  repositioning:'Repositioning',returning:'Returning to post',intercepting:'Intercepting',engaging:'In combat'
};
function dutyLabel(e){
  if(e.mode==='harvest')return 'Collecting souls';
  return dutyLabels[e.guardState] || (e.onPost?'On guard':'Moving to post');
}
function originLabel(bundle) {
  if(bundle.originalOwner==null)return 'neutral';
  if(bundle.originalOwner===session.me)return 'friendly';
  const formerOwner=state.players.find(p=>p.id===bundle.originalOwner);
  return formerOwner?'enemy · '+formerOwner.name:'enemy';
}
function guardAllows(unit,action,details) {
  if(!unit.guardPost)return true;
  return guardCanOrder(state,unit,{action},entity(details.target),details.point);
}

function clearTarget() {
  mode = '';
  context = null;
}

function choose(which) {
  citySelected=false;
  const troops = own().filter(e => which === 'hero' ? e.type === 'champion' : e.type === 'unit' && !e.guardPost);
  selected = troops.map(e => e.id);audio.selection(troops[0]);
  clearTarget();
  if (which === 'hero' && troops.length) planet.focus(troops[0].pos);
  hud();
}

function changeSelection(ids, add) {
  citySelected=false;
  selected = add ? [...new Set([...selected, ...ids])] : ids;
  audio.selection(entity(ids[0]));clearTarget();
  hud();
}

async function fieldOrder(action, details = {}) {
  const troops = selection();
  const guards = troops.filter(e => e.guardPost && !guardAllows(e,action,details)).length;
  const ids = troops.filter(e => guardAllows(e,action,details) && (action !== 'follow' || e.type === 'unit')).map(e => e.id);
  if (!ids.length) {
    tell(guards ? 'Guard duty is limited to the marked post radius.' : 'Select field units first.');
    return;
  }
  const point=details.point || entity(details.target)?.pos;
  const marker=point?{pos:point,at:performance.now()}:null;
  if(marker)destination=marker;
  const ok=await command({action, ids, ...details});
  if(!ok && destination===marker)destination=null;
  if (ok && guards) tell(plural(guards, 'guard') + ' stayed at their posts.');
}

async function controlGroup(slot, save) {
  if (save) {
    const ids = [...selected];
    const owner = session?.token;
    if (await command({action:'group', slot, ids}) && owner === session?.token && self()) {
      self().groups ??= {};
      self().groups[slot] = ids;
      tell('Group ' + slot + (ids.length ? ' saved · ' + plural(ids.length, 'unit') : ' cleared'));
    }
    lastNumber = null;
    return;
  }
  const members = (self().groups?.[slot] || []).filter(id => {
    const e = entity(id);
    return mobile(e) && e.owner === session.me;
  });
  changeSelection(members, false);
  if (members.length && lastNumber === slot && performance.now() - lastNumberAt < 450) {
    planet.focus(entity(members[0]).pos);
  }
  lastNumber = slot;
  lastNumberAt = performance.now();
  tell('Group ' + slot + ' · ' + plural(members.length, 'unit'));
}

let hoveredRecruit=null, focusedRecruit=null, recruitPointer=null;
function updateRecruitTip(){
  const tip=$('recruitTip'), button=hoveredRecruit||focusedRecruit;
  if(!button||$('commanderPanel').hidden||$('hud').hidden||document.querySelector('dialog[open]')){
    tip.hidden=true;return;
  }
  const message=button.dataset.description;
  if(tip.textContent!==message)tip.textContent=message;
  tip.hidden=false;
  const box=button.getBoundingClientRect();
  const x=hoveredRecruit?recruitPointer.x:box.left;
  const y=hoveredRecruit?recruitPointer.y:box.top;
  const below=hoveredRecruit?y+16:box.bottom+6;
  tip.style.left=Math.max(6,Math.min(x+(hoveredRecruit?12:0),window.innerWidth-tip.offsetWidth-6))+'px';
  tip.style.top=Math.max(6,below+tip.offsetHeight<=window.innerHeight-6?below:y-tip.offsetHeight-8)+'px';
}
window.addEventListener('resize',updateRecruitTip);
function buildSummons() {
  delete $('result').dataset.ended;
  delete $('result').dataset.scored;
  const p = self();
  hoveredRecruit=focusedRecruit=null;
  $('recruitTip').hidden=true;
  $('summons').replaceChildren(...costs.map((cost,i) => {
    const kind=factions[p.race][i+1], button=document.createElement('button');
    const portrait=document.createElement('canvas');
    portrait.width=144;portrait.height=144;portrait.setAttribute('aria-hidden','true');
    const ctx=portrait.getContext('2d');
    ctx.scale(4.5,4.5);ctx.translate(16,24);
    drawTroop(ctx,{kind,renderTurn:3},p.color,0);
    const name=document.createElement('span');name.textContent=kind;
    button.append(portrait,name);
    button.dataset.stats=[roles[p.race][i],plural(cost,'soul'),balance.upkeep[i]+' mana/s upkeep',times[i]+'s to summon'].join(' · ');
    button.onclick=()=>{
      hoveredRecruit=focusedRecruit=null;updateRecruitTip();
      if(!summonReason(i,self()))command({action:'summon',slot:i});
    };
    button.onpointerenter=e=>{
      hoveredRecruit=button;recruitPointer={x:e.clientX,y:e.clientY};updateRecruitTip();
    };
    button.onpointermove=e=>{
      if(hoveredRecruit!==button)return;
      recruitPointer={x:e.clientX,y:e.clientY};updateRecruitTip();
    };
    button.onpointerleave=()=>{hoveredRecruit=null;updateRecruitTip();};
    button.onfocus=()=>{focusedRecruit=button.matches(':focus-visible')?button:null;updateRecruitTip();};
    button.onblur=()=>{focusedRecruit=null;updateRecruitTip();};
    return button;
  }));
}

function recallReason(p, commander) {
  if (!p.alive) return 'Eliminated';
  if (!commander) return 'Awaiting commander';
  if(selected.length && selection().every(e=>e.guardPost))return 'Guards stay at post';
  if (p.recallUntil > state.time) return 'Channeling ' + (p.recallUntil - state.time).toFixed(1) + 's';
  if (p.recallReady > state.time) return Math.ceil(p.recallReady - state.time) + 's cooldown';
  if (dist(commander.pos,p.home) <= balance.homeRadius) return 'At home';
  return '';
}

function summonReason(i,p) {
  if (!p.alive) return 'Eliminated';
  if (!hero()) return 'Awaiting commander';
  if (p.mana.free < balance.upkeep[i]) return 'Need ' + (balance.upkeep[i] - p.mana.free) + ' more mana/s';
  if (p.souls < costs[i]) return 'Need ' + plural(costs[i] - p.souls,'soul');
  return '';
}

function updateContext() {
  const post = entity(context?.target);
  if (!guardPost(post) || !self().alive) context = null;
  $('context').hidden = !context;
  if (!context) return;
  const confirm = $('confirmOrder');
  const guards=stationed(post);
  $('contextTitle').textContent=postLabel(post)+' · '+plural(guards.length,'guard');
  $('contextInfo').textContent=guards.length ? guards.map(e=>troopName(e)+' · '+dutyLabel(e)).join('\n') : 'No units are assigned to this post.';
  confirm.textContent='Select guards';confirm.disabled=!guards.length;
}

function hint(p, commander) {
  if (performance.now() < toastUntil) return toast;
  if (mode === 'sacrifice') return '';
  if (mode === 'guard') return 'Right-click your citadel or a friendly conduit.';
  if (mode === 'ability') return 'Choose a landing point.';
  if (mode === 'attackMove') return 'Choose an attack-move destination.';
  if (p.recallUntil > state.time) return 'Recalling · move your commander to cancel.';
  if (commander?.building) {
    const site = entity(commander.building);
    return 'Building conduit · ' + Math.max(0,(site?.finishAt ?? state.time) - state.time).toFixed(1) + 's';
  }
  if (commander?.buildTarget) return 'Commander en route to the fountain.';
  if (!commander) return '';
  if (p.mana.free < Math.max(...balance.upkeep) && state.entities.some(e=>e.type==='fountain'&&!e.claimed&&!e.builder))
    return 'Capture a mana fountain to gain mana.';
  if (!p.souls && state.entities.some(e=>e.type==='mob')) return 'Hunt to gather more souls.';
  return '';
}

window.addEventListener('pointerdown',audio.unlock);
window.addEventListener('keydown',audio.unlock);
window.addEventListener('click',event=>{
  if(event.target.closest?.('button:enabled'))audio.cue('UI Button Press',false,.6);
},true);
function alarm(){audio.cue('Citadel Under Attack',false,.8);}

function hud() {
  const p = self();
  if (!p || !matched) return;
  const city = own().find(e => e.type === 'city'), commander = hero(), mana = p.mana;
  $('cityPanel').hidden=!(citySelected&&city&&p.alive);
  $('commanderPanel').hidden=!(p.alive&&commander&&selected.includes(commander.id));
  $('respawnNotice').textContent=p.alive&&!commander&&p.respawn?'Commander slain · Respawning in '+Math.max(0,Math.ceil(p.respawn-state.time))+'s':commander&&state.time<returnedUntil?'Commander has returned':'';
  $('summonNotice').textContent=state.time<summonUntil?summonMessage:'';
  $('identity').textContent = p.name + ' · ' + p.race; $('identity').style.color = p.color;
  $('health').value = city?.hp || 0; $('health').title = Math.ceil(city?.hp || 0) + ' / 460';
  $('scrollSouls').textContent=String(p.souls);
  $('scrollMana').textContent=String(Math.max(0,mana.free));
  $('souls').textContent = p.souls; $('pop').textContent = own().filter(e=>e.type==='unit').length;
  $('transit').textContent=own().reduce((sum,e)=>sum+(e.cargo?.value||0),0);
  const receipt=p.lastDelivery;
  $('deliveryNotice').textContent=receipt && state.time-receipt.time<4 ?
    '+'+plural(receipt.value,'soul')+' delivered to your citadel' : '';
  $('clock').textContent = state.players.filter(o=>o.alive).length + ' cities · ' + Math.floor(state.time/60) + ':' + String(Math.floor(state.time%60)).padStart(2,'0');
  for (const key of ['income','active','reserved','free']) $(key).textContent = mana[key] + '/s';
  $('buildReserved').textContent = mana.constructionReserved + '/s';
  $('buildSupply').textContent = (mana.constructionAllowance - mana.constructionReserved) + ' / ' + mana.constructionAllowance + '/s';
  $('free').classList.toggle('deficit',mana.free < 0);
  $('strain').textContent = mana.free >= 0 ? '' : (mana.strained ? 'Mana strain active' : 'Strain in ' +
    Math.max(0,Math.ceil(balance.graceSeconds - (state.time - mana.deficitSince))) + 's') + ' · deficit ' + (-mana.free) + '/s';
  $('abilityName').textContent=factions[p.race][0];
  $('ability').disabled=p.cooldown>0||!commander||!p.alive;
  $('ability').dataset.cooldown=p.cooldown>0?'true':'false';
  $('ability').title=p.cooldown>0?Math.ceil(p.cooldown)+'s cooldown':'';
  const reason=recallReason(p,commander);
  $('recall').disabled=!!reason;$('recall').title=reason;
  $('recall').dataset.cooldown=p.recallReady>state.time?'true':'false';
  $('follow').disabled = !eligibleGuards().length; $('guard').disabled = !eligibleGuards().length;
  $('guard').setAttribute('aria-pressed', String(mode === 'guard'));
  $('ability').setAttribute('aria-pressed',String(mode === 'ability'));
  const pending = p.queue[0];
  $('queue').textContent = pending ? (pending.left <= 0 && !commander ? 'Awaiting commander respawn' :
    'Summoning ' + factions[p.race][pending.slot+1] + ' · ' + Math.max(0,Math.ceil(pending.left)) + 's') +
    (p.queue.length > 1 ? ' · ' + (p.queue.length - 1) + ' queued' : '') : '';
  $('queue').hidden=!pending;
  [...$('summons').children].forEach((button,i) => {
    const reason=summonReason(i,p);
    const description=button.dataset.stats+(reason?'\n'+reason:'');
    button.setAttribute('aria-disabled',String(!!reason));
    if(button.dataset.description!==description){
      button.dataset.description=description;button.setAttribute('aria-description',description);
    }
  });
  updateRecruitTip();
  const alertActive = p.alert && state.time-p.alert.time < balance.alertQuiet;
  $('alert').hidden = !alertActive;
  if (alertActive) {
    $('alert').textContent = 'Your city is under attack · ' + Math.ceil(city?.hp || 0) + ' HP · Focus city';
    if (alertStarted !== p.alert.started) {alertStarted = p.alert.started; alarm();}
  }
  $('spotted').hidden=alertActive || state.time>=spottedUntil;
  $('hint').textContent = alertActive || !$('spotted').hidden ? '' : hint(p,commander);
  updateContext();
  if(lastPointer && !drag){hover=planet.pick(lastPointer.x,lastPointer.y);paintHover();}
}

function ability() {
  if(!selected.includes(hero()?.id)){tell('Select your commander to use a skill.');return;}
  if ($('ability').disabled) {tell(hero() ? 'Skill is cooling down.' : 'Awaiting commander respawn.');return;}
  clearTarget();
  if (self().race === 'Dragons') {mode='ability';hud();}
  else command({action:'ability'});
}
function recall() {
  if(!selected.includes(hero()?.id)){tell('Select your commander to recall.');return;}
  const reason = recallReason(self(),hero());
  if (reason) {tell('Recall · ' + reason);return;}
  clearTarget();command({action:'recall'});
}
function targetGuard() {
  clearTarget();
  if (!eligibleGuards().length) {tell('Select non-garrisoned army units first.');return;}
  toastUntil=0;mode='guard';hud();
}
$('ability').onclick=ability;
$('recall').onclick=recall;
$('follow').onclick=()=>{clearTarget();fieldOrder('follow');};
$('guard').onclick=targetGuard;
function focusCity(){
  const city=own().find(e=>e.type==='city');if(!city)return;
  audio.cue(self().race+' Capital',false,.7);
  selected=[];citySelected=true;clearTarget();planet.focus(city.pos);hud();
}
$('home').onclick=focusCity;
$('alert').onclick=()=>{if(!$('alert').hidden)focusCity();};
$('confirmOrder').onclick=()=>{
  const post=entity(context?.target);
  if(post)changeSelection(stationed(post).map(e=>e.id),false);
};
$('cancelOrder').onclick=()=>{clearTarget();hud();};
$('options').onclick=()=>$('menu').showModal();
$('resume').onclick=()=>$('menu').close();
$('exit').onclick=()=>action(leave);
$('result').addEventListener('cancel',e=>e.preventDefault());
$('returnMenu').onclick=async()=>{
  try{await leave();}catch(e){$('resultDetail').textContent=e.message;}
};
$('rematch').onclick=async()=>{
  if($('rematch').disabled)return;
  const opts=replayOptions();
  $('rematch').disabled=true;$('returnMenu').disabled=true;
  try{await leave();await enterMatch(opts);}
  catch(e){if($('result').open)$('resultDetail').textContent=e.message;else tell(e.message);}
  finally{$('rematch').disabled=false;$('returnMenu').disabled=false;}
};
$('watch').onclick=()=>{watched=true;$('result').close();};
function quality(){planet.setQuality(low?'low':'normal');$('quality').textContent='Graphics · '+(low?'Low':'Standard');}
quality();
$('quality').onclick=()=>{low=!low;localStorage.setItem('pray-quality',low?'low':'normal');quality();};
function audioControls(){
 for(const id of ['menu-music-toggle','match-music-toggle']){
  const button=$(id);button.textContent=audio.settings.musicMuted?'Unmute music':'Mute music';
  button.setAttribute('aria-pressed',String(audio.settings.musicMuted));
  button.onclick=()=>{audio.set('musicMuted',!audio.settings.musicMuted);audio.unlock();audioControls();};
 }
 for(const prefix of ['','guide-']){
  const mute=$(prefix+'mute');
  mute.textContent='Sound · '+(audio.settings.muted?'Muted':'On');
  mute.onclick=()=>{audio.set('muted',!audio.settings.muted);audio.unlock();audioControls();};
  for(const key of ['music','effects']){
   const input=$(prefix+key);input.value=String(Math.round(audio.settings[key]*100));
   input.oninput=()=>{audio.set(key,Number(input.value)/100);audio.unlock();audioControls();};
  }
 }
}
audioControls();

window.addEventListener('keydown',e=>{
  if (!matched || document.querySelector('dialog[open]') || e.repeat ||
      e.target.closest?.('input, select, textarea, [contenteditable="true"]')) return;
  const key=e.key.toLowerCase();
  if (/^[1-9]$/.test(key) && !e.altKey && !e.metaKey) {
    e.preventDefault();controlGroup(Number(key),e.ctrlKey);return;
  }
  if (e.ctrlKey || e.altKey || e.metaKey) return;
  const keys={
    c:()=>choose('hero'), h:()=>$('home').click(), e:ability, q:recall,
    f:()=>fieldOrder('follow'), g:targetGuard, x:()=>{clearTarget();mode='sacrifice';toastUntil=0;hud();}, s:()=>fieldOrder('hold'),
    a:()=>{clearTarget();mode='attackMove';toastUntil=0;hud();},
    ' ':()=>$('alert').click(), escape:()=>{if(mode||context){clearTarget();hud();}else changeSelection([],false);}
  };
  if(Object.hasOwn(keys,key)){e.preventDefault();keys[key]();}
});

let drag, hover, lastPointer, hoverCourier;
let courierPreview;
function predictedCourier(bundle) {
  const key=selected.join(',');
  if(courierPreview?.snapshot!==state || courierPreview.target!==bundle.id || courierPreview.key!==key){
    courierPreview={snapshot:state,target:bundle.id,key,unit:pickCourier(state,session.me,bundle,selected)};
  }
  return courierPreview.unit;
}
function intent(hit,shift=false) {
  const commander=hero();
  if (!hit || !self()?.alive || state.phase!=='playing')return null;
  let target=entity(hit.entity?.id);
  if(target?.type==='fountain' && target.claimed) target=entity(target.claimed)||target;
  const point=hit.point, terrain=getTerrain(state.seed,state.players.length);
  const blocked=label=>({action:'blocked',label});
  if(mode==='sacrifice')return target?.owner===session.me&&target.type==='unit'&&!target.guardPost?
    {action:'sacrifice',label:'Sacrifice '+troopName(target),target}:null;
  if(mode==='guard')return guardPost(target)?{action:'guard',label:'Assign guards',target}:blocked('Choose your city or conduit');
  if(mode==='ability'){
    if(!commander)return blocked('Awaiting commander');
    if(!terrain.isLand(point)||!terrain.direct(commander.pos,step(commander.pos,point,.48)))return blocked('Unreachable · choose a land crossing');
    return {action:'ability',label:'Wingbeat · land here',point};
  }
  const army=selection();
  function destination(action,label){
    if(!army.length)return blocked('Select troops to move');
    if(!terrain.isLand(point))return blocked('Unreachable · water');
    if(!army.some(e=>guardAllows(e,action,{point})))return blocked('No reachable guard position');
    return {action,label,point};
  }
  if(mode==='attackMove')return destination(mode,'Attack-move');
  if(target?.owner===session.me){
    if(mobile(target))return {action:'select',label:(shift?'Add ':'Select ')+(target.type==='champion'?'commander':target.kind),target};
    return {action:'inspect',label:target.type==='city'?'Your citadel':target.kind,target};
  }
  if(shift)return null;
  if(target?.type==='fountain'){
    if(target.builder||target.claimed)return blocked('Fountain occupied');
    return {action:'build',label:'Build conduit',target};
  }
  if(target?.type==='soul'){
    if(target.originalOwner!=null&&target.originalOwner!==session.me)return {action:'captureSoul',label:'Summon Soul Doctor · '+plural(target.value??1,'soul'),target};
    const courier=predictedCourier(target);
    return courier ? {action:'harvest',label:troopName(courier)+' · Collect '+plural(target.value??1,'soul')+' ('+originLabel(target)+')',target,courier} :
      blocked('Select an available courier');
  }
  if(target){
    if(!army.length)return blocked('Select troops to attack');
    if(!army.some(e=>guardAllows(e,'attack',{target:target.id})))return blocked('Outside guard reach');
    return {action:'attack',label:'Attack '+target.kind,target};
  }
  return destination('move','Move here');
}
function paintHover() {
  const tip=$('hoverAction');
  if (!lastPointer || !matched || drag?.moved || document.querySelector('dialog[open]')){
    hoverCourier=null;tip.hidden=true;canvas.dataset.action=drag?.moved && drag.button===1?'rotate':'';
    return;
  }
  const choice=intent(hover,lastPointer.shiftKey);
  hoverCourier=choice?.courier?.id;
  canvas.dataset.action=choice?.action||'';
  tip.hidden=!choice;
  if(!choice)return;
  const verb=choice.action==='select'||choice.action==='inspect'?'Left-click':choice.action==='blocked'?'':'Right-click';
  tip.textContent=verb?verb+' · '+choice.label:choice.label;tip.dataset.action=choice.action;
  tip.style.left=Math.max(4,Math.min(lastPointer.x+15,window.innerWidth-tip.offsetWidth-8))+'px';
  tip.style.top=Math.max(4,Math.min(lastPointer.y+17,window.innerHeight-tip.offsetHeight-8))+'px';
}
canvas.onpointerleave=()=>{hover=null;lastPointer=null;paintHover();};
canvas.oncontextmenu=e=>e.preventDefault();
canvas.onpointerdown=e=>{
  if(!matched || drag || ![0,1,2].includes(e.button))return;
  e.preventDefault?.();
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,lastX:e.clientX,lastY:e.clientY,add:e.shiftKey,button:e.button,moved:false};
  canvas.setPointerCapture(e.pointerId);
};
canvas.onpointermove=e=>{
  if(!matched)return;
  hover=planet.pick(e.clientX,e.clientY);aim=hover?.point;
  lastPointer={x:e.clientX,y:e.clientY,shiftKey:e.shiftKey};paintHover();
  if(!drag || drag.id!==e.pointerId)return;
  if(Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>4)drag.moved=true;
  if(drag.moved && drag.button===0){
    const b=$('dragbox');b.hidden=false;
    Object.assign(b.style,{left:Math.min(drag.x,e.clientX)+'px',top:Math.min(drag.y,e.clientY)+'px',width:Math.abs(e.clientX-drag.x)+'px',height:Math.abs(e.clientY-drag.y)+'px'});
  }else if(drag.moved && drag.button===1)planet.rotate(e.clientX-drag.lastX,e.clientY-drag.lastY);
  drag.lastX=e.clientX;drag.lastY=e.clientY;if(drag.moved)paintHover();
};
canvas.onpointercancel=()=>{drag=null;$('dragbox').hidden=true;};

function structureContext(action,target) {
  context={action,target:target.id,post:target.guardPost};mode='';toastUntil=0;hud();
}
canvas.onpointerup=e=>{
  if(!drag || drag.id!==e.pointerId)return;
  if(!drag.moved && Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>4)canvas.onpointermove(e);
  const d=drag;drag=null;$('dragbox').hidden=true;
  if(d.moved){
    if(d.button===0){
      const displayed=planet.entities || own();
      const ids=displayed.filter(o=>o.owner===session.me && mobile(o)).filter(o=>{
        const s=planet.screen(o.pos);
        return s.visible && (s.x-d.x)*(s.x-e.clientX)<=0 && (s.y-d.y)*(s.y-e.clientY)<=0;
      }).map(o=>o.id);
      changeSelection(ids,d.add);
    }
    paintHover();return;
  }
  if(d.button===1)return;
  const pick=planet.pick(e.clientX,e.clientY);
  if(d.button===0&&e.altKey&&pick?.entity&&['mob','unit','champion'].includes(pick.entity.type)){
   audio.selection(pick.entity);tell(pick.entity.kind+' · '+Math.ceil(pick.entity.hp)+' HP');return;
  }
  if(d.button===0){
    const target=entity(pick?.entity?.id);
    if(target?.owner===session.me && mobile(target))changeSelection([target.id],d.add);
    else if(guardPost(target)){
      selected=[];citySelected=target.type==='city';
      if(citySelected)audio.cue(self().race+' Capital',false,.7);
      structureContext('inspect',target);
    }else if(!d.add)changeSelection([],false);
    return;
  }
  const choice=intent(pick);
  if(!choice)return;
  const {action,label,target,point}=choice;
  if(action==='blocked'){tell(label);return;}
  if(action==='select'||action==='inspect')return;
  if(action==='build'){
    if(!hero()){tell('Commander awaiting respawn');return;}
    if(hero().buildTarget===target.id || (pendingBuild?.id===target.id && (pendingBuild.waiting || performance.now()-pendingBuild.at<800)))return;
    clearTarget();
    const marker={id:target.id,pos:target.pos,at:performance.now(),waiting:true};
    pendingBuild=marker;
    command({action,target:target.id}).then(ok=>{marker.waiting=false;if(!ok&&pendingBuild===marker)pendingBuild=null;});
    hud();return;
  }
  if(action==='guard'||action==='sacrifice'){
    const ids=eligibleGuards().map(e=>e.id);clearTarget();hud();command({action,target:target.id,ids});return;
  }
  clearTarget();hud();
  if(action==='captureSoul'){
    if(state.soulDoctorRules!==2){tell('This server needs the Soul Doctor update.');return;}
    command({action,target:target.id});return;
  }
  if(action==='harvest'){command({action,target:target.id,ids:[...selected]});return;}
  if(action==='ability'){command({action,point});return;}
  fieldOrder(action,target?{target:target.id}:{point});
};
canvas.addEventListener('wheel',e=>{if(matched){e.preventDefault();planet.zoom(Math.exp(-e.deltaY*.001));}},{passive:false});

let lastDraw=0, previewPath;
function frame(now){
  requestAnimationFrame(frame);
  if(document.hidden || now-lastDraw<(matched?(low?32:15):65))return;
  lastDraw=now;
  if(!matched){planet.draw(showcase,null,[]);return;}
  const f=Math.min(1,Math.max(0,(now-received)/stepMs));
  const commandBlend=Math.min(1,Math.max(0,(now-received)/60));
  const entities=state.entities.map(e=>{
    // Show the first confirmed step promptly while other actors keep network smoothing.
    const blend=respondingUnits.has(e.id)?Math.max(f,commandBlend):f;
    const old=motionStart.get(e.id) || previous.get(e.id);
    if (blend>=1 || !old || old.arrivalAt!==e.arrivalAt || !['unit','champion','mob','doctor'].includes(e.type) || dist(old.pos,e.pos)>.4) return e;
    let heading=e.heading;
    if(old.heading&&heading){
      const a=old.heading,b=heading,p=e.pos;
      const side=[p[1]*a[2]-p[2]*a[1],p[2]*a[0]-p[0]*a[2],p[0]*a[1]-p[1]*a[0]];
      const angle=Math.atan2(side.reduce((v,x,i)=>v+x*b[i],0),a.reduce((v,x,i)=>v+x*b[i],0))*blend;
      heading=a.map((x,i)=>x*Math.cos(angle)+side[i]*Math.sin(angle));
    }
    const walkDistance=(old.walkDistance||0)*(1-blend)+(e.walkDistance||0)*blend;
    return {...e,heading,walkDistance,pos:norm(e.pos.map((n,i)=>old.pos[i]*(1-blend)+n*blend))};
  });
  drawn=entities;
  const time = visualTime = state.phase === 'playing' ? visualStart+(state.time-visualStart)*f : state.time;
  const drawingSelection=context?.action==='inspect'?[...selected,context.target]:citySelected?[own().find(e=>e.type==='city')?.id]:selected;
  planet.draw({...state,entities,time},session.me,drawingSelection);
  if(destination&&now-destination.at<600)planet.drawRange(destination.pos,.035,'#faf0bc');
  if(pendingBuild&&now-pendingBuild.at<800)planet.drawRange(pendingBuild.pos,.045,'#abedd9');
  if(hoverCourier){
    const courier=entities.find(e=>e.id===hoverCourier);
    if(courier)planet.drawRange(courier.pos,.055,'#b9f5df');
  }
  if(mode==='ability' && aim && hero()){
    const landing=step(hero().pos,aim,.48);
    const terrain=getTerrain(state.seed,state.players.length);
    const valid=terrain.isLand(aim)&&terrain.direct(hero().pos,landing);
    planet.drawRoute(hero().pos,landing,valid?'#faf0bccc':'#ed997ccc',true);
    planet.drawRange(landing,.045,valid?'#efe6a6':'#ed997c');
  }
  if(mode==='attackMove' && aim){
    if(previewPath?.target!==aim || previewPath.snapshot!==state || previewPath.ids!==selected){
      const leader=selection().find(e=>guardAllows(e,'attackMove',{point:aim}));
      const points=!leader?[]:leader.guardPost?guardRoute(state,leader,aim):getTerrain(state.seed,state.players.length).route(leader.pos,aim);
      previewPath={target:aim,snapshot:state,ids:selected,origin:leader?.pos,points};
    }
    let origin=previewPath.origin;
    for(const waypoint of previewPath.points){planet.drawRoute(origin,waypoint,'#faf0bccc',true);origin=waypoint;}
  }
  const guardPreview=mode==='guard'?hover?.entity:null;
  if(guardPost(guardPreview))planet.drawRange(guardPreview.pos,balance.guardRadius,'#f2d48e');
}
requestAnimationFrame(frame);
requestAnimationFrame(() => requestAnimationFrame(() => {
  const ready=performance.mark('pray-lobby-ready');
  if(new URLSearchParams(location.search).has('timings')){
    const metric=document.createElement('output');
    metric.style.cssText='position:fixed;bottom:0;right:0;padding:4px 8px;background:#112323;color:white;z-index:5;font:14px system-ui';
    metric.textContent='Lobby ready in '+Math.round(ready.startTime)+' ms';
    document.body.append(metric);
  }
}));
if(session)poll(++pollGeneration);
