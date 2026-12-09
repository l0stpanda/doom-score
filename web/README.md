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

### Missing WNBA/PWHL map locations

`data/team_locations.csv` supplies only geographic metadata for the 15 WNBA and 12 PWHL teams already in the scores file. The team names/IDs are preserved from the model exports. Coordinates and region assignments reuse the established city/metro points in `ADAM-DATA/map/data_src/region_anchors.csv`; these are representative city points, **not verified arena entrances or exact home-venue coordinates**. Team-market references are the [WNBA directory](https://www.wnba.com/teams) and [PWHL league guide](https://www.thepwhl.com/en/beginners-guide). `anchor_place` and `coordinate_basis` document each mapping in the supplemental CSV.

`scripts/team-locations.mjs` adds missing entries to the served `teams_current.csv` at build time. Existing upstream registry rows take precedence; duplicate IDs, unknown scored teams, invalid coordinates or region IDs fail validation. Adam/Ben/Leo source CSVs and model outputs are not edited. This does not change the palette, heat calculation, legend, labels or model; the existing heat naturally includes the newly located teams. To update a future venue/market, edit only the supplemental location row or provide an upstream registry entry.

### Most recent observed season (December 8 update)

Build-time `scripts/recent-records.mjs` adds display-only `recent_*` fields to the served current scores CSV. NBA/NFL use `raw_current_standing_lpct`, `current_standing_lpct`, `season` and `snapshot_cutoff` from the matching team-season in `LEO-DATA/doom_nba_nfl_csv/LEO-DATA/website_concepts.csv` (currently through December 3). NHL uses actual wins divided by games from `ADAM-DATA/data/nhl_live_standings.csv` (currently December 8), with chart percentiles recalculated from that same win rate. NHL points percentage is preserved in its source exports but is not relabeled as win rate. All leagues display win rate. PWHL data/model are unchanged; PWHL, WNBA and MLB use the latest completed season, and expansion estimates are not labeled as observed records.

`recent_win_pct` and `recent_standing_pct` supply both the displayed rate and chart position/quadrants. `recent_record_season`, `recent_record_as_of`, `recent_record_kind` and `recent_record_metric` explain the timing and metric on team pages, cards and tooltips. Original `last_season_win_pct`, `standing_pct`, model scores, drivers and historical records remain untouched. This uses saved snapshots; it does not fetch newer live games or refit models. The NBA/NFL sync fails on a missing/mismatched snapshot rather than silently calling an older record current.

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
