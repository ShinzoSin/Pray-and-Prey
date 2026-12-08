import {createSoundscape} from './audio.js';
import {Planet} from './planet.js';
import {getTerrain} from './terrain.mjs';
import {start,factions,norm,step,dist} from './sim.mjs';

const colors=['#eec866','#aaccff','#ee88cc','#aabbee','#aacc99'];
const players=Object.keys(factions).map((race,i)=>({race,id:String(i),ready:true,color:colors[i]}));
const room={seed:7,players};start(room);
const home=players[0].home;
const units=[],heroes=[],posts=[];
for(const [seat,p] of players.entries()){
  const angle=2*Math.PI*seat/players.length;
  const pos=norm([home[0],.45*Math.sin(angle),.45*Math.cos(angle)]);
  const node={id:'siege-source'+seat,type:'fountain',kind:'Mana fountain',pos,owner:null,hp:1,maxHp:1};
  const post={id:'siege-post'+seat,type:'conduit',kind:'Conduit',owner:p.id,pos,hp:80,maxHp:100,builtAt:-80};
  node.claimed=post.id;posts.push(post);room.entities.push(node,post);
  const hero=room.entities.find(e=>e.type==='champion'&&e.owner===p.id);
  hero.pos=norm([home[0],.22*Math.sin(angle),.22*Math.cos(angle)]);heroes.push(hero);
  for(let i=0;i<12;i++){
    const a=2*Math.PI*(i/12+seat/60);
    const unit={id:p.id+'u'+i,type:'unit',kind:factions[p.race][1+i%3],owner:p.id,
      pos:norm([home[0],.32*Math.sin(a),.32*Math.cos(a)]),hp:50,maxHp:80,beam:home,fired:1,mode:i<4?'guard':'follow'};
    if(i<4){unit.guardPost=post.id;unit.onPost=true;unit.pos=norm([1,pos[1]+.065*Math.cos(a),pos[2]+.065*Math.sin(a)]);}
    units.push(unit);room.entities.push(unit);
  }
}
const navigation=getTerrain(room.seed,players.length);
const followers=units.filter(e=>e.mode==='follow').map((entity,i)=>({
  entity,start:[...entity.pos],waypoints:[],goal:null,index:i
}));
const dryFaces=navigation.faces.filter(face=>face.land);
function navigateFollowers(seconds,elapsed){
 for(const follower of followers){
  if(!follower.waypoints.length){
   const target=elapsed<4?heroes[follower.index%heroes.length].pos:
     dryFaces[(follower.index*31+Math.floor(elapsed)*13)%dryFaces.length].p;
   if(follower.goal===target)continue;
   follower.goal=target;follower.waypoints=navigation.route(follower.entity.pos,target);
  }
  const dest=follower.waypoints[0];if(!dest)continue;
  const speed=.10*seconds;
  follower.entity.pos=step(follower.entity.pos,dest,speed);
  if(dist(follower.entity.pos,dest)<.001)follower.waypoints.shift();
 }
}
const canvas=document.querySelector('canvas'),planet=new Planet(canvas),out=document.querySelector('output');
const lines=[],audio=createSoundscape(localStorage);
let strikeID=0;
await new Promise(resolve=>document.getElementById('run').onclick=e=>{audio.unlock();e.target.hidden=true;resolve();});
async function sample(quality){
  for(const f of followers){f.entity.pos=[...f.start];f.waypoints=[];f.goal=null;}
  planet.setQuality(quality);planet.focus(home);
  let last,startAt,volley=-1;room.strikes=[];const frames=[];
  await new Promise(resolve=>{
    function frame(now){
      if(!startAt)startAt=now;
      const delta=last?Math.min(.1,(now-last)/1000):0;
      if(last&&now-startAt>1000)frames.push(now-last);
      last=now;const t=(now-startAt)/1000;room.time=t;
      for(const e of units)e.fired=t;
      navigateFollowers(delta,t);
      for(const [i,hero] of heroes.entries()){
        hero.castAt=Math.floor((t+i*.28)/2)*2-i*.28;
        if(i===0)hero.recallUntil=Math.floor(t/4)*4+2;
      }
      if(t>3&&t<6)planet.rotate(1,0);
      const pulse=Math.floor(t*2);
      if(pulse!==volley){volley=pulse;room.strikes=units.filter((u,i)=>i%3===pulse%3).map(u=>({
       id:++strikeID,time:t,kind:u.kind,type:'unit',from:[...u.pos],to:home,owner:u.owner,victim:players[0].id
      }));audio.update(room,players[0].id,planet);}
      planet.draw(room,players[0].id,[units[0].id]);
      if(t<8)requestAnimationFrame(frame);else resolve();
    }
    requestAnimationFrame(frame);
  });
  const total=frames.reduce((a,b)=>a+b,0);frames.sort((a,b)=>a-b);
  lines.push(quality+' · '+(1000*frames.length/total).toFixed(1)+' FPS · p95 '+frames[Math.floor(frames.length*.95)].toFixed(1)+' ms · worst '+frames.at(-1).toFixed(1)+' ms');
  out.textContent=lines.join('\n');
}
await sample('normal');await sample('low');
out.textContent+='\nFinished · 1280 × 720 · 60 units, 5 champions, 5 conduits · 40 wild animals · combat audio and ink effects';