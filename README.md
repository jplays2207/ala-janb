# Ala Janb · على جنب

Drifting on two wheels since before it was cool. One radio, five rivals, no brakes. ورّجينا شطارتك

A retro arcade racer with a car radio. You drive on two wheels, grab gems to grow a light trail, and rivals who touch your trail wipe out.

## What's here

| Path | What it is |
| --- | --- |
| `client/` | The game. Plain HTML, CSS and JS with no build step. `client/index.html` is the whole game. |
| `client/assets/` | Key art crops and driver portraits. |
| `client/music/<station>/` | Licensed tracks for each radio station (mp3, m4a or ogg). Empty stations play the built-in synth. |
| `client/config.js` | Where the client finds the game server. |
| `server/` | Node game server: serves the client, leaderboards, challenge boards and the house ledger. |
| `render.yaml` | One-click deploy to Render. |
| `.github/workflows/pages.yml` | Publishes `client/` to GitHub Pages on every push to `main`. |

## Modes

- **Solo (سولو):** endless run with one life and one revive for 250 pearls.
- **Majlis (مجلس):** race five rivals, or send friends a road code so everyone races the same road.
- **Rahan (رهان):** four racers stake pearls. The pot pays 60/30/5/5 and the house keeps 5%.

## Run it locally

```sh
npm install
npm start           # http://localhost:3000
```

## Deploy

- **Client on GitHub Pages:** every push to `main` deploys `client/`. The site is at `https://jplays2207.github.io/ala-janb/`. Set `window.ALA_API` in `client/config.js` to the Render URL so Pages can reach the server.
- **Server on Render:** in Render, choose New > Blueprint and pick this repo. Render reads `render.yaml`, creates the service with a 1 GB disk for data, and generates a `HOUSE_PASSWORD`.

## The house ledger

Open `/house` on the server and log in with any username and the `HOUSE_PASSWORD` from Render's environment settings. It lists every Rahan pot with the 5% house take. The raw data is at `/api/house`.

## API

| Method | Path | Does |
| --- | --- | --- |
| GET | `/api/health` | Health check |
| GET | `/api/scores?field=b_desert&limit=10` | Top scores for a map (`b_<map>`) or a challenge code (`c_RYD4821`) |
| GET / PUT | `/api/scores/:playerId` | Read or update one player's row. Scores only ever go up. |
| POST | `/api/house` | Record a finished pot |
| GET | `/api/house`, `/house` | House ledger (password) |

## Roadmap

1. Ghost races: race a friend's recorded run on the same road code.
2. Real-time rooms: four live players per Rahan pot, with the server holding the pot and deciding results.
3. Player accounts and server-side wallets for pearls.
4. Licensed music per station.
