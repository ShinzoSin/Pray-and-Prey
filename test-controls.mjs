import {createSoundscape} from './dist/audio.js';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import * as sim from './dist/sim.mjs';
import {getTerrain} from './dist/terrain.mjs';
import {webcrypto} from 'node:crypto';

// Drive the shipped client handlers with a deterministic projection and the live simulation.
const room = {phase:'lobby',code:'TEST',seed:31,players:[
  {id:'me',race:'Humans',name:'Fixture',color:'#ac8',ready:true},
  {id:'foe',race:'Dragons',name:'Rival',color:'#f85',ready:true}
]};
sim.start(room);
const [player] = room.players;
const hero = room.entities.find(e=>e.owner==='me' && e.type==='champion');
const home = room.entities.find(e=>e.owner==='me' && e.type==='city');
const unit = (id,pos) => ({id,pos,type:'unit',kind:'Warden',slot:0,owner:'me',hp:90,maxHp:90,cool:0});
const a = unit('a',sim.norm([1,.41,.24]));
const b = unit('b',sim.norm([1,.5,.17]));
const c = unit('c',sim.norm([1,-.51,.20]));
const hidden = unit('hidden',sim.norm([-1,.41,.24]));
const enemy = {...unit('enemy',sim.norm([1,.45,.2])),owner:'foe'};
hero.pos = sim.norm([1,-.36,-.31]);
room.entities.push(a,b,c,hidden,enemy);
sim.tick(room,.01);

