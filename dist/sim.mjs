export const factions = {
 Humans: ['Rally','Warden','Longbow','Ram'],
 Dragons: ['Wingbeat','Drakeguard','Emberwing','Cinder Drake'],
 Demons: ['Blood Pact','Imp','Chain Fiend','Siegeborn'],
 Gnomes: ['Field Workshop','Rivet Scout','Bolt Walker','Mortar Cart'],
 Shapeshifters: ['Change Form','Prowler','Barkhide','Mimic']
};
export const costs=[1,2,3], times=[3,5,7], pop=[1,1,2], cap=12;
export const roles={
 Humans:['Shield infantry','Ranged support','City siege'],
 Dragons:['Front line','Flying scout','Breath attack'],
 Demons:['Skirmisher','Restraint','City siege'],
 Gnomes:['Recon','Ranged support','Siege artillery'],
 Shapeshifters:['Pursuit','Front line','Copy attack']
};
export const norm=p=>{const n=Math.hypot(...p)||1;return p.map(x=>x/n)};
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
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
function entity(r,type,kind,owner,pos,hp){const e={id:'e'+(++r.seq),type,kind,owner,pos:[...pos],hp,maxHp:hp,cool:0};r.entities.push(e);return e}
function creature(r,c){const e=entity(r,'mob',c.strong?'Ancient':'Grazer',null,c.pos,c.strong?95:32);e.camp=c.id;}
function capitalLocations(n){if(n===2)return [[1,0,0],[-1,0,0]];
 if(n===4)return [[1,1,1],[1,-1,-1],[-1,1,-1],[-1,-1,1]].map(norm);
 const ring=Array.from({length:3},(_,i)=>[Math.cos(i*2*Math.PI/3),0,Math.sin(i*2*Math.PI/3)]);
 return n===5?[...ring,[0,1,0],[0,-1,0]]:ring;}
export function start(r){Object.assign(r,{phase:'playing',time:0,seq:0,entities:[],camps:[],winner:null});
 const homes=capitalLocations(r.players.length); let seed=r.seed>>>0;
 const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
 function camp(pos,strong){const c={id:r.camps.length,pos,strong,at:0};r.camps.push(c);creature(r,c);}
 r.players.forEach((p,i)=>{Object.assign(p,{home:homes[i],alive:true,souls:2,queue:[],pop:0,cooldown:0,seen:[],rally:homes[i],alert:null});
 entity(r,'city',p.race,p.id,p.home,460);entity(r,'champion',p.race,p.id,offset(p.home,.105,.9),92);
 const angle=random()*6.28;camp(offset(p.home,.32,angle),false);camp(offset(p.home,.49,angle+2.4),false);});
 for(let i=0;i<r.players.length*2;i++){for(let j=0;j<40;j++){const a=random()*6.283,h=random()*2-1,v=Math.sqrt(1-h*h),p=[Math.cos(a)*v,h,Math.sin(a)*v];if(r.camps.every(c=>dist(c.pos,p)>.25)&&homes.every(q=>dist(p,q)>.55)){camp(p,true);break}}}}
function validPoint(p){return Array.isArray(p)&&p.length===3&&p.every(Number.isFinite)&&Math.hypot(...p)>.1;}
function near(a,b,d){return dot(a,b)>Math.cos(d)}
function territory(r,e){let best=null,bestDot=Math.cos(Math.min(.46,.21+r.time*.001));for(const p of r.players){const v=dot(p.home,e.pos);if(p.alive&&v>bestDot){best=p;bestDot=v}}return best;}
function visible(r,p,e,allies){if(!p.alive||e.owner===p.id)return true;
 const hidden=e.type==='unit'&&!e.goal&&r.players.find(o=>o.id===e.owner)?.race==='Shapeshifters'&&territory(r,e)?.id===e.owner&&(e.fired||-10)<r.time-2;
 return allies.some(a=>near(a.pos,e.pos,hidden?.22:a.kind==='Rivet Scout'?.95:a.type==='city'?.80:.64));}
export function view(r,id){const p=r.players.find(p=>p.id===id);const allies=(r.entities||[]).filter(e=>e.owner===id);
 const entities=(r.entities||[]).filter(e=>visible(r,p,e,allies)).map(e=>{const {camp,stun,cool,...rest}=e;return rest;});
 if(p?.seen)for(const e of entities)if(['city','mob'].includes(e.type)&&!p.seen.some(k=>k.id===(e.type==='mob'?'c'+byId(r,e.id).camp:e.id)))p.seen.push({id:e.type==='mob'?'c'+byId(r,e.id).camp:e.id,type:e.type,pos:e.type==='mob'?r.camps[byId(r,e.id).camp].pos:e.pos});
 const known=(p?.seen||[]).map(marker=>{
   if(marker.type!=='mob')return marker;
   const camp=r.camps[Number(marker.id.slice(1))];
   return {...marker,recovery:allies.some(a=>near(a.pos,camp.pos,.64))?Math.max(0,camp.at-r.time):null};
 });
 return {code:r.code,phase:r.phase,time:r.time||0,seed:r.seed,winner:r.winner,entities,known,players:r.players.map(o=>{const {id,name,race,ready,color,alive}=o;return o.id===p?.id?{...o,seen:undefined}:{id,name,race,ready,color,alive,home:!p?.alive||p?.seen?.some(k=>k.type==='city'&&near(k.pos,o.home,.01))?o.home:null}})};}
