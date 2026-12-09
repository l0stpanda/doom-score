# How the MLB and NHL doom score is made

One page from raw data to the published number. Paths are relative to `ADAM-DATA/`. Decision numbers (D…) are in
`docs/DECISIONS.md`; the dated specification and amendments are in `docs/archive/CONCEPT_MODEL.md`.

## 1. What the score means

- **Standing** in a season = the team's percentile within its league by win % (NHL points %): worst 0, best 100.
  Ties take the average rank: `(rank - 1) / (n - 1) x 100` (D10, D59).
- **Doom (the forecast target)** = 100 - the team's average standing over its **next three seasons**. 0 = top of the
  league all three years, 100 = bottom. Doom >= 75 = bottom quarter on average (18% of team-seasons).
- **Doom score (what users see)** = the forecast compared with the rest of the league that season, on Ben's scale:
  `z` = (forecast - league mean) / league SD, `doom score = 100 x Phi(z)`, clipped to 1-100. 50 = league average,
  84 = one SD more doomed, 16 = one SD less. Every league always has teams on both sides of 50.
- **Prediction moment:** end of season t (MLB Nov 15; NHL Jun 15 of t+1). Only information known by then is used.
- A **1-season version** (next season only, Ben's horizon) is published beside it: `doom_score_1yr`.

## 2. Data

| | MLB | NHL |
|---|---|---|
| Team-seasons | 2000-2026 (810) | 2005-06 to 2025-26 (644) |
| With a known 3-season outcome | 2000-2023 | 2005-06 to 2022-23 |
| Backtest (out-of-sample) seasons | 2008-2023 (480 rows) | 2013-14 to 2022-23 (308 rows) |
| Live seasons | 2024-2026 | 2023-24 to 2025-26 |

Sources: MLB Stats API (standings, players, draft, managers, team totals), NHL stats and web APIs (standings,
players, bios, draft), Wikipedia (GM and coach tenures), MoneyPuck (NHL Corsi, 2008+), Cot's Contracts (MLB payroll).
One `franchise_id` per club through moves and renames.

| File | What | Rebuild |
|---|---|---|
| `data/mlb_nhl_model_slim.csv` | Team-season table: standings, record features, front office, payroll | from raw data, tag `adam-full-pipeline` |
| `data/concept_measures.csv` | Player-based concept measures (age, youth, star reliance, continuity, draft) | `scripts/build_concept_measures.py` (needs `data/raw/`, local only) |

`data/raw/` is git-ignored and exists only on Adam's laptop. Everything after these two CSVs runs from a clean clone.

## 3. The concepts (same list in every league)

Every feature is a within-league-season percentile (`_lpct`), so units never cross leagues. Column names follow Ben's
WNBA/PWHL dataset where he has the concept.

| Concept | Column | MLB measure | NHL measure | Pillar |
|---|---|---|---|---|
| Current standing | `win_pct_percentile` | win % | points % | Record |
| Recent record | `win_pct_trailing_3_seasons_lpct` | mean win %, t-2..t | same | Record |
| Scoring margin | `margin_per_game_lpct` | run differential / game | goal differential / game | Record |
| Luck | `luck_lpct` | win % - Pythagorean win % | same | Record |
| Underlying strength | `strength_underlying_lpct` | BaseRuns run margin / game | Corsi % (2008+) | Record |
| Incoming talent | `draft_n_round1_picks_lpct` | picks in the first N overall (N = teams), June draft of t | same | Rebuild |
| Roster continuity | `cont_share_playtime_from_returning_lpct` | share of PA + BF from players on the team in t-1 | same, time on ice | Continuity |
| Money | `fin_payroll_vs_league_lpct` | Opening Day payroll / league mean | **not measured** | Finances |
| Roster age | `age_playtime_weighted_lpct` | age Jul 1, weighted by PA + BF | age Jan 1, weighted by TOI | Age |
| Youth | `age_share_playtime_under_25_lpct` | share of PA + BF from under-25s | same, TOI | Age |
| Star reliance | `conc_top3_of_top10_production_lpct` | top 3's share of the top 10's runs above replacement | same, points | Star dependence |
| Front office | `gm_tenure_lpct`, `personnel_lead_vacant`, `coach_tenure_lpct` | GM tenure, no GM, manager tenure | same, head coach | Context |
| Context | `short_season`, `seasons_of_history` | 2020 flag; seasons of data | 2012-13, 2019-20, 2020-21 | Context |

Known limits: NHL traded skaters have one combined season line, counted in full for each team. First data seasons
have no continuity (filled with the median plus a flag). MLB front-office data is missing for the Reds (2009-2026)
and most Marlins seasons; those get the median with **no** flag (Amendment 1: the flag had become a team identity).

## 4. The model

- **Elastic net per league** (`src/pipeline.py`): median fill (+ indicator for structural gaps), z-score on training
  seasons, then an elastic net tuned by an inner time split (15 penalties x 6 mixes). The coefficient signs are
  learned, not fixed.
- **Walk-forward backtest:** season T is predicted by a model trained only on seasons <= T-3 (the last outcomes fully
  known at T). Live seasons use every labelled season.
- **Outputs per team-season** (`src/export_dashboard.py`): 3-season forecast; 80% range (split-conformal on past
  errors); `p_doom75`, the chance doom ends >= 75 (L1 logistic), shown as Low < 10%, Moderate 10-30%, High 30-50%,
  Very high >= 50%; a projected path of next three standings (one model per horizon); the next-season forecast
  (horizon 1 model); **drivers** = coefficient x standardized value, exact for a linear model.
- **In-season update, NHL only** (D118, `scripts/make_outputs.py: inseason`): once a season is under way, the current
  forecasts become `a x June forecast + b x (100 - points % percentile so far) + c`. a, b, c are fitted on the
  backtest rows against what happened, with every past season's standings at the same share of the season
  (`data/nhl_inseason_history.csv`; `scripts/fetch_nhl_live_standings.py` refreshes both files). Walk-forward at about
  30 games: next season 0.78 vs 0.55 for the June forecast (9 of 9 seasons better), 3 seasons 0.74 vs 0.66 (5 of
  5). The update is applied at 0.4 strength (D119, `INSEASON_STRENGTH`): the published weights at Dec 2026 are next season
  0.80 x June + 0.25 x so far (accuracy 0.74), 3 seasons 0.91 x June + 0.13 x so far. The
  so-far term is added to Record through Current standing and the other drivers scale by a, so pillars still sum
  to z. The June forecast stays in `doom_pred`; the published one is `doom_pred_now`.
- **Standardization and pillars** (`scripts/make_outputs.py`): the 1-100 doom score above, and two pillar views in SD
  units, + = more doomed:
  - `drive_<pillar>`: the pillar's summed driver contributions, centred within league-season and divided by the
    league-season SD of the forecast. **They add up exactly to z.** Answers "what moved the score".
  - `stand_<pillar>`: Ben's definition. Weighted average of the pillar's concept values, each a within-league-season
    z-score pointed toward doom by a fixed direction; weights = Ben's formula (1% floor + importance share).
    Answers "where the team stands". These do not add up to anything.

## 5. Results (out-of-sample backtest)

| | MLB 2008-2023 | NHL 2013-2022 |
|---|---|---|
| Rank correlation with actual 3-season doom (mean per season) | **0.433** | **0.589** |
| Standing only (B1) | 0.414 | 0.519 |
| Gain over B1 (80% bootstrap interval) | +0.019 (-0.041, +0.074): a tie | +0.069 (+0.033, +0.139): better |
| Previous shipped model | = B1 | 0.607 (old NHL-only feature list; -0.019, slightly better than the concept model) |
| Mean absolute error, doom points | 18.47 (B1 18.48) | 16.19 (B1 17.11) |
| AUC for doom >= 75 / Brier (base rate) | 0.731 / 0.139 (0.151) | 0.790 / 0.143 (0.167) |
| 80% range: coverage / half-width | 82% / +-30 | 80% / +-25 |
| Correlation of forecast with current standing | -0.84 (B1 -0.99) | -0.85 |
| Off-diagonal teams (good now and doomed, or bad now and safe) | 13% (B1 1%) | 17% |

**1-season version** (next-season standing, same seasons): rank correlation MLB 0.522 (standing only 0.495), NHL
0.525 (0.485). For comparison, Ben's WNBA held-out correlation is 0.57 (record only 0.48), on far fewer seasons.

**What drives it.** MLB: underlying strength (BaseRuns) dominates (5.2 doom points on average, kept in 16 of 16
folds); everything else is small. NHL: spread across scoring margin, recent record, strength, current standing, age
(older = more doomed), youth, star reliance, coach tenure and draft. Pillar shares of the 3-season score: MLB Record
74%, Finances 8%, Context 8%, Age 7%; NHL Record 66%, Age 15%, Star dependence 6% (`exports/pillar_weights_mlb_nhl.csv`).

**MLB exploration** (`reports/mlb_exploration.csv`): of seven baseball-specific candidates, only BaseRuns margin
(now the "underlying strength" measure), second-half run margin and value-weighted age improved on standing in both
halves of the test seasons. Second-half margin needs game logs no other league has, so it is context only.

Diagnostic files: `reports/results_summary.csv`, `reports/concept_eval_*.csv`, `reports/concept_driver_size.csv`,
`reports/figures/concept_*.png`, `reports/figures/pillars_{drive,stand}_*.png`.

## 6. Limitations

- **Wide uncertainty:** typical error 16-19 doom points. A few points of difference is noise.
- **Few independent test seasons** (16 MLB, 10 NHL), and neighbouring seasons share future seasons.
- **In-season NHL scores are partly known already:** the next-season target includes the ~30 games behind the
  update, so part of its gain is mechanical. At full strength the score tracked the standings almost exactly
  (correlation -0.97), hence the 0.4 strength (D119: -0.85, as the other leagues).
- **The score is relative:** it ranks teams within their league. A 50 is not "safe".
- **MLB barely beats standing alone**; the gain is the spread (fewer teams locked to the diagonal), not accuracy.
- **NHL has no payroll**; Contracts is not measured in either league.
- **"Very high" band is almost empty** (forecasts are pulled to the middle).
- **Live seasons** are not strictly out-of-sample: their training outcomes overlap their futures.

## 7. How the work evolved (for the final evaluation)

1. Baselines and model selection (Nov 2026; `docs/archive/RESULTS_2026-11_model_selection.md`,
   `notebooks/doom_model_selection.ipynb`): MLB shipped standing only, NHL an elastic net on its own 13 features.
2. MLB-specific measures pre-registered and tested (`docs/archive/MLB_MEASURES_PREREG.md`): +0.026, not beyond noise;
   not shipped because the measures were MLB-only.
3. Shared concept model (Dec 2026; `docs/archive/CONCEPT_MODEL.md`): one portable concept list for every league, so
   every score means the same thing; MLB's scatter no longer collapses onto a line.
4. Ben's scale and pillars adopted (`scripts/make_outputs.py`), both pillar views and both horizons published so the
   group can choose (`docs/MERGE_DECISIONS.md`).
