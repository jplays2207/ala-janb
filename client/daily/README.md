# Daily Drop

A new mini-game every day, skinned on something trending. Live at `/daily/` on both GitHub Pages and Render.

## Layout

- `index.html`: the catalog. Reads `games.json`, newest first. The newest game is the big "today" card.
- `games.json`: one entry per game (`date`, `slug`, `title`, `title_ar`, `emoji`, `trend`, `trend_ar`, `pitch`, `pitch_ar`, `source`, `colors`).
- `YYYY-MM-DD-slug/index.html`: each game, one self-contained file. No build step, no external assets.

## Daily recipe

Runs every day at 06:47 Riyadh time as a scheduled task. If `games.json` already has an entry for today's date, stop: today's drop is done.

1. **Find the trend.** Search the web for what is trending heavily today (global news, TikTok/X trends, Gulf/Saudi news, sport, pop culture). Pick one that is fun to play with.
   - Skip: deaths, disasters, wars, crimes, illness, politics that divide people, anything about religion.
   - No real people's faces, names as characters, or likeness. No logos. Parody of the *vibe* is fine.
   - No recreations of existing games (names, characters, art, levels). Original mechanics in a familiar genre are fine.
   - Prefer Saudi/Gulf angles when one exists; otherwise a global trend with Gulf Gen Z humour.
2. **Build the game.** One `index.html`, mobile-first, playable in 2 seconds:
   - One input (tap, hold, drag or swipe). Short runs (30–90s), rising difficulty, instant restart.
   - Start screen with the trend explained in one line, score, best score in `localStorage` (wrapped in try/catch), Share button (`navigator.share`, clipboard fallback), link back to `../`.
   - EN default with an عربي toggle (store in `localStorage` key `daily_lang`, shared with the catalog). Saudi Gen Z slang in both.
   - Emoji and canvas/CSS drawings only, so nothing needs licensing.
3. **Add it** to the top of `games.json`.
4. **Check it** loads in headless Chromium at phone size with no console errors, and that a run can end.
5. **Ship it**: commit `Daily drop YYYY-MM-DD: <title>` and push.
