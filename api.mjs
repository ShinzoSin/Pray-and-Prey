import {start,tick,order,view,factions,configureBots} from './dist/sim.mjs';
import {botPermission,botOpponent,detectContacts,recordHostility} from './bot-policy.mjs';
configureBots(botPermission,botOpponent,detectContacts,recordHostility);
const palette=['#efc576','#82d8e8','#ec839c','#9caaef','#9ccc7f'];
const json=(data,status=200)=>Response.json(data,{status,headers:{'cache-control':'no-store'}});
const fail=(msg,status=400)=>{throw Object.assign(new Error(msg),{status})};
function advance(room,now){
 if(room.phase==='playing'){
 const steps=Math.max(0,Math.min(1200,Math.floor((now-room.last)/100)));
 for(let i=0;i<steps&&room.phase==='playing';i++)tick(room,.1);
 room.last+=steps*100;
 }else room.last=now;
}
export async function api(request,store){
 try{
 const path=new URL(request.url).pathname.slice(5),method=request.method;
 if(method!==(path==='state'?'GET':'POST'))return json({error:'Method unavailable'},405);
 const body=method==='POST'?await request.json().catch(()=>null):{};
 if(!body||typeof body!=='object')fail('Invalid command.');
 const enter=path==='enter',token=request.headers.get('authorization')?.replace(/^Bearer /,'')||'';
 const now=Date.now();let code=token.split('.')[0];
 if(enter){if(!Object.hasOwn(factions,body.race)||!['join','private','public','practice'].includes(body.mode))fail('Choose a race and a valid lobby.');
 code=body.mode==='join'?String(body.code).trim().toUpperCase():null;
 }else if(!token.includes('.'))fail('Session expired.',401);
 for(let retry=0;retry<12;retry++){
 if(enter&&body.mode==='public'&&!code)code=await store.find();
 let rec=code?await store.get(code):null;
 if(!rec&&!enter)fail('Session expired.',401);
 if(enter&&body.mode==='join'&&!rec)fail('No lobby with that code.',404);
 if(!rec){code=crypto.randomUUID().slice(0,7).toUpperCase();rec={rev:-1,room:{code,phase:'lobby',public:body.mode==='public',players:[],seats:{},last:now,seed:crypto.getRandomValues(new Uint32Array(1))[0]}};}
 const r=rec.room;let result; const before=r.last;
 // Older Practice rooms predate the explicit mode flag. Human seat IDs are UUID prefixes.
 if(r.practice===undefined&&r.players.some(p=>p.bot&&p.id==='rival'))r.practice=true;
 advance(r,now);
 if(enter){
 if(r.phase!=='lobby'||r.players.length>=5){if(body.mode==='public'){code=null;continue}fail(r.phase==='lobby'?'This lobby is full.':'This match has already started.');}
 const me=crypto.randomUUID().slice(0,8),key=r.code+'.'+crypto.randomUUID();
 r.seats[key]=me;r.players.push({id:me,name:String(body.name||'Wanderer').trim().slice(0,24)||'Wanderer',race:body.race,color:palette.find(c=>!r.players.some(p=>p.color===c)),ready:false});
 if(body.mode==='practice'){r.practice=true;r.players[0].ready=true;r.players.push({id:'rival',name:'The Wanderer',race:body.race==='Dragons'?'Gnomes':'Dragons',color:palette[1],bot:true,ready:true});start(r);}
 result={me,code:r.code,token:key};
 }else{
 const me=r.seats[token],p=r.players.find(p=>p.id===me);if(!p)fail('Session expired.',401);
 switch(path){
 case 'ready':if(r.phase==='lobby'){p.ready=!p.ready;if(r.players.length>=2&&r.players.every(p=>p.ready))start(r);}break;
 case 'order':if(!order(r,me,body))fail(p.orderError||'Order unavailable.',409);break;
 case 'leave':delete r.seats[token];if(r.phase==='lobby')r.players=r.players.filter(p=>p.id!==me);else if(r.phase==='playing'&&p.alive){r.entities.find(e=>e.owner===me&&e.type==='city').hp=0;tick(r,.001)}break;
 case 'state':break;
 default:fail('Unknown request.',404);}
 result=path==='state'?{...view(r,me),revision:rec.rev}:{ok:true};
 if(path==='state'&&(r.phase==='lobby'||before===r.last))return json(result);
 }
 if(await store.save(r,rec.rev)){
  if(path==='state')result.revision=rec.rev+1;
  if(path==='order'&&body.returnState===true){
   // Commit immediately. Read the next tick from the latest room, including intervening orders.
   const wait=Math.min(100,r.last+100-Date.now());
   if(wait>0)await new Promise(resolve=>setTimeout(resolve,wait));
   return api(new Request(new URL('/api/state',request.url),{headers:request.headers}),store);
  }
  return json(result);
 }
 if(enter&&rec.rev===-1)code=null;
 }
 return json({error:'World is busy. Try again.'},503);
 }catch(err){return json({error:err.status?err.message:'Unable to process request.'},err.status||500);}
}
export function memoryStore(){const rooms=new Map();return {
 async find(){return [...rooms.values()].find(s=>s.room.public&&s.room.phase==='lobby'&&s.room.players.length&&s.room.players.length<5)?.room.code},
 async get(code){return structuredClone(rooms.get(code))},
 async save(room,rev){if(rev===-1&&room.public&&[...rooms.values()].some(s=>s.room.public&&s.room.phase==='lobby'&&s.room.players.length>0&&s.room.players.length<5))return false;if((rooms.get(room.code)?.rev??-1)!==rev)return false;rooms.set(room.code,{room,rev:rev+1});for(const [key,item] of rooms)if(item.room.last<Date.now()-86400000)rooms.delete(key);return true;}
};}
