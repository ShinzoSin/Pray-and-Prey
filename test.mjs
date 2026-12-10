import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { start, order, tick, view, dist, balance } from './dist/sim.mjs';
import {getTerrain} from './dist/terrain.mjs';
import { api as dispatch, memoryStore } from './api.mjs';

const races = ['Humans', 'Dragons', 'Demons', 'Gnomes', 'Shapeshifters'];
const colors = ['#fd6', '#d94', '#c46', '#8ab', '#8c7'];
const dt = 0.1;

function makeMatch(roster = races) {
  const room = {
    code: 'PROBE',
    seed: 123123,
    phase: 'lobby',
    players: roster.map((race, n) => ({
      id: 'p' + n, name: 'Tester ' + n, race, color: colors[n], ready: true,
    })),
  };
  start(room);
  return room;
}

function advance(room, seconds) {
  for (let i = 0; i < Math.ceil(seconds / dt); i++) tick(room, dt);
}

// Seed already-established territory for the full-roster and resource-limited stress fixtures.
function ownedSites(room,p,count){
 for(let i=0;i<count;i++){
  const site={id:'fixture-'+p.id+'-'+i,type:'conduit',kind:'Mana conduit',owner:p.id,
   pos:[...p.home],hp:180,maxHp:180,builtAt:0};
  room.entities.push(site);
 }
}
function simulationChecks() {
  for (let size = 2; size <= 5; size++) {
    const room = makeMatch(races.slice(0, size));
    assert.equal(room.phase, 'playing');
    const cities = room.entities.filter(e => e.type === 'city');
    assert.equal(cities.length, size);
    for (const player of room.players) {
      const state = view(room, player.id);
      assert.equal(state.phase, 'playing');
      const city = cities.find(e => e.owner === player.id);
      assert.ok(city && state.entities.some(e => e.id === city.id));
      assert.ok(!state.entities.some(e => e.type === 'city' && e.owner !== player.id), 'faraway rivals are hidden');
      assert.ok(state.entities.some(e => e.type === 'champion' && e.owner === player.id));
      assert.ok(Math.abs(Math.hypot(...city.pos) - 1) < 0.002, 'city lies on sphere');
    }
    for (const city of cities.slice(1)) {
      city.hp = 0;
      tick(room, dt);
    }
    assert.equal(room.phase, 'finished');
    assert.equal(room.winner, cities[0].owner);
    console.log('PASS ' + size + '-player spawn, private views, elimination and winner');
  }

  const room = makeMatch();
  for (const player of room.players) {
    player.souls = 100;
    ownedSites(room,player,1);
    for (let slot = 0; slot < 3; slot++) order(room, player.id, { action: 'summon', slot });
  }
  advance(room, 45);
  for (const player of room.players) {
    const kinds = room.entities.filter(e => e.type === 'unit' && e.owner === player.id).map(e => e.kind);
    assert.ok(new Set(kinds).size >= 3, 'all three ' + player.race + ' units spawn');
  }
  console.log('PASS all 15 faction units summon');

  for (const player of room.players) {
    const hero = room.entities.find(e => e.owner === player.id && e.type === 'champion');
    assert.ok(order(room, player.id, { action: 'ability', point: hero.pos }));
    assert.ok(!order(room, player.id, { action: 'ability', point: hero.pos }), 'cooldown enforced');
  }
  console.log('PASS five faction abilities and cooldowns');

  for (const race of races) {
    const arena = makeMatch([race, 'Humans']);
    const p = arena.players[0];
    const h = arena.entities.find(e => e.type === 'champion' && e.owner === p.id);
    const prey = arena.entities.find(e => e.type === 'mob');
    assert.ok(order(arena, p.id, { action: 'attack', target: prey.id, ids: [h.id] }));
    for (let i = 0; arena.entities.includes(prey) && i < 200; i++) tick(arena, dt);
    assert.ok(arena.entities.some(e => e.type === 'soul'));
  }
  console.log('PASS all five champions can complete an opening hunt from spawn');

  const hunt = makeMatch(['Humans', 'Humans']);
  const [hunter, rival] = hunt.players;
  const hunterHero = hunt.entities.find(e => e.owner === hunter.id && e.type === 'champion');
  const rivalHero = hunt.entities.find(e => e.owner === rival.id && e.type === 'champion');
  const mob = hunt.entities.find(e => e.type === 'mob');
  hunterHero.pos = [...mob.pos];
  assert.ok(order(hunt, hunter.id, { action: 'attack', target: mob.id, ids: [hunterHero.id] }));
  for (let i = 0; i < 100 && hunt.entities.includes(mob); i++) tick(hunt, dt);
  const souls = hunt.entities.filter(e => e.type === 'soul');
  assert.equal(souls.length, 1, 'one soul per mob');
  const totalBefore = hunter.souls + rival.souls;
  for (const [p, h] of [[hunter, hunterHero], [rival, rivalHero]]) {
    h.pos = [...souls[0].pos];
    assert.ok(order(hunt, p.id, { action: 'harvest', target: souls[0].id }));
  }
  advance(hunt, 4);
  assert.equal(hunter.souls + rival.souls, totalBefore + 1);
  assert.ok(!hunt.entities.some(e => e.id === souls[0].id));
  assert.ok([hunter.souls, rival.souls].includes(3), 'one player claims the contested soul');
  rivalHero.hp = 0;
  tick(hunt, dt);
  assert.equal(hunt.phase, 'playing');
  advance(hunt, 13);
  assert.ok(hunt.entities.some(e => e.type === 'champion' && e.owner === rival.id && e.id !== rivalHero.id));
  assert.ok(!order(hunt, hunter.id, { action: 'move', ids: [rivalHero.id], point: hunter.home }));
  console.log('PASS neutral hunt, contested soul, champion respawn, foreign order rejection');

  const siege = makeMatch();
  for (const p of siege.players) {
    p.souls = 100;
    ownedSites(siege,p,5);
    const slot = p === siege.players[0] ? 2 : 0;
    while (order(siege, p.id, { action: 'summon', slot })) {}
    assert.equal(p.pop, Math.floor(p.mana.income / (slot + 1)) * (slot === 2 ? 2 : 1));
  }
  advance(siege, 50);
  const attacker = siege.players[0], defender = siege.players[1];
  const city = siege.entities.find(e => e.type === 'city' && e.owner === defender.id);
  const rams = siege.entities.filter(e => e.owner === attacker.id && e.kind === 'Ram');
  assert.equal(rams.length, 6);
  const defendingArmy = siege.entities.filter(e => e.owner === defender.id && ['champion','unit'].includes(e.type));
  assert.ok(order(siege, defender.id, { action: 'move', ids: defendingArmy.map(e => e.id), point: siege.players[3].home }));
  const benchmarkStart = performance.now();
  advance(siege, 10);
  const wall = performance.now() - benchmarkStart;
  for (const ram of rams) ram.pos = [...city.pos];
  assert.ok(order(siege, attacker.id, { action: 'attack', ids: rams.map(e => e.id), target: city.id }));
  for (let i = 0; defender.alive && i < 200; i++) tick(siege, dt);
  assert.ok(defender.alert && !defender.alive, 'five-player city attack alert and elimination');
  console.log('PASS five-player resource-limited battle setup and siege; 100 authoritative ticks took ' + wall.toFixed(1) + ' ms');
}

