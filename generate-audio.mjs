// Offline render of the indexed bank of creature sounds.
import {writeFileSync} from 'node:fs';
const rate=22050,tau=2*Math.PI;
let seed=381;
function random(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296;}
function wav(name,samples){
 const data=Buffer.alloc(44+samples.length*2);
 data.write('RIFF');data.writeUInt32LE(data.length-8,4);data.write('WAVEfmt ',8);data.writeUInt32LE(16,16);
 data.writeUInt16LE(1,20);data.writeUInt16LE(1,22);data.writeUInt32LE(rate,24);data.writeUInt32LE(rate*2,28);
 data.writeUInt16LE(2,32);data.writeUInt16LE(16,34);data.write('data',36);data.writeUInt32LE(data.length-44,40);
 for(let i=0;i<samples.length;i++)data.writeInt16LE(Math.round(30000*Math.tanh(samples[i]*1.35)),44+i*2);
 writeFileSync(new URL('./dist/'+name,import.meta.url),data);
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