const nodes = new Map(), keyHandlers = {}, commands = [], focusCalls = [], rotations = [];
const picks = new Map();
let scheduled = null;
class Element {
  constructor(){this.children=[];this.style={};this.dataset={};this.attrs={};this.classList={toggle(){}};this.hidden=false;this.events={};this.offsetWidth=90;this.offsetHeight=25;}
  getContext(){return {scale(){},translate(){}};}
  get lastChild(){return this.children.at(-1);}
  append(...items){this.children.push(...items);}
  replaceChildren(...items){this.children=items;}
  setAttribute(k,v){this.attrs[k]=v;}
  addEventListener(name,fn){this.events[name]=fn;}
  showModal(){this.open=true;}
  close(){this.open=false;}
  setPointerCapture(){}
  closest(){return null;}
  click(){if(!this.disabled)return this.onclick?.();}
}
class Planet {
  setQuality(){}
  focus(pos){focusCalls.push(pos);}
  focusSmooth(pos){focusCalls.push(pos);}
  rotate(x,y){rotations.push([x,y]);}
  screen(pos){return {x:400+200*pos[1],y:300+200*pos[2],visible:pos[0]>=0};}
  pick(x,y){const item=picks.get(x+','+y);return {point:item?.pos || sim.norm([1,(x-400)/200,(y-300)/200]),entity:item};}
}
const node = id => {if(!nodes.has(id))nodes.set(id,new Element());return nodes.get(id);};
const storage = new Map([['pray-session', JSON.stringify({token:'fixture',me:'me',code:'TEST',entry:{name:'Fixture',race:'Humans',mode:'private'}})]]);
const stored={getItem:k=>storage.get(k),removeItem:k=>storage.delete(k),setItem:(k,v)=>storage.set(k,v)};
const entries=[];
const played=[];
let left=0,dropAck=false;
const env = {
  ...sim,drawTroop(){},AbortSignal,createSoundscape:storage=>({...createSoundscape(storage),cue:kind=>played.push(kind)}),getTerrain,crypto:webcrypto,Planet,mountLobby:()=>({show(){},hide(){},error(){},update(){}}),
  document:{getElementById:node,createElement:()=>new Element(),createTextNode:text=>({textContent:text}),querySelector:()=>[...nodes.values()].find(n=>n.open)},
  window:{innerWidth:1000,innerHeight:720,addEventListener:(key,fn)=>keyHandlers[key]=fn},localStorage:stored,sessionStorage:stored,
  setTimeout:resolve=>{scheduled=resolve;},requestAnimationFrame(){},performance,
  fetch:async(path,options)=>{
    let result;
    if(path==='/api/state')result=structuredClone(sim.view(room,'me'));
    if(path==='/api/leave'){left++;result={ok:true};}
    if(path==='/api/enter'){entries.push(JSON.parse(options.body));result={token:'new-game',me:'me',code:'NEW'};}
    if(path==='/api/order'){
      const order=JSON.parse(options.body);commands.push(order);
      if(!sim.order(room,'me',order))return {ok:false,status:409,json:async()=>({error:player.orderError})};
      if(dropAck){dropAck=false;return {ok:false,status:503,json:async()=>({error:'Temporary upstream failure'})};}
      result={ok:true};
    }
    return {ok:true,json:async()=>result};
  }
};
const client=await readFile(new URL('./dist/client.js',import.meta.url),'utf8');
runInNewContext(client.replace(/^import .*;$/gm,''),env,{filename:'dist/client.js'});
const settle=()=>new Promise(resolve=>setImmediate(resolve));
const refresh=async()=>{scheduled();await settle();};
const key=async(key,more={})=>{keyHandlers.keydown({key,target:new Element(),preventDefault(){},...more});await settle();};
const canvas=node('world');
function gesture(button,start,end,shiftKey=false) {
  const make=([clientX,clientY])=>({pointerId:1,button,clientX,clientY,shiftKey});
  canvas.onpointerdown(make(start));canvas.onpointermove(make(end));canvas.onpointerup(make(end));
}
await settle();
// Exercise resource hints and contact transitions on snapshots sent to the HUD.
const oldMana=player.mana,oldSouls=player.souls;
room.time+=4;player.mana={...oldMana,free:1};await refresh();
assert.equal(node('scrollMana').textContent,'1');
assert.match(node('hint').textContent,/Capture a mana fountain/);
player.mana={...oldMana,free:4};player.souls=0;await refresh();
assert.match(node('hint').textContent,/Hunt to gather more souls/);
const contact={...enemy,id:'scout-contact',pos:[...home.pos]};
room.entities.push(contact);await refresh();
assert.equal(node('spotted').hidden,false);assert.equal(node('hint').textContent,'');
room.time+=4;await refresh();
assert.equal(node('spotted').hidden,true);assert.match(node('hint').textContent,/Hunt/);
room.entities.splice(room.entities.indexOf(contact),1);
player.mana=oldMana;player.souls=oldSouls;await refresh();
node('menu-music-toggle').click();assert.equal(node('match-music-toggle').textContent,'Unmute music');assert.equal(storage.get('pray-musicMuted'),'true');
node('match-music-toggle').click();assert.equal(node('menu-music-toggle').textContent,'Mute music');
assert.equal(runInNewContext('selected.length',env),1);
gesture(0,[0,0],[550,360]);
await key('1',{ctrlKey:true});
assert.deepEqual([...player.groups[1]].sort(),[a.id,b.id,c.id,hero.id].sort());
gesture(0,[460,320],[540,360]);
assert.equal(runInNewContext('selected.length',env),2);
picks.set('310,335',c);
gesture(0,[310,335],[310,335],true);
await key('2',{ctrlKey:true});
assert.deepEqual(player.groups[2].sort(),['a','b','c']);
const reinforcements=['reinforcement-a','reinforcement-b'].map(id=>({...unit(id,home.pos),spawnAt:room.time}));
room.entities.push(...reinforcements);await refresh();await refresh();
assert.equal(runInNewContext('selected.length',env),5);
await key('s');
assert.deepEqual(commands.at(-1).ids,['a','b','c',...reinforcements.map(e=>e.id)]);
await key('escape');
const laterRecruit={...unit('later-recruit',home.pos),spawnAt:room.time};
room.entities.push(laterRecruit);await refresh();
assert.equal(runInNewContext('selected.length',env),0);
room.entities=room.entities.filter(e=>!reinforcements.includes(e)&&e!==laterRecruit);
await refresh();await key('2');
const preRotate=commands.length;
gesture(1,[20,20],[90,50]);
assert.equal(rotations.length,1);
assert.equal(commands.length,preRotate);
await key('1');await key('1');
assert.ok(!node('commanderPanel').hidden&&node('cityPanel').hidden);
assert.equal(runInNewContext('selected.length',env),4);
assert.deepEqual(focusCalls.at(-1),hero.pos);
await key('2');
assert.ok(node('commanderPanel').hidden&&node('cityPanel').hidden);
await key('f');
assert.equal(commands.at(-1).action,'follow');
assert.deepEqual(commands.at(-1).ids,['a','b','c']);
assert.equal(a.follow,true);
await key('g');
picks.set('400,300',home);
gesture(1,[20,20],[90,50]);
gesture(2,[400,300],[400,300]);await settle();await refresh();
assert.ok(node('context').hidden);
assert.equal(a.guardPost,home.id);
gesture(0,[400,300],[400,300]);
assert.ok(!node('cityPanel').hidden&&node('commanderPanel').hidden);
assert.match(node('contextTitle').textContent,/Citadel.*3 guards/);
assert.equal(played.at(-1),'Humans Capital');
for(const race of Object.keys(sim.factions)){
  player.race=race;await refresh();
  node('home').click();
  assert.equal(played.at(-1),race+' Capital');
  gesture(0,[400,300],[400,300]);
  assert.equal(played.at(-1),race+' Capital');
}
player.race='Humans';await refresh();
assert.match(node('contextInfo').textContent,/Warden/);
await node('confirmOrder').click();
assert.equal(runInNewContext('selected.length',env),3);
for(const [i,guard] of [a,b,c].entries())guard.pos=sim.norm([1,.088*Math.cos(i*2),.088*Math.sin(i*2)]);
sim.tick(room,.1);await refresh();
const beforeForbidden=commands.length;
await key('f');await key('q');
assert.equal(commands.length,beforeForbidden);
await key('s');
assert.deepEqual(commands.at(-1).ids,['a','b','c']);
gesture(2,[415,303],[415,303]);await settle();
assert.equal(commands.at(-1).action,'move');
assert.deepEqual(commands.at(-1).ids,['a','b','c']);
await key('1');
gesture(2,[150,150],[150,150]);
await settle();
assert.deepEqual(commands.at(-1).ids,[hero.id]);
assert.equal(commands.at(-1).action,'move');
await key('q');await refresh();
assert.ok(player.recallUntil>room.time);
assert.match(node('recall').title,/Channeling/);
await key('e');await refresh();
assert.equal(hero.castAt,room.time);
const focusesBeforeArrival=focusCalls.length;
hero.arrivalAt=room.time;hero.arrivalPos=[...home.pos];await refresh();
assert.deepEqual(focusCalls.at(-1),home.pos);await refresh();
assert.equal(focusCalls.length,focusesBeforeArrival+1);
const site=room.entities.find(e=>e.type==='fountain' && sim.view(room,'me').entities.some(o=>o.id===e.id));
picks.set('510,250',site);
gesture(2,[510,250],[510,250]);
gesture(2,[510,250],[510,250]);await settle();
assert.equal(commands.filter(o=>o.action==='build').length,1);
assert.equal(commands.at(-1).action,'build');
assert.equal(hero.buildTarget,site.id);
assert.ok(!played.includes('Mana Conduit Build'));
const completedSite={id:'audio-conduit',type:'conduit',kind:'Mana conduit',owner:'me',pos:[...site.pos],hp:180,maxHp:180};
room.entities.push(completedSite);
await refresh();await refresh();
assert.equal(played.filter(n=>n==='Mana Conduit Build').length,1);
room.entities.splice(room.entities.indexOf(completedSite),1);
keyHandlers.click({target:{closest:selector=>selector==='button:enabled'?node('options'):null}});
assert.equal(played.at(-1),'UI Button Press');
player.alert={started:room.time,time:room.time,pos:home.pos};
await refresh();
assert.match(node('alert').textContent,/under attack.*HP.*Focus city/);
const beforeFocus=commands.length;
node('alert').click();
assert.deepEqual(focusCalls.at(-1),home.pos);
assert.equal(commands.length,beforeFocus);
await key('s',{target:{closest:()=>({})}});
assert.equal(commands.length,beforeFocus);
await key('c');
const ocean=getTerrain(room.seed,room.players.length).faces.find(f=>!f.land && f.p[0]>.2).p;
const water=[400+200*ocean[1]/ocean[0],300+200*ocean[2]/ocean[0]];
player.alert=null;room.time+=4;await refresh();gesture(2,water,water);
assert.equal(canvas.dataset.action,'blocked');
assert.match(node('hint').textContent,/water/);
assert.equal(commands.length,beforeFocus);
node('options').click();node('resume').click();
assert.equal(commands.length,beforeFocus);

