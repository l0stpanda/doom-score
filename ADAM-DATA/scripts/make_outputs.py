"""Fast path: every output from the saved predictions, no model fitting (seconds; the map adds about a minute).

    .venv/Scripts/python scripts/make_outputs.py            # scores + exports + figures + scatter + map
    .venv/Scripts/python scripts/make_outputs.py --no-map   # skip the map rebuild

Refit only when the model or data change: python src/export_dashboard.py [--league MLB|NHL]. Ben's WNBA/PWHL side
comes from exports/ben_scores_both_pillars.csv (scripts/ben_both_pillars.py, rerun when Ben updates his notebook).

Scale (Ben's, BEN-MODELS/02_doom_model.ipynb): doom score = 100 x Phi(z), z = the team's forecast compared with its
league that season, clipped to 1-100. 50 = league average; 84 = one SD more doomed. Two forecast horizons are
published so the group can choose without recalculating (docs/MERGE_DECISIONS.md):
  doom_score       3 seasons (the main model)       doom_score_1yr  next season (the 1-season horizon model)

Two pillar views, eight pillars each, in standard deviations, + = more doomed:
  stand_<pillar>     where the team stands (Ben's definition): weighted average of the pillar's concepts, each a
                     z-score within league-season pointed toward doom by a fixed direction (STAND_DIRECTION). Weights:
                     Ben's formula, 1% floor + importance share (importance = mean |contribution| in the 3-season model).
  drive_<pillar>     how much the pillar moved the 3-season score: the pillar's summed contributions, centred within
                     league-season, divided by the league-season SD of the forecast. Adds up exactly to z.
  drive_1yr_<pillar> the same for the next-season model; adds up to the 1-season z.

Writes: score and pillar columns into dashboard/data/doom_predictions.csv; exports/doom_scores_mlb_nhl.csv (every
season, Ben's columns first); exports/doom_scores_all_leagues.csv (current season, all four leagues, one schema for the
frontend: docs/FRONTEND_DATA.md); exports/pillar_weights_mlb_nhl.csv; reports/figures/pillars_{drive,stand}_*.png;
map/inputs/scores/*.csv; dashboard/doom_scatter.html; the map page (dashboard/index.html).
"""
import argparse, os, subprocess, sys, time
import numpy as np
import pandas as pd
from scipy.stats import norm
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.colors import LinearSegmentedColormap

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, "dashboard", "data")
EXPORTS = os.path.join(ROOT, "exports")
FIG = os.path.join(ROOT, "reports", "figures")
sys.path.insert(0, ROOT)
from src.pipeline import CONCEPT_OF  # noqa: E402

GRP = ["league", "season_start_year"]
KEY = ["league", "season_start_year", "franchise_id"]
PILLARS = ["Record", "Rebuild", "Continuity", "Finances", "Age", "Star dependence", "Context", "Contracts"]  # Ben's order
PILLAR_OF_CONCEPT = {"Current standing": "Record", "Recent record": "Record", "Scoring margin": "Record", "Luck": "Record",
                     "Underlying strength": "Record", "Incoming talent": "Rebuild", "Roster continuity": "Continuity",
                     "Money": "Finances", "Roster age": "Age", "Youth": "Age", "Star reliance": "Star dependence",
                     "Front office": "Context", "Context": "Context"}
# where-the-team-stands view: +1 = a higher value is more doomed, -1 = less (fixed, same in every league, as Ben's SPEC)
STAND_DIRECTION = {
    "win_pct_percentile": -1, "win_pct_trailing_3_seasons_lpct": -1, "margin_per_game_lpct": -1,
    "luck_lpct": +1,                                   # winning more than the margin implies tends not to last
    "strength_underlying_lpct": -1,
    "draft_n_round1_picks_lpct": +1,                   # Ben: a team stocking early picks is rebuilding
    "cont_share_playtime_from_returning_lpct": -1,
    "fin_payroll_vs_league_lpct": -1,                  # more money = less doomed (Ben's Finances: nearer the cap = more
                                                       # doomed; open decision 4 in docs/MERGE_DECISIONS.md)
    "age_playtime_weighted_lpct": +1, "age_share_playtime_under_25_lpct": -1,
    "conc_top3_of_top10_production_lpct": +1,
    "gm_tenure_lpct": -1, "coach_tenure_lpct": -1,     # new leadership = upheaval, as Ben's Context
}
FLOOR = 0.01                                           # Ben's weight floor


