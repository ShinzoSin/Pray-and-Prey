// Private match policy. Defensive responses expire when the local skirmish ends.
export function botPermission(room, bot, defender, target, distance) {
  if (!bot?.bot || target.owner == null || room.time >= 300) return true;
  const rival = room.players.find(p => p.id === target.owner);
  if (rival?.bot) return true;
  return room.entities.some(asset => asset.owner === bot.id && asset.lastAttacker === target.id
    && asset.hit >= room.time - 6 && asset.hitPosition
    && distance(target.pos, asset.hitPosition) < .42 && distance(defender.pos, asset.hitPosition) < .45);
}
export function botOpponent(room, bot, rival) {
  return rival.alive && rival.id !== bot.id && (rival.bot || room.time >= 300);
}
