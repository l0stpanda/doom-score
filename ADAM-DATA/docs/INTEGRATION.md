# Integrating with Ben and Leo

State on 2026-12-04, checked against the branches on GitHub (`l0stpanda/doom-score`).

## Who has what

| Person | Leagues | Folder | Status |
|---|---|---|---|
| Adam | MLB, NHL | `ADAM-DATA/` (branch `adam`, not yet on `main`) | Scored, 2008+ backtest, every season; map and scatter |
| Ben | WNBA, PWHL | `BEN-DATA/`, `BEN-MODELS/` (on `main`) | Scored, current season only (`BEN-MODELS/doom_scores_current.csv`) |
| Ben | website | `web/` (on `main`) | React + Vite + TypeScript stub on Vercel: reads one CSV, prints a table |
| Leo | NBA, NFL | `LEO-DATA/` (branch `leo`, 1 commit) | Team-season data only (`doom_nba_nfl_team_seasons_enriched.csv`), no model |

## One shared scale, two methods

Both models publish the same thing: a **1-100 doom score** (`100 x Phi(z)` within league, 50 = league average) and
**eight pillars** (Record, Rebuild, Continuity, Finances, Age, Star dependence, Context, Contracts) in SD units.
`exports/doom_scores_all_leagues.csv` holds all four leagues in one schema (`docs/FRONTEND_DATA.md`), including both
pillar views for Ben's leagues, computed from his own notebook (`scripts/ben_both_pillars.py`, which checks that it
reproduces his published scores exactly).

How the methods differ (and what is still open) is in `docs/MERGE_DECISIONS.md`. The main difference is the horizon:
Ben forecasts next season, Adam three seasons; both horizons are published for MLB and NHL.

## Concept mapping across leagues

| Concept | Adam (MLB, NHL) | Ben (WNBA, PWHL) | Leo (NBA, NFL), from his file |
|---|---|---|---|
| Current standing | `win_pct_percentile` | `prev_win_pct` | `win_pct_percentile` |
| Scoring margin | `margin_per_game_lpct` | `prev_margin` | `point_diff_per_game` |
| Recent record, luck, underlying strength | yes | no | recent record only |
| Age, youth | `age_playtime_weighted`, `age_share_playtime_under_25` | same names | none |
| Star reliance | `conc_top3_of_top10_production` | same name (+ playtime version) | none |
| Continuity | `cont_share_playtime_from_returning` | `cont_share_prior_playtime_retained` | none |
| Draft | `draft_n_round1_picks` | same name (+ picks vs average, best pick) | `draft_picks_used` |
| Finances | payroll / league mean (MLB) | cap hit / cap, guaranteed share (WNBA) | `cap_space_pct` |
| Contracts | none | share signed past next expiry | none |
| Context | front office, short season, history | expansion, relocation, roster without stats | personnel tenure |

## Getting everything onto `main`

- `ben` is already merged into `main` (PR #2). Nothing to do.
- `leo` merges into `main` cleanly (adds his CSV, a `.DS_Store` and a `dummy.txt`; drop the `.DS_Store`).
- `adam` has **one conflict**: `.gitignore` exists on both sides (main: `.vercel`, `.env*`). Resolve by keeping both
  sets of lines. Commit the uncommitted work on `adam` first (it includes `data/concept_measures.csv`, which the model
  needs and cannot be rebuilt without Adam's raw data).
- Use a merge commit, not squash, so tags `adam-full-pipeline` and `adam-map-full` keep making sense.

## Connecting the data to Ben's website

`web/scripts/sync-data.mjs` copies CSVs from the repo into `web/public/data/` before every `dev` and `build`. To serve
all four leagues, add one path to its list:

```js
const files = ['BEN-MODELS/doom_scores_current.csv', 'ADAM-DATA/exports/doom_scores_all_leagues.csv']
```

Two Vercel consequences: the project's Root Directory is `web`, so **"Include files outside the root directory"
must stay on** (the sync script reads `../BEN-MODELS` and `../ADAM-DATA`), and an "ignored build step" limited to
`web/` would skip deploys when only the data changes. `web/src/data.ts` splits rows on commas without handling quotes;
`doom_scores_all_leagues.csv` has no quoted fields, but use a real CSV parser (e.g. d3-dsv) before adding files with
text columns (driver labels, record strings).

## What each person sends, and how it gets in

- **Ben:** nothing new. When his notebook changes, Adam reruns `scripts/ben_both_pillars.py` then
  `scripts/make_outputs.py` (under 2 minutes). Better long term: Ben adds `drive_*` columns to his own export (the
  formula is in that script) so nothing depends on rerunning his notebook here.
- **Leo:** a model for NBA/NFL on the same scale. Minimum: one CSV with `league, team_id, team_name, season,
  doom_score, last_season_win_pct, expansion` and the eight pillar columns (Ben's file layout); `standing_pct` and
  `drive_*` if possible. For the map: `docs/SCORES_FORMAT.md` (`map/add_scores.py` validates and matches team names).
  Until then NBA/NFL can appear on the map only as labelled demo data (`docs/DEMO_GUIDE.md`).
- **Adam:** `python src/export_dashboard.py` only when the model or data change, then `python scripts/make_outputs.py`.

## Map and scatter (Adam's tooling)

The map (`map/`, built into `dashboard/index.html`) and the Plotly scatter (`dashboard/doom_scatter.html`) are
working prototypes for MLB/NHL (and demo NBA/NFL). They are not part of Ben's site. Reusable pieces for the site:
the heat renderer (`map/src/heat.js`, `heat_cache.js`), region geometry (`map/data/regions.topo.json`,
`map/data/team_regions.csv`), the team registry with coordinates for MLB, NHL, NBA, NFL (`map/data/team_registry.csv`,
`team_locations.csv`), and the palette (`map/data/palette.json`). WNBA and PWHL are not in the registry yet
(`docs/ADD_A_LEAGUE.md`).
