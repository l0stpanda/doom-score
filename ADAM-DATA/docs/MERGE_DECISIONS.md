# Decisions for the merge meeting (Adam + Ben)

Every option below is **already computed** and in `exports/doom_scores_all_leagues.csv`. Each decision only picks
columns or wording; nobody needs to recalculate anything. Record the choice in `docs/DECISIONS.md`.

Numbers: backtest (out-of-sample) unless marked. MLB/NHL from `docs/MODEL.md`; WNBA/PWHL from Ben's notebook
(`BEN-MODELS/02_doom_model.ipynb` on `main`).

## 1. Horizon: what the score forecasts

| Option | Columns | Leagues covered | Accuracy (rank correlation with what happened) |
|---|---|---|---|
| **A. Next season** | `doom_score_1yr`, `drive_1yr_*` | **all four** | MLB 0.52, NHL 0.53 (standing only 0.50 / 0.49); WNBA 0.57 (record only 0.48) |
| B. Next three seasons | `doom_score_3yr`, `drive_3yr_*`, `score_3yr_lo80/hi80` | MLB, NHL only | MLB 0.43, NHL 0.59 (standing only 0.41 / 0.52) |
| C. Both, labelled | all of the above | 3-season blank for WNBA/PWHL | |

Option B for WNBA/PWHL would need Ben to rebuild his outcome as a 3-season average (his data has 61 WNBA rows; a
3-season outcome leaves fewer). Leo's NBA/NFL file already has a 3-season outcome (`observed_doom_next_3_seasons`),
and a 1-season one follows from next season's `win_pct_percentile`, so either choice works for him. **Recommendation: A** for the shared headline (the only option where every league
has a score of the same meaning), with the 3-season view as an MLB/NHL extra if wanted. "Doom" then means "how bad
next season looks compared with the league".

Scatter spread under each (current season, correlation of score with standing): 1-season MLB -0.82, NHL -0.87, WNBA
-0.89, PWHL -0.89; 3-season MLB -0.77, NHL -0.89. Off-diagonal share in the backtest: 1-season MLB 12%, NHL 14%.

## 2. Pillar view in the team panel

| Option | Columns | Answers | Adds up to the score? |
|---|---|---|---|
| A. Where the team stands (Ben's) | `stand_*` | "How does this team compare on age, finances…" | no |
| B. What moved the score (Adam's) | `drive_1yr_*` or `drive_3yr_*` | "Why is the score high" | yes, exactly (sum = z) |
| **C. Both** | both | both | B does |

**Recommendation: C**, B as bars that sum to the score, A as a small "compared with the league" list underneath.
Both are computed the same way in all four leagues (Ben's side by `scripts/ben_both_pillars.py`, which reproduces
his published scores exactly).

## 3. Model method (for the write-up; nothing to recompute)

| | Ben (WNBA, PWHL) | Adam (MLB, NHL) |
|---|---|---|
| Directions | fixed in advance; wrong-way features get 0 | learned (sign can be either) |
| Weights | non-negative elastic net, 500 team resamples, share of importance + 1% floor | elastic net coefficients, refit per backtest season |
| Leagues | pooled (73 rows, 61 WNBA) | one model per league |
| Testing | hold out one league-season | walk-forward, 16 MLB and 10 NHL seasons |
| History | current season only | every season since 2008 / 2013 |

Decide only how to describe it: "two methods, same scale and pillars" is accurate.

## 4. Finances direction in the "where the team stands" view

Ben: payroll near the cap = more doomed (no room to add). Adam: higher payroll vs league = less doomed (resources;
MLB has no cap). Both are defensible for their leagues. **Recommendation:** keep each, and label the pillar per league
("near the cap" vs "spends less than the league"), or flip MLB's sign with one line in `STAND_DIRECTION`
(`scripts/make_outputs.py`).

## 5. Context pillar contents

Ben: expansion, relocation, roster without stats. Adam: front office tenure, GM vacancy, short seasons, seasons of
history. **Recommendation:** keep the name Context, list each league's contents in the panel's info text.

## 6. Uncertainty and bands

Only MLB/NHL have an 80% range and `p_doom75` bands (Low/Moderate/High/Very high), and only for the 3-season
forecast. **Options:** (a) show ranges only where they exist; (b) drop bands and colour by score: 1-15 very safe,
16-49 safer than average, 50-84 more doomed than average, 85-100 very doomed (cut at one SD either side of average). **Recommendation:
b** for a uniform cross-league display; keep the MLB/NHL range in the team panel.

## 7. Cross-league chart axes

x = `standing_pct` (0-100 within league, not raw win %: sports spread differently), y = doom score. Quadrant lines at
50/50 (both are league-relative, so 50 is the league middle by construction). Title: "compared with its own league".
**Recommendation:** adopt as is.

## 8. Expansion teams

Ben gives expansion teams the average debut record of past expansion teams. MLB/NHL have none in the live seasons.
**Recommendation:** keep, show an "expansion: estimated" tag (`expansion` column).

## After the meeting

Write the choices into `docs/DECISIONS.md`, then point the frontend at the chosen columns (`docs/FRONTEND_DATA.md`).
If option 1A wins, also set `doom_score_1yr` as the map's score (`scripts/export_map_scores.py`, one line).
