"""Build the shared concept measures (docs/MODEL.md) for MLB and NHL from local raw data.

    .venv/Scripts/python scripts/build_concept_measures.py

Same definitions in both leagues; only the units of playing time and production differ:
  playing time  MLB plate appearances + batters faced     NHL time on ice (skaters and goalies)
  production    MLB runs above replacement (positive part) NHL points
  age date      MLB Jul 1 of t                            NHL Jan 1 of t+1   (season midpoint)
  draft         the draft held in calendar year t (June) in both leagues
NHL limitation: the stats API gives a traded skater one combined season line (e.g. "MTL,NJD"), listed under each
team he played for, so his full-season time on ice and points count for every such team.

Inputs (data/raw/): mlb_player_stats, mlb_people, mlb_draft, nhl_player_stats, nhl_bios, nhl_draft; the slim table
for (season, team_id) -> franchise_id. Output: data/concept_measures.csv, one row per team-season, raw values and
within-league-season percentiles (_lpct, D59). Also writes MLB exploration candidates (prefix x_).
"""
import glob, json, os, re, sys
import numpy as np
import pandas as pd

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "data", "raw")
SLIM = os.path.join(ROOT, "data", "mlb_nhl_model_slim.csv")
OUT = os.path.join(ROOT, "data", "concept_measures.csv")
sys.path.insert(0, os.path.join(ROOT, "scripts"))
import build_mlb_value_measures as V                       # RAR definitions fixed in the MLB pre-registration

KEY = ["league", "season_start_year", "franchise_id"]
SHARED = ["age_playtime_weighted", "age_share_playtime_under_25", "conc_top3_of_top10_production",
          "cont_share_playtime_from_returning", "draft_n_round1_picks"]
EXPLORE = ["x_value_share_from_returning", "x_top3_share_of_playtime"]


# ---------------- player-team-season lines: season, team_id, player_id, playtime, production, age ----------------
def mlb_lines():
    H = V.hitting_runs(V.load_lines("hitting"))
    Pt = V.pitching_runs(V.load_lines("pitching"))
    per = (pd.concat([H[["season", "team_id", "player_id", "age_api", "rar_hit", "pa"]].rename(columns={"pa": "pt"}),
                      Pt[["season", "team_id", "player_id", "age_api", "rar_pit", "bf"]].rename(columns={"bf": "pt"})])
           .groupby(["season", "team_id", "player_id"], as_index=False)
           .agg(age_api=("age_api", "first"), rar_hit=("rar_hit", "sum"), rar_pit=("rar_pit", "sum"), pt=("pt", "sum")))
    per["prod"] = (per.rar_hit.fillna(0) + per.rar_pit.fillna(0)).clip(lower=0)
    PE = V.people()
    per = per.join(PE[["birth"]], on="player_id")
    mid = pd.to_datetime(per.season.astype(str) + "-07-01")
    per["age"] = ((mid - per.birth).dt.days / 365.25).fillna(per.age_api)
    return per[["season", "team_id", "player_id", "pt", "prod", "age"]].assign(league="MLB")


def nhl_lines():
    rows = []
    for f in glob.glob(os.path.join(RAW, "nhl_player_stats", "*.json")):
        sid, team, kind = re.match(r"(\d{8})_(\d+)_(skater|goalie)", os.path.basename(f)).groups()
        for p in json.load(open(f, encoding="utf-8")).get("data", []):
            gp = p.get("gamesPlayed") or 0
            toi = p.get("timeOnIce") if kind == "goalie" else (p.get("timeOnIcePerGame") or 0) * gp
            rows.append({"season": int(sid[:4]), "team_id": int(team), "player_id": p["playerId"],
                         "pt": float(toi or 0), "prod": float(p.get("points") or 0)})
    L = pd.DataFrame(rows).groupby(["season", "team_id", "player_id"], as_index=False).sum()
    birth = {}
    for f in glob.glob(os.path.join(RAW, "nhl_bios", "*.json")):
        for p in json.load(open(f, encoding="utf-8")).get("data", []):
            if p.get("birthDate"):
                birth[p["playerId"]] = p["birthDate"]
    L["birth"] = pd.to_datetime(L.player_id.map(birth), errors="coerce")
    mid = pd.to_datetime((L.season + 1).astype(str) + "-01-01")
    L["age"] = (mid - L.birth).dt.days / 365.25
    print(f"NHL lines: {len(L)}; birthdate missing for {L.birth.isna().mean():.1%} of lines "
          f"({(L.pt[L.birth.isna()].sum() / L.pt.sum()):.2%} of time on ice)")
    return L[["season", "team_id", "player_id", "pt", "prod", "age"]].assign(league="NHL")


# ---------------- drafts: picks within the first N overall in calendar year t ----------------
def mlb_draft():
    rows = []
    for f in glob.glob(os.path.join(RAW, "mlb_draft", "*.json")):
        d = json.load(open(f, encoding="utf-8"))["drafts"]
        for rnd in d.get("rounds", []):
            for p in rnd.get("picks", []):
                if p.get("isPass") or p.get("pickNumber") is None or "team" not in p:
                    continue
                rows.append({"season": int(d["draftYear"]), "team_id": p["team"]["id"], "overall": int(p["pickNumber"])})
    return pd.DataFrame(rows).assign(league="MLB")


