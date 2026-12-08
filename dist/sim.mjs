import {getTerrain,capitalHomes} from './terrain.mjs';
import {guardRoute,localGuardOrder,guardDecision} from './garrison.mjs';
let permitBot = (r,p,e,t) => !p?.bot || t.owner == null;
let permitOpponent = () => false;
export function configureBots(engage, opponent){permitBot=engage;permitOpponent=opponent;}
export const factions = {
 Humans: ['Rally','Warden','Longbow','Ram'],
 Dragons: ['Wingbeat','Drakeguard','Emberwing','Cinder Drake'],
 Demons: ['Blood Pact','Imp','Chain Fiend','Siegeborn'],
 Gnomes: ['Field Workshop','Rivet Scout','Bolt Walker','Mortar Cart'],
 Shapeshifters: ['Change Form','Prowler','Barkhide','Mimic']
};
export const costs=[1,2,3], times=[3,5,7], pop=[1,1,2], cap=12;
export const balance = Object.freeze({
  cityIncome:4, conduitIncome:3, upkeep:[1,2,3], constructionMana:1, constructionAllowance:1,
  buildRange:.13, buildSeconds:4, conduitHp:180,
  graceSeconds:10, strainSpeed:.72, strainAttackRate:.75,
  recallRadius:.34, homeRadius:.15, recallSeconds:2, recallCooldown:60,
  guardRadius:.26, guardDamage:1.5, guardProtection:.55, conduitGuardDamage:1.25, conduitGuardProtection:.72, followLeash:.34,
  biomeInitial:.21, biomeMax:.46, biomeGrowth:.001, fadeSeconds:4, alertQuiet:6
});
export const roles={
 Humans:['Shield infantry','Ranged support','City siege'],
 Dragons:['Front line','Flying scout','Breath attack'],
 Demons:['Skirmisher','Restraint','City siege'],
 Gnomes:['Recon','Ranged support','Siege artillery'],
 Shapeshifters:['Pursuit','Front line','Copy attack']
};
export const norm=p=>{const n=Math.hypot(...p)||1;return p.map(x=>x/n)};
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
export const dist=(a,b)=>Math.acos(Math.min(1,Math.max(-1,dot(a,b))));
function offset(p,d,a){const u=norm(Math.abs(p[1])<.9?[-p[2],0,p[0]]:[0,p[2],-p[1]]);
 const v=[p[1]*u[2]-p[2]*u[1],p[2]*u[0]-p[0]*u[2],p[0]*u[1]-p[1]*u[0]];
 return norm(p.map((x,i)=>x*Math.cos(d)+(u[i]*Math.cos(a)+v[i]*Math.sin(a))*Math.sin(d)));}
export function step(a,b,d){const t=dist(a,b);if(t<=d)return [...b];if(t>Math.PI-.00001)return offset(a,d,0);
 const k=Math.sin(t-d)/Math.sin(t),j=Math.sin(d)/Math.sin(t);return norm(a.map((x,i)=>x*k+b[i]*j));}
const byId=(r,id)=>r.entities.find(e=>e.id===id);
const champ=(r,id)=>r.entities.find(e=>e.type==='champion'&&e.owner===id&&e.hp>0);
const stats={
 Warden:[105,9,.11,.105],Longbow:[46,9,.34,.12],Ram:[150,6,.13,.085],
 Drakeguard:[98,10,.12,.115],Emberwing:[41,8,.27,.175],'Cinder Drake':[110,23,.27,.09],
 Imp:[40,9,.10,.19],'Chain Fiend':[75,8,.21,.12],Siegeborn:[140,8,.12,.1],
 'Rivet Scout':[48,7,.25,.17],'Bolt Walker':[100,11,.28,.105],'Mortar Cart':[75,20,.43,.082],
 Prowler:[61,10,.11,.19],Barkhide:[150,7,.12,.095],Mimic:[86,10,.22,.13]};
