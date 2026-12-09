# Add NBA and NFL to Doom Viz

This package contains 62 current NBA/NFL profiles with both forecast horizons, measured pillar scores and exact model contributions, a three-season uncertainty range, 1,268 historical predictions, and three historical comparisons per team. It plugs into the existing MLB/NHL team-page layout.

The public website has **not** been changed. The local preview and isolated staged source have been tested. This package targets public repository commit `e88902c59e1be65d0934edeb90f34b2a460592e4`.

## Install in the project repository

First update your checkout to the current main branch; the older local checkout does not yet contain `web/`. Extract this ZIP, then run the installer from the extracted folder:

```sh
python apply_to_repo.py "/path/to/doom-score" --check
python apply_to_repo.py "/path/to/doom-score"
```

The installer verifies all payload checksums and existing web-file versions before writing anything. It refuses conflicting edits, saves replaced files under `.doom-nba-nfl-backup/`, and is safe to rerun. Review `web-integration.patch` for the frontend changes. It never commits, pushes, or deploys.

Then build and check the site:

```sh
cd /path/to/doom-score/web
npm ci
npm run build
npm test
npm run lint
npm run dev
```

The existing build-time data sync merges Leo's exports with Adam/Ben's exports. Their source CSVs are not modified. Existing other-league values were verified unchanged. Commit the new `LEO-DATA`, `LEO-MODELS`, and four changed/added web files through your usual workflow. Vercel reads the CSV outputs and does not need Python.

## Refit or inspect the models

Open `LEO-MODELS/nba_nfl_website_model.ipynb`, or from the repository root:

```sh
python -m pip install -r LEO-MODELS/requirements.txt
python LEO-MODELS/build_website_exports.py
python LEO-MODELS/verify_website_exports.py
```

The processed inputs are included; no raw-data downloads are required. Refitting uses the saved snapshot, not new live games. See `LEO-MODELS/README.md` for modeling methods, validation and data limitations.

## Interpretation

- The website score is league-relative predicted performance: 50 is average and higher is worse. It is **not** the earlier probability-of-poor-performance model.
- The three-season window includes the current season and next two, as requested. Current NBA/NFL inputs include games through December 3, 2026; the page states this timing.
- “Last season” uses the prior completed season. Historical predictions use time-separated training/tuning with seed 3.
- Contracts remains unmeasured/n/a. NBA finance inputs are previous-season payroll measures; NFL inputs include dated cap projections. Neither is advertised as a complete current contract ledger.
- NBA/NFL one-season results use midseason information, so their accuracy cannot be directly compared with preseason MLB/NHL accuracy.

Verification includes an executed notebook, model-artifact inference, temporal cutoffs, pillar reconciliation, registry joins, current/past outcome separation, other-league preservation, website build, 84 tests, and lint. `verification.json` and `exports/backtest_summary.csv` contain the numerical checks.

## December 6 display update

The three-season outlook is now the default, with a header toggle for the one-season outlook. Scores, explanations, past results and comparable outcomes change together. The selected horizon is saved in the URL. The existing models, source CSV values and validation metrics are unchanged.

Team pages now show a separate **Measured team profile** using the existing `stand_*` columns. This is a descriptive normalized index, not a second explanation of model effects. Its bars expose collected attributes even when the regression gives them very small or zero influence. Numerical labels on model-contribution bars distinguish small effects, true zeros and unmeasured values. Both charts retain a fixed scale and show clipping indicators.

NBA/NFL finance and draft proxies are labeled accurately. Missing Contracts remains n/a. Comparisons stack on narrow screens. The three-season uncertainty range remains visible when three seasons is selected. `measured_profile_preview.jpg` shows the revised display.
