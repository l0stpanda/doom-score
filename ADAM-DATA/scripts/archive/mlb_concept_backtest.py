"""Pre-registered MLB test (docs/archive/MLB_MEASURES_PREREG.md): B1 (standing only) vs CM (elastic net on all MLB concepts,
value-based measures), same walk-forward backtest, inner split and block bootstrap as the project.

    .venv/Scripts/python scripts/mlb_concept_backtest.py

Needs data/mlb_value_measures.csv (scripts/build_mlb_value_measures.py). Writes reports/mlb_concept_backtest.csv
(metrics), reports/mlb_concept_coefficients.csv (CM coefficients per fold) and prints the decision.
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

CM = ["win_pct_percentile", "win_pct_trailing_3_seasons_lpct", "margin_per_game_lpct", "baserun_margin_lpct", "luck_lpct",
      "second_half_margin_lpct", "star_value_share_lpct", "age_value_weighted_lpct", "draft_slot_value_lpct",
      "rookie_value_share_lpct", "controlled_value_share_lpct", "gm_tenure_lpct", "coach_tenure_lpct",
      "personnel_lead_vacant", "spending_lpct", "short_season", "seasons_of_history"]
NEW = ["baserun_margin_lpct", "second_half_margin_lpct", "star_value_share_lpct", "age_value_weighted_lpct",
       "draft_slot_value_lpct", "rookie_value_share_lpct", "controlled_value_share_lpct", "spending_lpct"]


def load():
    df = P.load()
    m = pd.read_csv(os.path.join(ROOT, "data", "mlb_value_measures.csv"))
    keep = ["league", "season_start_year", "franchise_id"] + [c for c in m.columns if c.endswith("_lpct")]
    df = df[df.league == "MLB"].merge(m[keep], on=["league", "season_start_year", "franchise_id"], how="left")
    assert df.star_value_share_lpct.notna().all()
    return df


def walk_forward(df, features, make_model, tests):
    g = df[df.y_doom_3yr.notna()].reset_index(drop=True)
    preds, coefs = [], []
    for T in tests:
        tr, te = g[g.season_start_year <= T - P.GAP], g[g.season_start_year == T]
        assert tr.season_start_year.max() <= T - P.GAP
        m = make_model(P.inner_splits(tr.season_start_year.to_numpy()))
        m.fit(tr[features], tr.y_doom_3yr)
        out = te[["season_start_year", "franchise_id", "y_doom_3yr", "y_doomed_bottom25"]].copy()
        out.columns = ["season", "franchise_id", "y_doom", "y_bin"]
        out["pred"] = m.predict(te[features])
        preds.append(out)
        est = getattr(m, "best_estimator_", m)
        fin = est.steps[-1][1]
        if hasattr(fin, "coef_"):
            for n, c in zip(est[:-1].get_feature_names_out(features), np.ravel(fin.coef_)):
                coefs.append(dict(season=T, feature=n, coef=c))
    return pd.concat(preds, ignore_index=True), pd.DataFrame(coefs)


def score(d):
    per = d.groupby("season").apply(lambda s: spearmanr(s.pred, s.y_doom).correlation, include_groups=False)
    return dict(spearman=per.mean(), mae=(d.pred - d.y_doom).abs().mean(), auc=roc_auc_score(d.y_bin, d.pred))


def boot_diff(a, b, n_boot=2000, block=3, seed=2026):
    a = a.sort_values(["season", "franchise_id"]).reset_index(drop=True)
    b = b.sort_values(["season", "franchise_id"]).reset_index(drop=True)
    assert (a[["season", "franchise_id"]].values == b[["season", "franchise_id"]].values).all()
    seasons = np.sort(a.season.unique()); n = len(seasons)
    idx = [np.where(a.season.values == s)[0] for s in seasons]
    sa = np.array([spearmanr(a.pred.values[i], a.y_doom.values[i]).correlation for i in idx])
    sb = np.array([spearmanr(b.pred.values[i], b.y_doom.values[i]).correlation for i in idx])
    ea, eb = np.abs(a.pred - a.y_doom).values, np.abs(b.pred - b.y_doom).values
    rng = np.random.default_rng(seed); ds, dm = [], []
    for _ in range(n_boot):
        starts = rng.integers(0, n - block + 1, size=int(np.ceil(n / block)))
        pick = (starts[:, None] + np.arange(block)).ravel()[:n]
        rows = np.concatenate([idx[i] for i in pick])
        ds.append(sa[pick].mean() - sb[pick].mean()); dm.append(ea[rows].mean() - eb[rows].mean())
    return dict(d_spearman=sa.mean() - sb.mean(), sp_lo=np.percentile(ds, 2.5), sp_hi=np.percentile(ds, 97.5),
                d_mae=ea.mean() - eb.mean(), mae_lo=np.percentile(dm, 2.5), mae_hi=np.percentile(dm, 97.5))


def main():
    df = load()
    tests = P.test_seasons(df, "MLB")
    old_en = [f for f in P.OLD_FEATURES if f != "underlying_quality_lpct"]   # the old MLB list (D63 excluded it)
    runs = {"B1 standing only": (["win_pct_percentile"], P.make_ols),
            "CM concept model (pre-registered)": (CM, P.make_en),
            "Old elastic net (reference)": (old_en, P.make_en)}
    for f in NEW:
        runs[f"B1 + {f}"] = (["win_pct_percentile", f], P.make_ols)
    preds, coefs = {}, None
    for name, (F, mk) in runs.items():
        preds[name], c = walk_forward(df, F, mk, tests)
        if name.startswith("CM"):
            coefs = c
    rows = []
    for name, d in preds.items():
        r = dict(model=name, **score(d))
        if name != "B1 standing only":
            r.update(boot_diff(d, preds["B1 standing only"]))
        rows.append(r)
    R = pd.DataFrame(rows)
    R.to_csv(os.path.join(ROOT, "reports", "mlb_concept_backtest.csv"), index=False, float_format="%.4f", lineterminator="\n")
    coefs.to_csv(os.path.join(ROOT, "reports", "mlb_concept_coefficients.csv"), index=False, float_format="%.4f", lineterminator="\n")
    pd.set_option("display.width", 220)
    print(f"MLB test seasons {tests[0]}-{tests[-1]} ({len(tests)})\n")
    print(R.round(3).to_string(index=False))

    cm = R.set_index("model").loc["CM concept model (pre-registered)"]
    worse = (cm.sp_hi < 0) or (cm.mae_lo > 0)
    print("\nDECISION (pre-registered rule):", "keep B1 (CM worse beyond noise)" if worse else "MLB adopts CM (not worse than B1 beyond noise)")

    s = coefs.groupby("feature").coef.agg(median="median", lo="min", hi="max",
                                          share_zero=lambda v: (v == 0).mean(),
                                          sign_flips=lambda v: len(set(np.sign(v[v != 0]))) > 1)
    print("\nCM coefficients across folds (doom points per SD; negative = less doom)")
    print(s.sort_values("median").round(2).to_string())


if __name__ == "__main__":
    main()
