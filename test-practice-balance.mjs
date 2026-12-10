import assert from 'node:assert/strict';
import {start, tick, configureBots} from './dist/sim.mjs';
import {botPermission, botOpponent, detectContacts, recordHostility} from './dist/bot-policy.mjs';

configureBots(botPermission, botOpponent, detectContacts, recordHostility);

for (const [seed, race] of [[41, 'Dragons'], [72, 'Gnomes']]) {
  const bot = {id: 'rival', race, bot: true};
  const room = {seed, practice: true, players: [{id: 'commander', race: 'Humans'}, bot]};
  start(room);
  let previousSpent = 0;
  let lastRecruit = null;
  for (let step = 0; step < 900; step++) {
    tick(room, 0.1);
    if (bot.spent === previousSpent) continue;
    assert.ok(room.time >= 10, 'Practice should give players time to open');
    if (lastRecruit !== null) assert.ok(room.time - lastRecruit >= 16 - 1e-8);
    if (room.time < 90) assert.ok(bot.queue.every(entry => entry.slot !== 2));
    lastRecruit = room.time;
    previousSpent = bot.spent;
  }
  assert.ok(previousSpent >= 3, 'Practice bot should still build a field army');
  console.log(`PASS ${race} Practice recruitment and siege timing`);
}