async function reconnectDuringSiege() {
  const room = makeMatch(['Humans', 'Dragons']);
  const [defender, attacker] = room.players;
  const token = room.code + '.sample-session';
  room.seats = { [token]: defender.id };
  const hero = room.entities.find(e => e.owner === attacker.id && e.type === 'champion');
  const city = room.entities.find(e => e.type === 'city' && e.owner === defender.id);
  hero.pos = [...city.pos];
  assert.ok(order(room, attacker.id, { action: 'attack', ids: [hero.id], target: city.id }));
  // A returning tab makes the same authenticated request after a four-second polling gap.
  room.last = Date.now() - 4000;
  const store = memoryStore();
  await store.save(room, -1);
  const res = await dispatch(new Request('http://test/api/state', { headers: { Authorization: 'Bearer ' + token } }), store);
  assert.equal(res.status, 200);
  const state = await res.json();
  const returnedCity = state.entities.find(e => e.id === city.id);
  assert.ok(returnedCity.hp < city.hp && returnedCity.hp > 0);
  assert.ok(state.players.find(p => p.id === defender.id).alert);
  assert.equal(state.players.length, 2);
  console.log('PASS authenticated reconnect during active city combat after a four-second polling gap');
}

async function choosePort() {
  const socket = createServer();
  socket.listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const port = socket.address().port;
  await new Promise(resolve => socket.close(resolve));
  return port;
}