def nhl_draft():
    rows = []
    for f in glob.glob(os.path.join(RAW, "nhl_draft", "*.json")):
        d = json.load(open(f, encoding="utf-8"))
        for p in d.get("picks", []):
            rows.append({"season": int(d["draftYear"]), "team_id": p["teamId"], "overall": int(p["overallPick"])})
    return pd.DataFrame(rows).assign(league="NHL")


def lpct(s):
    r = s.rank(method="average")
    n = s.notna().sum()
    return (r - 1) / (n - 1) * 100 if n > 1 else r * np.nan


def team_measures(L, fr):
    """L: player lines of one league with franchise_id attached. Returns one row per franchise-season."""
    prev = L[["season", "franchise_id", "player_id"]].assign(season=L.season + 1, returning=True).drop_duplicates()
    L = L.merge(prev, on=["season", "franchise_id", "player_id"], how="left")
    L["returning"] = L.returning.fillna(False).astype(bool)
    first = L.groupby("franchise_id").season.transform("min")
    has_prev_data = L.season > L.season.min()                       # the first data season has no t-1 to look at

    def one(g):
        pt, prod, ok = g.pt, g["prod"], g.age.notna() & (g.pt > 0)
        top10 = prod.nlargest(10).sum()
        known = has_prev_data[g.index].all()
        return pd.Series({
            "age_playtime_weighted": np.average(g.age[ok], weights=pt[ok]) if pt[ok].sum() > 0 else np.nan,
            "age_share_playtime_under_25": pt[ok & (g.age < 25)].sum() / pt[ok].sum() if pt[ok].sum() > 0 else np.nan,
            "conc_top3_of_top10_production": prod.nlargest(3).sum() / top10 if top10 > 0 else np.nan,
            "cont_share_playtime_from_returning": (pt[g.returning].sum() / pt.sum()) if known and pt.sum() > 0 else np.nan,
            "x_value_share_from_returning": (prod[g.returning].sum() / prod.sum()) if known and prod.sum() > 0 else np.nan,
            "x_top3_share_of_playtime": pt.nlargest(3).sum() / pt.nlargest(10).sum() if pt.sum() > 0 else np.nan,
            "age_known_share": pt[ok].sum() / pt.sum() if pt.sum() > 0 else np.nan})
    return L.groupby(["season", "franchise_id"]).apply(one, include_groups=False).reset_index()


def main():
    slim = pd.read_csv(SLIM, usecols=KEY + ["team_id", "baserun_margin_lpct"])
    fr = slim.rename(columns={"season_start_year": "season"})
    nteams = fr.groupby(["league", "season"]).size().rename("n_teams").reset_index()
    out = []
    for lg, lines, draft in (("MLB", mlb_lines, mlb_draft), ("NHL", nhl_lines, nhl_draft)):
        f = fr[fr.league == lg][["season", "team_id", "franchise_id"]]
        if lg == "NHL":   # NHL player files are keyed by the stats API's franchise number, not the team id
            tf = {t["id"]: t["franchiseId"] for t in json.load(open(os.path.join(RAW, "nhl_meta", "team.json")))["data"]}
            L = lines().rename(columns={"team_id": "nhl_fr"}).merge(
                f.assign(nhl_fr=f.team_id.map(tf)).drop(columns="team_id"), on=["season", "nhl_fr"], how="inner")
            assert f.team_id.map(tf).notna().all()
        else:
            L = lines().merge(f, on=["season", "team_id"], how="inner")
        T = team_measures(L, f)
        Dr = draft().merge(nteams[nteams.league == lg], on=["league", "season"]).merge(f, on=["season", "team_id"])
        r1 = Dr[Dr.overall <= Dr.n_teams].groupby(["season", "franchise_id"]).size().rename("draft_n_round1_picks")
        T = f.merge(T, on=["season", "franchise_id"], how="left").merge(r1, on=["season", "franchise_id"], how="left")
        drafted_years = set(Dr.season)
        T["draft_n_round1_picks"] = np.where(T.season.isin(drafted_years), T.draft_n_round1_picks.fillna(0), np.nan)
        T["league"] = lg
        out.append(T)
    T = pd.concat(out, ignore_index=True).rename(columns={"season": "season_start_year"})
    # MLB exploration: 3-season BaseRuns margin (mean percentile over t-2..t, needs all three)
    b = slim.sort_values("season_start_year").copy()
    b["x_baserun_margin_3yr"] = b.groupby(["league", "franchise_id"]).baserun_margin_lpct.transform(
        lambda s: s.rolling(3, min_periods=3).mean())
    T = T.merge(b[KEY + ["x_baserun_margin_3yr"]], on=KEY, how="left")
    for m in SHARED + EXPLORE + ["x_baserun_margin_3yr"]:
        T[f"{m}_lpct"] = T.groupby(["league", "season_start_year"])[m].transform(lpct)
    T = T.drop(columns="team_id").sort_values(KEY)
    T.to_csv(OUT, index=False, float_format="%.6f", lineterminator="\n")
    print(f"wrote {os.path.relpath(OUT, ROOT)}: {len(T)} team-seasons")
    for lg, g in T.groupby("league"):
        print(f"\n{lg}: missing share per measure\n" + g[SHARED + ["age_known_share"]].isna().mean().round(3).to_string())
        print(g[SHARED + ["age_known_share"]].describe().loc[["mean", "min", "max"]].round(3).T.to_string())


if __name__ == "__main__":
    main()
