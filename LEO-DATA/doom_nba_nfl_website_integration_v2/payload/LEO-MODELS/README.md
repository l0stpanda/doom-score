# NBA/NFL website models and integration

This adds NBA and NFL to the same React/Vercel team-page format used by MLB/NHL: current scores, eight pillar rows, a three-season range, backtest charts, and three historical comparables. It contains **30 NBA teams, 32 NFL teams, 1,268 historical predictions, and 186 current comparable rows**.

## Score meaning and dates

The headline is a **league-relative performance score**, matching `ADAM-DATA/docs/FRONTEND_DATA.md`: calculate the raw forecast's within-league/cohort z-score, then `round(100 * Phi(z))`, clipped to 1–100. **50 means league-average forecast; it is not a probability.**

The existing `validated_live_risk_nba_nfl.csv` is retained separately. Its probability-based risk score must not be copied into `doom_score_1yr` or `doom_score_3yr`.

NBA/NFL are midseason updates based on games through **December 3, 2026**. Historical inputs are reconstructed at the same stage (median 22 NBA / 11 NFL games). A per-team note makes this visible. The chart's x-axis and “Last season” use the **previous completed season**, not the partial record.

| Output | Current NBA target | Current NFL target |
|---|---|---|
| `doom_score_1yr` | Final 2026–27 relative performance | Final 2026 relative performance |
| `doom_score_3yr` | Mean final standings in 2026–27, 2027–28, 2028–29 | Mean final standings in 2026, 2027, 2028 |

This implements the user's confirmed **current season plus next two** window. “One season” refers to the displayed forecast season, which is already underway. It does not mean the full season after the one currently underway. MLB/NHL's end-of-season prediction moment differs, so their reported accuracy is not directly comparable to these midseason results.

## Inputs and limitations

`LEO-DATA/website_concepts.csv` and `website_feature_spec.json` are the complete clean-clone model inputs: 17 NBA and 20 NFL concepts. The original collection caches are unnecessary for refitting. All concepts are normalized within the input league/cohort; no future outcome enters their normalization.

- NBA age and continuity use actual observed minutes. Star concentration uses positive GameScore as a box-score proxy.
- NFL skill-player age, youth, continuity and star concentration use **carries + targets**, not all-roster snaps or whole-team player value. QB age/quality are measured separately.
- Rebuild uses selections in the completed preceding draft, **not future draft picks owned**.
- NBA Finances use **previous completed-season payroll resources/exposure**, not invented current cap space.
- NFL Finances use **previously published cap projections and previous dead cap**, with their original timing preserved. They are not a complete current guaranteed-contract ledger.
- Context uses known coach changes/tenure where measured, announced short schedules and available team history. It does not claim to measure uncollected GM quality.
- **Contracts is unmeasured in both leagues and remains blank/n/a**, as in the MLB/NHL examples. True zero effects remain numeric zero.
- Player exposure includes players who appeared during the snapshot period, not every injured or currently contracted player.
- Retrospective source revisions and the previously inspected outcome periods limit independent confirmation.

The input builder is `prepare_doom_website_concepts.py` in the original collection workspace. Sources include official NBA game/player records through the public `llimllib/nba_data` catalog, nflverse schedules/weekly player/draft records, and verified dated OverTheCap snapshots. Static biological-age and player-ID metadata are distinct from future performance statistics.

## Model and explanations

The website adapter is a **new explainable ElasticNet model per league and horizon**, using training-only median imputation, missing indicators and scaling. A fixed grid is selected using three earlier time-separated validation cohorts. Seed is **3**.

- At a partial-season forecast of input year `t`, all training outcome seasons must end by `t-1`.
- One-season training rows satisfy `u <= t-1`; three-season rows satisfy `u+2 <= t-1`.
- Driver values are actual `coefficient * standardized input` contributions, grouped by pillar, centred across the forecast cohort and divided by forecast SD. **Pillar drives add exactly to the z-score that produces the displayed number.** They are model associations, not causal effects.
- `stand_*` measures where a team stands on each concept, using documented fixed directions and importance weights. These do not add up to the score.
- Nominal 80% ranges use earlier out-of-time score errors, in the same displayed-score units. They are wide; historical coverage is audited, not guaranteed for new eras.
- Comparable teams are selected by input similarity among past three-season windows whose complete outcomes were already known. Targets are not used to choose nearest neighbours.

The earlier probability model's validation results **do not transfer automatically** to this new display model. Its own walk-forward results are in `exports/backtest_summary.csv` and `backtest_by_year.csv`. Snapshot timing makes the one-season target easier than a fully preseason forecast.

## Reproduce

From the project root, using Python with numpy/pandas/scipy/scikit-learn:

```sh
python LEO-MODELS/build_website_exports.py
python LEO-MODELS/verify_website_exports.py
```

Or open `LEO-MODELS/nba_nfl_website_model.ipynb`. Refitting reuses the saved source snapshot; it does not fetch new live data. Four portable JSON model artifacts include the input whitelist, imputation, scaling, coefficients, intercept and display normalization.

## Files consumed by the site

| File | Purpose |
|---|---|
| `exports/doom_scores_nba_nfl_current.csv` | 62 current teams; both horizons; stand/drive pillars; timing note |
| `exports/doom_scores_nba_nfl_history.csv` | Historical predictions and completed outcomes |
| `exports/comparables_current.csv` | Three known-outcome historical comparables per team |

`web/scripts/sync-data.mjs` merges these into the existing served filenames at build time. **Adam/Ben's source exports remain untouched**, and their next refresh cannot silently erase Leo's files. The join IDs come from the existing registry, including `NFL-raiders` and `NBA-philadelphia-sixers`; all official logos already match.

The small frontend change displays the timing note and a correct comparable-season caption. Missing Contracts remains n/a. No forecast bars are invented or manually inflated.

December 6 display update: the website now defaults to three seasons with a one/three-season toggle. A separate Measured team profile displays the existing `stand_*` descriptive indices; it does not alter model coefficients or scores. Explanation bars show numerical z contributions, including tiny/zero effects. The three-season uncertainty range remains available in both views. Model CSV values and the validation results are unchanged.

Vercel only needs the committed CSV exports. It does **not** need to run Python during deployment.

```sh
cd web
npm ci
npm run build
npm test
npm run lint
```

The integration was checked against repository commit `e88902c59e1be65d0934edeb90f34b2a460592e4`; its four deployed CSVs matched the source files exactly at inspection. The provided installer checks the existing web-file hashes before changing anything. Pull current main first if the local clone does not yet have `web/`.
