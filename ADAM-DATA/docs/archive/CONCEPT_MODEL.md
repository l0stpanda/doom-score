# One doom model for every league: the shared concept model

Status: **specification written 2026-12-03, before any of the new measures below was computed.** Results are added
at the end; any later change is a dated amendment.

## Why

Every league's doom score must mean the same thing and be explained to users the same way. Until now MLB used
standing only (B1) and NHL an elastic net on its own feature list, and a separate MLB concept model was
pre-registered (`docs/MLB_MEASURES_PREREG.md`). That model is **not used**: it measured some concepts in MLB-only
ways (value-weighted, debut-based) that no other league can copy. Instead, every league is fitted with the same
model on the same list of concepts, each measured by one portable definition. A concept with little effect in a
league stays in and is shown as "checked, barely moves doom".

## The concept list (shared by MLB, NHL, NBA, NFL, WNBA, PWHL)

Column names follow the WNBA/PWHL dataset (`origin/ben`, `BEN-DATA/README.md`) wherever it has the concept, so the
leagues merge column for column. Every measure is for team-season t, known by the prediction moment, then turned
into a within-league-season percentile (`_lpct`, D59). Flags stay 0/1.

| Concept (user-facing name) | Column | Definition | MLB | NHL |
|---|---|---|---|---|
| Current standing | `win_pct_percentile` | Percentile of win % (NHL points %) | yes | yes |
| Recent record | `win_pct_trailing_3_seasons_lpct` | Mean win % over t-2..t | yes | yes |
| Scoring margin | `margin_per_game_lpct` | (For - against) / games | runs | goals |
| Luck | `luck_lpct` | Win % - Pythagorean win % | yes | yes |
| Underlying strength | `strength_underlying_lpct` | The league's best record-free measure of team quality | BaseRuns margin per game | Corsi % (2008+) |
| Roster age | `age_playtime_weighted_lpct` | Age at season midpoint (MLB Jul 1 t, NHL Jan 1 t+1), weighted by playing time | PA + BF | time on ice |
| Youth | `age_share_playtime_under_25_lpct` | Share of playing time from players under 25 at the midpoint | PA + BF | time on ice |
| Star reliance | `conc_top3_of_top10_production_lpct` | Top 3 players' share of the top 10's production | runs above replacement (positive part) | points |
| Roster continuity | `cont_share_playtime_from_returning_lpct` | Share of season-t playing time from players who played for the franchise in t-1 (0 in a first season) | PA + BF | time on ice |
| Incoming talent | `draft_n_round1_picks_lpct` | Picks within the first N overall (N = teams in the league) in the draft held in calendar year t | June of t | June of t |
| Money | `fin_payroll_vs_league_lpct` | Payroll / league-season mean | Opening Day payroll (Cot's) | not measured (no data) |
| Front office: GM | `gm_tenure_lpct`, `personnel_lead_vacant` | GM tenure at the prediction moment; 1 if no GM | yes | yes |
| Front office: coach | `coach_tenure_lpct` | Consecutive seasons as season-end manager/coach | yes | yes |
| Context | `short_season`, `seasons_of_history` | Shortened-season flag; franchise seasons available | yes | yes |

Production for star reliance uses each league's standard all-round measure: MLB runs above replacement as defined in
`docs/MLB_MEASURES_PREREG.md` (hitting linear weights + pitching FIP, replacement level included); NHL points
(PWHL uses points, WNBA Win Shares).

Replaced by the portable versions: `roster_age_weighted_lpct`, `star_concentration_lpct`, `draft_capital_lpct`,
`underlying_quality_lpct` / `baserun_margin_lpct` (now one column), `spending_lpct` (renamed). Dropped:
`second_half_margin_lpct` (needs game logs no other league has).

## Model and test (identical for every league)

- Elastic net on all concept columns the league measures (project grid, inner time split), walk-forward: season T
  trained on seasons <= T-3; same test seasons as before (MLB 2008-2023, NHL 2013-2022). Missing values: training
  median + indicator. Same p_doom75, conformal intervals, horizon paths and drivers as the shipped export.
- **The concept model is the doom score in every league; there is no model selection step.** Comparisons are
  diagnostics for the final evaluation: B1 (standing only) and the previously shipped model, with the moving-block
  bootstrap (blocks of 3, 2,000 draws, seed 2026). If the concept model is worse than B1 beyond noise in a league,
  that is reported, not hidden.
- Diagnostics: rank correlation and MAE per test season, AUC and Brier for doom >= 75, interval coverage,
  correlation of doom with current standing, teams per scatter quadrant (standing 50 / doom 50), coefficient sign
  stability per concept across folds.

## MLB exploration ("is there deeper signal in baseball?"), reported but not used to change the model

Candidate baseball measures per concept are screened as B1 + measure on the first half of the MLB test seasons
(2008-2015) and checked on the second half (2016-2023). A candidate counts as a finding only if its gain is positive
in both halves. Findings can enter the model only through the league-specific "underlying strength" slot, and only
by a dated amendment. Candidates: 3-season BaseRuns margin, value-weighted age, share of value from returning
players, top-3 share of playing time, draft slot value, second-half run margin, payroll.

## Amendment 1 (2026-12-04): no missing-data indicator for front-office gaps

Found in the first run's drivers: MLB front-office data (GM tenure, GM vacancy) is missing for the Reds in every
season 2009-2026 and for the Marlins in most seasons (a gap in the Wikipedia source). The "GM status unknown"
indicator therefore acted as a Reds/Marlins identity flag and moved 13 MLB team-seasons by 3+ doom points (Reds 2023:
+10.7). Front-office gaps now get the training median only, with no indicator (`NO_INDICATOR` in
`src/pipeline.py`). Structural gaps (NHL Corsi before 2008, continuity in the first data season) keep theirs.
The better long-term fix is to fill the missing front-office tenures from a second source.

## Results (2026-12-04, after Amendment 1)

Backtest (out of sample; `reports/concept_eval_metrics.csv`, bootstrap differences in brackets, 80% interval):

| | MLB (2008-2023) | NHL (2013-2022) |
|---|---|---|
| Rank correlation (Spearman) | 0.433 | 0.589 |
| vs. standing only (B1) | +0.019 [-0.041, +0.074] | +0.069 [+0.033, +0.139] |
| vs. previously shipped model | same as B1 (B1 was shipped) | -0.019 [-0.045, -0.003] |
| Mean absolute error (doom points) | 18.47 (B1 18.47) | 16.19 (previous 15.91) |
| 80% interval coverage | 82% | 80% |
| Correlation of forecast with standing | -0.84 (B1 -0.99) | -0.85 |
| Teams off the diagonal (Cliff ahead + Rising) | 13% (B1 1%) | 17% |

Reading: in MLB the concept model ties standing-only on accuracy and is no longer a copy of the standing. In NHL it
is clearly better than standing-only but slightly worse than the old NHL-specific list, the price of using portable
definitions. MLB's forecast is driven mostly by underlying strength (BaseRuns, nonzero in 16/16 folds); NHL's is
spread across margin, strength, record, age, youth, star reliance, draft and coach tenure.

MLB exploration (`reports/mlb_exploration.csv`): BaseRuns margin, second-half run margin and value-weighted age
improved on standing in both halves; second-half margin needs game logs, so it is context only.

## Published scale (2026-12-04): same layout as WNBA/PWHL

`scripts/make_outputs.py` turns the 3-season forecast into Ben's scale: `doom_score = 100 x Phi(z)`, z within
league-season, clipped to 1-100; eight pillars in SD units that add up to z. Pillar shares: MLB Record 74%,
Finances 8%, Context 8%, Age 7%; NHL Record 66%, Age 15%, Star dependence 6%. Both leagues span 1-99 with SD about
30, like WNBA (SD 32) and PWHL (SD 29). Correlation of score with standing: MLB -0.89, NHL -0.88 (WNBA and PWHL
-0.88). The forecast itself still predicts 3 seasons; Ben's predicts the next one (open decision for the group).
