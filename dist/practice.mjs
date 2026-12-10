import {start,tick,order,view,configureBots} from './sim.mjs';
import {botPermission,botOpponent,detectContacts,recordHostility} from './bot-policy.mjs';

configureBots(botPermission,botOpponent,detectContacts,recordHostility);
let room, lastTick, lastSave;
const me='commander';
function advance(){
  const now=performance.now();
  // Pause while the tab is suspended instead of simulating minutes at once on resume.
  if(now-lastTick>1000)lastTick=now-100;
  while(room?.phase==='playing' && now-lastTick>=100){
    tick(room,.1);
    lastTick+=100;
  }
}
setInterval(advance,50);
self.onmessage=({data:{id,path,body,restore}})=>{
  try{
    if(!room && restore){room=restore;room.practice=true;lastSave=lastTick=performance.now();}
    let result, save=false;
    if(path==='enter'){
      const code=crypto.randomUUID();
      room={code,practice:true,seed:crypto.getRandomValues(new Uint32Array(1))[0],players:[
        {id:me,name:body.name||'Wanderer',race:body.race,color:'#efc576',ready:true},
        {id:'rival',name:'The Wanderer',race:body.race==='Dragons'?'Gnomes':'Dragons',color:'#82d8e8',bot:true,ready:true}
      ]};
      start(room);lastTick=performance.now();
      result={me,code,token:'practice:'+code};save=true;
    }else{
      if(!room)throw Object.assign(Error('Practice session has ended.'),{status:401});
      advance();
      if(path==='state'){result=view(room,me);save=performance.now()-lastSave>=2000;}
      else if(path==='order'){
        if(!order(room,me,body))throw Error(room.players[0].orderError||'Order unavailable.');
        result={ok:true};save=true;
      }else if(path==='leave'){room=null;result={ok:true};}
      else throw Error('Unknown practice request.');
    }
    if(save)lastSave=performance.now();
    self.postMessage({id,result,...(save&&{checkpoint:room})});
  }catch(e){self.postMessage({id,error:e.message,status:e.status||409});}
};
