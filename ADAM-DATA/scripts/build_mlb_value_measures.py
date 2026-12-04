"""Build the pre-registered MLB value measures (docs/archive/MLB_MEASURES_PREREG.md) from local raw data.

    .venv/Scripts/python scripts/build_mlb_value_measures.py

Inputs (data/raw/): mlb_player_stats/{season}_{team}_{hitting|pitching}.json, mlb_people/*.json, mlb_draft/{year}.json.
Output: data/mlb_value_measures.csv, one row per MLB team-season (2000-2026), raw values and within-league-season
percentiles (_lpct, same formula as win_pct_percentile, D59). Uses season t data only (plus drafts t-2..t).
"""
import glob, json, os, re
import numpy as np
import pandas as pd

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, "data", "raw")
OUT = os.path.join(ROOT, "data", "mlb_value_measures.csv")
SLIM = os.path.join(ROOT, "data", "mlb_nhl_model_slim.csv")

# fixed in the pre-registration
LW = {"ubb": 0.69, "hbp": 0.72, "single": 0.89, "double": 1.27, "triple": 1.62, "hr": 2.10, "out": -0.26}
REPL_PER_PA = 20 / 600
REPL_PER_BF = 0.03
DRAFT_DECAY = 0.03


def lpct(s):
    """Within-group percentile: (average rank - 1) / (n - 1) x 100 over non-missing values (D59)."""
    r = s.rank(method="average")
    n = s.notna().sum()
    return (r - 1) / (n - 1) * 100 if n > 1 else r * np.nan


def load_lines(kind):
    rows = []
    for f in glob.glob(os.path.join(RAW, "mlb_player_stats", f"*_{kind}.json")):
        season, team = map(int, re.match(r"(\d{4})_(\d+)_", os.path.basename(f)).groups())
        d = json.load(open(f, encoding="utf-8"))
        for blk in d.get("stats", []):
            for sp in blk.get("splits", []):
                st = sp["stat"]
                rows.append({"season": season, "team_id": team, "player_id": sp["player"]["id"], "age_api": st.get("age"), **st})
    return pd.DataFrame(rows)


def people():
    rows = []
    for f in glob.glob(os.path.join(RAW, "mlb_people", "*.json")):
        for p in json.load(open(f, encoding="utf-8")).get("people", []):
            rows.append({"player_id": p["id"], "birth": p.get("birthDate"), "debut": p.get("mlbDebutDate")})
    P = pd.DataFrame(rows).drop_duplicates("player_id").set_index("player_id")
    P["birth"] = pd.to_datetime(P.birth, errors="coerce")
    P["debut_year"] = pd.to_datetime(P.debut, errors="coerce").dt.year
    return P


def hitting_runs(H):
    n = lambda c: pd.to_numeric(H[c], errors="coerce").fillna(0)
    single = n("hits") - n("doubles") - n("triples") - n("homeRuns")
    lw = (LW["ubb"] * (n("baseOnBalls") - n("intentionalWalks")) + LW["hbp"] * n("hitByPitch") + LW["single"] * single
          + LW["double"] * n("doubles") + LW["triple"] * n("triples") + LW["hr"] * n("homeRuns")
          + LW["out"] * (n("atBats") - n("hits")))
    pa = n("plateAppearances")
    H = H.assign(lw=lw, pa=pa)
    lg_rate = H.groupby("season").lw.transform("sum") / H.groupby("season").pa.transform("sum")
    return H.assign(rar_hit=H.lw - H.pa * lg_rate + REPL_PER_PA * H.pa)


def pitching_runs(Pt):
    n = lambda c: pd.to_numeric(Pt[c], errors="coerce").fillna(0)
    ip = n("outs") / 3
    fip_num = 13 * n("homeRuns") + 3 * (n("baseOnBalls") + n("hitByPitch")) - 2 * n("strikeOuts")
    Pt = Pt.assign(ip=ip, fip_num=fip_num, bf=n("battersFaced"))
    g = Pt.groupby("season")
    lg_fip_raw = g.fip_num.transform("sum") / g.ip.transform("sum")       # constant c cancels in lgFIP - FIP
    fip_raw = np.where(Pt.ip > 0, Pt.fip_num / Pt.ip.where(Pt.ip > 0), np.nan)
    raa = np.where(Pt.ip > 0, (lg_fip_raw - fip_raw) * Pt.ip / 9, 0.0)
    return Pt.assign(rar_pit=raa + REPL_PER_BF * Pt.bf)