const neutral=sim.view(room,'me').entities.find(e=>e.type==='mob');
picks.set('420,160',neutral);
gesture(2,[420,160],[420,160]);
await settle();
assert.equal(canvas.dataset.action,'attack');
assert.equal(commands.at(-1).target,neutral.id);
const soul={id:'fixture-soul',kind:'Soul',type:'soul',owner:null,pos:[...hero.pos],hp:1,maxHp:1};
room.entities.push(soul);await refresh();
picks.set('350,220',soul);
gesture(2,[350,220],[350,220]);
await settle();
assert.equal(canvas.dataset.action,'harvest');
assert.equal(commands.at(-1).action,'harvest');
assert.equal(new Set(commands.map(c=>c.orderId)).size,commands.length);
assert.ok(commands.every(c=>c.orderId));
const actionsBeforeRetry=player.actions, sendsBeforeRetry=commands.length;
dropAck=true;
gesture(2,[150,150],[150,150]);await settle();
assert.equal(commands.length,sendsBeforeRetry+2);
assert.equal(commands.at(-2).orderId,commands.at(-1).orderId);
assert.equal(player.actions,actionsBeforeRetry+1);

// Dispatch without spending souls or retasking the selected troop.
const courier={...unit('e9101',sim.norm([1,.05,.34])),kind:'Longbow',slot:1,paidCost:3};
const spoils={...soul,id:'foreign-drop',value:3,originalOwner:'foe',pos:[...courier.pos]};
room.entities.push(courier,spoils);await refresh();
picks.set('450,341',courier);picks.set('460,280',spoils);
gesture(0,[450,341],[450,341]);
canvas.onpointermove({pointerId:1,clientX:460,clientY:280});
assert.match(node('hoverAction').textContent,/Soul Doctor/);
gesture(2,[460,280],[460,280]);await settle();
assert.equal(courier.target,undefined);
assert.equal(room.entities.filter(e=>e.type==='doctor').length,1);
const doctor=room.entities.find(e=>e.type==='doctor');
assert.deepEqual(doctor.pos,spoils.pos);
const purse=player.souls;
await refresh();
assert.equal(node('transit').textContent,3);
assert.equal(player.souls,purse);
doctor.pos=[...home.pos];sim.tick(room,.1);await refresh();
assert.equal(player.souls,purse+3);
assert.match(node('deliveryNotice').textContent,/3 souls delivered/);
await key('x');
picks.set('410,310',a);
gesture(2,[410,310],[410,310]);await settle();
assert.ok(room.entities.includes(a));
gesture(2,[450,341],[450,341]);await settle();await refresh();
assert.equal(commands.at(-1).action,'sacrifice');
assert.equal(commands.at(-1).target,courier.id);
assert.ok(!room.entities.includes(courier));
const ownDrop=room.entities.find(e=>e.type==='soul'&&e.originalOwner==='me'&&e.value===3);
assert.ok(ownDrop);
// Inspect the post to clear troop selection. The empty selection falls back
// to the commander, who recovers friendly souls directly on pickup.
hero.pos=[...ownDrop.pos];await refresh();
gesture(0,[400,300],[400,300]);picks.set('475,245',ownDrop);
canvas.onpointermove({pointerId:1,clientX:475,clientY:245});
assert.match(node('hoverAction').textContent,/Commander.*3 souls.*friendly/);
gesture(2,[475,245],[475,245]);await settle();
assert.deepEqual(commands.at(-1).ids,[]);
assert.equal(hero.target,ownDrop.id);
for(let i=0;i<13;i++)sim.tick(room,.1);
await refresh();
assert.equal(player.recovered,3);
assert.equal(node('transit').textContent,0);
assert.equal(player.souls,purse+6);