async function httpChecks() {
  const port = await choosePort();
  const base = 'http://127.0.0.1:' + port;
  const child = spawn(process.execPath, ['server.mjs'], {
    cwd: fileURLToPath(new URL('./', import.meta.url)),
    env: { ...process.env, PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  const closed = once(child, 'close');
  let logs = '';
  for (const stream of [child.stdout, child.stderr]) stream.on('data', b => { logs += b; });
  async function api(path, token, body) {
    const res = await fetch(base + '/api/' + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: 'Bearer ' + token }) },
      body: JSON.stringify(body),
    });
    const data = await res.json();
    assert.ok(res.ok, path + ' returned ' + res.status + ' ' + JSON.stringify(data));
    return data;
  }
  try {
    let initial;
    for (let i = 0; i < 100; i++) {
      if (child.exitCode !== null) throw new Error('Server exited: ' + logs);
      initial = await fetch(base).catch(() => undefined);
      if (initial) break;
      await delay(50);
    }
    assert.ok(initial?.ok, 'browser entry point served');
    const html = await initial.text();
    assert.match(html, /Pray/i);
    const assets = [...html.matchAll(/(?:src|href)=["']([^"'#]+)["']/g)]
      .map(match => new URL(match[1], base)).filter(url => url.origin === base);
    for (const asset of assets) {
      const response = await fetch(asset);
      assert.ok(response.ok, 'initial asset served: ' + asset.pathname);
      if (asset.pathname.endsWith('.js') || asset.pathname.endsWith('.mjs')) {
        assert.match(response.headers.get('content-type'), /javascript/);
      }
    }
    const unauth = await fetch(base + '/api/state');
    assert.ok([401, 403].includes(unauth.status), 'state is private to a session');
    for (let size = 2; size <= 5; size++) {
      const clients = [];
      for (let i = 0; i < size; i++) {
        const entered = await api('enter', null, {
          name: 'Client ' + i, race: i < 2 ? 'Humans' : races[i], mode: i ? 'join' : 'private',
          ...(i && { code: clients[0].code }),
        });
        assert.ok(entered.token && entered.me && entered.code);
        clients.push(entered);
      }
      assert.equal(new Set(clients.map(c => c.token)).size, size);
      for (const c of clients) await api('ready', c.token, {});
      const match = await api('state', clients[0].token);
      assert.equal(match.phase, 'playing');
      assert.equal(match.players.length, size);
      assert.equal(match.players.filter(p => p.race === 'Humans').length, 2);
      const c = clients[0];
      const leader=match.entities.find(e=>e.owner===c.me&&e.type==='champion');
      const accepted=await api('order',c.token,{action:'hold',ids:[leader.id],sequence:1,orderId:'first-hold',returnState:true});
      assert.equal(accepted.entities.find(e=>e.id===leader.id).mode,'hold');
      assert.ok(accepted.revision>match.revision);
      assert.ok(!accepted.entities.some(e=>e.type==='champion'&&e.owner!==c.me));
      assert.ok(accepted.players.filter(p=>p.id!==c.me).every(p=>p.souls===undefined));
      await Promise.all(Array.from({ length: 2 }, () => api('order', c.token, { action: 'summon', slot: 0 })));
      const fresh = await api('state', c.token);
      assert.equal(fresh.code, match.code);
      assert.ok(fresh.entities.some(e => e.owner === c.me && e.type === 'city'));
      assert.equal(fresh.players.find(p => p.id === c.me).souls, 0, 'both concurrent purchases commit exactly once');
      for (const eliminated of clients.slice(1)) await api('leave', eliminated.token, {});
      const final = await api('state', c.token);
      assert.equal(final.phase, 'finished');
      assert.equal(final.winner, c.me);
      console.log('PASS ' + size + ' HTTP sessions, duplicate race, ready, concurrent purchases, session reuse and victory');
    }
    const publicClients = [];
    for (const race of ['Demons', 'Shapeshifters']) publicClients.push(await api('enter', null, { race, mode: 'public' }));
    assert.equal(publicClients[0].code, publicClients[1].code);
    for (const c of publicClients) await api('leave', c.token, {});
    const practice = await api('enter', null, { race: 'Gnomes', mode: 'practice' });
    const training = await api('state', practice.token);
    assert.equal(training.phase, 'playing');
    assert.equal(training.players.length, 2);
    console.log('PASS public matchmaking and practice launch');
  } finally {
    if (child.exitCode === null) child.kill();
    await closed;
  }
}