def draft_value():
    rows = []
    for f in glob.glob(os.path.join(RAW, "mlb_draft", "*.json")):
        d = json.load(open(f, encoding="utf-8"))["drafts"]
        for rnd in d.get("rounds", []):
            for p in rnd.get("picks", []):
                if p.get("isPass") or p.get("pickNumber") is None or "team" not in p:
                    continue
                rows.append({"year": int(d["draftYear"]), "team_id": p["team"]["id"],
                             "v": np.exp(-DRAFT_DECAY * (int(p["pickNumber"]) - 1))})
    D = pd.DataFrame(rows).groupby(["year", "team_id"]).v.sum()
    return D


def main():
    H = hitting_runs(load_lines("hitting"))
    Pt = pitching_runs(load_lines("pitching"))
    per = (pd.concat([H[["season", "team_id", "player_id", "age_api", "rar_hit"]],
                      Pt[["season", "team_id", "player_id", "age_api", "rar_pit"]]])
           .groupby(["season", "team_id", "player_id"], as_index=False)
           .agg(age_api=("age_api", "first"), rar_hit=("rar_hit", "sum"), rar_pit=("rar_pit", "sum")))
    per["rar"] = (per.rar_hit + per.rar_pit).clip(lower=0)
    PE = people()
    per = per.join(PE, on="player_id")
    jun30 = pd.to_datetime(per.season.astype(str) + "-06-30")
    per["age"] = ((jun30 - per.birth).dt.days / 365.25).fillna(per.age_api)
    per["rookie"] = per.debut_year >= per.season - 1
    per["controlled"] = per.debut_year >= per.season - 5

    def team(g):
        tot = g.rar.sum()
        top3 = g.rar.nlargest(3).sum()
        ok = g.age.notna()
        return pd.Series({"team_rar": tot,
                          "star_value_share": top3 / tot if tot > 0 else np.nan,
                          "age_value_weighted": np.average(g.age[ok], weights=g.rar[ok]) if g.rar[ok].sum() > 0 else np.nan,
                          "rookie_value_share": g.rar[g.rookie].sum() / tot if tot > 0 else np.nan,
                          "controlled_value_share": g.rar[g.controlled].sum() / tot if tot > 0 else np.nan,
                          "debut_missing_share": g.rar[g.debut_year.isna()].sum() / tot if tot > 0 else np.nan})
    T = per.groupby(["season", "team_id"]).apply(team, include_groups=False).reset_index()

    D = draft_value()
    T["draft_slot_value"] = [sum(D.get((y, t), 0.0) for y in (s - 2, s - 1, s)) for s, t in zip(T.season, T.team_id)]

    slim = pd.read_csv(SLIM, usecols=["league", "season_start_year", "franchise_id", "team_id"])
    slim = slim[slim.league == "MLB"]
    T = slim.merge(T.rename(columns={"season": "season_start_year"}), on=["season_start_year", "team_id"], how="left")
    assert T.team_rar.notna().all(), T[T.team_rar.isna()][["season_start_year", "franchise_id"]]
    meas = ["star_value_share", "age_value_weighted", "draft_slot_value", "rookie_value_share", "controlled_value_share"]
    for m in meas:
        T[f"{m}_lpct"] = T.groupby("season_start_year")[m].transform(lpct)
    T.to_csv(OUT, index=False, float_format="%.6f", lineterminator="\n")
    print(f"wrote {os.path.relpath(OUT, ROOT)}: {len(T)} team-seasons, {T.season_start_year.min()}-{T.season_start_year.max()}")
    print(T[["team_rar"] + meas + ["debut_missing_share"]].describe().round(3).T.to_string())


if __name__ == "__main__":
    main()