await key('2');
hero.hp=0;sim.tick(room,.1);await refresh();
assert.match(node('respawnNotice').textContent,/Commander slain.*12s/);
assert.ok(node('commanderPanel').hidden);
const priorFocus=focusCalls.length;
await key('s');assert.ok(commands.at(-1).ids.every(id=>id!==hero.id));
const field=unit('reserve',[...home.pos]);
const opponent={...unit('raider',[...home.pos]),owner:'foe'};
const bundle={id:'neutral-bundle',type:'soul',kind:'Soul',hp:1,maxHp:1,value:2,pos:[...home.pos]};
room.entities.push(field,opponent,bundle);await refresh();
for(const [x,e] of [[520,field],[521,opponent],[522,bundle]])picks.set(x+',250',e);
const clickAt=(x,button=2)=>gesture(button,[x,250],[x,250]);
clickAt(520,0);assert.ok(node('commanderPanel').hidden);
clickAt(521);await settle();assert.equal(field.target,opponent.id);
clickAt(522);await settle();assert.equal(field.target,bundle.id);
await key('g');gesture(2,[400,300],[400,300]);await settle();
assert.equal(field.guardPost,home.id);assert.ok(node('commanderPanel').hidden);
for(let i=0;i<125;i++)sim.tick(room,.1);
await refresh();const returned=room.entities.find(e=>e.owner==='me'&&e.type==='champion');
assert.deepEqual(focusCalls.at(-1),returned.pos);assert.equal(focusCalls.length,priorFocus+1);
assert.match(node('respawnNotice').textContent,/has returned/);assert.equal(node('commanderPanel').hidden,false);
await refresh();assert.equal(focusCalls.length,priorFocus+1);
// The same saved session must see its completed report after spectating and reconnecting.
player.alive=false;await refresh();
assert.equal(played.filter(n=>n==='Defeat Melody').length,1);
assert.equal(node('result').open,true);
assert.equal(node('report').hidden,true);
node('watch').click();
assert.equal(node('result').open,false);
player.alive=true;home.hp=0;sim.tick(room,.1);await refresh();
assert.equal(room.phase,'finished');
assert.equal(played.filter(n=>n==='Defeat Melody').length,1);
assert.equal(node('result').open,true);
assert.equal(node('report').hidden,false);
const reportRows=()=>node('standings').children.map(row=>row.children.map(cell=>
  cell.children.length?cell.children.map(el=>el.textContent).join(' '):cell.textContent));