function strategicChecks(){
 const arena=()=>{const r=makeMatch(['Humans','Dragons']);r.entities=r.entities.filter(e=>e.type!=='mob');return r;};
 const find=(r,type,owner)=>r.entities.find(e=>e.type===type&&(!owner||e.owner===owner));
 for(let size=2;size<=5;size++){
  const r=makeMatch(races.slice(0,size));
  for(const p of r.players){
   const distances=r.entities.filter(e=>e.type==='fountain').map(e=>dist(e.pos,p.home));
   assert.ok(distances.some(d=>Math.abs(d-.54)<.0001));
   assert.equal(p.mana.income,4);
  }
 }
 const r=arena(),[a,b]=r.players,h=find(r,'champion',a.id),enemy=find(r,'champion',b.id);
 const site=find(r,'fountain');h.pos=[...site.pos];enemy.pos=[...site.pos];a.souls=b.souls=20;
 assert.ok(order(r,a.id,{action:'build',target:site.id}));
 assert.equal(a.souls,20);assert.equal(site.builder,a.id);assert.equal(a.mana.constructionReserved,1);
 assert.ok(!order(r,b.id,{action:'build',target:site.id}));assert.equal(b.souls,20);
 assert.ok(order(r,a.id,{action:'move',ids:[h.id],point:a.home}));
 assert.equal(a.souls,20);assert.ok(!site.builder);
 enemy.pos=[...b.home];order(r,a.id,{action:'build',target:site.id});
 // Rehydrate midway through a channel as the hosted store does on every request.
 advance(r,2);const resumed=structuredClone(r);advance(resumed,2.5);
 assert.equal(resumed.entities.filter(e=>e.type==='conduit').length,1);
 assert.equal(resumed.players[0].mana.income,7);advance(r,2.5);
 const post=find(r,'conduit',a.id);
 assert.ok(order(r,a.id,{action:'summon',slot:2}));
 assert.ok(order(r,a.id,{action:'summon',slot:2}));
 assert.equal(a.mana.reserved,6);assert.ok(!order(r,a.id,{action:'summon',slot:1}));
 advance(r,7.2);const troop=find(r,'unit',a.id);
 assert.ok(troop.follow&&dist(h.pos,troop.pos)<.2);assert.equal(a.mana.active,3);
 order(r,a.id,{action:'guard',ids:[troop.id],target:post.id});advance(r,2);
 assert.ok(troop.onPost);assert.ok(!order(r,a.id,{action:'follow',ids:[troop.id]}));
 order(r,a.id,{action:'group',slot:1,ids:[troop.id,h.id,enemy.id]});
 assert.deepEqual(new Set(a.groups[1]),new Set([troop.id,h.id]));
 post.hp=0;tick(r,.1);
 assert.equal(a.mana.free,-2);assert.ok(!a.mana.strained&&!troop.guardPost&&!site.claimed);
 advance(r,10.2);assert.ok(a.mana.strained);
 assert.ok(order(r,a.id,{action:'build',target:site.id}));advance(r,4.2);
 assert.equal(a.mana.free,1);assert.ok(!a.mana.strained);
 // A rival can claim the same source after destroying the replacement.
 find(r,'conduit',a.id).hp=0;tick(r,.1);enemy.pos=[...site.pos];
 for(const e of r.entities.filter(e=>e.owner===a.id&&['unit','champion'].includes(e.type)))e.pos=[...a.home];
 order(r,b.id,{action:'build',target:site.id});advance(r,4.2);
 assert.equal(find(r,'conduit',b.id).site,site.id);assert.equal(b.mana.income,7);
 const duel=arena(),p=duel.players[0],commander=find(duel,'champion',p.id),foe=find(duel,'champion',duel.players[1].id);
 p.souls=10;
 for(let i=0;i<3;i++)assert.ok(order(duel,p.id,{action:'summon',slot:0}));
 advance(duel,10);const [guard,follower,distant]=duel.entities.filter(e=>e.type==='unit');
 const home=find(duel,'city',p.id);
 order(duel,p.id,{action:'guard',ids:[guard.id],target:home.id});
 commander.pos=[0,1,0];follower.pos=[0,1,0];distant.follow=false;distant.pos=[0,0,1];
 order(duel,p.id,{action:'group',slot:2,ids:[guard.id,follower.id]});
 assert.ok(order(duel,p.id,{action:'hold',ids:[guard.id,follower.id]}));assert.equal(guard.guardPost,home.id);
 order(duel,p.id,{action:'follow',ids:[follower.id]});
 assert.ok(order(duel,p.id,{action:'recall'}));foe.pos=[...commander.pos];
 order(duel,foe.owner,{action:'attack',ids:[foe.id],target:commander.id});tick(duel,.1);
 assert.equal(p.recallUntil,0);assert.equal(p.recallReady,0);
 foe.pos=[...duel.players[1].home];order(duel,foe.owner,{action:'hold',ids:[foe.id]});
 assert.ok(order(duel,p.id,{action:'recall'}));
 const returning=structuredClone(duel);advance(returning,2.2);
 const recalled=returning.entities.find(e=>e.id===commander.id);assert.ok(dist(recalled.pos,p.home)<.2);
 advance(duel,2.2);assert.ok(p.recallReady>duel.time);assert.ok(dist(follower.pos,p.home)<.25);
 assert.ok(dist(distant.pos,p.home)>1);assert.ok(guard.guardPost);assert.ok(follower.follow);
 assert.deepEqual(new Set(p.groups[2]),new Set([guard.id,follower.id]));
 // Compare a guardian's incoming and outgoing strikes with identical unassigned troops.
 const skirmish=(garrison)=>{
  const sk=arena(),[owner,challenger]=sk.players;
  const city=find(sk,'city',owner.id),attacker=find(sk,'champion',challenger.id);
  order(sk,owner.id,{action:'summon',slot:0});advance(sk,3.2);
  const defender=find(sk,'unit',owner.id);
  defender.pos=[...city.pos];attacker.pos=[...city.pos];
  for(const e of sk.entities) e.cool=20;
  defender.cool=attacker.cool=0;
  if(garrison)order(sk,owner.id,{action:'guard',ids:[defender.id],target:city.id});
  else order(sk,owner.id,{action:'attack',ids:[defender.id],target:attacker.id});
  order(sk,challenger.id,{action:'attack',ids:[attacker.id],target:defender.id});
  const hp=defender.hp,enemyHp=attacker.hp;tick(sk,.1);
  return [hp-defender.hp,enemyHp-attacker.hp];
 };
 const ordinary=skirmish(false),fortified=skirmish(true);
 assert.ok(Math.abs(fortified[0]-ordinary[0]*balance.guardProtection)<1e-6);
 assert.ok(Math.abs(fortified[1]-ordinary[1]*balance.guardDamage)<1e-6);
 for(const race of races){
  const zone=makeMatch([race,'Humans','Gnomes']),[caster,watcher,hidden]=zone.players;
  const casterHero=find(zone,'champion',caster.id),observer=find(zone,'champion',watcher.id);
  observer.pos=[...casterHero.pos];assert.ok(order(zone,caster.id,{action:'ability',point:casterHero.pos}));
  assert.equal(view(zone,watcher.id).entities.find(e=>e.id===casterHero.id)?.castAt,zone.time);
  assert.ok(!view(zone,hidden.id).entities.some(e=>e.id===casterHero.id));
 }
 console.log('PASS guard combat modifiers and fog-filtered skill poses for all races');
 const nursery=arena(),mother=nursery.players[0],first=find(nursery,'champion',mother.id);
 assert.ok(order(nursery,mother.id,{action:'summon',slot:0}));first.hp=0;tick(nursery,.1);
 advance(nursery,5);assert.equal(mother.queue[0].left,0);assert.equal(mother.mana.reserved,1);
 assert.ok(!order(nursery,mother.id,{action:'summon',slot:0}));advance(nursery,8);
 assert.equal(nursery.entities.filter(e=>e.type==='unit').length,1);
 assert.equal(mother.mana.reserved,0);assert.equal(mother.mana.active,1);assert.equal(mother.souls,1);
 console.log('PASS fountain fairness, contested construction and mana release, ownership transfer, upkeep and strain recovery');
 console.log('PASS commander summons, respawn queue, group ownership, follow, garrison release, recall interruption and reconnect');
}

