// Ala Janb game server: serves the game, keeps the leaderboards and challenge boards,
// and records every Rahan pot's 5% house cut in a ledger you can read at /house.
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import http from 'node:http';
import { store } from './store.js';
import { attachRooms } from './rooms.js';

const PORT = process.env.PORT || 3000;
const HOUSE_PASSWORD = process.env.HOUSE_PASSWORD || '';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'client');

const app = express();
app.use(express.json({ limit: '32kb' }));

// the GitHub Pages copy of the client calls this server from another origin
app.use('/api', (req, res, next) => {
  res.set('Access-Control-Allow-Origin', '*');
  res.set('Access-Control-Allow-Methods', 'GET,PUT,POST,OPTIONS');
  res.set('Access-Control-Allow-Headers', 'content-type');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

const ID = /^[a-z0-9-]{8,40}$/;
const FIELD = /^(b_[a-z_]{2,20}|c_[A-Z]{3}\d{4})$/;
const clean = (v, n) => String(v ?? '').replace(/[<>]/g, '').slice(0, n);
const num = v => (Number.isFinite(+v) && +v >= 0 && +v < 1e9 ? Math.floor(+v) : 0);

app.get('/api/health', (req, res) => res.json({ ok: true }));

// top scores for one field: b_<map> for a map's best, c_<CODE> for a challenge code
app.get('/api/scores', (req, res) => {
  const field = String(req.query.field || '');
  if (!FIELD.test(field)) return res.status(400).json({ error: 'bad field' });
  const limit = Math.min(50, num(req.query.limit) || 10);
  const rows = Object.entries(store.scores())
    .filter(([, v]) => v[field] > 0)
    .sort((a, b) => b[1][field] - a[1][field])
    .slice(0, limit)
    .map(([id, v]) => ({ id, name: v.name, ci: v.ci, [field]: v[field] }));
  res.json(rows);
});

app.get('/api/scores/:id', (req, res) => {
  if (!ID.test(req.params.id)) return res.sendStatus(400);
  const v = store.getScore(req.params.id);
  v ? res.json(v) : res.sendStatus(404);
});

// a player saves their own row; scores only ever go up
app.put('/api/scores/:id', (req, res) => {
  const id = req.params.id;
  if (!ID.test(id)) return res.sendStatus(400);
  const prev = store.getScore(id) || {};
  const next = { ...prev, name: clean(req.body.name, 16) || prev.name || 'Driver', ci: Math.min(5, num(req.body.ci)), ts: Date.now() };
  for (const [k, v] of Object.entries(req.body || {})) if (FIELD.test(k)) next[k] = Math.max(num(prev[k]), num(v));
  store.putScore(id, next);
  res.json({ ok: true });
});

// every finished Rahan pot reports here; the house keeps 5%
app.post('/api/house', (req, res) => {
  const b = req.body || {};
  const pot = num(b.pot), cut = num(b.cut);
  if (!pot || cut > pot) return res.sendStatus(400);
  store.addHouse({ ts: Date.now(), player: ID.test(b.player) ? b.player : 'unknown', map: clean(b.map, 30), entry: num(b.entry), players: num(b.players), pot, cut, paid: num(b.paid), cur: 'pearls', winner: clean(b.winner, 20) });
  res.json({ ok: true });
});

// the back office: password-protected ledger of the house take
function guard(req, res, next) {
  if (!HOUSE_PASSWORD) return res.status(503).send('Set HOUSE_PASSWORD on the server to open the ledger.');
  const [, b64 = ''] = (req.headers.authorization || '').split(' ');
  const [, pass = ''] = Buffer.from(b64, 'base64').toString().split(':');
  if (pass === HOUSE_PASSWORD) return next();
  res.set('WWW-Authenticate', 'Basic realm="Ala Janb house"').sendStatus(401);
}
app.get('/api/house', guard, (req, res) => res.json(store.house()));
app.get('/house', guard, (req, res) => {
  const h = store.house(), sum = k => h.reduce((a, r) => a + (r[k] || 0), 0);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const rows = h.slice(0, 500).map(r => `<tr><td>${new Date(r.ts).toISOString().slice(0, 16).replace('T', ' ')}</td><td>${esc(r.map)}</td><td>${r.entry}</td><td>${r.pot}</td><td>${r.cut}</td><td>${r.paid}</td><td>${esc(r.winner)}</td><td>${esc(r.player)}</td></tr>`).join('');
  res.send(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>House ledger</title>
<style>body{font:14px system-ui;background:#150c11;color:#f4e6d8;margin:0;padding:20px}h1{font-weight:600}.t{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin:16px 0}.t div{border:1px solid #5a2a2a;border-radius:8px;padding:10px}.t b{display:block;font-size:22px}table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}td,th{text-align:left;padding:6px;border-bottom:1px solid #3a1a1a}th{color:#b89a8a;font-weight:500}</style>
<h1>House ledger</h1><p>All amounts in pearls. The house keeps 5% of every Rahan pot.</p>
<div class="t"><div>Pots run<b>${h.length}</b></div><div>Total staked<b>${sum('pot')}</b></div><div>Paid to players<b>${sum('paid')}</b></div><div>House take<b>${sum('cut')}</b></div></div>
<table><thead><tr><th>When (UTC)</th><th>Map</th><th>Entry</th><th>Pot</th><th>House</th><th>Paid</th><th>Winner</th><th>Player</th></tr></thead><tbody>${rows}</tbody></table>`);
});

app.use(express.static(ROOT, { extensions: ['html'], maxAge: '1h' }));
// wallets: the server holds every player's pearls; the client reports what it earned or spent outside live pots
app.get('/api/wallet/:id', (req, res) => {
  if (!ID.test(req.params.id)) return res.sendStatus(400);
  res.json({ pearls: store.wallet(req.params.id) });
});
app.post('/api/wallet/:id', (req, res) => {
  if (!ID.test(req.params.id)) return res.sendStatus(400);
  const d = Math.trunc(+req.body.d || 0);
  if (Math.abs(d) > 50000) return res.status(400).json({ error: 'too big' });
  res.json({ pearls: store.addWallet(req.params.id, d) });
});

const server = http.createServer(app);
attachRooms(server);
server.listen(PORT, () => console.log(`Ala Janb on :${PORT}`));
