# ADAM-DATA: MLB and NHL doom scores, map and scatter

**Doom score** (1-100): how a team's outlook compares with the rest of its league. 50 = league average, higher = more
doomed. MLB and NHL are scored here; WNBA and PWHL by Ben (`BEN-MODELS/`), on the same scale and pillars. Both a
3-season and a next-season version are published until the group picks one (`docs/MERGE_DECISIONS.md`).

## Start here

| You want to… | Read |
|---|---|
| Build the frontend | `docs/FRONTEND_DATA.md` (files, columns, design notes), then `exports/doom_scores_all_leagues.csv` |
| Brief a design agent | `docs/DESIGN_AGENT_BRIEF.md` (paste with FRONTEND_DATA.md and the build plan) |
| Decide things with Ben | `docs/MERGE_DECISIONS.md` (every option precomputed) |
| Merge branches, connect Ben's site, onboard Leo | `docs/INTEGRATION.md` |
| Understand how the score was made, and its diagnostics | `docs/MODEL.md` |
| Check the frontend build plan against the code | `docs/PLAN_REVIEW.md` |
| Why a choice was made | `docs/DECISIONS.md` (D-numbers) |
| Add another league's scores to the map | `docs/SCORES_FORMAT.md`, `docs/ADD_A_LEAGUE.md`, `docs/DEMO_GUIDE.md` |

## Commands (from `ADAM-DATA/`)

Setup once: `python -m venv .venv`, `.venv/Scripts/pip install -r requirements.txt -r map/requirements.txt`,
`cd map && npm ci` (macOS/Linux: `.venv/bin/`).

```
.venv/Scripts/python scripts/make_outputs.py            # ~1 min: scores, exports, figures, scatter, map (no refit)
.venv/Scripts/python scripts/make_outputs.py --no-map   # ~20 s: same without the map
.venv/Scripts/python src/export_dashboard.py --league NHL   # ~2-3 min: refit one league (model or data changed)
.venv/Scripts/python scripts/build_dashboard.py         # ~6 min: refit both + everything
.venv/Scripts/python scripts/ben_both_pillars.py        # ~2 min: refresh Ben's WNBA/PWHL rows (needs origin/ben or main)
.venv/Scripts/python src/evaluate.py                    # headline backtest metrics -> reports/results_summary.csv
.venv/Scripts/python scripts/concept_model_eval.py      # full diagnostics -> reports/concept_eval_*.csv
```

Pages (open in a browser, no server): `dashboard/doom_scatter.html` (scatter + team panel) and `dashboard/index.html`
(Doom Map). Both are git-ignored builds. `python map/demo.py` adds labelled fake NBA/NFL scores to the map.

## Layout

```
data/            mlb_nhl_model_slim.csv, concept_measures.csv (model inputs; raw/ is local-only and git-ignored)
src/             pipeline.py (features, model), export_dashboard.py (backtest + live fit), evaluate.py, build_comparables.py
scripts/         make_outputs.py (fast path), build_dashboard.py (full), ben_both_pillars.py, concept_model_*.py,
                 build_concept_measures.py + build_mlb_value_measures.py (from raw data), export_map_scores.py
exports/         what other people use: doom_scores_all_leagues.csv, doom_scores_mlb_nhl.csv, pillar weights, Ben's pillars
dashboard/data/  full model output per team-season (predictions, drivers, comparables, profile)
dashboard/       build_scatter.py -> doom_scatter.html; index.html (map build)
map/             Doom Map: build/ (Python + Node build steps), src/ (map.js, heat renderer), data/ (registry, regions, palette),
                 inputs/ (score files per league, leagues.csv)
reports/         diagnostics CSVs and figures for the final evaluation; map_derived/ (map calibration)
docs/            current docs; docs/archive/ = dated specs and earlier results (records, not instructions)
notebooks/       doom_model_selection.ipynb (Nov 2026 model selection); archive/
```

`scripts/archive/` and `reports/archive/` hold the rejected MLB-only model test (kept for the write-up).
