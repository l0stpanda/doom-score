# Doom Viz: NBA and NFL data and models

Prepared December 5, 2026. Current game information ends **December 3, 2026**. This package contains CSV data, a reproducible Python notebook, model code and saved model parameters. It does not automatically download newer games or update the public website.

## Start here

| File | Contents |
|---|---|
| `nba_model_data.csv` | 922 NBA team-season rows, 1996–97 through 2026–27, with model inputs and known historical outcomes |
| `nfl_model_data.csv` | 893 NFL team-season rows, 1999 through 2026, with model inputs and known historical outcomes |
| `nba_current_scores.csv` | 30 current NBA teams in the website's score/pillar format |
| `nfl_current_scores.csv` | 32 current NFL teams in the website's score/pillar format |
| `feature_dictionary.csv` | All 17 NBA and 20 NFL predictor definitions, pillar mappings and descriptive directions |
| `feature_coverage.csv` | Missing-value counts and percentages by predictor and league, historically and for current teams |
| `csv_inventory.csv` | CSV paths, dimensions and SHA-256 checksums |

Both league input files share the same columns. Concepts used only by the other league are blank; this does not mean they are missing required predictors. Use `feature_dictionary.csv` or `LEO-DATA/website_feature_spec.json` to select the actual predictor whitelist for each league.

### Files for the website

These three combined files use the existing MLB/NHL frontend contract:

- `LEO-MODELS/exports/doom_scores_nba_nfl_current.csv`: 62 current profiles, with both horizons, pillar standings/contributions and three-season ranges.
- `LEO-MODELS/exports/doom_scores_nba_nfl_history.csv`: 1,268 historical/current forecasts and known outcomes.
- `LEO-MODELS/exports/comparables_current.csv`: 186 rows, three historical comparisons per current team.

Join on **`team_id`**, not team name. History additionally requires `season_start_year`; comparisons require `comp_rank`. IDs match the existing website registry, including `NFL-raiders` and `NBA-philadelphia-sixers`. Column names containing spaces, such as `drive_3yr_Star dependence`, are intentional.

The separate integration ZIP includes the build-time merge script and small frontend changes. This data package alone does not install those changes. Do not replace the all-leagues CSV with the NBA/NFL-only file; merge these rows into the existing exports to retain the other leagues.

## Input rows and columns

`LEO-DATA/website_concepts.csv` is the authoritative combined input; the two root-level league CSVs are convenient subsets. Each row is one franchise in one season, reconstructed at a partial-season snapshot. Current NBA rows refer to 2026–27; NFL rows refer to 2026. Historical observations use comparable progress through each season rather than complete-season statistics as predictors of that same season.

| Column | Meaning |
|---|---|
| `league` | NBA or NFL |
| `team_id` | Canonical website join ID |
| `source_team_id`, `franchise_id` | IDs retained from the collection pipeline |
| `team_name` | Display name; do not use as the join key |
| `season` | Displayed forecast season, already underway at the snapshot |
| `season_start_year` | First calendar year of that season |
| `snapshot_cutoff` | Last included game date for that historical/current snapshot |
| `last_season_win_pct` | Previous completed season's win rate, 0–1 |
| `standing_pct` | Previous completed season's within-league win-rate ranking, 0–100; higher is better |
| `target_1yr` | Known final-season raw doom target, 0–100; higher is worse |
| `target_3yr` | Known mean raw doom target over this season and the next two; higher is worse |
| `<concept>_lpct` | Model predictor: raw concept ranked within the input league and season, 0–100 |
| `raw_<concept>_lpct` | Original measurement or derived proxy before ranking; despite the suffix, this column is **not** a percentile |

Feature ranks use average ranks for ties and `100 × (rank − 1)/(nonmissing count − 1)`. These ranks summarize the input cohort only. Missing raw measurements remain missing before model preprocessing.

**Targets are outcomes, never model predictors.** Current and unresolved future outcomes are blank. The model uses only the explicit feature list in the specification; it does not train on every numeric column in the input CSV. `standing_pct` is descriptive context; the forecast model's current-record predictor is a separate partial-season measurement.

## What the score means

The website score is a **league-relative performance outlook**, consistent with the MLB/NHL display. It is not a probability of losing, a predicted win percentage, or the earlier probability-based risk score.

