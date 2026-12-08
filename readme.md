# Doom Score

How doomed is each team? A 1-100 score per team (50 = league average, higher = more doomed) for MLB, NHL, WNBA,
PWHL, and later NBA and NFL, shown on a website with a chart (record now vs doom) and a regional map.

Site: https://doom-score-doom-score.vercel.app (redeploys on every push to `main`).

| Folder | Owner | What |
|---|---|---|
| `ADAM-DATA/` | Adam | MLB + NHL model, the all-leagues export the site reads, Doom Map prototype. Start at `ADAM-DATA/README.md` |
| `BEN-DATA/` | Ben | WNBA + PWHL team-season datasets; columns in `BEN-DATA/README.md` |
| `BEN-MODELS/` | Ben | `01_explore` (what predicts a bad season), `02_doom_model` (the WNBA/PWHL score, writes `doom_scores_current.csv`), `03_elastic_net_experiments` (17 model variants; none beat 02) |
| `LEO-DATA/` | Leo | NBA + NFL data and model. Start at `LEO-DATA/doom_nba_nfl_csv/README.md`; the site reads `LEO-MODELS/exports/` |
| `web/` | Ben | The website (React + Vite, on Vercel). Start at `web/README.md` |

- Data for the site, all leagues in one file: `ADAM-DATA/exports/doom_scores_all_leagues.csv`
  (columns: `ADAM-DATA/docs/FRONTEND_DATA.md`). WNBA/PWHL rows get there via `ADAM-DATA/scripts/ben_both_pillars.py`;
  NBA/NFL rows are appended from `LEO-DATA` at build time by `web/scripts/sync-data.mjs`.
- Open decisions between the models: `ADAM-DATA/docs/MERGE_DECISIONS.md`.
- How the pieces fit and how to merge: `ADAM-DATA/docs/INTEGRATION.md`.
