# Doom Score

How doomed is each team? A 1-100 score per team (50 = league average, higher = more doomed) for MLB, NHL, WNBA,
PWHL, and later NBA and NFL, shown on a website with a scatter (record now vs doom) and a regional map.

| Folder | Owner | What |
|---|---|---|
| `ADAM-DATA/` | Adam | MLB + NHL model, the all-leagues export the site reads, Doom Map and scatter prototypes. Start at `ADAM-DATA/README.md` |
| `BEN-DATA/`, `BEN-MODELS/` | Ben | WNBA + PWHL data and model (`BEN-MODELS/02_doom_model.ipynb`, `doom_scores_current.csv`) |
| `LEO-DATA/` | Leo | NBA + NFL team-season data |
| `web/` | Ben | The website (React + Vite, deployed on Vercel) |

- Data for the site, all leagues in one file: `ADAM-DATA/exports/doom_scores_all_leagues.csv`
  (columns: `ADAM-DATA/docs/FRONTEND_DATA.md`).
- Open decisions between the models: `ADAM-DATA/docs/MERGE_DECISIONS.md`.
- How the pieces fit and how to merge: `ADAM-DATA/docs/INTEGRATION.md`.
