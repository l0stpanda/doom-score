"""Diagnostics for the shared concept model (docs/MODEL.md), per league, for the final evaluation.

    .venv/Scripts/python scripts/concept_model_eval.py      # ~5 min

Walk-forward backtest (season T trained on seasons <= T-3), the project's test seasons, three models per league:
  B1       standing only (OLS)                          diagnostic baseline
  Previous the model shipped before (MLB = B1, NHL = elastic net on the old 13 features)
  Concept  elastic net on the shared concept list       the doom score in every league
Writes reports/concept_eval_metrics.csv (accuracy, bootstrap differences, link to standing, scatter quadrants),
reports/concept_eval_coefficients.csv (per fold) and reports/concept_eval_stability.csv (per concept), plus the
MLB exploration screen reports/mlb_exploration.csv (B1 + one candidate, first vs second half of the test seasons).
"""
import os, sys, warnings
import numpy as np
import pandas as pd
from scipy.stats import spearmanr
from sklearn.metrics import roc_auc_score

warnings.filterwarnings("ignore")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
from src import pipeline as P  # noqa: E402
REP = os.path.join(ROOT, "reports")


def walk_forward(df, league, features, make, tests):
    g = df[(df.league == league) & df[P.Y_REG].notna()]
    preds, coefs = [], []
    for T in tests:
        tr, te = g[g[P.SEASON] <= T - P.GAP], g[g[P.SEASON] == T]
        m = make(P.inner_splits(tr[P.SEASON].to_numpy())).fit(tr[features], tr[P.Y_REG])
        out = te[["season_start_year", "franchise_id", "win_pct_percentile", P.Y_REG, P.Y_CLF]].copy()
        out.columns = ["season", "franchise_id", "standing", "y", "y_bin"]
        out["pred"] = m.predict(te[features])
        preds.append(out)
        est = getattr(m, "best_estimator_", m)
        for n, c in zip(est[:-1].get_feature_names_out(features), np.ravel(est.steps[-1][1].coef_)):
            coefs.append(dict(league=league, season=T, feature=n, coef=c))
    return pd.concat(preds, ignore_index=True), pd.DataFrame(coefs)


def per_season_spearman(d):
    return d.groupby("season").apply(lambda s: spearmanr(s.pred, s.y).correlation, include_groups=False)


def score(d):
    good, high = d.standing >= 50, d.pred >= 50
    ns = d.season.nunique()
    return dict(spearman=per_season_spearman(d).mean(), mae=(d.pred - d.y).abs().mean(),
                auc=roc_auc_score(d.y_bin, d.pred), corr_with_standing=d.pred.corr(d.standing),
                sd_pred=d.pred.std(), pred_min=d.pred.min(), pred_max=d.pred.max(),
                contender=(good & ~high).sum() / ns, cliff_ahead=(good & high).sum() / ns,
                stuck=(~good & high).sum() / ns, rising=(~good & ~high).sum() / ns,
                off_diagonal_share=((good & high) | (~good & ~high)).mean())


def boot_diff(a, b, n_boot=2000, block=3, seed=2026):
    """Moving-block bootstrap over test seasons (D72) of a - b: Spearman and MAE."""
    a = a.sort_values(["season", "franchise_id"]).reset_index(drop=True)
    b = b.sort_values(["season", "franchise_id"]).reset_index(drop=True)
    assert (a[["season", "franchise_id"]].values == b[["season", "franchise_id"]].values).all()
    seasons = np.sort(a.season.unique()); n = len(seasons)
    idx = [np.where(a.season.values == s)[0] for s in seasons]
    sa = np.array([spearmanr(a.pred.values[i], a.y.values[i]).correlation for i in idx])
    sb = np.array([spearmanr(b.pred.values[i], b.y.values[i]).correlation for i in idx])
    ea, eb = np.abs(a.pred - a.y).values, np.abs(b.pred - b.y).values
    rng = np.random.default_rng(seed); ds, dm = [], []
    for _ in range(n_boot):
        starts = rng.integers(0, n - block + 1, size=int(np.ceil(n / block)))
        pick = (starts[:, None] + np.arange(block)).ravel()[:n]
        rows = np.concatenate([idx[i] for i in pick])
        ds.append(sa[pick].mean() - sb[pick].mean()); dm.append(ea[rows].mean() - eb[rows].mean())
    return dict(d_spearman=sa.mean() - sb.mean(), d_spearman_lo=np.percentile(ds, 2.5), d_spearman_hi=np.percentile(ds, 97.5),
                d_mae=ea.mean() - eb.mean(), d_mae_lo=np.percentile(dm, 2.5), d_mae_hi=np.percentile(dm, 97.5))


def stability(C):
    rows = []
    for (lg, f), g in C.groupby(["league", "feature"]):
        nz = g.coef[g.coef.abs() > 1e-9]
        med = np.sign(g.coef.median())
        rows.append(dict(league=lg, feature=f, concept=P.CONCEPT_OF.get(f.replace("__missing", ""), "Missing-data flag")
                         if not f.endswith("__missing") else "Missing-data flag",
                         folds=len(g), share_nonzero=len(nz) / len(g),
                         share_same_sign=(np.sign(g.coef) == med).mean() if med != 0 else np.nan,
                         mean_coef=g.coef.mean(), min_coef=g.coef.min(), max_coef=g.coef.max()))
    S = pd.DataFrame(rows)
    return S.assign(_a=-S.mean_coef.abs()).sort_values(["league", "_a"]).drop(columns="_a")


