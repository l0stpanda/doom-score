# MLB measures: pre-registration (DRAFT)

Status: **binding as of 2026-12-03, written before any of these measures was computed** (decisions below made with
Adam the same day). Nothing below may change after the first backtest run except by a dated amendment at the end.

## Decisions on the concept list (2026-12-03)

Goal: a model that is good *and* explainable to fans. A concept fans ask about stays in the model even when its effect
may be near zero; "checked, barely moves doom" is shown to users as a finding.

- **Money:** kept (MLB payroll in the model; NHL shows "not measured"; NBA/NFL payroll vs cap later).
- **Roster continuity:** kept, as an approximation in every league (years since debut/draft).
- **Late-season form:** kept for MLB (`second_half_margin_lpct`, already built; seen once in M1b); planned for other leagues.
- **Dropped:** prospect pipeline (no NFL/NBA equivalent), future money committed (contract data in all leagues).
- **Deferred:** schedule strength (needs game logs we do not hold for NHL).

## Why

MLB doom uses current standing only (B1) because the all-concept model tied with it (0.404 vs 0.414 rank
correlation) and the old rule picked the simplest model. Several MLB concepts are measured by playing time, not
value. This test rebuilds them by value so every concept can be shown to users for MLB as it is for NHL.

## Measures (all from local raw data; no new data gathered)

All measures are for team-season t, from regular-season data of season t only (plus earlier drafts), then turned into
a within-league-season percentile as today (D59). Sources: `data/raw/mlb_player_stats` (per-player hitting and
pitching lines by team, 2000-2026), `mlb_people` (birth and debut dates), `mlb_draft` (pick numbers), `mlb_team_totals`.

| Concept | Measure | Definition | Expected: higher means |
|---|---|---|---|
| True strength | `baserun_margin_lpct` (exists) | BaseRuns runs scored minus allowed, per game | less doom |
| Star reliance | `star_value_share` | Top-3 players' share of the team's summed runs above replacement (RAR, negatives set to 0) | more doom (NHL showed the opposite; sign kept as hypothesised) |
| Roster age | `age_value_weighted` | Age on Jun 30 of t, weighted by each player's RAR (hitters and pitchers together) | more doom |
| Incoming talent | `draft_slot_value` | Sum over drafts t-2..t of v(pick) = exp(-0.03 x (pick - 1)) for every pick the team made (pick 1 = 1.0, pick 24 = 0.50, pick 70 = 0.13) | less doom |
| Incoming talent | `rookie_value_share` | Share of team RAR from players in their first two seasons since MLB debut | less doom |
| Roster continuity | `controlled_value_share` | Share of team RAR from players whose MLB debut was in t-5 or later (a stand-in for team control; service time is approximate) | less doom |

**Player value (RAR), fixed in advance:**
- Hitters: linear-weight batting runs = 0.69 x uBB + 0.72 x HBP + 0.89 x 1B + 1.27 x 2B + 1.62 x 3B + 2.10 x HR - 0.26 x (AB - H),
  rescaled each season so the league sums to 0 (runs above average), plus 20 runs per 600 plate appearances (replacement).
- Pitchers: FIP = (13 x HR + 3 x (BB + HBP) - 2 x K) / IP + c, with c set each season so league FIP = league ERA;
  runs above average = (league FIP - FIP) x IP / 9, plus 0.03 runs per batter faced (replacement, about 20 runs per 200 IP).
- A player with both hitting and pitching lines gets both. Traded players count for each team with that team's lines.

Unchanged: current standing, run margin, 3-season record, luck, GM/coach tenure, GM vacancy, payroll (`spending_lpct`),
late-season form (`second_half_margin_lpct`), flags (short season, seasons of history).
Replaced in the concept model: `star_concentration_lpct` (playing-time share) -> `star_value_share`;
`roster_age_weighted_lpct` -> `age_value_weighted`; `draft_capital_lpct` -> `draft_slot_value` + `rookie_value_share`.

## Test

1. Same walk-forward backtest as the project (D64): MLB test seasons 2008-2023, each trained on seasons <= T-3,
   tuning on the inner time split. Same block bootstrap (blocks of 3 seasons, 2,000 draws, seed 2026).
2. Candidates: **B1** (standing only) vs **CM** = elastic net (project grid) on all MLB concepts with the measures above.
3. **Decision rule:** MLB uses CM unless CM is worse than B1 beyond noise, meaning the 95% interval of its
   rank-correlation gain over B1 lies entirely below 0, or the 95% interval of its MAE difference lies entirely above 0.
   (This replaces "simplest within noise" for MLB, because explaining each team by concept is the app's goal.)
4. Reported but not used to decide: each new measure added alone to B1; coefficient stability across folds.
5. Known limit: BaseRuns margin was already seen on 2008-2023 (M1b). The result is re-checked on 2024+ seasons as
   their outcomes arrive.

## NHL counterparts (for a consistent concept list; not part of the MLB decision)

Possible from local data (`nhl_player_stats`, `nhl_bios`, `nhl_draft`): draft slot value (same curve), share of
points from players in their first two seasons, share of points from players whose first NHL season was t-5 or later.
NHL star reliance and age stay as today (points share; ice-time-weighted age).

## Amendments

(none)

## Result (first and only run, 2026-12-03)

`scripts/build_mlb_value_measures.py` then `scripts/mlb_concept_backtest.py` (outputs `reports/mlb_concept_backtest.csv`,
`reports/mlb_concept_coefficients.csv`). MLB test seasons 2008-2023 (16).

| Model | Rank correlation | MAE | Gain over B1, rank corr. [95%] | MAE vs B1 [95%] |
|---|---|---|---|---|
| B1 standing only | 0.414 | 18.48 | | |
| **CM concept model** | **0.433** | **18.40** | +0.019 [-0.038, +0.075] | -0.07 [-0.48, +0.57] |
| Old elastic net (reference) | 0.404 | 18.74 | -0.010 [-0.064, +0.026] | +0.26 [-0.11, +0.99] |

**Decision: MLB adopts CM** (not worse than B1 beyond noise; numerically better on both metrics, not significantly).

CM relies mainly on BaseRuns margin (-5.6 doom points per SD, every fold). Most other concepts are shrunk to 0 in most
folds: they are shown to users as "checked, barely moves doom". Not a candidate, reported only: B1 + BaseRuns margin
alone scored 0.449 (+0.035 [+0.006, +0.074]).

## Amendment 1 (2026-12-03): superseded

Project decision: every league's doom score must use the same concepts with portable definitions. The concept model
(CM) above is **not shipped**. MLB and NHL are rebuilt with the shared concept model in `docs/CONCEPT_MODEL.md`. The
result above stands as a record of what was tested.
