import {cueNames,cueSlotSeconds} from './sound-index.js';

export function createSoundscape(storage){
 const read=(key,initial)=>{const value=storage.getItem('pray-'+key);return value==null?initial:Math.max(0,Math.min(1,Number(value)||0));};
 const settings={music:read('music',.58),effects:read('effects',.76),muted:storage.getItem('pray-muted')==='true'};
 const tracks=new Map(),buffers=new Map();
 let ctx,music,effects,epoch=0,mood='tavern',workUntil=0,dangerUntil=0,lastStrike=0,voices=0;
 function gain(node,value,seconds=.04){if(node)node.gain.setTargetAtTime(value,ctx.currentTime,seconds);}
 function levels(){gain(music,settings.muted?0:settings.music*.72);gain(effects,settings.muted?0:settings.effects);}
 function set(key,value){settings[key]=value;storage.setItem('pray-'+key,String(value));levels();}
 function load(name){
  if(!buffers.has(name))buffers.set(name,fetch('/'+name+'.wav').then(res=>{
   if(!res.ok)throw Error(name);return res.arrayBuffer();
  }).then(bytes=>ctx.decodeAudioData(bytes)).catch(err=>{buffers.delete(name);throw err;}));
  return buffers.get(name);
 }
 async function track(name){
  if(!ctx||tracks.has(name))return;
  tracks.set(name,null);
  try{
   const buffer=await load('music-'+name),source=ctx.createBufferSource(),level=ctx.createGain();
   level.gain.value=0;level.connect(music);source.buffer=buffer;source.loop=true;source.connect(level);
   source.start(0,(ctx.currentTime-epoch)%buffer.duration);tracks.set(name,level);
   gain(level,name===mood?1:0,.45);
   if(tracks.size===1)for(const cue of ['frontier','tavern','danger'])if(cue!==name)track(cue);
  }catch{tracks.delete(name);}
 }
 function unlock(){
  try{
   if(!ctx){ctx=new AudioContext();music=ctx.createGain();effects=ctx.createGain();
    music.connect(ctx.destination);effects.connect(ctx.destination);epoch=ctx.currentTime;levels();}
   if(ctx.state==='suspended')ctx.resume().catch(()=>{});
   if(!settings.muted){track(mood);load('creature-bank').catch(()=>{});}
  }catch{/* Browsers without audio can still play the game. */}
 }
 function transition(next){
  if(next===mood)return;
  mood=next;if(!ctx)return;
  if(!settings.muted)track(next);
  for(const [name,node] of tracks)gain(node,name===next?1:0,next==='danger'?.18:.58);
 }
 async function cue(kind,attack=false,volume=1){
  if(!ctx||ctx.state!=='running'||settings.muted||settings.effects<=0||voices>=12)return;
  const index=cueNames.indexOf(kind);if(index<0)return;
  const at=ctx.currentTime;voices++;
  try{
   const bank=await load('creature-bank');
   if(ctx.currentTime-at>.25||settings.muted){voices--;return;}
   const s=ctx.createBufferSource(),level=ctx.createGain();s.buffer=bank;
   s.playbackRate.value=.97+Math.random()*.06;level.gain.value=volume;
   s.connect(level);level.connect(effects);s.onended=()=>{voices--;level.disconnect();s.disconnect();};
   s.start(0,(index*2+Number(attack))*cueSlotSeconds,.57);
  }catch{voices--;}
 }
 function selection(e){if(e)cue(e.kind==='Shapeshifters'&&e.guard?'Werewolf':e.kind,false,.55);}
 function work(time){workUntil=Math.max(workUntil,time+5);}
 function update(state,me,planet){
  const t=state.time,player=state.players.find(p=>p.id===me);
  for(const hit of state.strikes||[]){
   if(hit.id<=lastStrike)continue;
   lastStrike=hit.id;
   if(t-hit.time>.72)continue;
   if(hit.owner===me||hit.victim===me)dangerUntil=t+5;
   const a=planet.screen(hit.from),b=planet.screen(hit.to);
   if(a.visible&&b.visible&&b.x>=0&&b.y>=0&&b.x<=planet.w&&b.y<=planet.h)
    cue(hit.type==='city'?'City':hit.form&&hit.kind==='Shapeshifters'?'Werewolf':hit.kind,true,.25+.35*Math.max(0,b.z));
  }
  if(player?.alert&&t-player.alert.time<1)dangerUntil=t+5;
  if(player?.queue?.length||state.entities.some(e=>e.owner===me&&e.building))work(t);
  transition(state.phase==='finished'?'frontier':t<dangerUntil?'danger':t<workUntil?'tavern':'frontier');
 }
 function reset(){lastStrike=0;workUntil=dangerUntil=0;transition('tavern');}
 return {settings,set,unlock,selection,work,update,reset,cue,get mood(){return mood;}};
}
