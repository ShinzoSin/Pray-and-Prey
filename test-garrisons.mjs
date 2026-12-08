import assert from 'node:assert/strict';
import {guardSettings,guardRoute,guardDecision,localGuardOrder} from './dist/garrison.mjs';
import {getTerrain} from './dist/terrain.mjs';
const dot=(a,b)=>a.reduce((s,n,i)=>s+n*b[i],0);
const gap=(a,b)=>Math.acos(Math.max(-1,Math.min(1,dot(a,b))));
const polar=(r,a=0)=>[Math.cos(r),Math.sin(r)*Math.cos(a),Math.sin(r)*Math.sin(a)];
const unit=v=>{const n=Math.hypot(...v);return v.map(x=>x/n)};
const step=(a,b,t)=>unit(a.map((n,i)=>n*(1-t)+t*b[i]));
const yes=()=>true;
function setup(){
  const r={seed:71,time:3,players:[{id:'p'},{id:'q'}],entities:[]};
  const post={id:'city',type:'city',owner:'p',hp:80,pos:polar(0)};
  const guard={id:'e2',type:'unit',owner:'p',hp:80,guardPost:post.id,onPost:true,pos:polar(.10)};
  r.entities.push(post,guard);
  return {r,post,guard};
}
function validRoute(r,u,path){
  assert.ok(path.length,'reachable route');
  const post=r.entities.find(e=>e.id===u.guardPost),terrain=getTerrain(r.seed,r.players.length);
  let prev=u.pos;
  for(const next of path){
    assert.ok(terrain.direct(prev,next),'ground route segment');
    for(let i=0;i<=20;i++){
      const p=step(prev,next,i/20);
      assert.ok(gap(p,post.pos)<=guardSettings.radius+1e-8,'leash holds along whole segment');
      assert.ok(gap(p,post.pos)>=guardSettings.cityFootprint-1e-8,'capital footprint clear');
    }
    prev=next;
  }
}
{
  const {r,post,guard}=setup();
  const far=polar(.14,Math.PI),path=guardRoute(r,guard,far);
  validRoute(r,guard,path);assert.ok(path.length>1,'route goes around solid post');
  assert.deepEqual(guardRoute(r,guard,polar(.28)),[]);
  assert.deepEqual(guardRoute(r,guard,post.pos),[]);
  const delivery=guardRoute(r,guard,post.pos,.14);validRoute(r,guard,delivery);
  assert.ok(gap(delivery.at(-1),post.pos)<.14);
  const pickup=polar(.30);const pathToSoul=guardRoute(r,guard,pickup,.09);
  validRoute(r,guard,pathToSoul);assert.ok(gap(pathToSoul.at(-1),pickup)<.09);
  assert.deepEqual(guardRoute(r,guard,polar(.40),.09),[]);
  assert.equal(localGuardOrder(r,guard,{action:'move'},null,far),true);
  assert.equal(localGuardOrder(r,guard,{action:'move'},null,polar(.4)),false);
  for(let i=0;i<75;i++){r.time+=.1;guardDecision(r,guard,.11,.1,.12,yes);assert.ok(gap(guard.pos,post.pos)>=guardSettings.cityFootprint-1e-8);}
  assert.ok(gap(guard.pos,far)<.009,'local move retained after arrival');
}
{
  const {r,post,guard}=setup();
  const ally={...guard,id:'e3',pos:polar(.10,1)};
  const invader=(id,d)=>({id,type:'unit',pos:polar(d),hp:40,owner:'q'});
  const decoy=invader('decoy',.11),bodyguardThreat=invader('attacker',.19),siege=invader('siege',.235);
  post.lastAttacker=siege.id;post.hit=r.time;
  ally.lastAttacker=bodyguardThreat.id;ally.hit=r.time;
  r.entities.push(ally,decoy,bodyguardThreat,siege);
  assert.equal(guardDecision(r,guard,.18,.1,.12,yes),siege);
  assert.equal(guard.guardState,'engaging');
  assert.equal(guardDecision(r,guard,.18,.1,.12,(_,o)=>o!==siege),bodyguardThreat);
  r.time+=guardSettings.retaliateSeconds+1;
  assert.equal(guardDecision(r,guard,.18,.1,.12,yes),decoy);
  r.entities=[post,guard];
  const trespasser=invader('raider',.35);r.entities.push(trespasser);
  let fired,seen=false;
  for(let i=0;i<25;i++){
    r.time+=.1;fired=guardDecision(r,guard,.115,.1,.15,(u,t)=>{assert.equal(u,guard);seen=true;return t===trespasser;});
    assert.ok(gap(guard.pos,post.pos)<=guardSettings.radius+1e-8);if(fired)break;
  }
  assert.equal(seen,true);assert.equal(fired,trespasser,'can engage outside from a legal firing position');
  assert.ok(gap(guard.pos,trespasser.pos)<=.115);
  const holdingPos=[...guard.pos];
  assert.ok(localGuardOrder(r,guard,{action:'hold'},null,null));
  trespasser.pos=polar(.48);
  for(let i=0;i<5;i++)assert.equal(guardDecision(r,guard,.115,.1,.15,yes),null);
  assert.deepEqual(guard.pos,holdingPos,'hold never chases');
  assert.equal(guard.guardState,'holding');
  trespasser.pos=polar(.3);
  assert.equal(guardDecision(r,guard,.115,.1,.12,()=>false),null,'unseen target ignored');
}
{
  const {r,post,guard}=setup(),terrain=getTerrain(r.seed,r.players.length);
  const shore=terrain.faces.find(f=>f.land&&f.neighbors.some(n=>!terrain.faces[n.id].land));
  post.pos=shore.p;
  const wet=terrain.faces[shore.neighbors.find(n=>!terrain.faces[n.id].land).id].p;
  const local=terrain.faces.filter(f=>f.land&&gap(f.p,post.pos)<.245&&gap(f.p,post.pos)>.075);
  guard.pos=local[0].p;
  assert.deepEqual(guardRoute(r,guard,wet),[],'dry guards cannot move into a coastal inlet');
  const reachable=local.map(f=>guardRoute(r,guard,f.p)).filter(path=>path.length);
  assert.ok(reachable.length>1);
  for(const path of reachable)validRoute(r,guard,path);
}
{
  const {r,post,guard}=setup();
  guard.onPost=false;guard.pos=polar(.55);
  const second={...guard,id:'e9',pos:polar(.55,1)};r.entities.push(second);
  for(let i=0;i<150;i++)for(const u of [guard,second]){
    guardDecision(r,u,.115,.1,.17,yes);r.time+=.05;
    assert.ok(gap(u.pos,post.pos)>guardSettings.cityFootprint);
  }
  assert.ok(guard.onPost&&second.onPost);
  assert.ok(gap(guard.pos,second.pos)>.04,'idle sentries distribute around post');
  post.hp=0;
  assert.equal(guardDecision(r,guard,.115,.1,.17,yes),null);
  assert.equal(guard.guardPost,undefined);assert.equal(guard.onPost,false);assert.equal(guard.guardState,undefined);
}
console.log('PASS garrison footprint and leash routing, delivery and pickup approaches, local commands, automatic threat order, edge firing positions, hold, fog filtering and distributed return');
