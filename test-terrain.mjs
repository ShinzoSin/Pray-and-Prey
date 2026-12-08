import assert from 'node:assert/strict';
import {getTerrain,capitalHomes} from './dist/terrain.mjs';

const dot=(a,b)=>a.reduce((sum,v,i)=>sum+v*b[i],0);
const unit=p=>{const n=Math.hypot(...p);return p.map(v=>v/n)};
const lerp=(a,b,t)=>unit(a.map((v,i)=>v*(1-t)+b[i]*t));
const magnitude=(a,b)=>Math.acos(Math.max(-1,Math.min(1,dot(a,b))));
function tangentPoint(p,d,angle){
  const u=unit(Math.abs(p[1])<.9?[-p[2],0,p[0]]:[0,p[2],-p[1]]);
  const w=[p[1]*u[2]-p[2]*u[1],p[2]*u[0]-p[0]*u[2],p[0]*u[1]-p[1]*u[0]];
  return unit(p.map((v,i)=>v*Math.cos(d)+(u[i]*Math.cos(angle)+w[i]*Math.sin(angle))*Math.sin(d)));
}
function checkRoute(t,a,b){
  const route=t.route(a,b);
  assert.ok(route.length,'land destinations connect');
  assert.deepEqual(route.at(-1),b,'route finishes at the intended point');
  let prev=a;
  for(const q of route){
    assert.ok(t.direct(prev,q),'every smoothed segment has a dry minor arc');
    const steps=Math.ceil(magnitude(prev,q)/.02);
    for(let j=1;j<steps;j++)assert.ok(t.isLand(lerp(prev,q,j/steps)),'sampled segment stays on land '+JSON.stringify({prev,q,j,steps,point:lerp(prev,q,j/steps)}));
    prev=q;
  }
  return route.length;
}
const seeds=[0,1,7,71,91,0xffff_ffff];
let checked=0,detours=0;
for(const count of [2,3,4,5])for(const seed of seeds){
  const t=getTerrain(seed,count);
  assert.deepEqual(t.homes,capitalHomes(count));
  assert.ok(t.faces.some(f=>!f.land),'planet has water');
  for(const f of t.faces){
    assert.equal(t.isLand(f.p),f.land,'face centroid agrees with collision classification');
    assert.equal(f.neighbors.length,3);
  }
  const dry=t.faces.filter(f=>f.land);
  const visited=new Set([dry[0].id]),queue=[dry[0].id];
  for(let i=0;i<queue.length;i++)for(const n of t.faces[queue[i]].neighbors){
    if(t.faces[n.id].land&&!visited.has(n.id)){visited.add(n.id);queue.push(n.id);}
  }
  assert.equal(visited.size,dry.length,'all dry triangles connect across shared edges');
  for(const h of t.homes){
    assert.ok(t.clearance(h,.64),'capital has a full dry opening disk');
    for(let i=0;i<24;i++){
      const opening=tangentPoint(h,.54,i/24*2*Math.PI);
      assert.ok(t.clearance(opening,.08));assert.ok(t.direct(h,opening));
    }
  }
  const shoreline=dry.find(f=>f.neighbors.some(n=>!t.faces[n.id].land));
  const sea=t.faces[shoreline.neighbors.find(n=>!t.faces[n.id].land).id];
  const portal=shoreline.neighbors.find(n=>n.id===sea.id).portal;
  assert.ok(!t.clearance(lerp(portal,shoreline.p,.01),.02),'reject footprints straddling the coastline');
  assert.ok(!t.isLand(sea.p));assert.deepEqual(t.route(t.homes[0],sea.p),[]);
  assert.ok(t.clearance(t.nearestLand(sea.p,.065),.065),'replacement spawn footprint is dry');
  for(let i=0;i<14;i++){
    const a=dry[(i*53)%dry.length].p,b=dry[(i*161+113)%dry.length].p;
    if(checkRoute(t,a,b)>1)detours++;
    checked++;
  }
  for(let i=1;i<count;i++)checkRoute(t,t.homes[0],t.homes[i]);
}
assert.ok(detours>0);
console.log('PASS 24 seeded planets, dry capital expansion disks, connected continents, footprint rejection, all '+checked+' ground routes ('+detours+' water detours)');