def to_score(x):
    return np.clip(np.round(100 * norm.cdf(x)), 1, 100)


def base(feature):
    return feature[:-9] if feature.endswith("__missing") else feature


def pillar_of(feature):
    return PILLAR_OF_CONCEPT[CONCEPT_OF[base(feature)]]


def season_z(P, col):
    g = P.groupby(GRP)[col]                            # mean/std skip blanks
    return (P[col] - g.transform("mean")) / g.transform("std"), g.transform("std")


def drive_pillars(P, D, pred, prefix):
    """Pillar = summed contributions, centred within league-season, / league-season SD of `pred`; adds up to z."""
    z, sd = season_z(P, pred)
    C = (D.assign(pillar=D.feature.map(pillar_of))
         .pivot_table(index=KEY, columns="pillar", values="contribution", aggfunc="sum").reindex(columns=PILLARS))
    measured = C.notna()
    C = (C - C.groupby(level=[0, 1]).transform("mean")).where(measured)
    C.columns = [prefix + p for p in PILLARS]
    P = P.merge(C.reset_index(), on=KEY, how="left")
    cols = [prefix + p for p in PILLARS]
    P[cols] = P[cols].div(sd.to_numpy(), axis=0)
    assert np.allclose(P[cols].sum(axis=1, min_count=1), z, atol=1e-6), f"{prefix} pillars do not add up to z"
    return P


def stand_weights(D):
    """Ben's formula per league: weight = floor + (1 - k x floor) x importance share; importance = mean |contribution|."""
    imp = D.assign(f=D.feature.map(base)).groupby(["league", "f"]).contribution.apply(lambda s: s.abs().mean())
    out = {}
    for lg, s in imp.groupby(level=0):
        s = s.droplevel(0)
        out[lg] = FLOOR + (1 - len(s) * FLOOR) * s / s.sum()
    return out


def stand_pillars(P, D, prof):
    W = stand_weights(D)
    Z = prof[KEY].copy()
    for f, sign in STAND_DIRECTION.items():
        g = prof.groupby(GRP)[f]
        Z[f] = sign * (prof[f] - g.transform("mean")) / g.transform("std")
    for p in PILLARS:
        fs = [f for f in STAND_DIRECTION if PILLAR_OF_CONCEPT[CONCEPT_OF[f]] == p]
        if not fs:
            Z["stand_" + p] = np.nan
            continue
        w = np.array([[W[lg].get(f, 0.0) for f in fs] for lg in Z.league])
        x = Z[fs].to_numpy(dtype=float)
        has = ~np.isnan(x)
        den = (w * has).sum(axis=1)
        Z["stand_" + p] = np.where(den > 0, (np.nan_to_num(x) * w).sum(axis=1) / np.where(den > 0, den, 1), np.nan)
    return P.merge(Z[KEY + ["stand_" + p for p in PILLARS]], on=KEY, how="left"), W


DERIVED = ["doom_score", "score_lo80", "score_hi80", "actual_score", "doom_1yr_pred", "doom_score_1yr",
           "actual_doom_1yr", "actual_score_1yr", "doom_pred_now", "doom_lo80_now", "doom_hi80_now"]
INSEASON_FEATURE = "win_pct_percentile"   # the season-so-far term joins Record through "Current standing" (D118)
# D119: how far the update goes from the June forecast (0) toward the fitted best-accuracy blend (1). 0.4 keeps the NHL's
# score-vs-record spread level with the other leagues (correlation about -0.85) for most of the accuracy gain.
INSEASON_STRENGTH = 0.4


