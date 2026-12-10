import assert from 'node:assert/strict';
import {start,order,tick,dist,view} from './dist/sim.mjs';
import {botPermission,botOpponent,detectContacts,recordHostility} from './bot-policy.mjs';
import {getTerrain} from './dist/terrain.mjs';
import {configureBots} from './dist/sim.mjs';
configureBots(botPermission,botOpponent,detectContacts,recordHostility);
for(const race of ['Humans','Dragons','Demons','Gnomes','Shapeshifters']){
 const r={seed:34,players:[{id:'a',race},{id:'b',race:'Humans'}]};start(r);
 const [p]=r.players;
 r.entities=r.entities.filter(e=>['champion','city'].includes(e.type));
 const commander=r.entities.find(e=>e.owner===p.id&&e.type==='champion');
 const bundle=(owner,pos,value)=>{const e={id:'loot'+(++r.seq),type:'soul',owner:null,originalOwner:owner,value,hp:1,maxHp:1,pos:[...pos]};r.entities.push(e);return e;};
 const send=(action,extra={})=>order(r,p.id,{action,...extra});
 const run=n=>{for(let i=0;i<n;i++)tick(r,.1);};
 const neutral=bundle(null,commander.pos,1);
 assert.ok(send('harvest',{target:neutral.id}));run(1);assert.equal(p.harvested,1);
 assert.ok(send('summon',{slot:0}));assert.ok(send('summon',{slot:0}));run(65);
 const [guard,field]=r.entities.filter(e=>e.type==='unit');
 const friendly=bundle(p.id,field.pos,2);run(1);assert.equal(p.recovered,2);
 assert.ok(!r.entities.includes(friendly));
 const city=r.entities.find(e=>e.type==='city'&&e.owner===p.id);
 assert.ok(send('guard',{ids:[guard.id],target:city.id}));
 assert.ok(!send('sacrifice',{target:guard.id}));
 assert.ok(send('sacrifice',{target:field.id,orderId:'s1'}));
 assert.ok(send('sacrifice',{target:field.id,orderId:'s1'}));
 assert.equal(p.pop,1);
 // Use a real, reachable hunting site outside delivery range.
 const terrain=getTerrain(r.seed,2);
 const away=terrain.faces.find(f=>f.land&&dist(f.p,city.pos)>.3&&dist(f.p,city.pos)<.55&&terrain.direct(city.pos,f.p)).p;
 // Recover saved cargo even when its carrier was on hold or permanently assigned.
 commander.cargo={originalOwner:'b',value:7};commander.mode='deliver';
 guard.cargo={originalOwner:'b',value:6};guard.mode='hold';
 run(2);
 for(const value of [6,7])assert.equal(r.entities.filter(e=>e.type==='soul'&&e.value===value).length,1);
 assert.ok(!commander.cargo&&!guard.cargo);assert.equal(guard.guardPost,city.id);
 const loot=bundle('b',away,3);p.souls=0;
 assert.ok(send('hold',{ids:[commander.id]}));
 assert.ok(send('captureSoul',{target:loot.id,orderId:'claim'}));
 assert.ok(send('captureSoul',{target:loot.id,orderId:'claim'}));
 assert.ok(!send('harvest',{target:loot.id,ids:[commander.id]}));
 assert.equal(r.entities.filter(e=>e.type==='doctor').length,1);
 const doctor=r.entities.find(e=>e.type==='doctor');
 assert.deepEqual(doctor.pos,loot.pos);assert.ok(!commander.cargo);
 assert.equal(doctor.cargo?.value,3);assert.equal(p.souls,0);
 // Both players see the same claim. An interception drops one bundle at the death site.
 const rival=r.entities.find(e=>e.type==='champion'&&e.owner==='b');
 rival.pos=[...doctor.pos];rival.cool=0;
 assert.equal(view(r,'a').entities.find(e=>e.type==='doctor').id,view(r,'b').entities.find(e=>e.type==='doctor').id);
 assert.ok(order(r,'b',{action:'attack',ids:[rival.id],target:doctor.id}));
 doctor.hp=1;run(1);
 assert.ok(!r.entities.includes(doctor));assert.equal(p.souls,0);
 const drops=r.entities.filter(e=>e.type==='soul'&&e.value===3&&e.originalOwner==='b');
 assert.equal(drops.length,1);assert.deepEqual(drops[0].pos,doctor.pos);
 rival.pos=[...r.players[1].home];
 assert.ok(send('captureSoul',{target:drops[0].id}));
 for(let i=0;i<10;i++)r.entities.push({...guard,id:'post'+i,pos:[...city.pos]});
 for(let i=0;i<400&&!p.delivered;i++)run(1);
 assert.equal(commander.mode,'hold');assert.equal(p.delivered,3);assert.equal(p.souls,3);
 assert.ok(!r.entities.includes(doctor));assert.equal(guard.guardPost,city.id);
}
console.log('PASS five factions: instant pickups, automatic recovery, guard protection, sacrifice retry and free Soul Doctor round trips');
const f={seed:17,players:[{id:'human',race:'Humans'},{id:'bot',race:'Dragons',bot:true},{id:'other',race:'Gnomes'}]};start(f);
const [human,machine,other]=f.players,botHero=f.entities.find(e=>e.owner==='bot'&&e.type==='champion'),humanHero=f.entities.find(e=>e.owner==='human'&&e.type==='champion');
f.entities=f.entities.filter(e=>e.type!=='mob');machine.think=Infinity;
tick(f,.1);assert.equal(botOpponent(f,machine,human),false);
botHero.pos=[...humanHero.pos];humanHero.cool=1000;
const hp=humanHero.hp;tick(f,.1);assert.ok(humanHero.hp<hp);
assert.ok(botOpponent(f,machine,human));assert.equal(botOpponent(f,machine,other),false);
botHero.pos=[...machine.home];tick(f,.1);assert.ok(botOpponent(structuredClone(f),machine,human));
assert.equal(botOpponent(f,machine,other),false);f.time=300;assert.ok(botOpponent(f,machine,other));
console.log('PASS unseen human protection, immediate first-contact combat, persistent pair-specific hostility and timed expiry');

// Race two authenticated clients for one third-party soul using the production revision check.
const {api,memoryStore}=await import('./api.mjs');
const contest={code:'CONTEST',seed:34,last:Date.now(),players:['one','two','three'].map(id=>({id,race:'Humans'}))};
start(contest);
const location=contest.players[0].home;
for(const e of contest.entities.filter(e=>e.type==='champion'))e.pos=[...location];
contest.entities.push({id:'contested',type:'soul',owner:null,originalOwner:'three',value:2,hp:1,maxHp:1,pos:[...location]});
contest.seats={'CONTEST.first':'one','CONTEST.second':'two'};
const store=memoryStore();await store.save(contest,-1);
const responses=await Promise.all(Object.keys(contest.seats).map(token=>api(new Request('http://test/api/order',{
 method:'POST',headers:{Authorization:'Bearer '+token},body:JSON.stringify({action:'captureSoul',target:'contested'})
}),store)));
assert.deepEqual(responses.map(r=>r.status).sort(),[200,409]);
const authoritative=(await store.get(contest.code)).room;
assert.equal(authoritative.entities.filter(e=>e.type==='doctor').length,1);
assert.equal(authoritative.entities.filter(e=>e.id==='contested').length,0);
console.log('PASS concurrent authenticated claims spawned one doctor and consumed one soul');
