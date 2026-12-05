# Rigor check: "Doom Viz: Build Plan (fake data first)", Dec 3, 2026

Checked on 2026-12-04 against the repo, all branches on GitHub (`l0stpanda/doom-score`) and the current model
outputs. Verdicts: **OK** (true now), **Changed** (true when written, not any more), **Wrong**, **Gap** (missing).

## The three things that change the plan

1. **A site already exists on `main`.** Ben pushed `web/` on Dec 3-4 (commits "web", "vercel setup"): React 19 +
   Vite + TypeScript, `web/vercel.json` (framework vite, SPA rewrites), and `web/scripts/sync-data.mjs`, which copies
   `BEN-MODELS/doom_scores_current.csv` into `web/public/data/` before every build. The plan proposes SvelteKit in a new
   `site/` folder and does not mention it. Decision 1 is now "keep React + Vite or switch".
2. **Real scores exist for four leagues**, not zero. MLB and NHL (Adam: every season, backtested) and WNBA and PWHL
   (Ben: current season) are scored on the same 1-100 scale with the same pillars
   (`ADAM-DATA/exports/doom_scores_all_leagues.csv`). Only NBA and NFL lack a model; Leo has their data.
3. **The score changed meaning after the plan was written.** It is now a 1-100 league-relative score (50 = league
   average), not the 0-100 "100 minus average percentile" forecast, and its horizon (1 or 3 seasons) is an open
   decision (`docs/MERGE_DECISIONS.md`). The plan's `latest.json` example (`"doom": 52.5, "lo80": 27.3`) uses the old scale.

## Claim by claim

| Plan says | Check | Verdict | Fix |
|---|---|---|---|
| All three branches merge into `main` with no conflicts | `git merge-tree`: `ben` already merged (PR #2); `leo` clean; `adam` conflicts on `.gitignore` (add/add) | **Changed** | Resolve by keeping both files' lines; trivial |
| Ben's PR deletes `BEN-DATA/doom_index/` and `agents.md` | Already merged in PR #2 | **Changed** | Drop merge step 1 |
| `adam` → `main` is 38 commits; tags `adam-full-pipeline`, `adam-map-full` | 38 commits; both tags exist | OK | Commit the uncommitted model work first, including `data/concept_measures.csv` (the model needs it; it can't be rebuilt without Adam's raw data) |
| Leo's branch adds his CSV and a `.DS_Store` | Yes, plus `dummy.txt` | OK | |
| Delete or archive `cleanup/pre-cross-league` | Exists; so does `origin/dev` (not mentioned) | **Gap** | Decide on `dev` too |
| SvelteKit, new `site/` folder | `web/` (React + Vite) already deployed by Ben | **Changed** | Recommend keeping React + Vite in `web/`: same static output, already set up, and the plan's own rule picks React "for familiarity". Shared selection: one React context or a small store (zustand); d3 for scales and geo works the same |
| Prerender ~190 team pages | Current teams: 30 + 32 + 30 + 32 + 15 + 12 = **151**. Vite SPA with the existing rewrite serves `/team/...` client-side | **Wrong** (count); prerender optional | No prerender needed for a class project |
| Site reads committed JSON from a Python pipeline | Ben's site reads CSV copied at build time by `sync-data.mjs` | **Changed** | Pick one. Simplest: keep CSV + sync, add `ADAM-DATA/exports/doom_scores_all_leagues.csv` to its list (`docs/INTEGRATION.md`) |
| Vercel: Root Directory `site`, "Include files outside root" **off**, ignored build step `git diff --quiet HEAD^ HEAD -- .` | `sync-data.mjs` reads `../BEN-MODELS` (and would read `../ADAM-DATA`) | **Wrong** with the current site | Either keep "outside root" **on** and widen the ignored step to the data folders, or commit the data inside `web/public/data/` and keep the plan's settings |
| Vercel import by the repo owner | Ben committed "vercel setup" Dec 4 | **Changed** | Check whether the project already exists before importing again |
| League states: MLB/NHL/NBA/NFL scored (demo), WNBA data only, PWHL not scored | Real: MLB, NHL, WNBA, PWHL scored; NBA, NFL data only (Leo) | **Changed** | Fake data needed only for NBA/NFL (scores), plus history for WNBA/PWHL if the history view needs it |
| `latest.json` row: `doom`, `lo80/hi80`, `band`, `p_doom75`, `drivers_up/down`, `proj` | Range, band, `p_doom75`, driver text and projected path exist **only for MLB/NHL** (and only for the 3-season forecast). Ben has pillars, no drivers | **Gap** | Make pillars (`stand_*`, `drive_*`) the cross-league explanation; treat range, band, drivers, path as optional per league (the per-league optional-column rule in `docs/SCORES_FORMAT.md` already works this way) |
| Scores format = `SCORES_FORMAT.md`, `doom_pred` = 100 - mean percentile | `doom_pred` in the map's score files is now the 1-100 doom score | **Changed** | Updated in `docs/SCORES_FORMAT.md` |
| Comparables computed by the pipeline from doom, win % and known `actual_doom` | Only MLB/NHL have history with outcomes. Adam's comparables match on the concept profile, not just doom and win % | **Gap** | Show comparables only where history exists; reuse `dashboard/data/comparables.csv` for MLB/NHL |
| Optional `stats` CSV, hand-made | Standings already exist in every league's data (Adam's predictions, Ben's `perf_win_pct`, Leo's `win_pct`) | OK, easier than stated | Generate it; don't hand-enter |
| Registry for all six leagues by hand | MLB, NHL, NBA, NFL already have cities, coordinates, regions by season (`ADAM-DATA/map/data/team_registry.csv`) | **Changed** | Only WNBA + PWHL (27 teams) and team colours need hand entry |
| `map.js` is one 975-line function; heat renderer ~260 lines | 975 lines; `heat.js` 157 + `heat_cache.js` 102 | OK | |
| Reuse heat renderer, palette, region assignment; drop logos | Files exist as named (`map/src/heat*.js`, `map/data/palette.json`, `map/build/team_regions.mjs`, `regions.mjs`) | OK | |
| `git mv` map build files into `pipeline/` and `data/` | `map/build_map.py`, `demo.py`, `add_scores.py` and the docs use those paths | Risky | Don't move. Have the site read exported files (copy step), keep `ADAM-DATA/map` as the producer |
| `check_no_demo.py` blocks demo data | Exists (`map/check_no_demo.py`) | OK | |
| Pushback 2: x-axis = win % percentile within league | Matches the data (`standing_pct`) | OK | |
| Pushback 3: put the y line at league median doom | The score is z-based, so 50 is the league mean and close to the median by construction | **Resolved by the new scale** | Line at 50. Band disagreement remains: bands exist only for MLB/NHL; MERGE_DECISIONS decision 6 proposes score-based bands for all leagues |
| Pushback 1: the map's takeaway may not survive real data | The current map already says most regional differences are within chance | OK | Keep "Is doom regional?" |

## Revised order of work

1. Merge meeting: decide horizon, pillar view, bands (`docs/MERGE_DECISIONS.md`); everything is precomputed.
2. Merge `leo`, then `adam` (resolve `.gitignore`).
3. In `web/`: add the all-leagues CSV to `sync-data.mjs`, switch to a real CSV parser, build the scatter (x =
   `standing_pct`, y = chosen score column) and the team panel (pillars) first; both work for four leagues today.
4. Map: port the heat renderer and registry; add WNBA/PWHL to the registry.
5. NBA/NFL: demo data until Leo's model exists, labelled as the plan describes.