def inseason(P):
    """D118: the season in progress updates the current NHL forecast. Each forecast becomes a x June forecast + b x
    season-so-far doom (100 - points % percentile) + c, with a, b, c fitted on the backtest rows (out-of-sample June
    forecasts) against what happened, using every past season's standings at the same share of the season
    (data/nhl_inseason_history.csv; scripts/fetch_nhl_live_standings.py). Returns None when there is nothing to apply."""
    live, hist = (os.path.join(ROOT, "data", f) for f in ("nhl_live_standings.csv", "nhl_inseason_history.csv"))
    if not (os.path.exists(live) and os.path.exists(hist)):
        return None
    L, H = pd.read_csv(live), pd.read_csv(hist)
    t = int(P.loc[P.league == "NHL", "season_start_year"].max())
    if str(L.season_id.iloc[0])[:4] != str(t + 1):
        print(f"nhl_live_standings.csv is for {L.season_id.iloc[0]}, not the season after {t}: no in-season update")
        return None
    S = pd.concat([H[["season_start_year", "franchise_id", "points_pct"]],
                   L.assign(season_start_year=t)[["season_start_year", "franchise_id", "points_pct"]]])
    S["dec_doom"] = 100 - S.groupby("season_start_year").points_pct.transform(lpct)
    x = P[KEY].merge(S.assign(league="NHL")[KEY + ["dec_doom"]], on=KEY, how="left").dec_doom.to_numpy()
    cur = ((P.league == "NHL") & (P.season_start_year == t)).to_numpy()
    assert not np.isnan(x[cur]).any(), "a current NHL team has no in-season standing"
    fit = (P.pred_type == "backtest").to_numpy() & ~np.isnan(x)

    def weights(pred, target):
        m = fit & target.notna().to_numpy()
        return np.linalg.lstsq(np.c_[pred[m], x[m], np.ones(m.sum())], target[m], rcond=None)[0]

    def partial(w):  # lambda of the way from (1 x June + 0) to the fitted (a, b, c)
        lam = INSEASON_STRENGTH
        return np.array([1 + lam * (w[0] - 1), lam * w[1], lam * w[2]])

    w1 = partial(weights(100 - P.raw_proj_pct_t1, 100 - P.actual_pct_t1))
    w3 = partial(weights(P.doom_pred, P.actual_doom))
    print(f"[in-season NHL {t + 1}-{str(t + 2)[2:]}, as of {L.as_of.iloc[0]}] next season: {w1[0]:.3f} x June + "
          f"{w1[1]:.3f} x so far; 3 seasons: {w3[0]:.3f} x June + {w3[1]:.3f} x so far")
    return cur, x, w1, w3


def blend(P, D, pred, now, x, w, cur):
    """`now` = `pred` updated on the `cur` rows; their driver contributions scaled by a and the season-so-far term
    added as Current standing, so the pillars still add up to z."""
    P[now] = np.where(cur, w[0] * P[pred] + w[1] * x + w[2], P[pred])
    keys = P.loc[cur, KEY].reset_index(drop=True)
    D = D.merge(keys.assign(_cur=True), on=KEY, how="left")
    hit = D.pop("_cur").eq(True)
    D.loc[hit, "contribution"] *= w[0]
    add = keys.assign(feature=INSEASON_FEATURE, contribution=w[1] * x[cur])
    return pd.concat([D, add], ignore_index=True)


def standardize(P, D, D1, prof):
    P = P.drop(columns=[c for c in P.columns if c in DERIVED or c in PILLARS
                        or c.startswith(("drive_", "stand_"))]).copy()
    # 1-season option: the next-season model (doom = 100 - projected percentile next season)
    P["doom_1yr_pred"] = 100 - P.raw_proj_pct_t1
    # forecasts as published: the June forecast, updated with the season so far where there is one (D118). The
    # 80% range keeps its June width (conservative: the updated forecast errs less) and moves with the forecast.
    for c in ["doom_pred", "doom_lo80", "doom_hi80"]:
        P[c + "_now"] = P[c]
    D_june = D
    up = inseason(P)
    if up:
        cur, x, w1, w3 = up
        D = blend(P, D, "doom_pred", "doom_pred_now", x, w3, cur)
        shift = P.doom_pred_now - P.doom_pred
        P["doom_lo80_now"], P["doom_hi80_now"] = P.doom_lo80 + shift, P.doom_hi80 + shift
        D1 = blend(P, D1, "doom_1yr_pred", "doom_1yr_pred", x, w1, cur)
    z, sd = season_z(P, "doom_pred_now")
    mu = P.doom_pred_now - z * sd
    P["doom_score"] = to_score(z)
    P["score_lo80"] = np.where(P.doom_lo80_now.notna(), to_score((P.doom_lo80_now - mu) / sd), np.nan)
    P["score_hi80"] = np.where(P.doom_hi80_now.notna(), to_score((P.doom_hi80_now - mu) / sd), np.nan)
    za, _ = season_z(P, "actual_doom")
    P["actual_score"] = np.where(P.actual_doom.notna(), to_score(za), np.nan)
    P["doom_score_1yr"] = to_score(season_z(P, "doom_1yr_pred")[0])
    P["actual_doom_1yr"] = 100 - P.actual_pct_t1
    P["actual_score_1yr"] = np.where(P.actual_doom_1yr.notna(), to_score(season_z(P, "actual_doom_1yr")[0]), np.nan)
    P = drive_pillars(P, D, "doom_pred_now", "drive_")
    P = drive_pillars(P, D1, "doom_1yr_pred", "drive_1yr_")
    P, W = stand_pillars(P, D_june, prof)   # where the team stands: unchanged by the update
    return P, W


