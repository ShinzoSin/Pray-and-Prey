import {Planet} from './planet.js';
import {start,factions,norm} from './sim.mjs';
const players=Object.keys(factions).map((race,i)=>({race,id:String(i),ready:true,color:['#ec6','#acf','#e8c','#abe','#ac9'][i]}));
const room={seed:7,players};start(room);
const home=players[0].home;
for(const p of players)for(let i=0;i<12;i++){
 const a=2*Math.PI*(i/12+Number(p.id)/60),pos=norm([home[0],.32*Math.sin(a),.32*Math.cos(a)]);
 room.entities.push({id:p.id+'u'+i,type:'unit',kind:factions[p.race][1],owner:p.id,pos,hp:50,maxHp:80,beam:home,fired:1});}
const canvas=document.querySelector('canvas'),planet=new Planet(canvas),out=document.querySelector('output');
const lines=[];
async function sample(quality){
 planet.setQuality(quality);planet.focus(home);
 let last,startAt,frames=[];await new Promise(resolve=>{
 function frame(now){if(!startAt)startAt=now;if(last&&now-startAt>1000)frames.push(now-last);last=now;
 const t=(now-startAt)/1000;room.time=t;for(const e of room.entities)if(e.type==='unit')e.fired=t;
 if(t>3&&t<6)planet.rotate(1,0);planet.draw(room,players[0].id,[]);
 if(t<8)requestAnimationFrame(frame);else resolve();}
 requestAnimationFrame(frame);});
 const total=frames.reduce((a,b)=>a+b,0);frames.sort((a,b)=>a-b);
 lines.push(quality+' · '+(1000*frames.length/total).toFixed(1)+' FPS · p95 '+frames[Math.floor(frames.length*.95)].toFixed(1)+' ms · worst '+frames.at(-1).toFixed(1)+' ms');out.textContent=lines.join('\n');}
await sample('normal');await sample('low');out.textContent+='\nFinished · 1280 × 720 · 60 visible units · camera orbit and attack traces';

