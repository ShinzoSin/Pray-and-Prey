// Offline render of the original score and one indexed bank of creature sounds.
import {writeFileSync} from 'node:fs';
const rate=22050,beat=.625,bar=4*beat,tau=2*Math.PI;
let seed=381;
function random(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;}
const hz=m=>440*2**((m-69)/12);
function wav(name,samples){
 const data=Buffer.alloc(44+samples.length*2);
 data.write('RIFF');data.writeUInt32LE(data.length-8,4);data.write('WAVEfmt ',8);data.writeUInt32LE(16,16);
 data.writeUInt16LE(1,20);data.writeUInt16LE(1,22);data.writeUInt32LE(rate,24);data.writeUInt32LE(rate*2,28);
 data.writeUInt16LE(2,32);data.writeUInt16LE(16,34);data.write('data',36);data.writeUInt32LE(data.length-44,40);
 for(let i=0;i<samples.length;i++)data.writeInt16LE(Math.round(30000*Math.tanh(samples[i]*1.35)),44+i*2);
 writeFileSync(new URL('./dist/'+name,import.meta.url),data);
}
function instrument(track,onset,duration,midi,gain,voice){
 const length=Math.floor(duration*rate),start=Math.round(onset*rate),frequency=hz(midi);
 let phase=0,breath=0;
 for(let i=0;i<length;i++){
  const t=i/rate,life=t/duration;
  breath=.80*breath+.20*(random()*2-1);
  const pitch=voice==='drum'?1+1.8*Math.exp(-t*32):1+(voice==='fiddle'||voice==='flute'?.004*Math.sin(31*t):0);
  phase+=tau*frequency*pitch/rate;
  const attack=voice==='strings'?.24:voice==='flute'?.095:voice==='fiddle'?.055:.006;
  let env=Math.min(1,t/attack)*Math.min(1,(duration-t)/(voice==='strings'?.28:.065));
  let wave=Math.sin(phase);
  if(voice==='lute'||voice==='bass'){env*=Math.exp(-t*(voice==='lute'?3.4:2.2));wave+=.46*Math.sin(2*phase)*Math.exp(-t*5)+.28*Math.sin(3*phase)*Math.exp(-t*7)+.13*breath*Math.exp(-t*90);}
  if(voice==='strings'||voice==='fiddle')wave=.63*wave+.25*Math.sin(2*phase)+.14*Math.sin(3*phase)+.11*Math.sin(phase*1.003)+.04*breath;
  if(voice==='flute')wave=.85*wave+.16*Math.sin(phase*2)+.08*breath;
  if(voice==='drum'){env*=Math.exp(-life*6);wave=.72*wave+breath*Math.exp(-t*24);}
  if(voice==='shaker'){env*=Math.exp(-life*5);wave=breath*2;}
  track[(start+i)%track.length]+=gain*wave*env;
 }
}
// D Dorian: the shared four-note call is answered differently in each arrangement.
const chords=[[50,57,62,65],[48,55,60,64],[43,50,59,62],[50,57,62,65],[53,60,65,69],[48,55,64,67],[43,55,59,62],[50,57,62,65]];
const melody=[69,72,74,76,74,72,67,69];
for(const mood of ['frontier','tavern','danger']){
 const track=new Float32Array(Math.round(8*bar*rate));
 for(const [i,ch] of chords.entries()){
  const note=(b,d,m,g,v)=>instrument(track,(i*4+b)*beat,d*beat,m,g,v);
  if(mood==='frontier'){
   note(0,4.3,ch[0]-.0,.115,'strings');note(.18,3.95,ch[2],.063,'strings');
   [0,1.55,2.75].forEach((b,k)=>note(b,1.35,ch[k+1],.13-.025*k,'lute'));
   if(i%2===0){note(.5,1.55,melody[i],.14,'flute');note(2.6,1.8,melody[i+1],.12,'flute');}
  }else if(mood==='tavern'){
   [0,2].forEach(b=>note(b,.87,ch[b===0?0:1]-12,.24,'bass'));
   for(const b of [.66,1.5,2.66,3.5])for(const [j,m] of ch.slice(1).entries())note(b+.017*j,.64,m,.084,'lute');
   [0,.67,1.5,2,3.32].forEach((b,k)=>note(b,k===3?1.15:.54,[melody[i],ch[3]+7,ch[2]+7,melody[(i+1)%8],ch[3]][k],.13,'fiddle'));
   note(0,.62,38,.22,'drum');note(2,.55,43,.19,'drum');note(1,.23,65,.13,'shaker');note(3,.24,65,.14,'shaker');
  }else{
   for(const b of [0,.5,1.5,2,2.5,3.5])note(b,.45,ch[0]-12,.24,'fiddle');
   note(0,2.8,ch[2],.14,'strings');note(2.75,1.35,melody[i]-12,.19,'fiddle');
   for(const b of [0,1.5,2,3.25])note(b,.75,b===0?33:39,.27,'drum');
  }
 }
 // Circular mix preserves reverb tails and instrumental pickups across the loop seam.
 const dry=track.slice(),delay=Math.round(.143*rate);
 for(let i=0;i<track.length;i++)track[i]+=.13*dry[(i-delay+track.length)%track.length]+.055*dry[(i-2*delay+track.length)%track.length];
 wav('music-'+mood+'.wav',track);
}
// [name, primary frequency, sound family for acknowledgement and attack, rhythmic signature]
const profiles=[
 ['Warden',310,'metal','clash',2],['Longbow',560,'wood','string',2],['Ram',112,'wood','crush',3],
 ['Drakeguard',99,'growl','clash',2],['Emberwing',720,'chirp','flame',3],['Cinder Drake',71,'growl','flame',1],
 ['Imp',510,'chirp','slash',4],['Chain Fiend',375,'chain','chain',3],['Siegeborn',63,'stone','crush',2],
 ['Rivet Scout',830,'gear','dart',3],['Bolt Walker',235,'gear','bolt',2],['Mortar Cart',140,'gear','boom',3],
 ['Prowler',193,'growl','slash',2],['Barkhide',125,'wood','stone',2],['Mimic',440,'crystal','crystal',3],
 ['Humans',410,'metal','clash',3],['Dragons',82,'growl','flame',3],['Demons',164,'chain','crush',4],
 ['Gnomes',645,'gear','bolt',4],['Shapeshifters',270,'howl','slash',2],['Werewolf',92,'howl','growl',3],
 ['Grazer',590,'chirp','wood',2],['Ancient',78,'stone','crush',3],['City',405,'metal','bolt',1]
];
const names=[],slot=.8,bank=new Float32Array(profiles.length*2*rate*slot);
for(const [name,f,select,attack,n] of profiles){
 names.push(name);
 for(const [index,voice] of [select,attack].entries()){
  const start=Math.round(((names.length-1)*2+index)*slot*rate);
  let phase=0,noise=0;
  const count=index?voice==='chain'?3:1:n,duration=index?.51:.35;
  for(let i=0;i<duration*rate;i++){
   const t=i/rate,u=t/duration,beatPhase=(u*count)%1;
   const freq=f*(index?.84:1)*(1+.06*Math.sin(t*36));
   const rough=['growl','howl','flame','crush','boom','slash','stone'].includes(voice);
   phase+=tau*freq*(rough?1.55-u:voice==='chirp'?1+.65*Math.sin(u*4):1-.21*u)/rate;
   noise=noise*.76+.24*(random()*2-1);
   const env=Math.min(1,t*160)*Math.min(1,(duration-t)*65)*Math.exp(-beatPhase*(voice==='howl'?1.4:3.4));
   let wave=Math.sin(phase);
   if(['metal','clash','chain','crystal','gear'].includes(voice))wave=.4*wave+.3*Math.sin(phase*2.72)+.18*Math.sin(phase*4.19)+noise*(voice==='crystal'?.1:.65);
   else if(voice==='growl'||voice==='howl')wave=(.58*wave+.27*Math.sin(2*phase)+.2*noise)*(.68+.32*Math.sin(t*(voice==='howl'?16:85)));
   else if(voice==='flame'||voice==='slash')wave=noise*2.15+.18*wave;
   else if(['boom','crush','stone'].includes(voice))wave=.75*wave+.7*noise+.24*Math.sin(.53*phase);
   else if(voice==='wood')wave=.6*wave+.4*Math.sin(phase*1.59)+noise*.30;
   else wave=.62*wave+.29*Math.sin(phase*3)*Math.exp(-u*5)+noise*(index?.8:.12);
   bank[start+i]=wave*env*.64;
  }
 }
}
wav('creature-bank.wav',bank);writeFileSync(new URL('./dist/sound-index.js',import.meta.url),'export const cueNames='+JSON.stringify(names)+';\nexport const cueSlotSeconds='+slot+';\n');
