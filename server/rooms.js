// Live Rahan lobbies: up to four players stake pearls, race the same road for 60 seconds,
// and the server ranks them by distance, pays 60/30/5/5 from the pot and books the 5% house cut.
import { WebSocketServer } from 'ws';
import { store } from './store.js';

const SEATS = 4, WAIT_MS = 12000, COUNTDOWN_MS = 3500, RACE_MS = 60000, GRACE_MS = 4000;
const SPLIT = [0.6, 0.3, 0.05, 0.05], HOUSE_CUT = 0.05;
const STAKES = [100, 250, 500];
const MAPS = { desert: 'ULA', riyadh: 'RYD', beach: 'JED' };
const BOTS = [
  { name: 'Abu Saad', ci: 0 }, { name: 'Noura', ci: 1 }, { name: 'Faisal', ci: 2 },
  { name: 'Hamdan', ci: 3 }, { name: 'Mariam', ci: 4 }, { name: 'Lulwa', ci: 5 }
];
const ID = /^[a-z0-9-]{8,40}$/;
const clean = (v, n) => String(v ?? '').replace(/[<>]/g, '').slice(0, n);

const queues = new Map(); // `${map}:${stake}` -> room waiting for players
let nextRoom = 1;

function send(ws, msg) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(msg)); }
function broadcast(room, msg) { for (const s of room.seats) if (!s.bot) send(s.ws, msg); }
function seatView(room) { return room.seats.map((s, i) => ({ sid: i, name: s.name, ci: s.ci, bot: !!s.bot })); }

function openRoom(map, stake) {
  const room = { id: nextRoom++, map, stake, seats: [], state: 'wait', created: Date.now(), code: `${MAPS[map]}-${1000 + Math.floor(Math.random() * 9000)}` };
  room.timer = setTimeout(() => begin(room), WAIT_MS);
  return room;
}

function join(ws, player, map, stake) {
  if (!MAPS[map] || !STAKES.includes(stake)) return send(ws, { t: 'err', msg: 'That table does not exist.' });
  if (player.room) return send(ws, { t: 'err', msg: 'You are already in a lobby.' });
  if (store.wallet(player.id) < stake) return send(ws, { t: 'err', msg: 'Not enough pearls for that stake.' });
  const key = `${map}:${stake}`;
  let room = queues.get(key);
  if (!room || room.state !== 'wait' || room.seats.length >= SEATS) { room = openRoom(map, stake); queues.set(key, room); }
  const balance = store.addWallet(player.id, -stake); // held in escrow until the race is settled
  room.seats.push({ ws, player, id: player.id, name: player.name, ci: player.ci, z: 0, x: 0, s: 0, tl: 0, dn: 0, fin: false });
  player.room = room;
  send(ws, { t: 'queued', balance, stake, map });
  broadcast(room, { t: 'lobby', seats: seatView(room), startsIn: Math.max(0, room.created + WAIT_MS - Date.now()) });
  if (room.seats.length >= SEATS) { clearTimeout(room.timer); begin(room); }
}

function leave(player, disconnected) {
  const room = player.room; if (!room) return;
  const i = room.seats.findIndex(s => s.id === player.id && s.ws === player.ws);
  if (room.state === 'wait' && i >= 0) {
    room.seats.splice(i, 1);
    const balance = store.addWallet(player.id, room.stake); // refund: the race never started
    if (!disconnected) send(player.ws, { t: 'left', balance });
    if (!room.seats.length) { clearTimeout(room.timer); queues.delete(`${room.map}:${room.stake}`); }
    else broadcast(room, { t: 'lobby', seats: seatView(room), startsIn: Math.max(0, room.created + WAIT_MS - Date.now()) });
  } else if (i >= 0 && disconnected) {
    room.seats[i].ws = null; // their last distance stands
  }
  player.room = null;
}

function begin(room) {
  if (room.state !== 'wait') return;
  queues.delete(`${room.map}:${room.stake}`);
  if (!room.seats.length) return;
  const taken = new Set(room.seats.map(s => s.ci));
  const pool = BOTS.filter(b => !taken.has(b.ci)).sort(() => Math.random() - 0.5);
  while (room.seats.length < SEATS) {
    const b = pool.pop() || BOTS[room.seats.length];
    room.seats.push({ bot: true, name: b.name, ci: b.ci, z: 0, x: 0, s: 0, tl: 3, dn: 0, k: 0.86 + Math.random() * 0.13, ph: Math.random() * 6, fin: false });
  }
  room.state = 'race';
  room.t0 = Date.now() + COUNTDOWN_MS;
  room.seats.forEach((s, i) => { if (!s.bot) send(s.ws, { t: 'start', code: room.code, map: room.map, stake: room.stake, seats: seatView(room), you: i, startsIn: COUNTDOWN_MS }); });
  room.tick = setInterval(() => tick(room), 100);
  room.end = setTimeout(() => settle(room), COUNTDOWN_MS + RACE_MS + GRACE_MS);
}

