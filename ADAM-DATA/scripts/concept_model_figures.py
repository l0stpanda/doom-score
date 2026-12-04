"""Figures for the final evaluation of the shared concept model (docs/MODEL.md).

    .venv/Scripts/python scripts/concept_model_figures.py

Inputs: dashboard/data/doom_predictions.csv and doom_drivers_long.csv (scripts/build_dashboard.py),
reports/previous_shipped_predictions.csv (snapshot of the models shipped before: MLB standing only, NHL old elastic
net). Writes to reports/figures/:
  concept_scatter_before_after.png  doom vs current standing, every backtest team-season, before and after
  concept_drivers_by_league.png     how much each concept moves doom (mean |contribution|), MLB vs NHL
"""
import os
import numpy as np
import pandas as pd
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FIG = os.path.join(ROOT, "reports", "figures")
import sys; sys.path.insert(0, ROOT)
from src.pipeline import CONCEPT_OF  # noqa: E402

INK, MUTED, GRID = "#1d2329", "#5f6b76", "#e6e9ec"
LG_COL = {"MLB": "#2f5d8a", "NHL": "#b4532a"}


def quadrant_note(d):
    good, high = d.win_pct_percentile >= 50, d.doom_pred >= 50
    n = d.season_start_year.nunique()
    return (f"r = {d.doom_pred.corr(d.win_pct_percentile):.2f}   ·   per season: "
            f"Cliff ahead {(good & high).sum() / n:.1f}, Rising {(~good & ~high).sum() / n:.1f}")


def scatter(new, old):
    fig, axes = plt.subplots(2, 2, figsize=(11, 9.4), sharex=True, sharey=True)
    for i, lg in enumerate(("MLB", "NHL")):
        for j, (title, d) in enumerate((("Before", old), ("Shared concept model", new))):
            ax = axes[i, j]
            d = d[(d.league == lg) & (d.pred_type == "backtest")]
            ax.axvline(50, color="#b7bec5", lw=0.8, ls="--"); ax.axhline(50, color="#b7bec5", lw=0.8, ls="--")
            ax.scatter(d.win_pct_percentile, d.doom_pred, s=11, color=LG_COL[lg], alpha=0.45, lw=0)
            before = "standing only" if lg == "MLB" else "old 13-feature model"
            ax.set_title(f"{lg} · {title if j else f'Before ({before})'}", loc="left", fontsize=11, color=INK)
            ax.text(0.01, 0.985, quadrant_note(d), transform=ax.transAxes, fontsize=8.5, color=MUTED, va="top")
            for (x, y, t, ha, va) in ((98, 97, "Cliff ahead", "right", "top"), (2, 3, "Rising", "left", "bottom")):
                ax.text(x, y if va == "top" else 8, t, ha=ha, va=va, fontsize=8.5, color=MUTED)
            ax.set_xlim(-2, 102); ax.set_ylim(5, 100); ax.grid(color=GRID, lw=0.6); ax.set_axisbelow(True)
            for sp in ("top", "right"):
                ax.spines[sp].set_visible(False)
    for ax in axes[1]:
        ax.set_xlabel("Current standing (league percentile, 100 = best)")
    for ax in axes[:, 0]:
        ax.set_ylabel("Predicted doom (higher = more doomed)")
    fig.suptitle("Doom vs. current standing, every out-of-sample team-season (MLB 2008–2023, NHL 2013–2022)",
                 x=0.01, ha="left", fontsize=12.5, color=INK)
    fig.tight_layout(rect=(0, 0, 1, 0.97))
    out = os.path.join(FIG, "concept_scatter_before_after.png")
    fig.savefig(out, dpi=130); plt.close(fig)
    return out


def drivers(D):
    D = D[D.pred_type == "backtest"].copy()
    D["concept"] = [("Missing-data flags" if f.endswith("__missing") else CONCEPT_OF.get(f, f)) for f in D.feature]
    per_team = D.groupby(["league", "season_start_year", "franchise_id", "concept"]).contribution.sum().abs()
    m = per_team.groupby(["league", "concept"]).mean().unstack(0).fillna(0)
    order = [c for c in dict.fromkeys(CONCEPT_OF.values())] + ["Missing-data flags"]
    m = m.reindex([c for c in order if c in m.index])
    fig, ax = plt.subplots(figsize=(9, 6.2))
    y = np.arange(len(m))
    for k, lg in enumerate(("MLB", "NHL")):
        ax.barh(y + (k - 0.5) * 0.38, m[lg], height=0.36, color=LG_COL[lg], label=lg)
    for yi, c in zip(y, m.index):
        if c == "Money":
            ax.text(m.loc[c].max() + 0.1, yi + 0.19, "NHL: not measured", va="center", fontsize=8, color=MUTED)
    ax.set_yticks(y, m.index); ax.invert_yaxis()
    ax.set_xlabel("Mean size of the concept's push on doom (doom points, |contribution|)")
    ax.set_title("What moves doom, by concept (same concepts in both leagues)", loc="left", fontsize=12, color=INK)
    ax.legend(frameon=False, loc="lower right"); ax.grid(axis="x", color=GRID, lw=0.6); ax.set_axisbelow(True)
    for sp in ("top", "right"):
        ax.spines[sp].set_visible(False)
    fig.tight_layout()
    out = os.path.join(FIG, "concept_drivers_by_league.png")
    fig.savefig(out, dpi=130); plt.close(fig)
    m.round(2).to_csv(os.path.join(ROOT, "reports", "concept_driver_size.csv"), lineterminator="\n")
    return out


def main():
    new = pd.read_csv(os.path.join(ROOT, "dashboard", "data", "doom_predictions.csv"))
    old = pd.read_csv(os.path.join(ROOT, "reports", "previous_shipped_predictions.csv"))
    D = pd.read_csv(os.path.join(ROOT, "dashboard", "data", "doom_drivers_long.csv"))
    print(scatter(new, old)); print(drivers(D))


if __name__ == "__main__":
    main()