export function order(r,id,c){const p=r.players.find(o=>o.id===id);if(!p?.alive||r.phase!=='playing')return false;
 const hero=champ(r,id),allies=r.entities.filter(e=>e.owner===id), units=allies.filter(e=>['unit','champion'].includes(e.type)&&c.ids?.includes(e.id));
 const target=byId(r,c.target),point=validPoint(c.point)?norm(c.point):null;
 if(c.action==='rally'&&point){p.rally=point;return true}
 if(c.action==='summon'){const i=c.slot;if(!Number.isInteger(i)||!costs[i]||p.souls<costs[i]||p.pop+pop[i]>cap)return false;
 p.souls-=costs[i];p.pop+=pop[i];p.queue.push({slot:i,left:times[i]});return true;}
 if(c.action==='ability'&&hero&&p.cooldown<=0){p.cooldown=18;
 if(p.race==='Dragons')hero.pos=point?step(hero.pos,point,.48):offset(hero.pos,.35,0);
 if(p.race==='Humans')for(const e of allies.filter(e=>near(e.pos,hero.pos,.4)))e.shield=6;
 if(p.race==='Demons'){hero.hp=Math.max(1,hero.hp-15);for(const e of allies.filter(e=>near(e.pos,hero.pos,.4)))e.frenzy=7}
 if(p.race==='Gnomes')entity(r,'station','Workshop',id,hero.pos,42).expiry=r.time+14;
 if(p.race==='Shapeshifters'){hero.guard=!hero.guard;p.cooldown=3}return true;}
 if(c.action==='harvest'&&hero&&target?.type==='soul'&&visible(r,p,target,allies)){Object.assign(hero,{target:target.id,goal:null,mode:'harvest',progress:0});return true;}
 if(c.action==='attack'&&(!target||target.owner===id||target.type==='soul'||!visible(r,p,target,allies)))return false;
 if(!['attack','hold','move','attackMove'].includes(c.action)||(['move','attackMove'].includes(c.action)&&!point))return false;
 for(const e of units)Object.assign(e,{goal:point,target:c.action==='attack'?target.id:null,mode:c.action,progress:0});return !!units.length;}
function hit(r,a,b,damage){b.hp-=damage*(b.shield>0?.55:1)*(b.guard?.65:1);b.progress=0;b.hit=r.time;a.fired=r.time;a.beam=[...b.pos];if(b.type==='city'){const p=r.players.find(x=>x.id===b.owner);p.alert={pos:[...a.pos],time:r.time};}
 if(a.kind==='Chain Fiend')b.stun=.4;
 if(a.owner&&territory(r,a)?.race==='Demons'&&territory(r,a)?.id===a.owner)a.hp=Math.min(a.maxHp,a.hp+1.5);}
