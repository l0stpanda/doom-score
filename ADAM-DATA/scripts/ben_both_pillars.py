"""Both pillar views for Ben's WNBA/PWHL scores, from his own notebook (origin/ben, BEN-MODELS/02_doom_model.ipynb).

    .venv/Scripts/python scripts/ben_both_pillars.py            # needs the origin/ben branch fetched

Runs Ben's notebook code unchanged on his data (a temporary copy of BEN-DATA and BEN-MODELS from origin/ben), checks
that it reproduces his published doom_scores_current.csv exactly, then writes both pillar views:
  stand_<pillar>  where the team stands: Ben's own pillar = weighted average of the pillar's doom-oriented z-scores
                  (his published pillar columns, unchanged)
  drive_<pillar>  how much the pillar moved the score: the pillar's share of the weighted score, centred within the
                  league and divided by the league SD of the score, so the drive pillars add up to the team's z
Output: exports/ben_scores_both_pillars.csv (a snapshot, so nothing else needs origin/ben).
"""
import io, json, os, subprocess, sys, tarfile, tempfile
import numpy as np
import pandas as pd
import matplotlib
matplotlib.use("Agg")

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
REPO = os.path.dirname(ROOT)
OUT = os.path.join(ROOT, "exports", "ben_scores_both_pillars.csv")


def main():
    tmp = tempfile.mkdtemp(prefix="ben_")
    tar = subprocess.run(["git", "-C", REPO, "archive", "origin/ben", "BEN-DATA", "BEN-MODELS"], capture_output=True, check=True).stdout
    tarfile.open(fileobj=io.BytesIO(tar)).extractall(tmp, filter="data")
    nb = json.load(open(os.path.join(tmp, "BEN-MODELS", "02_doom_model.ipynb"), encoding="utf-8"))
    code = [("".join(c["source"])) for c in nb["cells"] if c["cell_type"] == "code"]
    published = pd.read_csv(os.path.join(tmp, "BEN-MODELS", "doom_scores_current.csv"))
    os.chdir(os.path.join(tmp, "BEN-MODELS"))
    import matplotlib.pyplot as plt
    plt.show = lambda *a, **k: plt.close("all")
    ns = {"display": lambda *a, **k: None, "__name__": "ben"}
    for i, c in enumerate(code):
        if "for name, rule in RULES.items()" in c:      # section 5 validation: slow and not needed; keep score()
            c = c[:c.index("RULES = ")]
        c = c.replace("from IPython.display import display\n", "")   # notebook-only import; display is stubbed
        exec(compile(c, f"ben_cell_{i}", "exec"), ns)
    N, W, SPEC, FEATS, out = ns["N"], ns["W"], ns["SPEC"], ns["FEATS"], ns["out"]
    PILLARS = ["Record", "Rebuild", "Continuity", "Finances", "Age", "Star dependence", "Context", "Contracts"]

    # 1. reproduce: same teams, same scores, same pillars as the published file
    chk = published.merge(out, on=["league", "team_id"], suffixes=("_pub", ""))
    assert len(chk) == len(published) == len(out)
    assert (chk.doom_score_pub == chk.doom_score).all(), "Ben's scores not reproduced"
    for p in PILLARS:
        assert np.allclose(chk[p + "_pub"], chk[p], atol=0.006, equal_nan=True), p

    # 2. drive pillars: raw = sum_f w_f x_f / sum_(available f) w_f, split by pillar
    X = N[FEATS]
    denom = (X.notna() * W[FEATS]).sum(axis=1)
    raw = (X.fillna(0) * W[FEATS]).sum(axis=1) / denom
    assert np.allclose(raw, N.raw)
    lg = N.league
    sd = raw.groupby(lg).transform("std")
    z = (raw - raw.groupby(lg).transform("mean")) / sd
    res = N[["league", "team_id"]].copy()
    for p in PILLARS:
        fs = [f for f in FEATS if SPEC[f][0] == p]
        part = (X[fs].fillna(0) * W[fs]).sum(axis=1) / denom
        has = X[fs].notna().any(axis=1)
        res["drive_" + p] = ((part - part.groupby(lg).transform("mean")) / sd).where(has)
    res["z"] = z
    # expansion teams: the record Ben's model assumed (average debut of past expansion teams in the league)
    res["estimated_win_pct"] = N.prev_win_pct.where(N.expansion).round(3)
    total = res[["drive_" + p for p in PILLARS]].sum(axis=1)
    assert np.allclose(total, z, atol=1e-9), "drive pillars do not add up to z"

    final = published.rename(columns={p: "stand_" + p for p in PILLARS}).merge(res, on=["league", "team_id"])
    final = final[["league", "team_id", "team_name", "season", "doom_score", "last_season_win_pct", "expansion",
                   "estimated_win_pct", "z"]
                  + ["stand_" + p for p in PILLARS] + ["drive_" + p for p in PILLARS]]
    final.round(3).to_csv(OUT, index=False, lineterminator="\n")
    pw = (W.groupby(W.index.map(lambda f: SPEC[f][0])).sum()).reindex(PILLARS)
    print(f"reproduced Ben's {len(final)} scores exactly; wrote {os.path.relpath(OUT, ROOT)}")
    print("Ben's pillar weights:", ", ".join(f"{p} {w:.0%}" for p, w in pw.items()))


if __name__ == "__main__":
    main()
