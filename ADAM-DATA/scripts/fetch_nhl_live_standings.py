"""NHL standings for the season in progress, for the site's x-axis (record vs league). The doom score is unchanged.

    .venv/Scripts/python scripts/fetch_nhl_live_standings.py      # then scripts/make_outputs.py

The NHL model makes its call at the end of a season (docs/MODEL.md), so its scores date from June. This script fetches
today's standings (NHL web API, standings/now) and writes data/nhl_live_standings.csv, one row per team: points %
so far and games played. make_outputs.py then uses them for the current NHL rows' `last_season_win_pct` and
`standing_pct`, and stamps `record_as_of` so the site can say "this season so far" (D117).

The raw response is kept in data/raw/nhl_web_api/ (local only). Rerun whenever the site should catch up.
"""
import json, os, sys, urllib.request
from datetime import datetime, timezone
import pandas as pd

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
URL = "https://api-web.nhle.com/v1/standings/now"
OUT = os.path.join(ROOT, "data", "nhl_live_standings.csv")


def main():
    req = urllib.request.Request(URL, headers={"User-Agent": "doom-score-data/1.0"})
    with urllib.request.urlopen(req, timeout=30) as r:
        body = r.read()
    d = json.loads(body)
    rows = d["standings"]
    as_of = rows[0]["date"]
    raw_dir = os.path.join(ROOT, "data", "raw", "nhl_web_api")
    if os.path.isdir(raw_dir):
        with open(os.path.join(raw_dir, f"standings_{as_of}.json"), "wb") as f:
            f.write(body)

    A = pd.read_csv(os.path.join(ROOT, "map", "data", "team_aliases.csv"))
    A = A[(A.league == "NHL") & (A.kind == "abbreviation")]
    fid = dict(zip(A.alias.str.upper(), A.franchise_id))
    out, missing = [], []
    for s in rows:
        ab = s["teamAbbrev"]["default"].upper()
        if ab not in fid:
            missing.append(f"{ab} ({s['teamName']['default']})")
            continue
        out.append({"league": "NHL", "franchise_id": fid[ab], "season_id": s["seasonId"], "as_of": as_of,
                    "games": s["gamesPlayed"], "wins": s["wins"], "losses": s["losses"], "ot_losses": s["otLosses"],
                    "points": s["points"], "points_pct": round(s["points"] / (2 * s["gamesPlayed"]), 4) if s["gamesPlayed"] else None})
    if missing:
        sys.exit("no franchise_id for: " + ", ".join(missing) + " (add an abbreviation to map/data_src/team_aliases.csv)")
    df = pd.DataFrame(out).sort_values("franchise_id")
    assert df.franchise_id.is_unique and len(df) == 32, f"expected 32 NHL teams, got {len(df)}"
    df.to_csv(OUT, index=False, lineterminator="\n")
    print(f"{OUT}: {len(df)} teams, season {df.season_id.iloc[0]}, as of {as_of}, "
          f"{df.games.min()}-{df.games.max()} games played (fetched {datetime.now(timezone.utc):%Y-%m-%d %H:%M} UTC)")


if __name__ == "__main__":
    main()