The models first predict raw doom targets. The one-season target reverses the final within-league win-percentage percentile; the three-season target averages these reversed percentiles across the current season and next two. For display, each league/cohort's raw predictions are standardized:

```
z = (raw prediction - league/cohort prediction mean) / sample standard deviation
website score = clip(round(100 * standard_normal_CDF(z)), 1, 100)
```

A score near 50 means an average forecast within the league/cohort; higher means worse. It is a normal-CDF transformation of a standardized forecast, not an empirical rank or calibrated probability. Actual historical display scores apply the same transformation to that cohort's observed raw targets.

| Output | Current NBA window | Current NFL window |
|---|---|---|
| One season | Final 2026–27 performance | Final 2026 performance |
| Three seasons | 2026–27, 2027–28, 2028–29 | 2026, 2027, 2028 |

Thus the three-season window includes **the current season plus the next two**, as requested. The one-season estimate is a midseason update, not a fully preseason forecast. “Last season” on the page still means the prior completed season.

## Model

Four separate **ElasticNet regression** models are fit: NBA/NFL × one/three seasons. Seed is **3**. Each uses the league-specific predictors, training-only median imputation, missing-value indicators, and training-only standardization. Eighteen regularization configurations are compared: alpha = 0.03, 0.1, 0.3, 1, 3 or 10, crossed with L1 ratio = 0.1, 0.5 or 0.9. Selection minimizes raw-target mean absolute error across three earlier, fully resolved validation cohorts.

For a forecast in season `t`, one-season training outcomes must be complete by `t−1`; three-season training rows must satisfy `input year + 2 ≤ t−1`. Historical forecasts repeat this process moving forward through time. There is no random train/test shuffle, and future actual values are not used to fit an earlier prediction. `model_cutoff_audit.csv` records the cutoffs and selected settings.

The saved JSON files under `LEO-MODELS/models/` contain predictor names, imputation statistics, scaling, coefficients, intercept and current display normalization. They reproduce the exported current scores without retraining.

### Pillars and explanations

The eight frontend pillar names are Record, Rebuild, Continuity, Finances, Age, Star dependence, Context and Contracts. Seven have measured concepts. Contracts remains blank/n/a in both leagues.

- `stand_<Pillar>` is a descriptive standardized standing using documented directions and importance weights. Positive means more doom under those descriptive directions. It is not a contribution that should be added to the score.
- `drive_1yr_<Pillar>` and `drive_3yr_<Pillar>` group actual model coefficient × standardized-input contributions. They are centered over the forecast cohort and divided by forecast standard deviation. **Their sum equals `model_z_1yr` or `model_z_3yr`**, which then passes through the normal-CDF transformation. They do not directly sum to the displayed integer score.
- `feature_contributions_long.csv` contains individual feature contributions in raw-target points, before the cohort centering/display scaling. Missing-indicator contributions are included where applicable. These values are associations learned by the model, not evidence of causal effects.

For historical compatibility, the history file uses bare pillar names for descriptive standings; its `doom_score` is the three-season display score, `doom_score_1yr` is the one-season score, and `actual_score`/`actual_score_1yr` are observed display scores. `doom_forecast_3yr` is the raw forecast before display conversion. `pred_type` labels whether the three-season actual is known; inspect each actual column separately because the one-season result can already be known while the three-season result is not.

### Ranges and comparable teams

`score_3yr_lo80` and `score_3yr_hi80` are nominal 80% ranges in displayed-score units. They use absolute errors from earlier out-of-time predictions whose three-season outcomes were fully known, with a finite-sample order statistic and clipping to 1–100. Historical early rows have blank ranges when fewer than 60 calibration errors were available. Time dependence and changes between eras mean future coverage is not guaranteed; the current ranges are wide.

Each team's three comparisons are different, same-league historical franchises with completed three-season outcomes. Similarity is mean squared distance between imputed/scaled predictor vectors, including the preprocessing's missing indicators. Lower `distance` means closer. Outcomes do not select the neighbors. `comp_actual_score_1yr` and `comp_actual_score_3yr` describe what actually happened to those historical teams; they are not extra predictions for the current team.

## Validation results and their limits