function bot(r,p){const hero=champ(r,p.id);if(!hero)return;const group=r.entities.filter(e=>e.owner===p.id&&['unit','champion'].includes(e.type));
 const pick=arr=>arr.sort((a,b)=>dist(a.pos,hero.pos)-dist(b.pos,hero.pos))[0];const nearby=r.entities.filter(e=>visible(r,p,e,group));
 const soul=pick(nearby.filter(e=>e.type==='soul'));if(soul)order(r,p.id,{action:'harvest',target:soul.id});
 if(p.souls)order(r,p.id,{action:'summon',slot:p.souls>=3?2:0});
 const t=pick(nearby.filter(e=>e.owner&&e.owner!==p.id&&e.hp>0))||pick(nearby.filter(e=>e.type==='mob'));
 const foe=r.players.find(o=>o.alive&&o.id!==p.id);
 const ids=group.filter(e=>e!==hero||!soul).map(e=>e.id);if(!foe)return;
 if(t&&group.length<5)order(r,p.id,{action:'attack',ids,target:t.id});else order(r,p.id,{action:'attackMove',ids,point:foe.home});
}
export function tick(r,dt){if(r.phase!=='playing'||!(dt>0))return;r.time+=dt;
 for(const p of r.players.filter(p=>p.alive)){p.cooldown=Math.max(0,p.cooldown-dt);
 if(p.respawn&&p.respawn<=r.time){entity(r,'champion',p.race,p.id,p.home,92);p.respawn=0;}
 if(p.queue[0]&&(p.queue[0].left-=dt)<=0){const {slot}=p.queue.shift(),k=factions[p.race][slot+1];const e=entity(r,'unit',k,p.id,offset(p.home,.085,r.seq),stats[k][0]);Object.assign(e,{goal:p.rally,slot,mode:'attackMove'});}
 if(p.bot&&(p.think||0)<=r.time){p.think=r.time+2;bot(r,p);}}
 for(const e of [...r.entities]){if(e.hp<=0||e.type==='soul')continue;
 const p=r.players.find(x=>x.id===e.owner);e.cool=Math.max(0,e.cool-dt);e.shield=Math.max(0,(e.shield||0)-dt);e.frenzy=Math.max(0,(e.frenzy||0)-dt);
 if(e.stun>0){e.stun-=dt;continue}
 if(e.type==='station'){if(r.time>=e.expiry)e.hp=0;else for(const f of r.entities.filter(f=>f.owner===e.owner&&near(f.pos,e.pos,.28)&&f.hp>0))f.hp=Math.min(f.maxHp,f.hp+dt*2);continue}
 const land=territory(r,e);
 if(p&&land?.id===p.id){if(p.race==='Humans'&&!e.goal&&(e.hit||0)<r.time-5)e.hp=Math.min(e.maxHp,e.hp+dt*1.4);if(p.race==='Dragons')e.haste=r.time+3;}
 let [,dmg,range,speed]=stats[e.kind]||[0, e.type==='city'?8:e.type==='mob'?5:13,e.type==='city'?.34:.135,e.type==='mob'?.075:.155];
 if(e.kind==='Mimic'){const model=r.entities.find(f=>f.owner===e.owner&&f.kind!=='Mimic'&&stats[f.kind]&&near(e.pos,f.pos,.29));if(model){dmg=stats[model.kind][1];range=stats[model.kind][2];}}
 if(e.type==='champion'&&p.race==='Shapeshifters')speed=e.guard?.11:.205;
 if(e.haste>r.time)speed*=1.25;
 let target=byId(r,e.target);if(target?.hp<=0)target=null;
 if(target&&p&&!visible(r,p,target,r.entities.filter(a=>a.owner===p.id)))target=null;
 if(e.mode==='harvest'&&target?.type==='soul'){if(!near(e.pos,target.pos,.09))e.pos=step(e.pos,target.pos,speed*dt);
 else if((e.hit??-5)<r.time-.8&&(e.progress=(e.progress||0)+dt)>=1.25){target.hp=0;p.souls++;p.harvested=(p.harvested||0)+1;e.mode=null;e.target=null;e.progress=0;}continue;}
 if(!target&&e.mode!=='move'){let best=Math.cos(e.type==='city'?range:e.mode==='hold'?range:e.type==='mob'?.24:.32);
 for(const other of r.entities){if(other.hp<=0||other.type==='soul'||other.owner===e.owner||(!other.owner&&e.type==='city'))continue;
 if(!p&&!other.owner)continue;
 if(p&&other.type==='unit'&&other.owner&&r.players.find(q=>q.id===other.owner)?.race==='Shapeshifters'&&!visible(r,p,other,[e]))continue;
 const ds=dot(e.pos,other.pos);if(ds>best){best=ds;target=other;}}}
 if(e.type==='mob'&&dist(e.pos,r.camps[e.camp].pos)>.31){target=null;e.goal=r.camps[e.camp].pos;}
 if(target&&target.type!=='soul'&&near(e.pos,target.pos,range)){if(!e.cool){if(e.kind==='Mortar Cart'&&(e.lastMove||0)+(land?.id===p?.id ? .7:1.7)>r.time)continue;
 if(e.kind==='Cinder Drake'&&!e.charge){e.charge=r.time+.8;continue;}if(e.charge>r.time)continue;e.charge=0;
 if(target.type==='city'&&['Ram','Siegeborn','Mortar Cart'].includes(e.kind))dmg*=3;
 hit(r,e,target,dmg);e.cool=(e.frenzy?.65:1)*(e.type==='city'?1.7:1.25);}continue;}
 const dest=target?.pos||e.goal;if(dest&&e.type!=='city'&&e.mode!=='hold'){e.pos=step(e.pos,dest,dt*speed);e.lastMove=r.time;if(!target&&dist(e.pos,dest)<.008){e.goal=null;e.mode=null;}}}
 for(const dead of r.entities.filter(e=>e.hp<=0)){const p=r.players.find(x=>x.id===dead.owner);
 if(dead.type==='mob'){entity(r,'soul','Soul',null,dead.pos,1);r.camps[dead.camp].at=r.time+27;}
 if(dead.type==='city'){p.alive=false;p.queue=[];}
 if(dead.type==='champion')p.respawn=r.time+12;
 if(dead.type==='unit')p.pop=Math.max(0,p.pop-pop[dead.slot]);}
 r.entities=r.entities.filter(e=>e.hp>0&&(!e.owner||r.players.find(p=>p.id===e.owner)?.alive));
 for(const c of r.camps)if(c.at&&c.at<=r.time){creature(r,c);c.at=0;}
 const alive=r.players.filter(p=>p.alive);if(alive.length<=1){r.phase='finished';r.winner=alive[0]?.id??null;}}

