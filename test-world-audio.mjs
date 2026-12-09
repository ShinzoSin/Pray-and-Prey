import assert from 'node:assert/strict';
import {start,tick,view,dist,factions} from './dist/sim.mjs';
import {getTerrain} from './dist/terrain.mjs';
import {createSoundscape} from './dist/audio.js';
import {cueNames,cueRanges,interactionNames} from './dist/sound-index.js';
import {readFileSync} from 'node:fs';
const extent=[Infinity,0];let sample;
for(let n=2;n<=5;n++)for(const seed of [1,12,27,54,77,111]){
 const r={seed,players:Object.keys(factions).slice(0,n).map((race,i)=>({id:'p'+i,race}))};start(r);
 const terrain=getTerrain(seed,n),sources=r.entities.filter(e=>e.type==='fountain'),mobs=r.entities.filter(e=>e.type==='mob');
 assert.equal(sources.length+n,20);assert.equal(mobs.length,40);assert.equal(r.camps.length,40);
 for(const e of sources)assert.ok(terrain.clearance(e.pos,.085)&&terrain.route(r.players[0].home,e.pos).length);
 for(const p of r.players){
  const nearest=Math.min(...sources.map(e=>{
   let cur=p.home,total=0;for(const next of terrain.route(cur,e.pos)){total+=dist(cur,next);cur=next;}return total;
  }));extent[0]=Math.min(extent[0],nearest);extent[1]=Math.max(extent[1],nearest);
 }
 if(n===2&&seed===1)sample=r;
}
const owner=sample.players[0],animal=sample.entities.find(e=>e.type==='mob');view(sample,owner.id);
animal.hp=0;tick(sample,.1);
const killed=sample.entities.find(e=>e.type==='soul');assert.equal(killed.value,1);
assert.ok(view(sample,owner.id).known.some(c=>c.id==='c'+animal.camp&&c.cleared));
const reconnected=structuredClone(sample);for(let i=0;i<400;i++)tick(reconnected,.1);
assert.ok(!reconnected.entities.some(e=>e.type==='mob'&&e.camp===animal.camp));
assert.equal(reconnected.entities.filter(e=>e.id===killed.id).length,1);
console.log('24 maps passed; first-expansion walking distance',extent.map(n=>n.toFixed(3)).join(' to '),'radians');
const audio=createSoundscape({getItem:()=>null,setItem(){}});
const state={players:[owner],entities:[],phase:'playing',time:0,strikes:[]},planet={screen:()=>({visible:false})};
assert.equal(audio.mood,'tavern');audio.update(state,owner.id,planet);assert.equal(audio.mood,'frontier');
owner.queue=[{}];state.time=1;audio.update(state,owner.id,planet);assert.equal(audio.mood,'tavern');
state.strikes=[{id:1,owner:'other',victim:owner.id,time:1}];audio.update(state,owner.id,planet);assert.equal(audio.mood,'danger');
state.time=8;audio.update(state,owner.id,planet);assert.equal(audio.mood,'tavern');owner.queue=[];
state.time=15;state.strikes=[{id:2,owner:'other',victim:'third',time:15}];audio.update(state,owner.id,planet);assert.equal(audio.mood,'frontier');
assert.ok(cueNames.includes('Werewolf')&&cueNames.includes('Ancient')&&cueNames.includes('Grazer'));
for(const [race,roster] of Object.entries(factions))for(const name of [race,...roster.slice(1)])assert.ok(cueNames.includes(name));
for(const mood of ['frontier','tavern','danger']){
 const mp3=readFileSync(new URL('./dist/music-'+mood+'.mp3',import.meta.url));
 assert.ok(mp3.length>40000 && (mp3.toString('ascii',0,3)==='ID3'||(mp3[0]===255&&(mp3[1]&224)===224)));
}
{const name='creature-bank';
 const wav=readFileSync(new URL('./dist/'+name+'.wav',import.meta.url));assert.equal(wav.toString('ascii',8,12),'WAVE');
 const rate=wav.readUInt32LE(24);
 assert.deepEqual(interactionNames,['UI Button Press','Mana Conduit Build','Soul Pickup',...Object.keys(factions).map(r=>r+' Capital'),'Victory Fanfare','Defeat Melody']);
 assert.equal(cueRanges.length,cueNames.length*2+interactionNames.length);
 let next=0;
 for(const [offset,duration] of cueRanges){
  const start=Math.round(offset*rate),end=start+Math.round(duration*rate);
  assert.equal(start,next);
  let energy=0;
  for(let frame=start;frame<end;frame++)energy+=wav.readInt16LE(44+frame*2)**2;
  assert.ok(Math.sqrt(energy/(end-start))>100,'Expected an audible one-shot');
  next=end;
 }
 assert.equal(44+next*2,wav.length);
}
console.log('Permanent wildlife depletion, persisted cleared marker, cue coverage, adaptive music priorities and duplicate strike handling passed');
