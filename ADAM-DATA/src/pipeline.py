"""Model core: load the slim table plus the shared concept measures, per-league features, leakage-safe preprocessing
and the model definitions used for the dashboard. Every league uses the same model: an elastic net on the shared
concept list (docs/MODEL.md; key decisions in docs/DECISIONS.md).

Leakage rules:
  1. Season T is predicted by a model trained only on seasons <= T - GAP (GAP = 3; asserted by the callers).
  2. Median fill, missing indicators and scaling live inside an sklearn Pipeline, so they are fitted on the
     training seasons only.
  3. Hyperparameters are tuned on a time-based inner split inside the training seasons, with the same gap.
"""
import os
import numpy as np
import pandas as pd
from sklearn.base import BaseEstimator, TransformerMixin
from sklearn.linear_model import ElasticNet, LinearRegression, LogisticRegression
from sklearn.model_selection import GridSearchCV
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import StandardScaler

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))   # ADAM-DATA
SLIM = os.path.join(ROOT, "data", "mlb_nhl_model_slim.csv")
CONCEPT_MEASURES = os.path.join(ROOT, "data", "concept_measures.csv")     # scripts/build_concept_measures.py
KEY = ["league", "season_start_year", "franchise_id"]
SEASON = "season_start_year"
GAP = 3                    # labels of season s are known only after season s + 3
MIN_TRAIN_SEASONS = 6
TEST_LAST = {"MLB": 2023, "NHL": 2022}

# The shared concept list, the same for every league (docs/MODEL.md). A league that does not measure a
# concept (NHL payroll) drops that column automatically (league_features).
CONCEPT_OF = {
    "win_pct_percentile": "Current standing",
    "win_pct_trailing_3_seasons_lpct": "Recent record",
    "margin_per_game_lpct": "Scoring margin",
    "luck_lpct": "Luck",
    "strength_underlying_lpct": "Underlying strength",
    "age_playtime_weighted_lpct": "Roster age",
    "age_share_playtime_under_25_lpct": "Youth",
    "conc_top3_of_top10_production_lpct": "Star reliance",
    "cont_share_playtime_from_returning_lpct": "Roster continuity",
    "draft_n_round1_picks_lpct": "Incoming talent",
    "fin_payroll_vs_league_lpct": "Money",
    "gm_tenure_lpct": "Front office",
    "personnel_lead_vacant": "Front office",
    "coach_tenure_lpct": "Front office",
    "short_season": "Context",
    "seasons_of_history": "Context",
}
FEATURES = list(CONCEPT_OF)
# The models shipped before the shared concept model, kept for the diagnostics only (D76: MLB = B1, NHL = these).
OLD_FEATURES = ["win_pct_percentile", "win_pct_trailing_3_seasons_lpct", "margin_per_game_lpct", "luck_lpct",
                "underlying_quality_lpct", "roster_age_weighted_lpct", "star_concentration_lpct", "draft_capital_lpct",
                "gm_tenure_lpct", "coach_tenure_lpct", "spending_lpct", "personnel_lead_vacant", "short_season",
                "seasons_of_history"]
SPEC_EXCLUDE = {}
Y_REG, Y_CLF = "y_doom_3yr", "y_doomed_bottom25"

EN_GRID = {"model__alpha": np.logspace(-2, 1.5, 15), "model__l1_ratio": [0.1, 0.3, 0.5, 0.7, 0.9, 1.0]}
L1_GRID = {"model__C": np.logspace(-3, 1, 15)}
N_JOBS = int(os.environ.get("DOOM_N_JOBS", "-1"))   # grid search in parallel on all cores; results do not change


def load():
    df = pd.read_csv(SLIM, low_memory=False)
    cm = pd.read_csv(CONCEPT_MEASURES)
    df = df.merge(cm[KEY + [c for c in cm.columns if c.endswith("_lpct")]], on=KEY, how="left", validate="one_to_one")
    # underlying strength: each league's record-free quality measure (MLB BaseRuns margin, NHL Corsi)
    df["strength_underlying_lpct"] = np.where(df.league == "MLB", df.baserun_margin_lpct, df.underlying_quality_lpct)
    df["fin_payroll_vs_league_lpct"] = df.spending_lpct
    missing = [f for f in FEATURES if f not in df.columns]
    assert not missing, f"slim table lacks {missing}"
    assert not df.duplicated(KEY).any()
    df["short_season"] = df.short_season.astype(str).eq("True").astype(float)
    df["personnel_lead_vacant"] = pd.to_numeric(df.personnel_lead_vacant, errors="coerce")
    df[Y_CLF] = df[Y_CLF].map({"True": 1.0, "False": 0.0, True: 1.0, False: 0.0})
    return df