const rows=reportRows();
assert.equal(rows.length,room.players.length);
assert.equal(rows[0][0],'1');
assert.match(rows[1][1],/Fixture \(you\).*Humans/);
assert.equal(rows[0].length,10);
assert.equal(rows[1][4],String((player.harvested??0)+player.recovered+player.delivered));
assert.equal(node('rematch').textContent,'Play again · New private lobby');
let prevented=false;
node('result').events.cancel({preventDefault:()=>{prevented=true;}});
assert.equal(prevented,true);
const saved=storage.get('pray-session');
node('result').close();
runInNewContext(client.replace(/^import .*;$/gm,''),{...env},{filename:'dist/client.js'});
await settle();
assert.deepEqual(reportRows(),rows);
assert.equal(node('result').open,true);
await node('returnMenu').click();
assert.equal(node('result').open,false);
assert.equal(node('hud').hidden,true);
assert.equal(storage.has('pray-session'),false);
storage.set('pray-session',saved);
room.winner=player.id;
runInNewContext(client.replace(/^import .*;$/gm,''),{...env},{filename:'dist/client.js'});
await settle();
assert.equal(played.filter(n=>n==='Victory Fanfare').length,1);
await refresh();
assert.equal(played.filter(n=>n==='Victory Fanfare').length,1);
await node('rematch').click();
assert.equal(left,2);
assert.deepEqual(entries,[{name:'Fixture',race:'Humans',mode:'private'}]);
console.log('PASS client handlers: selection and groups, terrain orders, garrison inspection and local commands, recall, mana construction, targeted sacrifice, Soul Doctor dispatch and delivery, retries, report, reconnect and replay.');