function coastalChecks(){
 const r=makeMatch(['Dragons','Gnomes']),t=getTerrain(r.seed,2),[p,g]=r.players;
 r.entities=r.entities.filter(e=>e.type!=='mob');
 const shore=t.faces.find(f=>f.land&&f.neighbors.some(n=>!t.faces[n.id].land));
 const water=t.faces[shore.neighbors.find(n=>!t.faces[n.id].land).id];
 const portal=shore.neighbors.find(n=>n.id===water.id).portal;
 const coast=shore.p.map((v,i)=>v*.07+portal[i]*.93);
 const point=coast.map(v=>v/Math.hypot(...coast));
 const gnome=r.entities.find(e=>e.type==='champion'&&e.owner===g.id);
 gnome.pos=point;assert.ok(!order(r,g.id,{action:'ability'}));
 const dragon=r.entities.find(e=>e.type==='champion'&&e.owner===p.id);
 dragon.pos=shore.p;assert.ok(!order(r,p.id,{action:'ability',point:water.p}));
 const beyond=t.faces.find(f=>f.land&&dist(f.p,shore.p)>.28&&dist(f.p,shore.p)<.48&&!t.direct(shore.p,f.p));
 if(beyond)assert.ok(!order(r,p.id,{action:'ability',point:beyond.p}));
 let goal=t.faces.find(f=>f.land&&dist(shore.p,f.p)<1.4&&!t.direct(shore.p,f.p)).p;
 gnome.pos=g.home;assert.ok(order(r,p.id,{action:'move',ids:[dragon.id],point:goal}));
 for(let i=0;i<480&&dist(dragon.pos,goal)>.009;i++){tick(r,.1);assert.ok(t.isLand(dragon.pos));}
 assert.ok(dist(dragon.pos,goal)<.01,'movement finishes a water detour');
 // Stress-test a hypothetical coastal capital rather than relying only on the generous opening island.
 p.home=point;r.entities.find(e=>e.owner===p.id&&e.type==='city').pos=point;
 dragon.pos=t.nearestLand(g.home,.1);p.souls=4;
 for(let i=0;i<4;i++)order(r,p.id,{action:'summon',slot:0});
 dragon.pos=goal;advance(r,13);
 const squad=r.entities.filter(e=>e.type==='unit'&&e.owner===p.id);
 assert.equal(squad.length,4);
 for(const e of squad)e.pos=[...goal];dragon.pos=goal;
 assert.ok(order(r,p.id,{action:'recall'}));advance(r,2.2);
 for(const e of [dragon,...squad]){assert.ok(t.isLand(e.pos));assert.ok(dist(e.pos,point)<.4);}
 console.log('PASS water-rejected skills, coastal workshop footprint, ground detour and coastal squad recall');
}
function reportAndConstructionChecks(){
 const r=makeMatch(['Humans','Dragons','Gnomes']);
 r.entities=r.entities.filter(e=>e.type!=='mob');
 const [p,enemy]=r.players,h=r.entities.find(e=>e.type==='champion'&&e.owner===p.id);
 const city=r.entities.find(e=>e.type==='city'&&e.owner===p.id);
 const site=r.entities.find(e=>e.type==='fountain');
 const orderAs=(action,data={})=>order(r,p.id,{action,...data});
 // Two earned souls plus the starting allowance, all spent on four one-mana units.
 for(let i=0;i<2;i++){
  const soul={id:'reward'+i,type:'soul',pos:h.pos,owner:null,hp:1,maxHp:1};
  r.entities.push(soul);
  assert.ok(orderAs('harvest',{target:soul.id}));advance(r,1.5);
 }
 for(let i=0;i<4;i++){
  const cmd={slot:0,orderId:'summon-'+i};assert.ok(orderAs('summon',cmd));assert.ok(orderAs('summon',cmd));
 }
 assert.ok(!orderAs('summon',{slot:0}));
 advance(r,13);assert.equal(p.souls,0);assert.equal(p.mana.active,4);
 const units=r.entities.filter(e=>e.type==='unit'&&e.owner===p.id);
 const ids=units.map(e=>e.id);assert.equal(ids.length,4);
 assert.ok(orderAs('group',{ids,slot:1}));assert.ok(orderAs('guard',{ids,target:city.id}));
 h.pos=site.pos;assert.ok(orderAs('build',{target:site.id}));
 assert.equal(p.mana.constructionReserved,1);assert.equal(p.mana.free,0);
 assert.ok(orderAs('hold',{ids:[h.id]}));assert.equal(p.mana.constructionReserved,0);
 assert.ok(orderAs('build',{target:site.id}));advance(r,4.2);
 assert.equal(p.mana.constructionReserved,0);assert.equal(p.souls,0);
 assert.equal(p.mana.income,7);
 const conduit=r.entities.find(e=>e.type==='conduit');conduit.hp=0;tick(r,.1);
 assert.ok(orderAs('build',{target:site.id}));advance(r,4.2);
 assert.equal(p.mana.income,7);assert.equal(p.mana.constructionReserved,0);
 const lake=getTerrain(r.seed,3).faces.find(f=>!f.land).p;
 const goal=h.goal;assert.ok(!orderAs('move',{ids:[h.id],point:lake}));assert.deepEqual(h.goal,goal);
 city.hp=0;tick(r,.1);const eliminatedAt=r.time;
 assert.equal(r.phase,'playing');assert.ok(!r.entities.some(e=>e.owner===p.id));
 r.entities.find(e=>e.type==='city'&&e.owner===enemy.id).hp=0;tick(r,.1);
 const report=view(r,p.id).report;
 assert.deepEqual(report.map(row=>row.placement),[1,2,3]);
 const last=report.find(row=>row.id===p.id);
 assert.deepEqual([last.units,last.peakUnits,last.sources,last.peakSources],[4,4,1,2]);
 assert.deepEqual([last.startingSouls,last.harvested,last.spent,last.souls],[2,2,4,0]);
 assert.equal(last.actions,11);assert.equal(last.seconds,eliminatedAt);assert.equal(last.apm,11*60/eliminatedAt);
 assert.deepEqual(view(JSON.parse(JSON.stringify(r)),p.id).report,report);
 console.log('PASS zero-soul, full-upkeep construction, interruption and recovery; report totals, placements, retry-safe APM and spectator reconnect');
}

