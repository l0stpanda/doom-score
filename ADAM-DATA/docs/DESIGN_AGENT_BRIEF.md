# Brief for the design agent: Doom Score website

Paste this whole file to the design agent, together with `docs/FRONTEND_DATA.md` and the build plan
("Doom Viz: Build Plan (fake data first)"). Its answer comes back to the coding agent as the build prompt.

## Your task

Design the Doom Score website and return **one build prompt** that a coding agent can implement without asking
questions. Design within the facts below; where the plan and these facts disagree, these facts win
(`docs/PLAN_REVIEW.md` lists every difference).

## What the site is

A guided story, then free exploration, for sports fans: "How doomed is your team?" Each team gets a **doom score
1-100**: its outlook compared with the rest of its league (50 = league average, 84 = one standard deviation more
doomed, 16 = one less). Two linked views: a **scatter** (record now vs doom score) and a **regional map**, plus a
**team panel** explaining the score.

## Fixed facts (design around these, don't change them)

- **Stack:** React 19 + Vite + TypeScript in `web/`, already deployed on Vercel. The site is static: no server, no
  login. Data is CSV, copied into `web/public/data/` at build time by `web/scripts/sync-data.mjs`.
- **Data:** `doom_scores_all_leagues.csv`, one row per team for the current season. Columns and their meaning are in
  `docs/FRONTEND_DATA.md`; use those exact column names in the prompt.
- **Leagues and states today:**
  - Scored: MLB, NHL (with history since 2008/2013, 80% range, drivers, comparables), WNBA, PWHL (current season only).
  - Data, no score yet: NBA, NFL.
  - Design every component for "scored", "scored, current season only" and "not scored yet", switching on what
    the data contains, never on the league's name.
- **Scale is relative:** a score compares a team only with its own league. Never rank teams across leagues. When
  leagues share a chart, x = `standing_pct` (0-100 within league), never raw win %.
- **Explanation = pillars:** Record, Rebuild, Continuity, Finances, Age, Star dependence, Context, Contracts, in
  standard deviations, + = more doomed. Two views exist for every team:
  - `drive_*`: how much each pillar moved the score. These sum to the score, so show them as bars that add up.
  - `stand_*`: where the team stands on each pillar compared with its league.
  - A blank pillar = "not measured in this league". Show it as n/a, never as 0.
- **Uncertainty is large:** typical error is 16-19 points on the old scale, and the 80% range often spans most of
  the 1-100 scale. Show the range in the team panel (MLB/NHL only); avoid implying precision (no decimals, no
  "probability" wording for the score).
- **Quadrants** at standing 50 and score 50. Working names: Stuck (bad now, doomed), Cliff ahead (good now, doomed),
  Rising (bad now, safe), Contender (good now, safe). About 1 in 8 teams is off the diagonal; the story should make
  those teams the interesting part.
- **No team logos** (trademarked). Use monograms in team colours. The map has a registry of cities, coordinates and
  regions for MLB/NHL/NBA/NFL; WNBA/PWHL still need entries.
- **Fake data** (NBA/NFL until Leo's model exists) must be visibly labelled on every screen where it appears.

## Open decisions (design so either answer works)

From `docs/MERGE_DECISIONS.md`; the group decides at the next meeting:

1. **Horizon:** next season (`doom_score_1yr`, all four leagues) or 3 seasons (`doom_score_3yr`, MLB/NHL only).
   Design one "outlook" label that can say either; assume next season as the default.
2. **Pillar display:** `drive_` bars, `stand_` list, or both (recommended: both).
3. **Colour bands:** score-based for all leagues (1-15, 16-49, 50-84, 85-100) vs MLB/NHL-only risk bands.
   Assume score-based.

## What to return (the build prompt)

1. **Screens:** for each route, its purpose, layout (desktop and phone), the components on it, and the takeaway
   sentence it should leave the user with.
2. **Components:** for each, its props, the exact CSV columns it reads, and its three states (scored / current only /
   not scored), plus empty and n/a handling.
3. **Interactions:** the selection model (selected, hovered, league filter), which views link to which, URL state, and
   keyboard behaviour.
4. **Visual system:** colour (one diverging palette for scores, colourblind-safe, light and dark), type, spacing, the
   monogram rule, and chart specs (axes, quadrant lines, labels).
5. **Copy:** headlines, axis titles, the one-sentence explanation of the score, tooltip text, the n/a and
   "not scored yet" wording, and the demo label. Keep it plain; no jargon (z, SD, percentile) outside "How it works".
6. **Build order:** milestones, each ending in something clickable, with acceptance checks per milestone. Start
   with the scatter and team panel: they work for four leagues today.
7. **Out of scope / later:** anything you'd cut if time runs short.

Keep it to what a coding agent needs: decisions and specs, not alternatives.