def pillar_weights(P):
    """Each pillar's share of the mean absolute drive value, per league (the heatmap header percentages)."""
    m = P.groupby("league")[["drive_" + p for p in PILLARS]].apply(lambda g: g.abs().mean())
    m.columns = PILLARS
    return m.div(m.sum(axis=1), axis=0)


def season_label(lg, t):
    return f"{t}-{str(t + 1)[2:]}" if lg == "NHL" else str(t)


def ben_format(P):
    """Ben's doom_scores_current.csv columns first, same meaning (pillars = where the team stands), then ours."""
    out = pd.DataFrame({
        "league": P.league, "team_id": P.league + "-" + P.franchise_id, "team_name": P.team,
        "season": [season_label(lg, t + 1) for lg, t in zip(P.league, P.season_start_year)],
        "doom_score": P.doom_score.astype(int), "last_season_win_pct": P.win_pct.round(3), "expansion": False})
    for p in PILLARS:
        out[p] = P["stand_" + p].round(2)
    out["season_start_year"] = P.season_start_year
    out["pred_type"] = P.pred_type
    out["win_pct_percentile"] = P.win_pct_percentile.round(1)
    out["score_lo80"], out["score_hi80"] = P.score_lo80.astype("Int64"), P.score_hi80.astype("Int64")
    out["doom_score_1yr"] = P.doom_score_1yr.astype("Int64")
    for p in PILLARS:
        out["drive_3yr_" + p] = P["drive_" + p].round(3)
    for p in PILLARS:
        out["drive_1yr_" + p] = P["drive_1yr_" + p].round(3)
    out["doom_forecast_3yr"] = P.doom_pred_now.round(1)
    out["actual_score"], out["actual_score_1yr"] = P.actual_score.astype("Int64"), P.actual_score_1yr.astype("Int64")
    return out.sort_values(["league", "season_start_year", "doom_score"], ascending=[True, True, False])


def lpct(s):
    r = s.rank(method="average")
    return (r - 1) / (s.notna().sum() - 1) * 100


def live_nhl_record(mine):
    """D117: the current NHL rows' record (x-axis) = the season in progress, from data/nhl_live_standings.csv
    (scripts/fetch_nhl_live_standings.py). The doom score and pillars are untouched. Applied only when the standings
    are for the season the rows forecast; `record_as_of` marks the rows whose record is a season in progress."""
    path = os.path.join(ROOT, "data", "nhl_live_standings.csv")
    if not os.path.exists(path):
        return mine
    L = pd.read_csv(path)
    sid = str(L.season_id.iloc[0])
    nhl = mine.league == "NHL"
    want = mine.loc[nhl, "season"].iloc[0]  # e.g. 2026-27
    if f"{sid[:4]}-{sid[6:]}" != want:
        print(f"nhl_live_standings.csv is for {sid}, not {want}: keeping last season's record")
        return mine
    by = L.set_index("NHL-" + L.franchise_id)
    ids = mine.loc[nhl, "team_id"]
    missing = sorted(set(ids) - set(by.index))
    assert not missing, f"no live standings for {missing}"
    pts = ids.map(by.points_pct)
    mine.loc[nhl, "last_season_win_pct"] = pts.round(3)
    mine.loc[nhl, "standing_pct"] = lpct(pts).round(1)
    mine.loc[nhl, "record_as_of"] = L.as_of.iloc[0]
    return mine