def league_features(df, league, features=None):
    """Features usable for one league: drops all-missing columns and exclusions. Returns (kept, dropped)."""
    features = FEATURES if features is None else features
    g = df[df.league == league]
    kept, dropped = [], {}
    for f in features:
        if f in SPEC_EXCLUDE.get(league, {}):
            dropped[f] = SPEC_EXCLUDE[league][f]
        elif g[f].isna().all():
            dropped[f] = "all missing in this league"
        else:
            kept.append(f)
    return kept, dropped


# Front-office gaps are scraping gaps concentrated on a few franchises (MLB: Reds 2009-2026, Marlins in most
# seasons), so a "missing" indicator would act as a team-identity flag. They get the median fill only
# (docs/archive/CONCEPT_MODEL.md, amendment 1). Structural gaps (NHL Corsi before 2008, the first data season) keep theirs.
NO_INDICATOR = ("gm_tenure_lpct", "personnel_lead_vacant")


class MedianImputeWithIndicator(BaseEstimator, TransformerMixin):
    """Median fill + a 0/1 missing indicator for each column missing in > `threshold` of the *training* rows
    (none for the columns in `no_indicator`)."""

    def __init__(self, threshold=0.01, no_indicator=NO_INDICATOR):
        self.threshold = threshold
        self.no_indicator = no_indicator

    def fit(self, X, y=None):
        X = pd.DataFrame(X)
        self.columns_ = list(X.columns)
        self.medians_ = X.median().fillna(0.0)          # a column all-missing in training is filled with 0
        self.indicator_cols_ = [c for c in X.columns
                                if X[c].isna().mean() > self.threshold and c not in self.no_indicator]
        return self

    def transform(self, X):
        X = pd.DataFrame(X, columns=self.columns_)
        out = X.fillna(self.medians_)
        for c in self.indicator_cols_:
            out[f"{c}__missing"] = X[c].isna().astype(float)
        return out.to_numpy(dtype=float)

    def get_feature_names_out(self, input_features=None):
        return np.array(self.columns_ + [f"{c}__missing" for c in self.indicator_cols_])


def test_seasons(df, league, target=Y_REG, gap=GAP, min_train=MIN_TRAIN_SEASONS, last=None):
    """First season with >= min_train labelled training seasons (<= T - gap), through TEST_LAST[league]."""
    lab = sorted(df[(df.league == league) & df[target].notna()][SEASON].unique())
    last = TEST_LAST[league] if last is None else last
    return [T for T in lab if T <= last and sum(s <= T - gap for s in lab) >= min_train]


def inner_splits(seasons, gap=GAP, n_val=3, min_train=2):
    """Time-based inner CV: validate on each of the last `n_val` training seasons V, train on seasons <= V - gap."""
    seasons = np.asarray(seasons)
    uniq = np.sort(np.unique(seasons))
    splits = []
    for V in uniq[-n_val:]:
        tr = np.where(seasons <= V - gap)[0]
        va = np.where(seasons == V)[0]
        if len(np.unique(seasons[tr])) >= min_train and len(va):
            assert seasons[tr].max() <= V - gap
            splits.append((tr, va))
    assert splits, "no valid inner split"
    return splits


# ---------------- model definitions ----------------
def pipe(model):
    return Pipeline([("impute", MedianImputeWithIndicator(0.01)), ("scale", StandardScaler()), ("model", model)])


def make_ols(cv):                       # B1 (diagnostic baseline)
    return pipe(LinearRegression())


def make_logit_plain(cv):               # B1 p_doomed (diagnostic)
    return pipe(LogisticRegression(C=np.inf, max_iter=5000))


def make_en(cv):                        # doom and horizon paths, every league
    return GridSearchCV(pipe(ElasticNet(max_iter=100000)), EN_GRID, cv=cv, scoring="neg_mean_squared_error", n_jobs=N_JOBS)


def make_l1(cv):                        # p_doomed, every league
    return GridSearchCV(pipe(LogisticRegression(l1_ratio=1.0, solver="saga", max_iter=20000, random_state=0)), L1_GRID,
                        cv=cv, scoring="neg_log_loss", n_jobs=N_JOBS)
