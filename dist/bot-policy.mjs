// Encounter history belongs to the authoritative room, independent of each player's camera.
export function recordHostility(room,first,second){
 if(!first||!second||first===second||room.time>=300)return;
 const a=room.players.find(p=>p.id===first),b=room.players.find(p=>p.id===second);
 if(!a||!b||Boolean(a.bot)===Boolean(b.bot))return;
 const bot=a.bot?a:b,human=a.bot?b:a;
 const met=(room.encounters??={})[bot.id]??=[];
 if(!met.includes(human.id))met.push(human.id);
}

export function detectContacts(room,visible){
 if(room.time>=300)return;
 const bots=room.players.filter(p=>p.bot&&p.alive);
 for(const human of room.players){
  if(human.bot||!human.alive)continue;
  const eyes=room.entities.filter(e=>e.hp>0&&e.owner===human.id);
  for(const bot of bots){
   if(room.encounters?.[bot.id]?.includes(human.id))continue;
   if(room.entities.some(e=>e.owner===bot.id&&e.hp>0&&visible(room,human,e,eyes)))
    recordHostility(room,human.id,bot.id);
  }
 }
}
export function botOpponent(room,bot,rival){
 return rival.alive&&rival.id!==bot.id&&Boolean(rival.bot||room.time>=300||room.encounters?.[bot.id]?.includes(rival.id));
}
export function botPermission(room,bot,defender,target){
 if(!bot?.bot||target.owner==null)return true;
 const rival=room.players.find(p=>p.id===target.owner);
 return !!rival&&botOpponent(room,bot,rival);
}