export function guardCanOrder(r,e,command,target,point){
 return localGuardOrder(r,{...e},command,target,point,stats[e.kind]?.[2]);
}
function world(r){return getTerrain(r.seed,r.players.length);}
const navCache=new WeakMap();
function advanceOnLand(r,e,destination,budget){
 const t=world(r);
 let path=navCache.get(e);
 // A path belongs to one actor and remains valid across ticks while its target stays put.
 if(!path||dist(path.end,destination)>.025||!path.waypoints.length){
  const end=t.isLand(destination)?destination:t.nearestLand(destination,0);
  if(!end)return;
  path={end:[...destination],waypoints:t.route(e.pos,end)};
  navCache.set(e,path);
 }
 while(path.waypoints.length&&budget>0){
  const next=path.waypoints[0],gap=dist(e.pos,next);
  if(gap<=budget){e.pos=[...next];budget-=gap;path.waypoints.shift();}
  else{e.pos=step(e.pos,next,budget);break;}
 }
}
function entity(r,type,kind,owner,pos,hp){const e={id:'e'+(++r.seq),type,kind,owner,pos:[...pos],hp,maxHp:hp,cool:0};r.entities.push(e);return e}
function creature(r,c){const e=entity(r,'mob',c.strong?'Ancient':'Grazer',null,c.pos,c.strong?95:32);e.camp=c.id;}
export function start(r){Object.assign(r,{phase:'playing',time:0,seq:0,entities:[],camps:[],winner:null});
 const homes=capitalHomes(r.players.length); let seed=r.seed>>>0;
 const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 function camp(pos,strong,spacing=.15){pos=world(r).nearestLand(pos,.055);if(!pos||r.camps.some(c=>near(c.pos,pos,spacing)))return;const c={id:r.camps.length,pos,strong,at:0};r.camps.push(c);creature(r,c);}
 r.players.forEach((p,i)=>{Object.assign(p,{home:homes[i],alive:true,souls:2,queue:[],pop:0,cooldown:0,seen:[],rally:homes[i],alert:null,startingSouls:2,spent:0,actions:0,peakUnits:0,peakSources:1});
 entity(r,'city',p.race,p.id,p.home,460);entity(r,'champion',p.race,p.id,offset(p.home,.105,.9),92);
 const angle=random()*6.28;camp(offset(p.home,.32,angle),false);camp(offset(p.home,.49,angle+2.4),false);
 Object.assign(p,{groups:{},recallReady:0,recallUntil:0});
 entity(r,'fountain','Mana fountain',null,offset(p.home,.54,angle-1.65),1);
 refreshMana(r,p);
 });
 const terrain=world(r),dry=terrain.faces.filter(f=>f.land);
 // Graph distance counts walkable face crossings around coasts and inland bays.
 const distanceField=()=>new Int16Array(terrain.faces.length).fill(32767);
 function spread(field,pos){
  const first=dry.reduce((a,b)=>dot(a.p,pos)>dot(b.p,pos)?a:b);
  const queue=[first];field[first.id]=0;
  for(let i=0;i<queue.length;i++){
   const f=queue[i],distance=field[f.id]+1;
   for(const n of f.neighbors)if(terrain.faces[n.id].land&&field[n.id]>distance){
    field[n.id]=distance;queue.push(terrain.faces[n.id]);
   }
  }
 }
 const sources=r.entities.filter(e=>e.type==='city'||e.type==='fountain'),sourceField=distanceField();
 for(const s of sources)spread(sourceField,s.pos);
 const sites=dry.filter(f=>terrain.clearance(f.p,.085)).map(f=>({f,jitter:random()*.8}));
 while(sources.length<20){
  let winner=null,best=-1;
  for(const {f,jitter} of sites){
   if(sourceField[f.id]===32767||sources.some(s=>near(s.pos,f.p,.30)))continue;
   const score=sourceField[f.id]+jitter;
   if(score>best){best=score;winner=f;}
  }
  if(!winner)throw Error('Insufficient accessible fountain sites');
  sources.push(entity(r,'fountain','Mana fountain',null,winner.p,1));spread(sourceField,winner.p);
 }
 const huntingField=distanceField();
 for(const c of r.camps)spread(huntingField,c.pos);
 const hunting=sites.filter(({f})=>homes.every(h=>!near(h,f.p,.56))&&sources.every(s=>!near(s.pos,f.p,.16)));
 while(r.camps.length<40){
  let chosen=null,best=-1;
  for(const site of hunting){
   const score=huntingField[site.f.id]+site.jitter;
   if(score>best){best=score;chosen=site.f;}
  }
  if(!chosen||best<1)throw Error('Insufficient wildlife sites');
  const strong=random()<.32;camp(chosen.p,strong);spread(huntingField,chosen.p);
  if(!strong&&r.camps.length<40){
   const neighbor=chosen.neighbors.map(n=>terrain.faces[n.id]).find(f=>f.land&&terrain.clearance(f.p,.055)&&sources.every(s=>!near(s.pos,f.p,.13))&&homes.every(h=>!near(h,f.p,.52)));
   if(neighbor){camp(neighbor.p,false,.055);spread(huntingField,neighbor.p);}
  }
 }
}
function validPoint(p){return Array.isArray(p)&&p.length===3&&p.every(Number.isFinite)&&Math.hypot(...p)>.1;}
function near(a,b,d){return dot(a,b)>Math.cos(d)}
// Reuse the small source list across unit AI queries within a simulation tick.
const territorySources=new WeakMap();
function territory(r,e){
 let best=null,bestDot=-1;
 let sources=territorySources.get(r);
 if(!sources||sources.time!==r.time||sources.count!==r.entities.length){
  sources={time:r.time,count:r.entities.length,list:r.entities.filter(s=>s.type==='city'||s.type==='conduit')};
  territorySources.set(r,sources);
 }
 for(const source of sources.list){
  if(source.hp<=0)continue;
  const radius=Math.min(balance.biomeMax,balance.biomeInitial+(r.time-(source.builtAt||0))*balance.biomeGrowth);
  const proximity=dot(source.pos,e.pos);
  if(proximity>bestDot&&proximity>Math.cos(radius)){bestDot=proximity;best=source.owner;}
 }
 return r.players.find(p=>p.id===best&&p.alive);
}
function refreshMana(r,p){
 let income=0,active=0,units=0,sources=0,constructionReserved=0;
 for(const e of r.entities){
  if(e.type==='fountain'&&e.builder===p.id)constructionReserved+=balance.constructionMana;
  if(e.owner!==p.id||e.hp<=0)continue;
  if(e.type==='city'){income+=balance.cityIncome;sources++;}
  if(e.type==='conduit'){income+=balance.conduitIncome;sources++;}
  if(e.type==='unit'){active+=balance.upkeep[e.slot];units++;}
 }
 const reserved=p.queue.reduce((sum,q)=>sum+balance.upkeep[q.slot],0);
 const free=income-active-reserved;
 const deficitSince=free<0?(p.mana?.deficitSince??r.time):null;
 p.peakUnits=Math.max(p.peakUnits||0,units);p.peakSources=Math.max(p.peakSources||0,sources);
 p.mana={income,active,reserved,free,constructionReserved,constructionAllowance:p.alive?balance.constructionAllowance:0,deficitSince,strained:deficitSince!==null&&r.time-deficitSince>=balance.graceSeconds};
 return p.mana;
}
function arrivalPoint(r,center,angle){
 for(let i=0;i<360;i++){
  const pt=offset(center,.065+.025*Math.floor(i/12),angle+i*2.39996);
  if(!r.entities.some(e=>e.hp>0&&near(e.pos,pt,.036))&&world(r).clearance(pt,.018))return pt;
 }
 return world(r).nearestLand(center,.02)||center;
}
function stopChannel(r,p,h){
 p.recallUntil=0;
 if(!h)return;
 h.recallUntil=0;
 const site=byId(r,h.building);
 if(site&&site.builder===p.id){delete site.builder;delete site.finishAt;}
 delete h.buildTarget;delete h.building;refreshMana(r,p);
}
function idle(e){navCache.delete(e);Object.assign(e,{target:null,goal:null,mode:null,progress:0});}
function prepareHero(r,p,h,dt){
 if(!h)return;
 if(p.recallUntil&&p.recallUntil<=r.time){
  const departure=[...h.pos];
  for(const e of r.entities){
   if(e.owner!==p.id||e.hp<=0||e.cargo||!(e===h||e.type==='unit'&&!e.guardPost&&near(e.pos,departure,balance.recallRadius)))continue;
   e.departure=[...e.pos];e.pos=arrivalPoint(r,p.home,Number(e.id.slice(1)));e.arrivalAt=r.time;idle(e);
  }
  h.recallUntil=p.recallUntil=0;p.recallReady=r.time+balance.recallCooldown;
 }
 if(!h.buildTarget)return;
 const site=byId(r,h.buildTarget);
 if(!site||site.claimed||site.builder&&site.builder!==p.id){stopChannel(r,p,h);idle(h);return;}
 if(!near(h.pos,site.pos,balance.buildRange)){
  if(h.building){stopChannel(r,p,h);return;}
  advanceOnLand(r,h,site.pos,.155*dt);return;
 }
 if(!h.building){
  if(refreshMana(r,p).constructionReserved+balance.constructionMana>p.mana.constructionAllowance){stopChannel(r,p,h);return;}
  h.building=site.id;site.builder=p.id;site.finishAt=r.time+balance.buildSeconds;
  refreshMana(r,p);
 }else if(r.time>=site.finishAt){
  const structure=entity(r,'conduit','Mana conduit',p.id,site.pos,balance.conduitHp);
  structure.site=site.id;structure.builtAt=r.time;site.claimed=structure.id;
  delete site.faded;delete site.builder;delete site.finishAt;delete h.building;delete h.buildTarget;
 }
}
function releaseSource(r,conduit){
 const site=byId(r,conduit.site);
 if(site){delete site.claimed;site.faded={owner:conduit.owner,race:r.players.find(p=>p.id===conduit.owner)?.race,at:r.time,builtAt:conduit.builtAt};}
 for(const u of r.entities)if(u.guardPost===conduit.id){delete u.guardPost;delete u.guardState;delete u.guardCommand;delete u.guardManual;delete u.guardPoint;u.onPost=false;idle(u);}
}
function visible(r,p,e,allies){if(!p.alive||e.owner===p.id)return true;
 const hidden=e.type==='unit'&&!e.goal&&r.players.find(o=>o.id===e.owner)?.race==='Shapeshifters'&&territory(r,e)?.id===e.owner&&(e.fired||-10)<r.time-2;
 return allies.some(a=>near(a.pos,e.pos,hidden?.22:a.kind==='Rivet Scout'?.95:a.type==='city'?.80:.64));}
