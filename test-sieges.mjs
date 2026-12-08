import assert from 'node:assert/strict';
import {start,tick,order,norm,dist,factions} from './dist/sim.mjs';
function siege(seed,race,count,angle,type='city',engine=false){
 const room={seed,players:['a','b'].map(id=>({id,race}))};start(room);
 const [a,b]=room.players,home=room.entities.find(e=>e.type==='city'&&e.owner==='a');
 room.camps=[];room.entities=room.entities.filter(e=>e.type==='champion'||e.type==='city');
 // Real summons supply health, range, speed and cooldowns. Remote sources cover upkeep.
 for(const p of room.players){
  for(let i=0;i<6;i++)room.entities.push({id:p.id+i,type:'conduit',owner:p.id,pos:[0,1,0],hp:180,maxHp:180});
  p.queue=Array.from({length:p===a?5:count},()=>({slot:p===b&&engine?2:1,left:0}));
 }
 for(let i=0;i<Math.max(5,count);i++)tick(room,.1);
 room.entities=room.entities.filter(e=>e.type!=='champion');
 const origin=[...home.pos];
 const pos=(d,t)=>norm([origin[0]*Math.cos(d),Math.sin(d)*Math.cos(t),Math.sin(d)*Math.sin(t)]);
 const post=type==='city'?home:room.entities.find(e=>e.owner==='a'&&e.type==='conduit');
 if(type==='conduit'){post.pos=home.pos;home.pos=[0,-1,0];a.home=home.pos;}
 const guards=room.entities.filter(e=>e.owner==='a'&&e.type==='unit');
 const field=room.entities.filter(e=>e.owner==='b'&&e.type==='unit');
 guards.forEach((e,i)=>{e.pos=pos(.10,i*1.2566);});
 order(room,'a',{action:'guard',target:post.id,ids:guards.map(e=>e.id)});
 field.forEach((e,i)=>{e.pos=pos(.49,angle+i*.055);e.follow=false;e.goal=post.pos;e.mode='attackMove';});
 const fired=new Set(),targets=new Set();let motion=0,dealt=0,taken=0;
 for(let i=0;i<1000&&post.hp>0&&field.some(e=>e.hp>0);i++){
  if(engine)for(const e of field)e.target=post.id;
  const old=guards.map(e=>[e.pos,e.hp,e.fired]);const before=field.map(e=>e.hp);
  tick(room,.1);
  for(const [i,e] of guards.entries()){
   if(e.fired!==old[i][2]){fired.add(e.id);targets.add(e.target);}
   if(dist(e.pos,old[i][0])>.00001)motion+=.1;
   taken+=Math.max(0,old[i][1]-Math.max(0,e.hp));
  }
  dealt+=before.reduce((n,h,i)=>n+Math.max(0,h-Math.max(0,field[i].hp)),0);
 }
 const result={seed,race,type,count,engine,hp:Math.max(0,Math.round(post.hp)),guards:guards.filter(e=>e.hp>0).length,field:field.filter(e=>e.hp>0).length,engaged:fired.size,targets:targets.size,movingSeconds:+motion.toFixed(1),defenseDamage:Math.round(dealt),damageTaken:Math.round(taken)};
 return result;
}
for(const [i,race] of Object.keys(factions).entries()){
 for(const offset of [0,1.7,3.4])for(const count of [4,5]){
  const result=siege(19+i+Math.round(offset*10),race,count,i*1.25+offset);console.log(JSON.stringify(result));
  if(!process.argv.includes('--baseline'))assert.ok(result.hp>0&&result.guards>=3&&result.field===0);
 }
}
const conduit=siege(24,'Humans',5,1,'conduit');console.log(JSON.stringify(conduit));
const heavy=siege(25,'Gnomes',6,2,'city',true);console.log(JSON.stringify(heavy));
if(!process.argv.includes('--baseline')){assert.ok(conduit.hp>0&&conduit.field===0);assert.equal(heavy.hp,0);}