def all_leagues(P):
    """Current season, all four leagues, one schema (docs/FRONTEND_DATA.md). Horizons kept apart on purpose."""
    cur = P[P.season_start_year == P.groupby("league").season_start_year.transform("max")]
    mine = pd.DataFrame({
        "league": cur.league, "team_id": cur.league + "-" + cur.franchise_id, "team_name": cur.team,
        "season": [season_label(lg, t + 1) for lg, t in zip(cur.league, cur.season_start_year)],
        "source": "Adam", "expansion": False, "last_season_win_pct": cur.win_pct.round(3),
        "standing_pct": cur.win_pct_percentile.round(1),
        "doom_score_3yr": cur.doom_score, "score_3yr_lo80": cur.score_lo80, "score_3yr_hi80": cur.score_hi80,
        "doom_score_1yr": cur.doom_score_1yr})
    mine["record_as_of"] = pd.NA
    mine = live_nhl_record(mine)
    for p in PILLARS:
        mine["stand_" + p] = cur["stand_" + p].round(2)
    for p in PILLARS:
        mine["drive_3yr_" + p] = cur["drive_" + p].round(3)
    for p in PILLARS:
        mine["drive_1yr_" + p] = cur["drive_1yr_" + p].round(3)
    B = pd.read_csv(os.path.join(EXPORTS, "ben_scores_both_pillars.csv"))
    ben = pd.DataFrame({
        "league": B.league, "team_id": B.team_id, "team_name": B.team_name, "season": B.season.astype(str),
        "source": "Ben", "expansion": B.expansion, "last_season_win_pct": B.last_season_win_pct,
        # expansion teams have no record: placed by the record Ben's model assumed for them (tagged on the site)
        "standing_pct": B.last_season_win_pct.fillna(B.estimated_win_pct).groupby(B.league).transform(lpct).round(1),
        "doom_score_3yr": np.nan, "score_3yr_lo80": np.nan, "score_3yr_hi80": np.nan, "doom_score_1yr": B.doom_score})
    for p in PILLARS:
        ben["stand_" + p] = B["stand_" + p]
    for p in PILLARS:
        ben["drive_3yr_" + p] = np.nan
    for p in PILLARS:
        ben["drive_1yr_" + p] = B["drive_" + p]
    out = pd.concat([mine, ben], ignore_index=True)
    for c in ["doom_score_3yr", "score_3yr_lo80", "score_3yr_hi80", "doom_score_1yr"]:
        out[c] = out[c].astype("Int64")
    return out.sort_values(["league", "doom_score_1yr"], ascending=[True, False])


def teams_current():
    """Site registry: latest season per franchise from the map registry (no quoted fields; ~150 rows)."""
    R = pd.read_csv(os.path.join(ROOT, "map", "data", "team_registry.csv"))
    R = R[R.season == R.groupby("league").season.transform("max")]
    out = pd.DataFrame({"league": R.league, "team_id": R.league + "-" + R.franchise_id, "team_name": R.team,
                        "city": R.metro, "region_id": R.region_id, "lat": R.lat, "lon": R.lon, "monogram": R.monogram})
    assert not out.astype(str).apply(lambda c: c.str.contains(",|\"")).any().any(), "a field contains a comma or quote"
    return out.sort_values(["league", "team_name"])


def comparables_current(P):
    """The current season's 3 comparables per MLB/NHL team, with what happened to them on the 1-100 scale."""
    C = pd.read_csv(os.path.join(DATA, "comparables.csv"))
    C = C[C.season_start_year == C.groupby("league").season_start_year.transform("max")]
    # what happened, for every season (comparables reach back before the backtest): same 1-100 transform
    from src import pipeline as bt
    df = bt.load()[KEY + [bt.Y_REG, "y_pct_t1"]].copy()
    df["actual_doom_1yr"] = 100 - df.y_pct_t1
    df["actual_score"] = np.where(df[bt.Y_REG].notna(), to_score(season_z(df, bt.Y_REG)[0]), np.nan)
    df["actual_score_1yr"] = np.where(df.actual_doom_1yr.notna(), to_score(season_z(df, "actual_doom_1yr")[0]), np.nan)
    A = df[KEY + ["actual_score", "actual_score_1yr"]].rename(
        columns={"season_start_year": "comp_season", "franchise_id": "comp_franchise_id"})
    C = C.merge(A, on=["league", "comp_season", "comp_franchise_id"], how="left")
    return pd.DataFrame({
        "team_id": C.league + "-" + C.franchise_id, "comp_rank": C.comp_rank,
        "comp_team_id": C.league + "-" + C.comp_franchise_id, "comp_team": C.comp_team,
        "comp_season": [season_label(lg, t) for lg, t in zip(C.league, C.comp_season)],
        "comp_standing_pct": C.comp_win_pct_percentile.round(1),
        "comp_actual_score_1yr": C.actual_score_1yr.astype("Int64"),
        "comp_actual_score_3yr": C.actual_score.astype("Int64")}).sort_values(["team_id", "comp_rank"])


DIV =LinearSegmentedColormap.from_list("div", ["#1c5cab", "#86b6ef", "#f0efec", "#f3a27f", "#c04a17"])  # Ben's palette