export function view(r,id){const p=r.players.find(p=>p.id===id);const allies=(r.entities||[]).filter(e=>e.owner===id);
 const entities=(r.entities||[]).filter(e=>visible(r,p,e,allies)).map(e=>{
  const {camp,stun,cool,lastAttacker,hitPosition,...rest}=e;
  if(e.guardPost)rest.isGuard=true;
  if(e.owner!==id&&p.alive){
   delete rest.goal;delete rest.target;delete rest.buildTarget;delete rest.guardPost;
   for(const key of ['departure','castOrigin','beam'])if(rest[key]&&!visible(r,p,{pos:rest[key]},allies))delete rest[key];
  }
  return rest;
 });
 if(p?.seen)for(const e of entities)if(['city','mob','fountain'].includes(e.type)&&!p.seen.some(k=>k.id===(e.type==='mob'?'c'+byId(r,e.id).camp:e.id)))p.seen.push({id:e.type==='mob'?'c'+byId(r,e.id).camp:e.id,type:e.type,pos:e.type==='mob'?r.camps[byId(r,e.id).camp].pos:e.pos});
 const known=(p?.seen||[]).map(marker=>{
   if(marker.type!=='mob')return marker;
   const camp=r.camps[Number(marker.id.slice(1))];
   if((camp.cleared||camp.at>0)&&visible(r,p,{pos:camp.pos},allies))marker.cleared=true;
   return {...marker};
 });
 return {code:r.code,phase:r.phase,time:r.time||0,seed:r.seed,winner:r.winner,report:r.report,strikes:(r.strikes||[]).filter(e=>e.witnesses?.includes(p.id)&&visible(r,p,{pos:e.from,owner:e.owner,type:e.type},allies)&&visible(r,p,{pos:e.to,owner:e.victim},allies)).map(({witnesses,...strike})=>strike),entities,known,players:r.players.map(o=>{const {id,name,race,ready,color,alive}=o;return o.id===p?.id?{...o,seen:undefined,receipts:undefined,finalStats:undefined}:{id,name,race,ready,color,alive,home:!p?.alive||p?.seen?.some(k=>k.type==='city'&&near(k.pos,o.home,.01))?o.home:null}})};}
