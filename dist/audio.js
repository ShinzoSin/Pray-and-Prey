import {cueNames,cueSlotSeconds} from './sound-index.js';

export function createSoundscape(storage){
 const read=(key,initial)=>{const value=storage.getItem('pray-'+key);return value==null?initial:Math.max(0,Math.min(1,Number(value)||0));};
 const settings={music:read('music',.58),effects:read('effects',.76),musicMuted:storage.getItem('pray-musicMuted')==='true',muted:storage.getItem('pray-muted')==='true'};
 const tracks=new Map(),buffers=new Map();
 let ctx,music,effects,active=null,mood='tavern',workUntil=0,dangerUntil=0,lastStrike=0,voices=0;
 function gain(node,value,seconds=.04){if(node)node.gain.setTargetAtTime(value,ctx.currentTime,seconds);}
 function levels(){gain(music,settings.muted||settings.musicMuted?0:settings.music*.72);gain(effects,settings.muted?0:settings.effects);}
 function set(key,value){settings[key]=value;storage.setItem('pray-'+key,String(value));levels();}
 function load(name){
  if(!buffers.has(name))buffers.set(name,fetch('./'+name+'.wav').then(res=>{
   if(!res.ok)throw Error(name);return res.arrayBuffer();
  }).then(bytes=>ctx.decodeAudioData(bytes)).catch(err=>{buffers.delete(name);throw err;}));
  return buffers.get(name);
 }
 function track(name){
  if(!ctx)return;
  let entry=tracks.get(name);
  if(!entry){
   const player=new Audio('./music-'+name+'.mp3');
   player.loop=true;
   const level=ctx.createGain();
   level.gain.value=0;
   ctx.createMediaElementSource(player).connect(level);
   level.connect(music);
   entry={player,level,starting:false,timer:null};
   tracks.set(name,entry);
  }
  clearTimeout(entry.timer);
  function crossfade(){
   if(name!==mood){entry.player.pause();return;}
   active=entry;
   const fade=name==='danger'?.18:.58;
   for(const [cue,other] of tracks){
    clearTimeout(other.timer);
    gain(other.level,cue===name?1:0,fade);
    if(cue!==name)other.timer=setTimeout(()=>{if(mood!==cue)other.player.pause();},fade*5000);
   }
  }
  if(entry.starting)return;
  if(!entry.player.paused){if(active!==entry)crossfade();return;}
  entry.starting=true;
  entry.player.play().then(()=>{entry.starting=false;crossfade();}).catch(()=>{entry.starting=false;});
 }
 function unlock(){
  try{
   if(!ctx){ctx=new AudioContext();music=ctx.createGain();effects=ctx.createGain();
    music.connect(ctx.destination);effects.connect(ctx.destination);levels();}
   if(ctx.state==='suspended')ctx.resume().catch(()=>{});
   if(!settings.muted){track(mood);load('creature-bank').catch(()=>{});}
  }catch{/* Browsers without audio can still play the game. */}
 }
 function transition(next){
  if(next===mood)return;
  mood=next;if(!ctx)return;
  if(!settings.muted)track(next);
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
