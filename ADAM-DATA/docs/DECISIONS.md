# Decisions

The decisions that shaped the final product, one line each with the reason. IDs match the full logs (D = model,
M = map), so an ID cited in the code or docs that isn't here is in the full logs listed at the end.

## Doom score and model

| ID | Decision | Why |
|---|---|---|
| D07, D10 | Standing = within-league-season percentile of win % (worst 0, best 100); NHL win % = points % (OT/SO losses count half) | One scale across leagues and eras, ties handled the same way everywhere |
| D11 | Doom = 100 − mean standing over the franchise's next three **played** seasons; no label unless all three exist | Measures a sustained bad stretch, not one bad year |
| D29 | Prediction moment: MLB Nov 15 of t, NHL Jun 15 of t+1; every feature must be known by then | No information from the future leaks into a prediction |
| D03, D05, D06 | One franchise id through moves and renames | A team's history stays one series through relocations |
| D59 | Features are within-league-season percentiles (`_lpct`) | Leagues and eras share one scale; no league-specific units |
| D61, D63 | Features chosen by concept, not by correlation with the outcome; near-duplicates (MLB Pythagorean %) dropped | Avoids fitting noise in small samples |
| D64 | Walk-forward backtest: season T predicted by a model trained only on seasons ≤ T−3 | Matches what was knowable at the time (labels lag three seasons) |
| D72 | Model differences judged by a moving-block bootstrap over test seasons (blocks of 3) | Seasons are correlated; plain resampling would overstate certainty |
| ~~D76~~ | Superseded by D109. Was: simplest model within noise of the best (MLB = standings only, NHL = elastic net on 13 features) | |
| D86 | Six pre-registered MLB features did not beat standings beyond noise; BaseRuns margin is future work | Pre-registration keeps the MLB search honest |
| D109 | **One model for every league:** an elastic net on the same concept list, each concept measured by one portable definition (`docs/archive/CONCEPT_MODEL.md`); no per-league model selection; B1 and the old models are diagnostics only | Every doom score must mean the same thing and be explained the same way across leagues; a concept with little effect stays in and is shown as "checked, barely moves doom" |
| D110 | Concept measures use the WNBA/PWHL definitions and column names where they exist (playing-time-weighted age, share under 25, top-3 of top-10 production, share of playing time from returning players, first-round picks) | Teammates' leagues merge column for column |
| D111 | "Underlying strength" is the one league-specific slot: MLB BaseRuns run margin, NHL Corsi % | Each league's best record-free quality measure; the main reason MLB doom departs from standing |
| D112 | The MLB concept model (pre-registered 2026-12-03) is not shipped; MLB second-half margin is context only | MLB-only definitions (value-weighted, debut-based, game logs) cannot be copied by other leagues |
| D113 | No missing-data indicator for front-office gaps (Reds, Marlins) | The indicator had become a team identity flag (+10.7 on Reds 2023) |
| D114 | Published score = Ben's scale: `100 x Phi(z)` of the forecast within league-season, 1-100, 50 = league average; same eight pillars in SD units | All leagues share one layout and one reading |
| D115 | Two pillar views published: `stand_` (Ben's: where the team stands, fixed directions) and `drive_` (what moved the score; sums to z) | "Why is the score high" and "how does the team compare" are different questions; the merge meeting picks the display |
| D116 | Both horizons published for MLB/NHL: 3-season (main model) and next season (horizon-1 model, with its own drivers) | Ben forecasts one season; the group picks without recalculating (`docs/MERGE_DECISIONS.md`) |
| D117 | NHL's site record (x-axis: `last_season_win_pct`, `standing_pct`) is the season in progress, refreshed by `scripts/fetch_nhl_live_standings.py`; `record_as_of` dates it. The doom score is still the June forecast | The NHL season starts before the site's next refit; the chart should show how the forecast season is actually going |
| D118 | The current NHL forecast is updated with the season in progress: a x June forecast + b x season-so-far doom (points % percentile), a and b fitted on the backtest against what happened, using each past season's standings at the same share of the season; the season-so-far term counts in Record (Current standing), other pillars scale by a; the 80% range keeps its June width. History rows keep their June calls | At about 30 games, next-season rank correlation rose from 0.55 to 0.78 (better in 9 of 9 seasons) and the 3-season one from 0.66 to 0.74 (5 of 5); the current season then has 1 off-diagonal team instead of 9 |
| D119 | The in-season update goes 0.4 of the way from the June forecast to the best-accuracy blend (`INSEASON_STRENGTH`) | The full blend tracked the standings almost exactly (correlation -0.97, Record 93% of the bars); at 0.4 the NHL spread matches the other leagues (-0.85), next-season accuracy is 0.74 (June 0.55, full blend 0.79) and no team sits as far off the diagonal as New Jersey did (doom 73 at the 94th percentile, now 42) |
| D54, D79 | NHL expected goals not used (the provider's xG model saw future seasons); Corsi used instead | Soft leakage would inflate backtest results |
| D80, D88 | 80% intervals by split conformal from earlier seasons' walk-forward errors; 3-year paths from per-horizon models, shifted to average to the headline doom | Honest coverage (82% MLB, 85% NHL); paths consistent with the score |
| D99, D100 | `p_doom75` = chance doom ends ≥ 75; bands Low < 10%, Moderate 10–30%, High 30–50%, Very high ≥ 50% | A plain-language risk level next to a wide interval |
| D92 | Live seasons (MLB 2024–26, NHL 2023–25) use models refit on all earlier labelled seasons | Uses all data for current predictions; flagged as not strictly out of sample |

## Doom Map and dashboard

| ID | Decision | Why |
|---|---|---|
| M57 | Scope: the four men's leagues (MLB, NHL, NBA, NFL), listed in `map/inputs/leagues.csv` with real/demo status, backtest flag and model note | Shared calendar and geography; WNBA/PWHL can follow the same path later |
| M50 | The map's only model input is per-team scores in `map/inputs/scores/` (required: league, season_start_year, franchise_id, doom_pred) | Adding a league = one file; the map doesn't depend on any one model |
| M51 | Optional score columns are per league; whatever needs a missing column is hidden for that league only | A sparse file never breaks the page |
| M02 | Map season Y = every league's season starting in calendar year Y (NHL/NBA Y–Y+1) | Same key as the data; no reshuffling |
| M03, M14 | Location = city of the venue with most home games that season (temporary homes count); a located team with no score is "too new to score", shown but left out of averages | The map shows where teams actually played |
| M52 | Team registry for all four leagues (NBA/NFL 2000–2026, teammates' franchise ids), relocations checked on official league/team pages | Teammates send scores only; locations, names and logos are ours |
| M08 | 23 fan regions built from counties/census divisions by nearest fan-identity anchor within allowed states/provinces; fixed across seasons | Fan identity rather than census lines, with recognisable borders; rules are data, so reviewable |
| M16, M17 | Colour = z of doom within league-season, then leagues side by side | Leagues comparable; caveat: it makes MLB look as certain as NHL |
| M18–M20 | σ = 100 mi blending and the opacity cutoffs and colour-scale ends are derived by rule from the teams, and re-derived when a league is added | No hand-tuned constants; `--freeze-params` keeps them when wanted |
| M21, M24 | Colour-blind-safe blue → gold → crimson ramp (OKLCh) by default, green–red as an option; grey = no teams nearby | Readable for colour-blind users in light and dark mode |
| M27, M28 | Regions ranked by an empirical-Bayes shrunk average; verdict words from tertiles of raw averages; "most differences are within chance" shown | Regions with few teams would otherwise swing to the extremes |
| M45 | One dashboard page: map, projected-standing scatter and team panel share season, leagues, mode and team, mirrored in the URL | Select a team once and see it everywhere; links restore the view |
| M54 | `map/add_scores.py` validates, matches team names (ids, names, abbreviations, by season), stops on unmatched names or uncovered seasons, then rebuilds | A wrong silent match would put a team in the wrong city |
| M58 | "This season shows: … (no …)" banner when a selected league has no scores; default season = latest with the most leagues | One rule for any mix of leagues and seasons |
| M59–M61, M63 | Demo mode: fake NBA/NFL scores on real standings, labelled everywhere (banner, Demo tags), never read by a normal build and blocked from commits; the standings are a committed snapshot (`map/inputs/demo_standings_nba_nfl.csv`, header names branch leo, file and commit `d89ee84`) | Lets people try four leagues now without fake numbers passing as results; the demo runs from any clone, with no dependency on the teammate's branch |
| M49 | The build uses the committed region shapes; raw boundary files are only needed to change regions | Runs on any machine with no large downloads |

## Full logs

- Model decisions D01–D108, with alternatives: `git show adam-full-pipeline:ADAM-DATA/DECISIONS.md`
- Map decisions M01–M62, with alternatives and checks (M63, the standings snapshot, is only here): `git show adam-map-full:ADAM-DATA/docs/MAP_DECISIONS.md`
- Phase reports and screenshots: tags `adam-full-pipeline` (model) and `adam-map-full` (map), under `ADAM-DATA/reports/`.
