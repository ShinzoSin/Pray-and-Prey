import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:net';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { start, order, tick, view } from './dist/sim.mjs';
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
    const slot = p === siege.players[0] ? 2 : 0;
    while (order(siege, p.id, { action: 'summon', slot })) {}
    assert.equal(p.pop, 12);
  }
  advance(siege, 50);
  const attacker = siege.players[0], defender = siege.players[1];
  const city = siege.entities.find(e => e.type === 'city' && e.owner === defender.id);
  const rams = siege.entities.filter(e => e.owner === attacker.id && e.kind === 'Ram');
  assert.equal(rams.length, 6);
  const defendingArmy = siege.entities.filter(e => e.owner === defender.id && e.type !== 'city');
  assert.ok(order(siege, defender.id, { action: 'move', ids: defendingArmy.map(e => e.id), point: siege.players[3].home }));
  const benchmarkStart = performance.now();
  advance(siege, 10);
  const wall = performance.now() - benchmarkStart;
  for (const ram of rams) ram.pos = [...city.pos];
  assert.ok(order(siege, attacker.id, { action: 'attack', ids: rams.map(e => e.id), target: city.id }));
  for (let i = 0; defender.alive && i < 200; i++) tick(siege, dt);
  assert.ok(defender.alert && !defender.alive, 'five-player city attack alert and elimination');
  console.log('PASS five-player full-cap battle setup and siege; 100 authoritative ticks took ' + wall.toFixed(1) + ' ms');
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

simulationChecks();
await reconnectDuringSiege();
await httpChecks();
