import {Mesh} from './dist/mesh.js';
import {troopModels} from './dist/troops.js';
import {factions,start} from './dist/sim.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {loadChampion,drawBattleChampion,paintChampion,skillDuration,championFrame} from './dist/champions.js';
import {soulRelation,Planet} from './dist/planet.js';

// Record the shared renderer's drawing instructions without a platform canvas dependency.
function render(race,elapsed,guard=false,stride=-1) {
  const commands=[];
  const ctx=new Proxy({},{
    get:(_,name)=>(...args)=>{
      for(const value of args)if(typeof value==='number')assert.ok(Number.isFinite(value));
      commands.push([name,...args]);
    },
    set:(_,name,value)=>{commands.push([name,value]);return true;}
  });
  assert.ok(paintChampion(ctx,race,'#d0ae77',{scale:48,elapsed,guard,stride}));
  return JSON.stringify(commands);
}

for(const race of ['Humans','Dragons','Demons','Gnomes','Shapeshifters']){
  const mesh=await loadChampion(race);
  assert.ok(mesh.faces.length>100&&mesh.faces.length<800);
  for(const face of mesh.faces)for(const v of face.verts){
    assert.equal(v.length,3);
    assert.ok(v.every(Number.isFinite));
  }
  const idle=render(race,-1),cast=render(race,.42);
  assert.notEqual(cast,idle);
  assert.notEqual(render(race,.9),cast);
  assert.equal(render(race,skillDuration+.2),idle);
  if(race==='Shapeshifters'){
    assert.notEqual(render(race,-1,true),idle);
    assert.notEqual(render(race,-1,false,.125),render(race,-1,false,.625));
  }
  console.log('PASS '+race+' mesh, skill poses and return to idle');
}

function measure(race,guard,yaw,t){
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity,dx=0,dy=0;
  function point(x,y){
    left=Math.min(left,x+dx);right=Math.max(right,x+dx);
    top=Math.min(top,y+dy);bottom=Math.max(bottom,y+dy);
  }
  const noop=()=>{};
  const ctx={beginPath:noop,closePath:noop,stroke:noop,fill:noop,save:noop,restore:noop,
    moveTo:point,lineTo:point,translate(x,y){dx+=x;dy+=y;},
    ellipse(x,y,rx,ry){point(x-rx,y-ry);point(x+rx,y+ry);},
    arc(x,y,r){point(x-r,y-r);point(x+r,y+r);},
    fillRect(x,y,w,h){point(x,y);point(x+w,y+h);}
  };
  paintChampion(ctx,race,'#aabbcc',{scale:64,guard,yaw,elapsed:t*skillDuration});
  return [left/64,right/64,top/64,bottom/64];
}
const sizes=[[160,155],[240,174],[430,350],[180,146],[120,300]];
for(const race of ['Humans','Dragons','Demons','Gnomes','Shapeshifters']){
  for(const guard of race==='Shapeshifters'?[false,true]:[false]){
    for(let angle=0;angle<16;angle++)for(let pose=-1;pose<=16;pose++){
      const [l,r,t,b]=measure(race,guard,Math.PI*angle/8,pose/16);
      for(const [w,h] of sizes){
        const f=championFrame(race,w,h);
        assert.ok(f.x+l*f.scale>=0&&f.x+r*f.scale<=w&&f.y+t*f.scale>=0&&f.y+b*f.scale<=h,
          'clipping '+JSON.stringify({race,guard,angle,pose,w,h,l,r,t,b}));
      }
    }
  }
}
console.log('PASS all mesh and skill-effect bounds across turns, poses, forms, narrow and wide canvases');

globalThis.window={devicePixelRatio:1};
for(const [w,h] of [[1280,720],[1920,1080],[390,720],[660,450],[768,600]]){
  const planet={canvas:{clientWidth:w,clientHeight:h,dataset:{view:'lobby'}},layer:{},fog:{},magnification:3};
  Planet.prototype.layout.call(planet);
  assert.ok(planet.cx-1.18*planet.r>0&&planet.cx+1.18*planet.r<w);
  assert.ok(planet.cy-1.18*planet.r>0&&planet.cy+1.18*planet.r<h);
}
console.log('PASS lobby background globe fits narrow and wide viewports');