def pillar_figure(P, W, lg, t, prefix, what):
    o = P[(P.league == lg) & (P.season_start_year == t)].sort_values("doom_score", ascending=False)
    cols = list(W.loc[lg].sort_values(ascending=False).index)
    vals = o[[prefix + c for c in cols]].to_numpy(dtype=float)
    fig, ax = plt.subplots(figsize=(9.6, 0.34 * len(o) + 1.9))
    ax.imshow(np.ma.masked_invalid(vals), cmap=DIV, vmin=-2, vmax=2, aspect="auto")
    ax.imshow(np.where(np.isnan(vals), 1, np.nan), cmap=LinearSegmentedColormap.from_list("na", ["#e9e9e9"] * 2), aspect="auto")
    for i in range(len(o)):
        for j in range(len(cols)):
            x = vals[i, j]
            ax.text(j, i, "n/a" if np.isnan(x) else f"{x:+.1f}", ha="center", va="center", fontsize=7.5,
                    color="#999999" if np.isnan(x) else ("white" if abs(x) > 1.5 else "#191919"))
    ax.set_xticks(range(len(cols)), [c.replace(" ", "\n") + (f"\n{W.loc[lg, c]:.0%}" if W.loc[lg, c] > 0 else "\n–")
                                     for c in cols])
    ax.xaxis.tick_top()
    ax.set_yticks(range(len(o)), [f"{n}   {int(s)}" for n, s in zip(o.team, o.doom_score)])
    ax.spines[:].set_visible(False); ax.tick_params(length=0)
    ax.set_title(f"{lg}, entering {season_label(lg, t + 1)}: {what}. Teams sorted by Doom Score (after the name)",
                 loc="left", pad=40, fontsize=10)
    fig.tight_layout()
    out = os.path.join(FIG, f"pillars_{prefix.rstrip('_')}_{lg.lower()}_{t}.png")
    fig.savefig(out, dpi=110); plt.close(fig)
    return out


def run(cmd):
    t = time.time()
    r = subprocess.run([sys.executable] + cmd, cwd=ROOT, env=dict(os.environ, PYTHONUTF8="1"), capture_output=True, text=True)
    if r.returncode:
        sys.exit(f"[fail] {' '.join(cmd)}\n{r.stdout[-2000:]}\n{r.stderr[-2000:]}")
    print(f"[ok] {' '.join(cmd)} ({time.time() - t:.0f}s)")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--no-map", action="store_true", help="skip the map rebuild")
    a = ap.parse_args()
    t0 = time.time()
    P = pd.read_csv(os.path.join(DATA, "doom_predictions.csv"))
    D = pd.read_csv(os.path.join(DATA, "doom_drivers_long.csv"))
    D1 = pd.read_csv(os.path.join(DATA, "doom_drivers_1yr_long.csv"))
    prof = pd.read_csv(os.path.join(DATA, "team_profile.csv"))
    P, SW = standardize(P, D, D1, prof)
    P.to_csv(os.path.join(DATA, "doom_predictions.csv"), index=False, lineterminator="\n")
    W = pillar_weights(P)
    os.makedirs(EXPORTS, exist_ok=True)
    ben_format(P).to_csv(os.path.join(EXPORTS, "doom_scores_mlb_nhl.csv"), index=False, lineterminator="\n")
    all_leagues(P).to_csv(os.path.join(EXPORTS, "doom_scores_all_leagues.csv"), index=False, lineterminator="\n")
    W.round(3).to_csv(os.path.join(EXPORTS, "pillar_weights_mlb_nhl.csv"), lineterminator="\n")
    teams_current().to_csv(os.path.join(EXPORTS, "teams_current.csv"), index=False, lineterminator="\n")
    comparables_current(P).to_csv(os.path.join(EXPORTS, "comparables_current.csv"), index=False, lineterminator="\n")
    print(f"[ok] {len(P)} rows; pillar shares of the 3-season score:\n{(W * 100).round(0).to_string()}")
    for lg, g in P.groupby("league"):
        t = int(g.season_start_year.max())
        pillar_figure(P, W, lg, t, "drive_", "how much each pillar moved the score")
        pillar_figure(P, W, lg, t, "stand_", "where the team stands on each pillar")
    print(f"[ok] exports/ and figures ({time.time() - t0:.0f}s)")
    run(["scripts/export_map_scores.py"])
    run(["dashboard/build_scatter.py"])
    if not a.no_map:
        run(["map/build_map.py"])
    print(f"[done] {time.time() - t0:.0f}s")


if __name__ == "__main__":
    main()
