"""Check model artifacts, chronological exports and the existing website joins."""
from pathlib import Path
import csv,json,hashlib
import numpy as np
import pandas as pd
from scipy.special import ndtr

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'LEO-MODELS/exports'
PILLARS=['Record','Rebuild','Continuity','Finances','Age','Star dependence','Context','Contracts']


def verify():
    current=pd.read_csv(OUT/'doom_scores_nba_nfl_current.csv')
    history=pd.read_csv(OUT/'doom_scores_nba_nfl_history.csv')
    comparables=pd.read_csv(OUT/'comparables_current.csv')
    data=pd.read_csv(ROOT/'LEO-DATA/website_concepts.csv')
    registry_path=ROOT/'ADAM-DATA/exports/teams_current.csv'
    if not registry_path.exists():registry_path=ROOT/'LEO-DATA/website_team_registry_reference.csv'
    registry=pd.read_csv(registry_path)
    assert len(current)==62 and not current.team_id.duplicated().any()
    expected=set(registry.loc[registry.league.isin(['NBA','NFL']),'team_id'])
    assert set(current.team_id)==expected
    assert not history.duplicated(['team_id','season_start_year']).any()
    assert current.last_season_win_pct.between(0,1).all() and current.standing_pct.between(0,100).all()
    for horizon in ['1yr','3yr']:
        assert current[f'doom_score_{horizon}'].between(1,100).all()
        drive=current[[f'drive_{horizon}_{p}' for p in PILLARS]].sum(axis=1)
        assert np.allclose(drive,current[f'model_z_{horizon}'],atol=1e-8)
        reproduced=np.clip(np.round(100*ndtr(drive)),1,100)
        assert np.array_equal(reproduced,current[f'doom_score_{horizon}'])
        assert current[f'drive_{horizon}_Contracts'].isna().all()
        for league in ['NBA','NFL']:
            artifact=json.loads((ROOT/f'LEO-MODELS/models/{league.lower()}_{horizon}_model.json').read_text())
            frame=data[data.league.eq(league)&data.season_start_year.eq(2026)]
            x=frame[artifact['input_columns']].to_numpy(float);missing=np.isnan(x)
            imputed=np.where(missing,np.array(artifact['imputer_statistics']),x)
            if artifact['missing_indicator_columns']:
                imputed=np.c_[imputed,missing[:,artifact['missing_indicator_columns']].astype(float)]
            scaled=(imputed-np.array(artifact['scaler_mean']))/np.array(artifact['scaler_scale'])
            raw=artifact['intercept']+scaled@np.array(artifact['coefficients'])
            z=(raw-artifact['forecast_mean'])/artifact['forecast_sample_sd']
            exported=current[current.league.eq(league)].set_index('team_id').reindex(frame.team_id)
            assert np.allclose(z,exported[f'model_z_{horizon}'],atol=1e-9)
    assert current.score_3yr_lo80.ge(1).all() and current.score_3yr_hi80.le(100).all()
    assert current.score_3yr_lo80.le(current.doom_score_3yr).all()
    assert current.score_3yr_hi80.ge(current.doom_score_3yr).all()
    assert history.loc[history.season_start_year.gt(2025),'actual_score_1yr'].isna().all()
    assert history.loc[history.season_start_year.gt(2023),'actual_score'].isna().all()
    assert history.loc[history.season_start_year.le(2025),'actual_score_1yr'].notna().all()
    assert history.loc[history.season_start_year.le(2023),'actual_score'].notna().all()
    assert len(comparables)==186 and comparables.groupby('team_id').size().eq(3).all()
    assert comparables.latest_comparable_outcome_year.le(2025).all()
    assert comparables.team_id.ne(comparables.comp_team_id).all()
    assert comparables[['comp_actual_score_1yr','comp_actual_score_3yr']].notna().all().all()
    audit=pd.read_csv(OUT/'model_cutoff_audit.csv')
    assert audit.last_training_outcome_year.le(audit.allowed_outcome_year).all()
    usable=audit.last_selection_outcome_year.notna()
    assert audit.loc[usable,'last_selection_outcome_year'].le(audit.loc[usable,'allowed_outcome_year']).all()
    preserved={}
    for name,keys in [('doom_scores_all_leagues.csv',['team_id']),('doom_scores_mlb_nhl.csv',['team_id','season_start_year']),('comparables_current.csv',['team_id','comp_rank'])]:
        served=ROOT/'web/public/data'/name
        if not served.exists():continue
        with (ROOT/'ADAM-DATA/exports'/name).open() as f:base=list(csv.DictReader(f))
        with served.open() as f:merged=list(csv.DictReader(f))
        lookup={tuple(r[k] for k in keys):r for r in merged}
        for row in base:
            found=lookup[tuple(row[k] for k in keys)]
            assert all(found[k]==value for k,value in row.items()),(name,row.get('team_id'))
        preserved[name]={'original_rows_preserved_exactly':len(base),'merged_rows':len(merged)}
    record={'seed':3,'teams':62,'historical_rows':len(history),'comparables':186,
        'four_model_JSON_artifacts_reproduce_exported_scores':True,'pillar_drives_reconcile_to_both_score_horizons':True,
        'unknown_future_outcomes_blank':True,'temporal_fit_and_tuning_checks_passed':True,'contracts_unmeasured_not_zero':True,
        'existing_other_leagues_preserved':preserved,
        'export_sha256':{p.name:hashlib.sha256(p.read_bytes()).hexdigest() for p in OUT.glob('*.csv')}}
    (ROOT/'LEO-MODELS/verification.json').write_text(json.dumps(record,indent=2))
    print(json.dumps({k:v for k,v in record.items() if k!='export_sha256'},indent=2));return record


if __name__=='__main__':verify()