// Resolve eager ES module imports exactly as the lobby entry point would.
const eager=new Set();
async function scan(url){
  if(eager.has(url.href))return;
  eager.add(url.href);
  const source=await readFile(url,'utf8');
  for(const match of source.matchAll(/^\s*import\s+(?:[^'(\n]+?\s+from\s+)?['"]([^'"]+)['"]/gm)){
    await scan(new URL(match[1],url));
  }
}
await scan(new URL('./dist/client.js',import.meta.url));
assert.ok([...eager].some(url=>url.endsWith('/lobby.js')));
assert.ok([...eager].some(url=>url.endsWith('/planet.js')));
assert.ok([...eager].every(url=>!url.includes('/champion')));
console.log('PASS lobby entry point downloads no commander models or mesh renderer');

// Exercise the actual draw/pick path with a deterministic raster-command recorder.
const labels=[],surfaces=[];
function makeCanvas(){
  let fills=0;
  const methods={fill(){fills++;},
    measureText:text=>({width:String(text).length*7}),
    fillText:text=>labels.push(String(text)),
    createRadialGradient:()=>({addColorStop(){}})
  };
  const context=new Proxy(methods,{get:(target,key)=>target[key]??(()=>{})});
  const surface=Object.assign(new EventTarget(),{getContext:()=>context,classList:{contains:()=>false},dataset:{},clientWidth:1280,clientHeight:720});
  surface.fillCount=()=>fills;
  surface.restorePixels=()=>{fills=0;surface.dispatchEvent(new Event('contextrestored'));};
  surfaces.push(surface);return surface;
}
globalThis.document={createElement:makeCanvas};
const blank=makeCanvas(),map=new Planet(blank);
map.paintTerrain=()=>{};
const pos=t=>[Math.sin(t),0,Math.cos(t)];
map.focus(pos(0));
const post={id:'post',type:'city',kind:'Humans',owner:'p',pos:pos(.1),hp:460,maxHp:460};
const guard={id:'guard',type:'unit',kind:'Warden',owner:'p',pos:pos(.18),hp:40,maxHp:40,guardPost:post.id,onPost:true};
const loot={id:'loot',type:'soul',kind:'Soul bundle',owner:null,originalOwner:'r',value:3,pos:pos(-.43),hp:1,maxHp:1};
const courier={id:'courier',type:'doctor',kind:'Soul Doctor',owner:'r',cargo:{originalOwner:'p',value:2},pos:pos(.42),hp:10,maxHp:10};
const hidden={...loot,id:'hidden',pos:pos(Math.PI),value:11};
const state={seed:42,time:3,entities:[post,guard,loot,courier,hidden],players:[
  {id:'p',race:'Humans',color:'#edc987',home:post.pos,alive:true},
  {id:'r',race:'Demons',color:'#b68dd1',alive:true}
]};
assert.equal(soulRelation(loot,'r'),'friendly');
assert.equal(soulRelation(loot,'p'),'enemy');
assert.equal(soulRelation(courier.cargo,'r'),'enemy');
assert.equal(soulRelation(courier.cargo,'p'),'friendly');
assert.equal(soulRelation({...courier.cargo},'third'),'enemy');
assert.equal(soulRelation({originalOwner:null},'third'),'neutral');
const range=[],links=[];
map.drawRange=(p,r)=>range.push([p,r]);
map.drawRoute=(from,to)=>links.push([from,to]);
for(const selected of [guard,post]){
  range.length=links.length=labels.length=0;
  map.draw(state,'p',[selected.id]);
  assert.deepEqual(links,[[guard.pos,post.pos]]);
  assert.equal(range.length,1);
  assert.equal(range[0][0],post.pos);
  assert.deepEqual(labels.sort(),['2','3']);
  const badge=map.painted.findLast(hit=>hit.entity===loot);
  assert.equal(map.pick(badge.x,badge.y).entity,loot);
}
console.log('PASS cargo and original-owner bundle markers, off-hemisphere culling, bidirectional guard/post inspection');

globalThis.Path2D=class {moveTo(){} lineTo(){} closePath(){}};
const board=makeCanvas(),battle=new Planet(board);
battle.focus(post.pos);
const ctx=board.getContext('2d');
const permanentSurfaces=surfaces.length;
const races=['Humans','Dragons','Demons','Gnomes','Shapeshifters'];
const wildlifeRoom={seed:state.seed,players:state.players.map(p=>({...p}))};start(wildlifeRoom);
const wildlife=wildlifeRoom.entities.filter(e=>e.type==='mob'||e.type==='fountain');
function encounter(time){
  const strikes=['Cinder Drake','Mortar Cart','Longbow','Warden'].map((kind,i)=>({
   id:Math.floor(time)*4+i,time:time-.19-i*.07,kind,type:'unit',from:guard.pos,to:courier.pos
  }));
  battle.draw({...state,entities:[...state.entities,...wildlife],strikes,time},'p',[guard.id]);
  for(const kind of races)drawBattleChampion(ctx,{kind,castAt:Math.floor(time),guard:false},'#edc987',time);
}
for(let i=0;i<=360;i++)encounter(i+(i%12)/12);
assert.equal(surfaces.length,permanentSurfaces+1,'all combat frames share one canvas');
const atlas=surfaces.at(-1);
for(const surface of [board,battle.layer,battle.fog,atlas])surface.restorePixels();
encounter(360);
for(const surface of [board,battle.layer,battle.fog,atlas])assert.ok(surface.fillCount()>0,'redrawn after backing store restoration');
console.log('PASS six simulated minutes of combat poses, bounded canvas allocation and recovery with unchanged camera, units and territory');

const signatures=new Set();
for(const kind of [...Object.values(factions).flatMap(roster=>roster.slice(1)),'Soul Doctor']){
 const model=new Mesh();troopModels[kind](model);
 assert.ok(model.faces.some(f=>f.color==='team'));
 assert.ok(model.faces.every(f=>f.verts.length>=3&&f.verts.flat().every(Number.isFinite)));
 signatures.add(JSON.stringify(model.faces.map(f=>f.verts)));
}
assert.equal(signatures.size,16);
const troopSurface=surfaces.find(s=>s.width===960&&s.height===768);
troopSurface.restorePixels();encounter(361);assert.ok(troopSurface.fillCount()>0);
console.log('PASS fifteen distinct troop meshes, team accents and combat sprite recovery');
