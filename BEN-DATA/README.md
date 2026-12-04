# Columns

Both CSVs have the same columns unless marked *(WNBA only)*.

| column | what it is |
|---|---|
| league | WNBA or PWHL |
| team_id | stable team ID |
| team_name | team name |
| season | season label |
| row_type | `season` = past season, `current` = current roster for the upcoming season |
| perf_win_pct | win percentage (latest completed season on current rows) |
| perf_margin_per_game | average point (WNBA) or goal (PWHL) margin per game |
| perf_prior_win_pct | win percentage the season before |
| out_next_win_pct | win percentage the season after |
| age_playtime_weighted | average age, weighted by playing time |
| age_top_n_by_playtime | average age of the top 5 (WNBA) or 8 (PWHL) players by playing time |
| age_share_playtime_under_25 | share of playing time from players under 25 |
| conc_top3_of_top10_production | top 3 players' share of the top 10's production (WNBA Win Shares, PWHL points) |
| conc_top3_of_top10_playtime | top 3 players' share of the top 10's playing time |
| cont_share_prior_playtime_retained | share of last season's playing time still on the team (blank on WNBA current rows) |
| cont_share_playtime_from_returning | share of playing time from returning players (blank on WNBA current rows) |
| draft_picks_vs_league_avg | draft picks minus the league average |
| draft_n_round1_picks | number of first-round picks |
| draft_best_pick | best overall pick |
| fin_share_signed_past_expiry | share of players signed past the next contract expiry (current rows only; PWHL counts known contracts only) |
| fin_contract_coverage | share of the roster with known contract terms (current rows only) |
| fin_cap_hit_share_of_cap *(WNBA only)* | payroll as a share of the salary cap (season rows only) |
| fin_guaranteed_share *(WNBA only)* | share of payroll that is guaranteed |
| ctx_franchise_prior_seasons | seasons since the franchise was founded |
| ctx_expansion_first_season | true if it is the team's first season |
| ctx_relocating_next_season | true if the team is relocating |
| ctx_share_roster_without_stats | share of the roster with no stats in the season used |
