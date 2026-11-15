// A tiny JSON-file store. Good enough to launch; swap for Postgres when traffic grows.
import fs from 'node:fs';
import path from 'node:path';

const DIR = process.env.DATA_DIR || path.resolve('data');
const FILE = path.join(DIR, 'db.json');
fs.mkdirSync(DIR, { recursive: true });

let db = { scores: {}, house: [], wallets: {} };
try { db = { ...db, ...JSON.parse(fs.readFileSync(FILE, 'utf8')) }; } catch {}

let timer = null;
function save() {
  clearTimeout(timer);
  timer = setTimeout(() => {
    const tmp = FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(db));
    fs.renameSync(tmp, FILE);
  }, 250);
}

export const store = {
  scores: () => db.scores,
  getScore: id => db.scores[id] || null,
  putScore: (id, doc) => { db.scores[id] = doc; save(); },
  house: () => db.house,
  // pearls held for each player; new players start with 1,000
  wallet: id => (db.wallets[id] ??= { pearls: 1000, ts: Date.now() }).pearls,
  addWallet: (id, d) => { const w = (db.wallets[id] ??= { pearls: 1000, ts: Date.now() }); w.pearls = Math.max(0, Math.floor(w.pearls + d)); w.ts = Date.now(); save(); return w.pearls; },
  addHouse: rec => { db.house.unshift(rec); db.house = db.house.slice(0, 5000); save(); }
};