export function order(r,id,c){
 const p=r.players.find(o=>o.id===id);
 if(!p)return false;
 const orderId=c.orderId;
 if(orderId!==undefined&&(typeof orderId!=='string'||!/^[-a-zA-Z0-9]{1,80}$/.test(orderId)))return false;
 const key=orderId&&'id-'+orderId;
 if(key&&Object.hasOwn(p.receipts||{},key))return true;
 if(!applyOrder(r,id,c))return false;
 if(key)(p.receipts??={})[key]=true;
 if(!p.bot&&c.action!=='group')p.actions=(p.actions||0)+1;
 return true;
}
function applyOrder(r,id,c){
 const p=r.players.find(o=>o.id===id);
 if(!p?.alive||r.phase!=='playing')return false;
 p.orderError=null;
 const deny=message=>{p.orderError=message;return false;};
 const hero=champ(r,id),allies=r.entities.filter(e=>e.owner===id&&e.hp>0);
 const selection=allies.filter(e=>['unit','champion'].includes(e.type)&&Array.isArray(c.ids)&&c.ids.includes(e.id));
 const units=selection.filter(e=>!e.guardPost);
 const target=byId(r,c.target),point=validPoint(c.point)?norm(c.point):null;
 if(c.action==='group'){
  if(!Number.isInteger(c.slot)||c.slot<1||c.slot>9)return false;
  (p.groups??={})[c.slot]=selection.map(e=>e.id);return true;
 }
 if(c.action==='summon'){
  const i=c.slot;
  if(!Number.isInteger(i)||!costs[i])return false;
  if(!hero)return deny('Awaiting commander respawn.');
  if(p.souls<costs[i])return deny('More souls required.');
  if(refreshMana(r,p).free<balance.upkeep[i])return deny('Claim another mana fountain.');
  if(p.pop+pop[i]>cap)return deny('Army population limit reached.');
  p.souls-=costs[i];p.spent=(p.spent||0)+costs[i];p.pop+=pop[i];p.queue.push({slot:i,paidCost:costs[i],left:times[i]});refreshMana(r,p);return true;
 }
 if(c.action==='recall'){
  if(!hero)return deny('Awaiting commander respawn.');
  if(hero.cargo)return deny('Drop the carried souls before recalling.');
  if(p.recallUntil)return deny('Already recalling.');
  if(p.recallReady>r.time)return deny('Recall is cooling down.');
  if(near(hero.pos,p.home,balance.homeRadius))return deny('Commander is already home.');
  stopChannel(r,p,hero);idle(hero);
  p.recallUntil=hero.recallUntil=r.time+balance.recallSeconds;return true;
 }
 if(c.action==='build'){
  if(!hero||target?.type!=='fountain'||!visible(r,p,target,allies))return deny('Choose a visible mana fountain.');
  if(target.claimed||target.builder)return deny('This fountain is already claimed or under construction.');
  stopChannel(r,p,hero);idle(hero);hero.buildTarget=target.id;
  prepareHero(r,p,hero,0);return true;
 }
 if(c.action==='guard'||c.action==='follow'){
  const field=units.filter(e=>e.type==='unit');
  if(!field.length)return deny('Select mobile army units.');
  if(c.action==='guard'&&field.some(u=>u.cargo))return deny('Deliver or drop carried souls first.');
  if(c.action==='guard'&&(!target||target.owner!==id||target.hp<=0||!['city','conduit'].includes(target.type)))return deny('Choose your city or a completed conduit.');
  for(const u of field){idle(u);u.follow=c.action==='follow';if(!u.follow){u.guardPost=target.id;u.onPost=near(u.pos,target.pos,.115);u.guardState=u.onPost?'On guard':'Moving to post';}}
  return true;
 }
 if(c.action==='ability'){
  if(!hero||p.cooldown>0)return deny('Commander skill unavailable.');
  if(p.race==='Dragons'&&!point)return deny('Choose a landing point.');
  if(p.race==='Dragons'&&(!world(r).isLand(point)||!world(r).direct(hero.pos,step(hero.pos,point,.48))))return deny('Wingbeat needs a clear land path.');
  if(p.race==='Gnomes'&&!world(r).clearance(hero.pos,.055))return deny('Move inland to place a workshop.');
  stopChannel(r,p,hero);navCache.delete(hero);hero.castAt=r.time;p.cooldown=18;
  if(p.race==='Dragons'){hero.castOrigin=[...hero.pos];hero.pos=step(hero.pos,point,.48);}
  if(p.race==='Humans')for(const e of allies.filter(e=>near(e.pos,hero.pos,.4)))e.shield=6;
  if(p.race==='Demons'){hero.hp=Math.max(1,hero.hp-15);for(const e of allies.filter(e=>near(e.pos,hero.pos,.4)))e.frenzy=7;}
  if(p.race==='Gnomes')entity(r,'station','Workshop',id,hero.pos,42).expiry=r.time+14;
  if(p.race==='Shapeshifters'){hero.guard=!hero.guard;p.cooldown=3;}
  return true;
 }
 if(c.action==='harvest'){
  if(target?.type!=='soul'||target.hp<=0||!visible(r,p,target,allies))return false;
  const carrier=pickCourier(r,id,target,c.ids);
  if(!carrier)return deny('Select a courier with a clear route and empty cargo slot.');
  if(carrier===hero)stopChannel(r,p,hero);
  idle(carrier);Object.assign(carrier,{follow:false,target:target.id,mode:'harvest'});return true;
 }
 if(c.action==='deliver'||c.action==='dropCargo'){
  const loaded=selection.filter(e=>e.cargo);if(!loaded.length)return false;
  for(const e of loaded){if(e===hero)stopChannel(r,p,e);idle(e);e.follow=false;
   if(c.action==='deliver')e.mode='deliver';else dropCargo(r,e);}
  return true;
 }
 if(c.action==='sacrifice'){
  const e=selection[0];if(selection.length!==1||!e.guardPost||e.guardPost!==target?.id||target.hp<=0)return false;
  e.hp=0;dropDeath(r,e);p.pop=Math.max(0,p.pop-pop[e.slot]);r.entities=r.entities.filter(x=>x!==e);
  for(const group of Object.values(p.groups||{})){const index=group.indexOf(e.id);if(index>=0)group.splice(index,1);}
  refreshMana(r,p);return true;
 }
 if(c.action==='attack'&&(!target||target.owner===id||['soul','fountain'].includes(target.type)||!visible(r,p,target,allies)))return false;
 if(!['attack','hold','move','attackMove'].includes(c.action)||(['move','attackMove'].includes(c.action)&&!point))return false;
 if(point&&['move','attackMove'].includes(c.action)&&!world(r).isLand(point))return deny('Water is impassable. Choose land.');
 let locallyOrdered=false;
 for(const e of selection.filter(e=>e.guardPost))if(localGuardOrder(r,e,c,target,point,stats[e.kind]?.[2]))locallyOrdered=true;
 if(hero&&units.includes(hero))stopChannel(r,p,hero);
 for(const e of units)Object.assign(e,{follow:false,goal:point,target:c.action==='attack'?target.id:null,mode:c.action,progress:0});
 return units.length>0||locallyOrdered;
}
function spawnBundle(r,pos,originalOwner,value){
 if(value>0)Object.assign(entity(r,'soul','Soul',null,pos,1),{originalOwner,value});
}
function dropCargo(r,e){
 if(!e.cargo)return;
 spawnBundle(r,e.pos,e.cargo.originalOwner,e.cargo.value);delete e.cargo;
}
function dropDeath(r,e){
 dropCargo(r,e);
 if(e.type==='unit')spawnBundle(r,e.pos,e.owner,e.paidCost??costs[e.slot]);
}
function courierRoute(r,e,dest,reach){
 if(near(e.pos,dest,reach))return [e.pos];
 return e.guardPost?guardRoute(r,e,dest,reach):world(r).route(e.pos,dest);
}
export function pickCourier(r,id,target,ids){
 const pickup=typeof target==='string'?byId(r,target):target;
 if(pickup?.type!=='soul'||pickup.hp<=0)return null;
 const city=r.entities.find(e=>e.type==='city'&&e.owner===id&&e.hp>0);
 let best=null,minimum=Infinity;
 for(const e of r.entities){
  if(e.owner!==id||e.hp<=0||!['unit','champion'].includes(e.type)||e.cargo||
    !(ids?.length?ids.includes(e.id):e.type==='champion'))continue;
  if(e.guardPost&&pickup.originalOwner!=null&&pickup.originalOwner!==id&&e.guardPost!==city?.id)continue;
  if(e.guardPost&&!e.onPost)continue;
  const route=courierRoute(r,e,pickup.pos,.09);if(!route.length)continue;
  let length=0,prev=e.pos;for(const pt of route){length+=dist(prev,pt);prev=pt;}
  if(length<minimum){best=e;minimum=length;}
 }
 return best;
}
function courierStep(r,p,e,speed,dt){
 const collecting=e.mode==='harvest';
 if(e.guardPost)e.guardState=collecting?'collecting':'delivering';
 const dest=collecting?byId(r,e.target):r.entities.find(a=>a.owner===p.id&&a.type==='city');
 if(!dest||dest.hp<=0||(!collecting&&!e.cargo)){idle(e);return;}
 const reach=collecting?.09:.14;
 if(!near(e.pos,dest.pos,reach)){
  if(!e.guardPost){advanceOnLand(r,e,dest.pos,speed*dt);return;}
  const route=guardRoute(r,e,dest.pos,reach-.001);
  if(!route.length){idle(e);return;}
  let budget=speed*dt;
  for(const point of route){const gap=dist(e.pos,point);e.pos=step(e.pos,point,budget);budget-=gap;if(budget<=0)break;}
  return;
 }
 if(!collecting){const value=e.cargo.value;p.souls+=value;p.delivered=(p.delivered||0)+value;p.lastDelivery={time:r.time,value};delete e.cargo;idle(e);return;}
 if(dest.originalOwner!==p.id&&((e.hit??-5)>r.time-.8||(e.progress=(e.progress||0)+dt)<1.25))return;
 const owner=dest.originalOwner??null,value=dest.value??1;dest.hp=0;idle(e);
 if(owner!=null&&owner!==p.id){e.cargo={originalOwner:owner,value};e.mode='deliver';return;}
 const key=owner==null?'harvested':'recovered';p[key]=(p[key]||0)+value;p.souls+=value;
}
function hit(r,a,b,damage){
 const events=r.strikes??=[];r.strikeSeq=(r.strikeSeq||0)+1;
 const witnesses=r.players.filter(p=>{
  if(!p.alive)return true;
  const eyes=r.entities.filter(v=>v.owner===p.id&&v.hp>0);
  return visible(r,p,{...a,fired:r.time},eyes)&&visible(r,p,b,eyes);
 }).map(p=>p.id);
 events.push({witnesses,id:r.strikeSeq,time:r.time,kind:a.kind,type:a.type,form:!!a.guard,source:a.id,owner:a.owner,victim:b.owner,from:[...a.pos],to:[...b.pos]});
 const p=r.players.find(x=>x.id===b.owner);
 b.hp-=damage*(b.shield>0?.55:1)*(b.guard?.65:1)*(b.onPost?(byId(r,b.guardPost)?.type==='conduit'?balance.conduitGuardProtection:balance.guardProtection):1);
 if(b.hp>0&&b.cargo&&a.owner!=null&&a.owner!==b.owner){
  dropCargo(r,b);idle(b);
 }
 b.progress=0;b.lastAttacker=a.id;b.hitPosition=[...b.pos];b.hit=r.time;a.fired=r.time;a.beam=[...b.pos];
 if(b.type==='champion'&&(p.recallUntil||b.building))stopChannel(r,p,b);
 if(b.type==='city'){
  const recent=p.alert&&r.time-p.alert.time<balance.alertQuiet;
  p.alert={pos:[...b.pos],time:r.time,started:recent?p.alert.started:r.time};
 }
 if(a.kind==='Chain Fiend')b.stun=.4;
 if(a.owner&&territory(r,a)?.id===a.owner&&r.players.find(x=>x.id===a.owner)?.race==='Demons')a.hp=Math.min(a.maxHp,a.hp+1.5);
}
function bot(r,p){
 const hero=champ(r,p.id);if(!hero)return;
 const group=r.entities.filter(e=>e.owner===p.id&&e.hp>0&&['unit','champion'].includes(e.type));
 const busy=e=>e.guardPost||e.cargo||e.mode==='harvest'||e.buildTarget||e.recallUntil;
 const nearby=r.entities.filter(e=>e.hp>0&&visible(r,p,e,group));
 const nearest=list=>list.sort((a,b)=>dist(hero.pos,a.pos)-dist(hero.pos,b.pos))[0];
 if(p.souls)order(r,p.id,{action:'summon',slot:p.souls>=3&&p.mana.free>=3?2:0});
 for(const e of group)if(e.cargo&&e.mode!=='deliver')order(r,p.id,{action:'deliver',ids:[e.id]});
 if(!busy(hero)){
  const site=nearest(nearby.filter(e=>e.type==='fountain'&&!e.claimed&&!e.builder));
  if(p.alert&&r.time-p.alert.time<3)order(r,p.id,{action:'recall'});
  else if(site&&p.mana.free<=1)order(r,p.id,{action:'build',target:site.id});
 }
 const soul=nearest(nearby.filter(e=>e.type==='soul'&&!group.some(u=>u.target===e.id)));
 if(soul){const ids=group.filter(e=>!busy(e)).map(e=>e.id);if(ids.length)order(r,p.id,{action:'harvest',target:soul.id,ids});}
 const mobile=group.filter(e=>!busy(e));if(!mobile.length)return;
 const enemies=nearby.filter(e=>e.owner!=null&&e.owner!==p.id&&mobile.some(a=>permitBot(r,p,a,e,dist)));
 const courier=group.find(e=>e.cargo);
 const rival=r.players.filter(o=>permitOpponent(r,p,o)).map(o=>{
  const defenses=nearby.filter(e=>e.owner===o.id&&['unit','champion'].includes(e.type)&&dist(e.pos,o.home)<.65).length;
  return {player:o,defenses,score:dist(hero.pos,o.home)+defenses*.45};
 }).sort((a,b)=>a.score-b.score)[0];
 const target=nearest(enemies.filter(e=>e.cargo))||nearest(enemies);
 if(!target&&courier){order(r,p.id,{action:'attackMove',ids:mobile.map(e=>e.id),point:courier.pos});return;}
 if(!target&&rival&&mobile.length>=Math.max(3,rival.defenses+2)){
  order(r,p.id,{action:'attackMove',ids:mobile.map(e=>e.id),point:rival.player.home});return;
 }
 const quarry=target||nearest(nearby.filter(e=>e.type==='mob'));
 if(quarry){const ids=mobile.filter(e=>permitBot(r,p,e,quarry,dist)).map(e=>e.id);order(r,p.id,{action:'attack',ids,target:quarry.id});}
}
function finishPlayer(r,p,placement){
 if(p.finalStats)return;
 const remaining=r.entities.filter(e=>e.hp>0&&e.owner===p.id);
 const units=remaining.filter(e=>e.type==='unit').length;
 const sources=remaining.filter(e=>e.type==='city'||e.type==='conduit').length;
 const actions=p.actions||0,seconds=r.time;
 p.finalStats={id:p.id,name:p.name,race:p.race,color:p.color,bot:!!p.bot,placement,
  units,peakUnits:Math.max(units,p.peakUnits||0),sources,peakSources:Math.max(sources,p.peakSources||0),
  startingSouls:p.startingSouls??2,harvested:p.harvested||0,recovered:p.recovered||0,delivered:p.delivered||0,spent:p.spent||0,souls:p.souls,
  actions,seconds,apm:seconds>0?actions*60/seconds:0};
}
export function tick(r,dt){if(r.phase!=='playing'||!(dt>0))return;r.time+=dt;
 if(r.strikes)r.strikes=r.strikes.filter(e=>r.time-e.time<=1.25);
 for(const p of r.players.filter(p=>p.alive)){p.cooldown=Math.max(0,p.cooldown-dt);
 if(p.respawn&&p.respawn<=r.time){entity(r,'champion',p.race,p.id,p.home,92);p.respawn=0;}
 const commander=champ(r,p.id);
 prepareHero(r,p,commander,dt);
 const queued=p.queue[0];
 if(queued){queued.left=Math.max(0,queued.left-dt);
  if(!queued.left&&commander){
   const {slot,paidCost}=p.queue.shift(),kind=factions[p.race][slot+1];
   const e=entity(r,'unit',kind,p.id,arrivalPoint(r,commander.pos,r.seq),stats[kind][0]);
   Object.assign(e,{slot,paidCost:paidCost??costs[slot],follow:true,spawnAt:r.time});
  }
 }
 refreshMana(r,p);
 if(p.bot&&(p.think||0)<=r.time){p.think=r.time+2;bot(r,p);}}
 for(const e of [...r.entities]){if(e.hp<=0||['soul','fountain','conduit'].includes(e.type)||e.buildTarget||e.recallUntil)continue;
 const p=r.players.find(x=>x.id===e.owner);e.cool=Math.max(0,e.cool-dt);e.shield=Math.max(0,(e.shield||0)-dt);e.frenzy=Math.max(0,(e.frenzy||0)-dt);
 if(e.stun>0){e.stun-=dt;continue}
 if(e.type==='station'){if(r.time>=e.expiry)e.hp=0;else for(const f of r.entities.filter(f=>f.owner===e.owner&&near(f.pos,e.pos,.28)&&f.hp>0))f.hp=Math.min(f.maxHp,f.hp+dt*2);continue}
 const land=territory(r,e);
 if(p&&land?.id===p.id){if(p.race==='Humans'&&!e.goal&&(e.hit||0)<r.time-5)e.hp=Math.min(e.maxHp,e.hp+dt*1.4);if(p.race==='Dragons')e.haste=r.time+3;}
 let [,dmg,range,speed]=stats[e.kind]||[0, e.type==='city'?8:e.type==='mob'?5:13,e.type==='city'?.34:.135,e.type==='mob'?.075:.155];
 if(e.kind==='Mimic'){const model=r.entities.find(f=>f.owner===e.owner&&f.kind!=='Mimic'&&stats[f.kind]&&near(e.pos,f.pos,.29));if(model){dmg=stats[model.kind][1];range=stats[model.kind][2];}}
 if(e.type==='champion'&&p.race==='Shapeshifters')speed=e.guard?.11:.205;
 if(e.haste>r.time)speed*=1.25;
 let anchor=null,leash=0,mustReturn=false;
 if(e.follow&&!e.guardPost){
  anchor=champ(r,e.owner)?.pos;
  if(!anchor){e.waitAt??=[...e.pos];anchor=e.waitAt;}else delete e.waitAt;
  leash=balance.followLeash;mustReturn=!near(e.pos,anchor,leash);
 }
 if(anchor){
  const formation=offset(anchor,.075+(Number(e.id.slice(1))%3)*.014,Number(e.id.slice(1))*2.39996);
  e.goal=near(e.pos,formation,.032)?null:formation;
 }
 if(e.type==='unit'&&p.mana.strained)speed*=balance.strainSpeed;
 let target=byId(r,e.target);if(target?.hp<=0)target=null;
 if(target&&p&&!visible(r,p,target,r.entities.filter(a=>a.owner===p.id)))target=null;
 if(e.mode==='harvest'||e.mode==='deliver'){courierStep(r,p,e,speed,dt);continue;}
 if(target&&!permitBot(r,p,e,target,dist))target=null;
 if(e.guardPost){
  target=guardDecision(r,e,range,dt,e.onPost?speed*1.2:speed,(unit,other)=>other.hp>0&&other.owner!==unit.owner&&!['fountain','soul'].includes(other.type)&&permitBot(r,p,unit,other,dist)&&visible(r,p,other,r.entities.filter(a=>a.owner===p.id)));
  if(!target)continue;if(e.onPost)dmg*=byId(r,e.guardPost)?.type==='conduit'?balance.conduitGuardDamage:balance.guardDamage;
 }
 if(!target&&!mustReturn&&e.mode!=='move'){let best=Math.cos(e.type==='city'?range:e.mode==='hold'?range:e.type==='mob'?.24:.32);
 for(const other of r.entities){if(other.hp<=0||other.type==='soul'||other.type==='fountain'||other.owner===e.owner||(!other.owner&&e.type==='city'))continue;
 if(!permitBot(r,p,e,other,dist))continue;
 if(anchor&&!near(other.pos,anchor,leash))continue;
 if(!p&&!other.owner)continue;
 const ds=dot(e.pos,other.pos);if(ds<=best)continue;
 if(p&&other.type==='unit'&&other.owner&&r.players.find(q=>q.id===other.owner)?.race==='Shapeshifters'&&!visible(r,p,other,[e]))continue;
 best=ds;target=other;}}
 if(e.type==='mob'&&dist(e.pos,r.camps[e.camp].pos)>.31){target=null;e.goal=r.camps[e.camp].pos;}
 if(target&&target.type!=='soul'&&near(e.pos,target.pos,range)){if(!e.cool){if(e.kind==='Mortar Cart'&&(e.lastMove||0)+(land?.id===p?.id ? .7:1.7)>r.time)continue;
 if(e.kind==='Cinder Drake'&&!e.charge){e.charge=r.time+.8;continue;}if(e.charge>r.time)continue;e.charge=0;
 if(target.type==='city'&&['Ram','Siegeborn','Mortar Cart'].includes(e.kind))dmg*=3;
 hit(r,e,target,dmg);e.cool=(e.frenzy?.65:1)*(e.type==='city'?1.7:1.25)/(e.type==='unit'&&p.mana.strained?balance.strainAttackRate:1);}continue;}
 if(e.guardPost)continue;
 const dest=target?.pos||e.goal;if(dest&&e.type!=='city'&&e.mode!=='hold'){advanceOnLand(r,e,dest,dt*speed);e.lastMove=r.time;if(!target&&dist(e.pos,dest)<.008){e.goal=null;e.mode=null;}}}
 const defeated=r.entities.filter(e=>e.type==='city'&&e.hp<=0);
 const survivors=r.players.filter(p=>p.alive).length-defeated.length;
 for(const city of defeated)finishPlayer(r,r.players.find(p=>p.id===city.owner),survivors+1);
 for(const dead of r.entities.filter(e=>e.hp<=0)){const p=r.players.find(x=>x.id===dead.owner);
 if(dead.type==='mob'){spawnBundle(r,dead.pos,null,1);r.camps[dead.camp].cleared=true;}
 dropDeath(r,dead);
 if(dead.type==='city'){p.alive=false;p.queue=[];}
 if(dead.type==='champion'){stopChannel(r,p,dead);p.respawn=r.time+12;}
 if(dead.type==='conduit')releaseSource(r,dead);
 if(dead.type==='unit')p.pop=Math.max(0,p.pop-pop[dead.slot]);}
 for(const p of r.players.filter(p=>!p.alive)){
  for(const e of r.entities.filter(e=>e.owner===p.id)){
   if(e.hp>0)dropDeath(r,e);
   if(e.type==='conduit')releaseSource(r,e);if(e.type==='champion')stopChannel(r,p,e);
  }
 }
 r.entities=r.entities.filter(e=>e.hp>0&&(!e.owner||r.players.find(p=>p.id===e.owner)?.alive));
 for(const p of r.players){
  refreshMana(r,p);
  for(const [key,ids] of Object.entries(p.groups||{}))p.groups[key]=ids.filter(id=>byId(r,id));
 }

 const alive=r.players.filter(p=>p.alive);if(alive.length<=1){r.phase='finished';r.winner=alive[0]?.id??null;if(alive[0])finishPlayer(r,alive[0],1);r.report=r.players.map(p=>p.finalStats).sort((a,b)=>a.placement-b.placement);}}
