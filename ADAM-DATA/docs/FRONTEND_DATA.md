# Frontend data and design notes

Everything the site needs from the model side, in the order you will need it. All files are plain CSV, LF line
endings, no quoted fields unless noted. Rebuild any of them in seconds with `python scripts/make_outputs.py`
(from `ADAM-DATA/`). Open choices that change **which columns** to read are in `docs/MERGE_DECISIONS.md`.

## 1. The main file: `exports/doom_scores_all_leagues.csv`

One row per team for the current season in MLB, NHL, WNBA and PWHL (89 rows). NBA and NFL are not scored yet.

| Column | Type | Meaning |
|---|---|---|
| `league` | text | MLB, NHL, WNBA, PWHL |
| `team_id` | text | League-prefixed and stable: `MLB-new-york-yankees`, `WNBA-LAS` (Adam's part is the map registry's `franchise_id`) |
| `team_name` | text | Display name |
| `season` | text | The season the team is entering (`2027`, `2026-27`) |
| `source` | text | Whose model: `Adam` (MLB, NHL) or `Ben` (WNBA, PWHL) |
| `expansion` | bool (`True`/`False`) | New team with no record; its record is an estimate |
| `last_season_win_pct` | 0-1 | Win % in the season just finished (NHL: points %). Blank for expansion teams |
| `standing_pct` | 0-100 | That record as a percentile within its league (0 = worst, 100 = best). **The x-axis whenever leagues share a chart.** Expansion teams: placed by the record Ben's model assumed for them (tag them "Estimated record") |
| `record_as_of` | date | Set when `last_season_win_pct` and `standing_pct` are the **season in progress** (NHL, D117): games through this date. Blank = the last completed season. Say "this season so far", not "last season" |
| `doom_score_1yr` | integer 1-100 | Doom score, next-season outlook. **All four leagues** |
| `doom_score_3yr` | integer 1-100 | Doom score, 3-season outlook. MLB and NHL only |
| `score_3yr_lo80`, `score_3yr_hi80` | integer 1-100 | 80% range of the 3-season score. MLB and NHL only |
| `stand_<Pillar>` | number, SD | Where the team stands on the pillar compared with its league, pointed toward doom (+ = worse) |
| `drive_1yr_<Pillar>` | number, SD | How much the pillar moved `doom_score_1yr`. All four leagues |
| `drive_3yr_<Pillar>` | number, SD | How much the pillar moved `doom_score_3yr`. MLB and NHL only |

`<Pillar>` is one of `Record, Rebuild, Continuity, Finances, Age, Star dependence, Context, Contracts` (the space is
part of the column name: `stand_Star dependence`). **Blank = not measured in this league: show "n/a", never 0.**
Not measured today: Contracts (MLB, NHL), Finances (NHL, PWHL), Continuity (WNBA current rows).

## 2. Other files

| File | Use | Leagues |
|---|---|---|
| `exports/doom_scores_mlb_nhl.csv` | Every season since 2008 (MLB) / 2013 (NHL): history charts, "how did past predictions do". Ben's column layout first (bare pillar columns = `stand_`), then `doom_score_1yr`, `drive_3yr_*`, `drive_1yr_*`, `actual_score`, `actual_score_1yr` (what really happened, same scale), `pred_type` (`backtest` or `live`) | MLB, NHL |
| `dashboard/data/doom_predictions.csv` | Full model output incl. driver text (`driver_up_1..3`, `driver_down_1..3`), projected path (`proj_pct_t1..t3`), `p_doom75`, `doom_band` | MLB, NHL |
| `dashboard/data/comparables.csv` | 3 most similar past team-seasons for each team-season, with what happened to them | MLB, NHL |
| `dashboard/data/doom_drivers_long.csv` | Every feature's contribution per team-season (long format) | MLB, NHL |
| `exports/pillar_weights_mlb_nhl.csv` | Each pillar's share of the score, per league (heatmap headers) | MLB, NHL |
| `map/data/team_registry.csv` | Per team-season: city, metro, venue, lat/lon, region, monogram | MLB, NHL, NBA, NFL |
| `map/data/regions.topo.json`, `map/data/palette.json` | Region shapes; colourblind-safe palette (light/dark) | |

Join keys: `league` + `team_id` (all-leagues), or `league` + `season_start_year` + `franchise_id` (MLB/NHL files,
registry). `team_id` = `league` + `-` + `franchise_id` for MLB/NHL.

## 3. Reading the numbers

- **Doom score:** 50 = league average, 84 = one standard deviation more doomed, 16 = one less. It compares a team only
  with its own league. A 90 in MLB and a 90 in the WNBA are equally far above their own league's average; it does not
  say the teams are equally bad.
- **`drive_` pillars add up to the score:** sum of a team's `drive_` pillars = z, and score = 100 x Phi(z) (rounded).
  Use them for "why is the score high": bars that sum to the total.
- **`stand_` pillars do not add up.** Use them for "how does the team compare on age, money…". They show the team's
  position even where that pillar barely moves the score.
- **The 80% range is wide** on this scale (often 20 to 100 for a bottom team): the ranking a few years out is very
  uncertain. Show it in the team panel, not on the scatter.
- **`p_doom75` / bands** (Low, Moderate, High, Very high) exist only for MLB/NHL and the 3-season forecast.

## 4. Design notes (from building the map and scatter prototypes)

- **Scatter:** x = `standing_pct`, y = doom score, quadrant lines at 50 and 50 (both league-relative). Quadrant names
  used so far: Stuck (bad now, high doom), Cliff ahead (good now, high doom), Rising (bad now, low doom), Contender
  (good now, low doom). Roughly 1 in 8 teams sits in an off-diagonal quadrant; that is the interesting part.
- **Colour:** scores diverge around 50. Ben's heatmaps use blue (safe) to orange (doomed):
  `#1c5cab, #86b6ef, #f0efec, #f3a27f, #c04a17`. The map uses a colourblind-safe blue-gold-crimson ramp
  (`map/data/palette.json`). Pick one for the site; never colour alone (add text or position).
- **Wording that tested well:** "compared with the rest of its league", "50 = league average", "more doomed than
  average". Avoid "probability" for the score (it isn't one) and avoid ranks across leagues.
- **Always show:** which outlook the score is (next season or 3 seasons), n/a for unmeasured pillars, an
  "estimated record" tag on expansion teams, and that PWHL's model learned from only 12 past team-seasons.
- **Logos:** the site shows every team's official logo (all six leagues), committed in `web/public/logos/` and listed
  in `/data/logos.json` (written by `sync-data.mjs`). Sources: `map/data_src/team_logos.csv`; refresh with
  `npm run logos` in `web/`. A team without a logo falls back to its monogram. The doom band is the ring around the
  logo, never the logo itself. (`dashboard/assets/logos/`, used by the older Python pages, stays git-ignored.)

## 5. Connecting to the site in `web/`

Add the file to `web/scripts/sync-data.mjs`; it is then served at `/data/doom_scores_all_leagues.csv`:

```js
const files = ['BEN-MODELS/doom_scores_current.csv', 'ADAM-DATA/exports/doom_scores_all_leagues.csv']
```

`web/src/data.ts` splits on commas, which is fine for this file, and turns blanks into `''`; parse numbers with
blanks as `null` (as its `num()` helper does). Vercel settings that this depends on: `docs/INTEGRATION.md`.
