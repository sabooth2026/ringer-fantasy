# texasringer.live

Home of the Texas Ringer, Texas Ringer Next Gen, The Ringer Series and Ringer Fantasy Games.
Hosted free on GitHub Pages from this repository; data lives in Firebase (project `ringer-fantasy`).

## Pages

| Address | What it is | Main file |
|---|---|---|
| `/` | Home page: what's live, next series stops, latest champions | `index.html` + `js/home.js` |
| `/live/` | Live hub: every event being scored (Ringer Series stops read straight from Eyes on Score), each with its own live page and big board (`#stop/<id>`, `#tv/<id>`) | `live/index.html` + `js/live-hub.js` |
| `/live/ringer/` | The 2026 Texas Ringer live screens: scores, brackets, bale board, big boards | `live/ringer/index.html` + `js/app.js` |
| `/series/` | The Ringer Series: calendar, leaderboards, archer pages, stop results, range big board (`#tv/<stop>`) | `series/index.html` + `js/series-public.js` |
| `/fantasy/` | Ringer Fantasy Games, check-in and the Commissioner screen | `fantasy/index.html` + `js/app.js` |
| `/ringer/` | Texas Ringer results, payouts and national records | `ringer/index.html` |
| `/nextgen/` | Texas Ringer Next Gen (13U / 17U) | `nextgen/index.html` |

Old links such as `/#standings` or `/#scoreboard` are forwarded to `/fantasy/` or `/live/ringer/` by the home page.

## Folders

- `js/app.js`: the fantasy and live-scoring app (shared by `/fantasy/` and `/live/`).
- `js/events.js`: **settings for every event and division** (dates, divisions, payouts, results, scoring source) and the Ringer Series rules. Add a new event here.
- `js/scoring/eos.js`: the Eyes on Score connector. A connector for the new Eyes on Score API will sit next to it.
- `js/series-admin.js`: the 🏁 Ringer Series tab on the Commissioner screen (stops, score pulls, auto-pull, name merges).
- `js/series-public.js`, `js/series-core.js`: the public series page and shared helpers.
- `js/home.js`, `js/sitebar.js`: the home page and the menu across the top of every page.
- `css/site.css`: styles for fantasy and live. `css/pages.css`: styles for home, Texas Ringer and Next Gen.
- `img/`: logo, player photos (`players/`), trading cards (`cards/`), flags, sponsor logos, art and share images (`share/`).
- `config.js`: Firebase settings and the commissioner's email. **Edit once, never replace it with an update.**
- `firestore.rules`: a copy of the database rules for reference. The live rules are edited in the Firebase console (Firestore Database → Rules).
- `CNAME`: the custom domain (`texasringer.live`). The old domain `ringerfantasygames.com` forwards here.

## Updating the site

1. Unzip the update and drag its files and folders onto **Add file → Upload files** in this repository. Keep the folder structure.
2. Never upload over `config.js`.
3. Wait a minute for GitHub Pages to publish, then hard refresh (Cmd/Ctrl + Shift + R). Browsers keep old files for up to 10 minutes.

## Firebase

- Authentication → Settings → Authorized domains must include `texasringer.live` and `www.texasringer.live`.
- Database layout:
  - `league/*` (live scores, settings), `teams/*` (fantasy teams), `posts/*`, `reacts/*`: fantasy and live scoring.
  - `contacts/*`, `checkin/*`: private, commissioner only.
  - `series/{seriesId}/stops/*` and `series/{seriesId}/results/*`: The Ringer Series (public read, commissioner write). Name merges are the `results/_aliases` document.
  - `seriesPrivate/*`: host contact details, commissioner only.

## Commissioner

Sign in on any page with **Commissioner sign-in** (bottom right of the home page) or from Fantasy. Once signed in, a gold **⚙️ Commissioner** link appears in the top menu on that device.