function rapidOrderChecks(){
 const r=makeMatch(['Humans','Dragons']);
 const [p]=r.players, hero=r.entities.find(e=>e.type==='champion'&&e.owner===p.id);
 const unit={...hero,id:'squadmate',type:'unit',kind:'Warden',slot:0};r.entities.push(unit);
 const initial=p.actions;
 const latest={action:'hold',ids:[hero.id],orderId:'latest',sequence:102};
 assert.ok(order(r,p.id,latest));
 const earlier={action:'move',ids:[hero.id,unit.id],point:p.home,orderId:'earlier',sequence:101};
 assert.ok(order(r,p.id,earlier));
 assert.equal(hero.mode,'hold');assert.equal(unit.mode,'move');
 assert.ok(order(r,p.id,earlier));
 assert.ok(order(r,p.id,{...earlier,ids:[hero.id],orderId:'stale'}));
 assert.equal(p.actions,initial+2);
 assert.equal(hero.mode,'hold');
 console.log('PASS reversed squad orders, overlapping selections and duplicate delivery');
}
function healthRecoveryChecks(){
 const room=makeMatch(['Gnomes','Dragons']),[owner]=room.players;
 const hero=room.entities.find(e=>e.owner===owner.id&&e.type==='champion');
 const city=room.entities.find(e=>e.owner===owner.id&&e.type==='city');
 const mob=room.entities.find(e=>e.type==='mob');
 const troop={...hero,id:'resting-guard',type:'unit',kind:'Ram',slot:2,guardPost:city.id};
 const doctor={...hero,id:'resting-doctor',type:'doctor',kind:'Soul Doctor',pos:[...mob.pos],cargo:{value:1,originalOwner:'rival'}};
 room.entities=[city,hero,troop,doctor,mob,...room.entities.filter(e=>e.type==='city'&&e!==city)];
 for(const e of room.entities){e.hp=e.maxHp/2;e.stun=30;}
 doctor.hit=0;hero.fired=0;troop.hit=0;mob.fired=0;
 const originalCityHp=city.hp;
 advance(room,5);
 for(const e of [hero,troop,doctor,mob])assert.ok(Math.abs(e.hp-e.maxHp/2)<1e-8);
 advance(room,1);
 for(const e of [hero,troop,doctor,mob])assert.ok(Math.abs(e.hp-e.maxHp*.51)<1e-8);
 assert.equal(city.hp,originalCityHp);
 hero.hp=hero.maxHp-.001;troop.hit=room.time;const guardHp=troop.hp;
 advance(room,1);assert.equal(hero.hp,hero.maxHp);assert.equal(troop.hp,guardHp);
 console.log('PASS passive health recovery delay, attackers, defenders, all mobile types, health cap and structure exclusion');
}
healthRecoveryChecks();

rapidOrderChecks();

simulationChecks();
strategicChecks();
reportAndConstructionChecks();
coastalChecks();
await reconnectDuringSiege();
await httpChecks();
