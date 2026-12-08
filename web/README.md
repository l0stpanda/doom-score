# Doom Score website

React + TypeScript + Vite. Live at https://doom-score-doom-score.vercel.app. Every push to `main` redeploys it
(Vercel project `doom-score`, root directory `web/`).

## Commands (from `web/`)

```
npm ci            # once
npm run dev       # local site at http://localhost:5173
npm run build     # type-check + production build into dist/
npm test          # vitest, against the CSVs in test/fixtures/
npm run lint      # oxlint
npm run fixtures  # rebuild test/fixtures/ after the data changes (run `npm run sync-data` first)
npm run logos     # download any missing team logos into public/logos/
```

## Where the data comes from

`scripts/sync-data.mjs` runs before `dev` and `build`. It writes these files into `public/data/`, which git ignores.
The first three are Adam's file with Leo's NBA/NFL rows appended (from `LEO-DATA/doom_nba_nfl_csv/LEO-MODELS/exports/`):

| File | From | What |
|---|---|---|
| `doom_scores_all_leagues.csv` | `ADAM-DATA/exports/` + Leo's `doom_scores_nba_nfl_current.csv` | every scored team, current season (the main file) |
| `doom_scores_mlb_nhl.csv` | `ADAM-DATA/exports/` + Leo's `doom_scores_nba_nfl_history.csv` | past seasons, predicted vs actual (track record) |
| `comparables_current.csv` | `ADAM-DATA/exports/` + Leo's `comparables_current.csv` | three similar past team-seasons per team |
| `teams_current.csv` | `ADAM-DATA/exports/` | team registry: city, region, monogram, lat/lon |
| `regions.topo.json` | `ADAM-DATA/map/data/` | region shapes for the map |
| `logos.json` | built from `public/logos/` | team id to logo path |

The columns are described in `ADAM-DATA/docs/FRONTEND_DATA.md`. WNBA and PWHL rows come from
`BEN-MODELS/02_doom_model.ipynb`. `ADAM-DATA/scripts/ben_both_pillars.py` reruns that notebook and merges its rows
into the all-leagues file. A change to the WNBA/PWHL model reaches the site only after that script runs.

## Code map (`src/`)

| File | What |
|---|---|
| `data.ts` | loads and parses the files above |
| `model.ts` | accessors; components never read CSV columns directly |
| `store.ts`, `StoreProvider.tsx` | selection state (league filter, selected team, view) |
| `config.ts` | settings the team may still change |
| `copy.ts` | all user-facing text |
| `layout.ts` | where each team mark sits in Chart and Map mode |
| `heat*.ts`, `regions.ts` | the map's heat surface (painted in a web worker) and region stats |
| `storylines.ts`, `teamFacts.ts`, `hints.ts` | storyline chips, facts for the team panel/page, first-time hints |
| `components/Arena.tsx` | the full-screen stage: every team as a logo mark, Chart / Map toggle |
| `components/Dock.tsx`, `TeamPage.tsx` | team panel along the bottom; full team page at `/team/<id>` |
| `components/Pillars.tsx`, `TrackRecord.tsx` | "Why this score?" bars; past predictions vs results |
