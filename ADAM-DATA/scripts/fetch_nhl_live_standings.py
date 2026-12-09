"""NHL standings for the season in progress, and the same point of every past season (D117, D118).

    .venv/Scripts/python scripts/fetch_nhl_live_standings.py      # then scripts/make_outputs.py

The NHL model makes its call at the end of a season (docs/MODEL.md). This script fetches (NHL web API, standings):

- data/nhl_live_standings.csv: today's standings, one row per team (points % so far, games played). make_outputs.py
  uses them for the current NHL rows' record (`last_season_win_pct`, `standing_pct`, D117) and to update the forecast
  with the season so far (D118).
- data/nhl_inseason_history.csv: each past season's standings when teams had played the same share of their season
  as today (matched on median games played), for 2014-15 onward. make_outputs.py learns from them how much a
  part-season record adds to the June forecast.

Raw responses are cached in data/raw/nhl_web_api/ (local only). Rerun whenever the site should catch up.
"""
import json, os, statistics, sys, urllib.request
from datetime import date, datetime, timedelta, timezone
import pandas as pd

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
API = "https://api-web.nhle.com/v1/standings/"
OUT = os.path.join(ROOT, "data", "nhl_live_standings.csv")
HIST = os.path.join(ROOT, "data", "nhl_inseason_history.csv")
RAW = os.path.join(ROOT, "data", "raw", "nhl_web_api")
FIRST = 2014                      # first snapshot season (2014-15): the June forecast of 2013-14, the first backtest row
GAMES = {2020: 56}                # season start year -> games per team, where not 82
LATE_START = {2020: 97}           # days the season started late (2020-21 began Jan 13, 2021)
GAMES_PER_DAY = 0.44              # about 82 games over 186 days: how far to move the date to change games played


def get(day):
    """Standings on `day` ('now' or YYYY-MM-DD): (rows, raw bytes). Past days are cached in data/raw/."""
    path = os.path.join(RAW, f"standings_{day}.json")
    if day != "now" and os.path.exists(path):
        with open(path, "rb") as f:
            body = f.read()
    else:
        req = urllib.request.Request(API + day, headers={"User-Agent": "doom-score-data/1.0"})
        with urllib.request.urlopen(req, timeout=30) as r:
            body = r.read()
        if day != "now" and os.path.isdir(RAW):
            with open(path, "wb") as f:
                f.write(body)
    return json.loads(body)["standings"], body


def table(rows, fid):
    out, missing = [], []
    for s in rows:
        ab = s["teamAbbrev"]["default"].upper()
        if ab not in fid:
            missing.append(f"{ab} ({s['teamName']['default']})")
            continue
        out.append({"league": "NHL", "franchise_id": fid[ab], "season_id": s["seasonId"], "as_of": s["date"],
                    "games": s["gamesPlayed"], "wins": s["wins"], "losses": s["losses"], "ot_losses": s["otLosses"],
                    "points": s["points"], "points_pct": round(s["points"] / (2 * s["gamesPlayed"]), 4) if s["gamesPlayed"] else None})
    if missing:
        sys.exit("no franchise_id for: " + ", ".join(missing) + " (add an abbreviation to map/data_src/team_aliases.csv)")
    df = pd.DataFrame(out).sort_values("franchise_id")
    assert df.franchise_id.is_unique, "a franchise appears twice"
    return df


def matched(season, share, today):
    """Standings of `season` (start year) when the median team had played `share` of its games, starting from the
    same calendar day as `today` and stepping the date until the median is within one game."""
    target = share * GAMES.get(season, 82)
    d = date(season + (today.month < 7), today.month, today.day) + timedelta(days=LATE_START.get(season, 0))
    rows = []
    for _ in range(8):
        rows, _ = get(d.isoformat())
        if not rows:                               # before the first game
            d += timedelta(days=14)
            continue
        gap = target - statistics.median(s["gamesPlayed"] for s in rows)
        if abs(gap) <= 1:
            break
        d += timedelta(days=round(gap / GAMES_PER_DAY))
    return rows


def main():
    A = pd.read_csv(os.path.join(ROOT, "map", "data", "team_aliases.csv"))
    A = A[(A.league == "NHL") & (A.kind == "abbreviation")]
    fid = dict(zip(A.alias.str.upper(), A.franchise_id))

    rows, body = get("now")
    live = table(rows, fid)
    as_of = live.as_of.iloc[0]
    if os.path.isdir(RAW):
        with open(os.path.join(RAW, f"standings_{as_of}.json"), "wb") as f:
            f.write(body)
    assert len(live) == 32, f"expected 32 NHL teams, got {len(live)}"
    live.to_csv(OUT, index=False, lineterminator="\n")
    season = int(str(live.season_id.iloc[0])[:4])
    share = statistics.median(live.games) / GAMES.get(season, 82)
    print(f"{OUT}: {len(live)} teams, season {live.season_id.iloc[0]}, as of {as_of}, "
          f"{live.games.min()}-{live.games.max()} games played (fetched {datetime.now(timezone.utc):%Y-%m-%d %H:%M} UTC)")

    today = date.fromisoformat(as_of)
    past = []
    for y in range(FIRST, season):
        df = table(matched(y, share, today), fid)
        df.insert(1, "season_start_year", y - 1)   # the forecast row this snapshot updates (end of season y - 1)
        past.append(df)
        print(f"  {y}-{str(y + 1)[2:]}: {df.as_of.iloc[0]}, median {statistics.median(df.games):g} games")
    H = pd.concat(past, ignore_index=True)
    H.to_csv(HIST, index=False, lineterminator="\n")
    print(f"{HIST}: {len(H)} rows, {H.season_start_year.nunique()} seasons, matched to {share:.0%} of the season")


if __name__ == "__main__":
    main()