The table reports means across time-separated test cohorts. MAE is on the **raw 0–100 target**, not the transformed website-score scale. Rank correlation is Spearman correlation. “Correct side of 50” compares the predicted and actual displayed scores with 50. The baseline uses only the current-standing predictor, with the same preprocessing and temporal cutoffs but a fixed Ridge regression (alpha 30), rather than the multivariate ElasticNet.

| League | Horizon | Tested team-seasons | Model MAE | Standing-only MAE | Rank correlation | Correct side of 50 |
|---|---|---:|---:|---:|---:|---:|
| NBA | One season | 630 | 12.61 | 13.73 | 0.838 | 82.2% |
| NBA | Three seasons | 570 | 15.51 | 15.90 | 0.629 | 75.3% |
| NFL | One season | 576 | 9.86 | 10.03 | 0.906 | 85.8% |
| NFL | Three seasons | 512 | 13.53 | 14.13 | 0.652 | 72.9% |

Three-season nominal 80% ranges covered approximately 79.4% of observed NBA results and 80.4% of NFL results across cohorts with available ranges. Detailed yearly results and calibration counts are in `backtest_by_year.csv`; aggregate metrics are in `backtest_summary.csv`.

These show modest MAE improvements over the standing-only baseline, not a decisive breakthrough. NFL one-season ranking correlation is slightly lower than the baseline despite slightly lower MAE. Longer-term predictions remain uncertain. One-season results benefit from games already played and cannot be directly compared with preseason MLB/NHL results. The earlier risk model's validation does not transfer to this model. Repeated exploration of historical periods and retrospective source revisions also limit independent confirmation; there is no new untouched prospective test here.

## Data sources and limitations

The processed input comes from the existing project collection pipeline: NBA records exposed through the public [llimllib/nba_data catalog](https://github.com/llimllib/nba_data), [nflverse](https://github.com/nflverse) schedules/player/draft records, and dated [OverTheCap](https://overthecap.com/) cap snapshots. These links identify the collection providers, not a claim that each provider alone supplies every column. Feature definitions and missingness are in the dictionary/coverage CSVs; `LEO-DATA/website_input_audit.csv` records input coverage checks. The previously collected snapshot is included so a refit does not depend on live provider changes.

- NBA age/continuity use observed minutes; star concentration uses positive GameScore as a box-score proxy.
- NFL skill-player age, youth, continuity and concentration use **carries + targets**, not whole-roster snaps. Quarterback measurements are separate. Age proxies require at least 95% opportunity-weighted birth-date coverage.
- Draft inputs describe selections in the preceding completed draft, **not all future draft picks owned**.
- NBA Finances uses previous completed-season payroll and exposure, **not current cap space**. Salary paid to players with no same-team minutes is an exposure proxy, not proof of injury or a complete dead-money ledger.
- NFL Finances uses dated previously published cap projections and previous dead cap, not a complete current guaranteed-contract ledger.
- Context does not measure uncollected front-office quality. Available history length is a data-context proxy, not necessarily franchise age.
- Unmeasured Contracts is blank, not zero. Other blank inputs may mean unavailable data or another league's nonapplicable concept. Median imputation occurs within the model; it does not turn missing observations into verified source facts.
- Observed player exposure excludes players who did not appear during the snapshot. Rules, season lengths and roster structures change over time. Three-season outcomes overlap across adjacent rows, so observations are not independent.

## Reproduce and inspect

From this extracted folder, install the Python dependencies and run:

```sh
python -m pip install -r LEO-MODELS/requirements.txt
python LEO-MODELS/build_website_exports.py
python LEO-MODELS/verify_website_exports.py
```

Or open `LEO-MODELS/nba_nfl_website_model.ipynb` in Jupyter. It has already executed successfully with five code cells and no cell errors. It reads `LEO-DATA/website_concepts.csv`; root-level split CSVs are provided for convenience and are not automatically regenerated by refitting. Refitting exports uses the saved snapshot, not fresh live data.

Model inference, time cutoffs, pillar sums, registry IDs, known/unknown outcomes and comparable windows were checked. `LEO-MODELS/verification.json` records checks from the integrated staged site, including preservation of existing other-league rows. A standalone run without the website skips those website-only checks and uses the included NBA/NFL registry reference. The CSV results here are the same outputs used in the tested local website preview; existing model results were not altered for packaging.