// bots drive the same speed curve as players, a little slower, and the server streams everyone's position
function tick(room) {
  const t = (Date.now() - room.t0) / 1000;
  if (t > 0 && t <= RACE_MS / 1000) for (const s of room.seats) if (s.bot) {
    const vb = 30 + 16 * Math.min(1, t / 110);
    s.z += vb * s.k * 0.1; s.x = 2.6 * Math.sin(t * 0.45 + s.ph); s.s += 85 * (1 + t / 60) * 0.1;
  }
  broadcast(room, { t: 'ps', p: room.seats.map((s, i) => [i, +s.x.toFixed(2), +s.z.toFixed(1), s.tl, s.dn]) });
  const humans = room.seats.filter(s => !s.bot && s.ws);
  if (t > 1 && humans.length && humans.every(s => s.fin)) settle(room);
}

function settle(room) {
  if (room.state !== 'race') return;
  room.state = 'done'; clearInterval(room.tick); clearTimeout(room.end);
  const pot = room.stake * room.seats.length, pool = Math.floor(pot * (1 - HOUSE_CUT));
  const ranked = room.seats.map((s, sid) => ({ s, sid })).sort((a, b) => b.s.z - a.s.z);
  const rows = ranked.map(({ s, sid }, place) => ({ sid, name: s.name, ci: s.ci, bot: !!s.bot, z: Math.floor(s.z), score: Math.floor(s.s), pay: Math.floor(pool * SPLIT[place]) }));
  const paid = rows.reduce((a, r) => a + r.pay, 0);
  for (const r of rows) { const seat = room.seats[r.sid]; if (!seat.bot) seat.balance = store.addWallet(seat.id, r.pay); }
  store.addHouse({ ts: Date.now(), room: room.id, code: room.code, map: room.map, entry: room.stake, players: room.seats.length, humans: room.seats.filter(s => !s.bot).length, pot, cut: pot - paid, paid, cur: 'pearls', winner: rows[0].name, player: 'live' });
  room.seats.forEach((s, i) => { if (!s.bot) send(s.ws, { t: 'result', rows, you: i, pot, pool, balance: s.balance }); });
  for (const s of room.seats) if (s.player) s.player.room = null;
}

export function attachRooms(server) {
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4096 });
  wss.on('connection', ws => {
    const player = { ws, id: null, name: 'Driver', ci: 0, room: null };
    ws.on('message', raw => {
      let m; try { m = JSON.parse(raw); } catch { return; }
      if (m.t === 'hello') {
        if (!ID.test(m.id)) return ws.close();
        player.id = m.id; player.name = clean(m.name, 16) || 'Driver'; player.ci = Math.max(0, Math.min(5, m.ci | 0));
        return send(ws, { t: 'hi', balance: store.wallet(player.id) });
      }
      if (!player.id) return;
      if (m.t === 'join') return join(ws, player, String(m.map), m.stake | 0);
      if (m.t === 'leave') return leave(player, false);
      const room = player.room; if (!room || room.state !== 'race') return;
      const seat = room.seats.find(s => s.ws === ws); if (!seat || seat.fin) return;
      if (m.t === 'st') {
        // positions are trusted for now; cap how far anyone can move per update so nobody teleports to the finish
        const t = (Date.now() - room.t0) / 1000, maxZ = Math.max(0, t) * 52 + 20;
        seat.x = Math.max(-9, Math.min(9, +m.x || 0)); seat.z = Math.max(seat.z, Math.min(+m.z || 0, maxZ));
        seat.s = Math.max(0, Math.min(+m.s || 0, 1e7)); seat.tl = Math.max(0, Math.min(40, m.tl | 0)); seat.dn = m.dn ? 1 : 0;
      }
      if (m.t === 'fin') { seat.fin = true; if (Number.isFinite(+m.z)) { const t = (Date.now() - room.t0) / 1000; seat.z = Math.max(seat.z, Math.min(+m.z, Math.max(0, t) * 52 + 20)); } }
    });
    ws.on('close', () => leave(player, true));
  });
  return wss;
}