def exploration(df):
    """MLB: B1 + one candidate (OLS), gain in mean per-season Spearman vs B1, first and second half of test seasons."""
    vm = pd.read_csv(os.path.join(ROOT, "data", "mlb_value_measures.csv"))
    df = df.merge(vm[P.KEY + ["age_value_weighted_lpct", "draft_slot_value_lpct"]], on=P.KEY, how="left")
    z = lambda c: (df[c] - df[c].mean()) / df[c].std()
    df["x_aging_stars"] = z("age_playtime_weighted_lpct") * z("conc_top3_of_top10_production_lpct")
    df["x_returning_strength"] = z("strength_underlying_lpct") * z("cont_share_playtime_from_returning_lpct")
    df["x_young_strength"] = z("strength_underlying_lpct") * z("age_share_playtime_under_25_lpct")
    cands = {
        "strength_underlying_lpct": "Underlying strength: BaseRuns margin (in the model)",
        "x_baserun_margin_3yr_lpct": "Underlying strength over 3 seasons (BaseRuns, t-2..t)",
        "second_half_margin_lpct": "Late-season form: second-half run margin",
        "age_value_weighted_lpct": "Roster age weighted by value instead of playing time",
        "x_value_share_from_returning_lpct": "Continuity measured by value instead of playing time",
        "x_top3_share_of_playtime_lpct": "Star reliance measured by playing time",
        "draft_slot_value_lpct": "Draft slot value (3 drafts, decaying by pick)",
        "fin_payroll_vs_league_lpct": "Payroll vs. league (in the model)",
        "x_aging_stars": "Combination: old roster x star reliance",
        "x_returning_strength": "Combination: underlying strength x continuity",
        "x_young_strength": "Combination: underlying strength x youth",
    }
    tests = P.test_seasons(df, "MLB")
    halves = {"first half 2008-2015": [t for t in tests if t <= 2015], "second half 2016-2023": [t for t in tests if t > 2015]}
    b1, _ = walk_forward(df, "MLB", ["win_pct_percentile"], P.make_ols, tests)
    rows = []
    for c, label in cands.items():
        d, _ = walk_forward(df, "MLB", ["win_pct_percentile", c], P.make_ols, tests)
        r = dict(candidate=c, meaning=label)
        for h, ts in halves.items():
            a, b = d[d.season.isin(ts)], b1[b1.season.isin(ts)]
            r[f"gain_{h.split()[0]}"] = per_season_spearman(a).mean() - per_season_spearman(b).mean()
        r["finding"] = bool(r["gain_first"] > 0 and r["gain_second"] > 0)
        rows.append(r)
    return pd.DataFrame(rows)


def main():
    df = P.load()
    M, C = [], []
    for lg in ("MLB", "NHL"):
        tests = P.test_seasons(df, lg)
        concept, dropped = P.league_features(df, lg)
        old = ["win_pct_percentile"] if lg == "MLB" else P.league_features(df, lg, P.OLD_FEATURES)[0]
        runs = {"B1 standing only": (["win_pct_percentile"], P.make_ols),
                "Previous shipped model": (old, P.make_ols if lg == "MLB" else P.make_en),
                "Concept model": (concept, P.make_en)}
        preds = {}
        for name, (F, mk) in runs.items():
            preds[name], c = walk_forward(df, lg, F, mk, tests)
            if name == "Concept model":
                C.append(c)
            print(f"{lg} {name}: done", flush=True)
        for name, d in preds.items():
            r = dict(league=lg, model=name, n_features=len(runs[name][0]), test_seasons=f"{min(tests)}-{max(tests)}", **score(d))
            if name != "B1 standing only":
                r.update({f"vs_B1_{k}": v for k, v in boot_diff(d, preds["B1 standing only"]).items()})
            if name == "Concept model":
                r.update({f"vs_previous_{k}": v for k, v in boot_diff(d, preds["Previous shipped model"]).items()})
                r["not_measured"] = "; ".join(f"{k} ({v})" for k, v in dropped.items())
            M.append(r)
    M, C = pd.DataFrame(M), pd.concat(C, ignore_index=True)
    M.to_csv(os.path.join(REP, "concept_eval_metrics.csv"), index=False, float_format="%.4f", lineterminator="\n")
    C.to_csv(os.path.join(REP, "concept_eval_coefficients.csv"), index=False, float_format="%.4f", lineterminator="\n")
    S = stability(C)
    S.to_csv(os.path.join(REP, "concept_eval_stability.csv"), index=False, float_format="%.4f", lineterminator="\n")
    X = exploration(df)
    X.to_csv(os.path.join(REP, "mlb_exploration.csv"), index=False, float_format="%.4f", lineterminator="\n")
    pd.set_option("display.width", 250)
    print(M[["league", "model", "spearman", "mae", "auc", "corr_with_standing", "pred_min", "pred_max", "cliff_ahead",
             "rising", "off_diagonal_share", "vs_B1_d_spearman", "vs_B1_d_spearman_lo", "vs_B1_d_spearman_hi",
             "vs_B1_d_mae", "vs_B1_d_mae_lo", "vs_B1_d_mae_hi"]].round(3).to_string(index=False))
    print(M[M.model == "Concept model"][["league", "vs_previous_d_spearman", "vs_previous_d_spearman_lo",
                                         "vs_previous_d_spearman_hi", "vs_previous_d_mae", "not_measured"]].round(3).to_string(index=False))
    print(S.round(2).to_string(index=False))
    print(X.round(4).to_string(index=False))


if __name__ == "__main__":
    main()
