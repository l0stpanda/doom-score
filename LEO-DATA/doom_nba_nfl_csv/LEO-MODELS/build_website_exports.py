"""NBA/NFL website adapter: real additive models, exact pillar decompositions.

Run from a clean repository with LEO-DATA/website_concepts.csv and its feature
specification. No network or original collection caches are required.
The website scores are league-relative performance indices, NOT probabilities.
"""
from pathlib import Path
import json,hashlib,warnings
import numpy as np
import pandas as pd
from scipy.special import ndtr
from scipy.stats import spearmanr
from sklearn.pipeline import make_pipeline
from sklearn.impute import SimpleImputer
from sklearn.preprocessing import StandardScaler
from sklearn.linear_model import ElasticNet,Ridge
from sklearn.exceptions import ConvergenceWarning

ROOT=Path(__file__).resolve().parents[1]
HERE=Path(__file__).resolve().parent
OUT=HERE/'exports';OUT.mkdir(exist_ok=True)
MODELS=HERE/'models';MODELS.mkdir(exist_ok=True)
PILLARS=['Record','Rebuild','Continuity','Finances','Age','Star dependence','Context','Contracts']
GRID=[(alpha,mix) for alpha in [.03,.1,.3,1.,3.,10.] for mix in [.1,.5,.9]]
SEED=3


def to_score(z):return np.clip(np.round(100*ndtr(z)),1,100)


def zscore(values):
    values=np.asarray(values,dtype=float);sd=float(np.nanstd(values,ddof=1))
    return (values-np.nanmean(values))/sd if sd>1e-10 else np.zeros(len(values)),sd


def run():
    np.random.seed(SEED)
    data=pd.read_csv(ROOT/'LEO-DATA/website_concepts.csv')
    config=json.loads((ROOT/'LEO-DATA/website_feature_spec.json').read_text())
    protocol={'seed':SEED,'grid':[{'alpha':a,'l1_ratio':l} for a,l in GRID],
        'method':'Per-league ElasticNet; earlier three fully resolved validation cohorts choose alpha/l1 by raw-target MAE. Training-only median fill, missing indicators and scaling.',
        'timing':'Forecast season t is already underway. For1yr train inputs u<=t-1; for3yr u+2<=t-1. Current game cutoff2026-12-03.',
        'head1':'Final standing in displayed target season (updated during that season).',
        'head3':'Average final standings in displayed target season and next two; user-confirmed rolling window.',
        'display_scale':'round(100*Phi((raw_prediction-league_cohort_mean)/sample_SD)), clipped1..100; same transform as MLB/NHL.',
        'drivers':'Exact coefficient*training-standardized-input contributions, grouped by pillar; centred within forecast cohort and divided by raw forecast SD. Sum equals displayed-score latent z.',
        'ranges':'Nominal80 rolling range in displayed-score units, using absolute errors of earlier OOT predictions whose outcomes are known. Finite-sample order statistic; temporal dependence precludes a coverage guarantee.',
        'unmeasured':'Contracts is blank in both leagues, never invented0.',
        'validation_status':'New explanatory display model; previous risk-ensemble validation does not automatically transfer. Its own walk-forward results are exported.',
        'input_sha256':hashlib.sha256((ROOT/'LEO-DATA/website_concepts.csv').read_bytes()).hexdigest()}
    (HERE/'model_protocol.json').write_text(json.dumps(protocol,indent=2))
    histories=[];currents=[];long_drivers=[];profiles=[];comparables=[];model_audit=[];metrics=[]
    for league in ['NBA','NFL']:
        d=data[data.league.eq(league)].copy();spec=config['leagues'][league]
        features=[f['name'] for f in spec['features']];by_feature={f['name']:f for f in spec['features']}
        first=int(d.season_start_year.min());first_test=first+9
        assert not any(c.startswith(('target_','outcome_','actual_')) for c in features)
        fixed_cache={};prediction_cache={}
        def fit_fixed(year,horizon,alpha,mix,baseline=False):
            key=(year,horizon,alpha,mix,baseline)
            if key not in fixed_cache:
                maturity=0 if horizon=='1yr' else 2;target=f'target_{horizon}'
                train=d[d.season_start_year.add(maturity).le(year-1)&d[target].notna()]
                test=d[d.season_start_year.eq(year)]
                assert len(train)>0 and train.season_start_year.max()+maturity<=year-1
                allowed=['current_standing_lpct'] if baseline else features
                cols=[f for f in allowed if train[f].nunique(dropna=True)>1]
                estimator=Ridge(alpha=30,solver='lsqr',random_state=SEED) if baseline else ElasticNet(alpha=alpha,l1_ratio=mix,max_iter=20000,tol=1e-6,random_state=SEED)
                pipeline=make_pipeline(SimpleImputer(strategy='median',add_indicator=True),StandardScaler(),estimator)
                with warnings.catch_warnings():
                    warnings.simplefilter('error',ConvergenceWarning)
                    pipeline.fit(train[cols],train[target])
                imputer,scaler,model=pipeline.steps[0][1],pipeline.steps[1][1],pipeline.steps[2][1]
                names=cols+[cols[int(i)]+'__missing' for i in imputer.indicator_.features_]
                x=scaler.transform(imputer.transform(test[cols]));contribution=x*np.asarray(model.coef_)
                pred=pipeline.predict(test[cols]);assert np.allclose(contribution.sum(axis=1)+model.intercept_,pred,atol=1e-8)
                fixed_cache[key]={'pred':pred,'contribution':contribution,'names':names,'pipeline':pipeline,'cols':cols,
                    'last_training_outcome_year':int(train.season_start_year.max())+maturity,'training_rows':len(train)}
            return fixed_cache[key]
        def predict(year,horizon):
            key=(year,horizon)
            if key not in prediction_cache:
                maturity=0 if horizon=='1yr' else 2;target=f'target_{horizon}'
                earlier=sorted(d.loc[d.season_start_year.ge(first+6)&d.season_start_year.add(maturity).le(year-1)&d[target].notna(),'season_start_year'].unique())[-3:]
                choices=[]
                for alpha,mix in GRID:
                    err=[]
                    for v in earlier:
                        truth=d.loc[d.season_start_year.eq(v),target].to_numpy();pred=fit_fixed(int(v),horizon,alpha,mix)['pred']
                        good=np.isfinite(truth);err.extend(abs(pred[good]-truth[good]))
                    choices.append((float(np.mean(err)) if err else np.inf,alpha,mix))
                loss,alpha,mix=min(choices) if earlier else (np.nan,1.,.5)
                out=fit_fixed(year,horizon,alpha,mix).copy();out.update(alpha=alpha,l1_ratio=mix,validation_mae=loss,
                    last_selection_outcome_year=int(earlier[-1])+maturity if earlier else None)
                out['z'],out['sd']=zscore(out['pred']);out['score']=to_score(out['z'])
                baseline=fit_fixed(year,horizon,0,0,baseline=True)['pred'];out['baseline_pred']=baseline
                out['baseline_score']=to_score(zscore(baseline)[0])
                prediction_cache[key]=out
                model_audit.append({'league':league,'forecast_year':year,'horizon':horizon,'alpha':alpha,'l1_ratio':mix,
                    'validation_mae':loss,'training_rows':out['training_rows'],'last_training_outcome_year':out['last_training_outcome_year'],
                    'last_selection_outcome_year':out['last_selection_outcome_year'],'allowed_outcome_year':year-1})
            return prediction_cache[key]
        def actual_score(year,horizon):
            values=d.loc[d.season_start_year.eq(year),f'target_{horizon}'].to_numpy()
            if not np.isfinite(values).any():return np.full(len(values),np.nan)
            z,_=zscore(values);return np.where(np.isfinite(values),to_score(z),np.nan)
        def range_for(year):
            maturity=2;target='target_3yr'
            earlier=sorted(d.loc[d.season_start_year.ge(first+7)&d.season_start_year.add(maturity).le(year-1)&d[target].notna(),'season_start_year'].unique())[-6:]
            errors=[]
            for v in earlier:
                predicted=predict(int(v),'3yr')['score'];actual=actual_score(int(v),'3yr');good=np.isfinite(actual)
                errors.extend(abs(actual[good]-predicted[good]))
            p=predict(year,'3yr')['score']
            if len(errors)<60:return np.full(len(p),np.nan),np.full(len(p),np.nan),np.nan,len(errors)
            k=min(len(errors),int(np.ceil((len(errors)+1)*.8)));q=float(np.sort(errors)[k-1])
            return np.clip(p-q,1,100),np.clip(p+q,1,100),q,len(errors)
        def pillars(year,horizon):
            result=predict(year,horizon);test=d[d.season_start_year.eq(year)]
            sums={p:np.zeros(len(test)) for p in PILLARS};measured={p:False for p in PILLARS}
            for f in spec['features']:measured[f['pillar']]=bool(test[f['name']].notna().any()) or measured[f['pillar']]
            for j,name in enumerate(result['names']):
                base=name.removesuffix('__missing');pillar=by_feature[base]['pillar'];sums[pillar]+=result['contribution'][:,j]
                for i,r in enumerate(test.itertuples()):
                    long_drivers.append({'league':league,'season_start_year':year,'team_id':r.team_id,'feature':name,
                        'pillar':pillar,'horizon':horizon,'contribution_raw_doom_points':result['contribution'][i,j]})
            drives={}
            for p,value in sums.items():
                drives[p]=(value-value.mean())/result['sd'] if result['sd']>1e-10 else np.zeros(len(test))
                if not measured[p] and np.allclose(value,0):drives[p]=np.full(len(test),np.nan)
            assert np.allclose(np.nansum(np.column_stack(list(drives.values())),axis=1),result['z'],atol=1e-7)
            return drives
        def stands(year):
            result=predict(year,'3yr');test=d[d.season_start_year.eq(year)];importance={f:0. for f in features}
            for j,name in enumerate(result['names']):importance[name.removesuffix('__missing')]+=float(np.abs(result['contribution'][:,j]).mean())
            total=sum(importance.values());n=len(features)
            weight={f:.01+(1-n*.01)*(importance[f]/total if total>0 else 1/n) for f in features}
            values={}
            for pillar in PILLARS:
                ff=[f for f in spec['features'] if f['pillar']==pillar]
                if not ff:values[pillar]=np.full(len(test),np.nan);continue
                numerator=np.zeros(len(test));denom=np.zeros(len(test))
                for f in ff:
                    x=test[f['name']].to_numpy();observed=np.isfinite(x)
                    z,_=zscore(x) if observed.any() else (np.full(len(x),np.nan),np.nan)
                    numerator+=np.nan_to_num(z)*f['stand_direction']*weight[f['name']]
                    denom+=observed*weight[f['name']]
                values[pillar]=np.divide(numerator,denom,out=np.full(len(test),np.nan),where=denom>0)
            return values
        for year in range(first_test,2027):
            if not d.season_start_year.eq(year).any():continue
            test=d[d.season_start_year.eq(year)].reset_index(drop=True)
            p1,p3=predict(year,'1yr'),predict(year,'3yr')
            drive1,drive3=pillars(year,'1yr'),pillars(year,'3yr');stand=stands(year)
            lo,hi,q,calibration_rows=range_for(year)
            history=test[['league','team_id','team_name','season','season_start_year','last_season_win_pct','standing_pct']].copy()
            history['expansion']=False;history['doom_score']=p3['score'];history['doom_score_1yr']=p1['score']
            history['actual_score']=actual_score(year,'3yr');history['actual_score_1yr']=actual_score(year,'1yr')
            history['pred_type']=np.where(test.target_3yr.notna(),'backtest','live')
            history['win_pct_percentile']=test.standing_pct;history['score_lo80']=lo;history['score_hi80']=hi
            history['doom_forecast_3yr']=p3['pred'];history['forecast_as_of']=test.snapshot_cutoff
            for p in PILLARS:
                history[p]=stand[p];history['drive_1yr_'+p]=drive1[p];history['drive_3yr_'+p]=drive3[p]
            histories.append(history)
            for horizon,result in [('1yr',p1),('3yr',p3)]:
                actual=test['target_'+horizon].to_numpy();good=np.isfinite(actual)
                if good.any():
                    corr=spearmanr(result['pred'][good],actual[good]).statistic
                    baseline_corr=spearmanr(result['baseline_pred'][good],actual[good]).statistic
                    row={'league':league,'year':year,'horizon':horizon,'rows':int(good.sum()),
                        'raw_target_mae':float(abs(result['pred'][good]-actual[good]).mean()),'rank_correlation':float(corr) if np.isfinite(corr) else 0.,
                        'standing_only_mae':float(abs(result['baseline_pred'][good]-actual[good]).mean()),
                        'standing_only_rank_correlation':float(baseline_corr) if np.isfinite(baseline_corr) else 0.,
                        'side_of50_accuracy':float(np.mean((result['score'][good]>=50)==(actual_score(year,horizon)[good]>=50)))}
                    if horizon=='3yr':row.update(nominal80_coverage=float(np.mean((actual_score(year,horizon)[good]>=lo[good])&(actual_score(year,horizon)[good]<=hi[good]))) if np.isfinite(lo).all() else np.nan,
                        nominal80_mean_width=float(np.nanmean(hi-lo)) if np.isfinite(lo).any() else np.nan,calibration_rows=calibration_rows)
                    metrics.append(row)
            if year==2026:
                out=test[['league','team_id','team_name','season','last_season_win_pct','standing_pct']].copy()
                out['source']='Leo';out['expansion']=False
                out['doom_score_1yr']=p1['score'];out['doom_score_3yr']=p3['score'];out['score_3yr_lo80']=lo;out['score_3yr_hi80']=hi
                out['model_z_1yr']=p1['z'];out['model_z_3yr']=p3['z'];out['forecast_as_of']=test.snapshot_cutoff
                out['forecast_note']=[f'{r.season} forecast updated through Dec 3, 2026. Three-season outlook includes this season and the next two.' for r in test.itertuples()]
                out['comparables_caption']='What happened in those forecast seasons'
                for p in PILLARS:out['stand_'+p]=stand[p];out['drive_1yr_'+p]=drive1[p];out['drive_3yr_'+p]=drive3[p]
                currents.append(out)
                profiles.append(test)
                # Three distinct OTHER franchises, and only past windows whose
                # entire three-season outcome was known at the current snapshot.
                candidates=d[d.season_start_year.add(2).le(year-1)&d.target_3yr.notna()].copy()
                imputer=p3['pipeline'].steps[0][1];scaler=p3['pipeline'].steps[1][1]
                candidate_x=scaler.transform(imputer.transform(candidates[p3['cols']]))
                query_x=scaler.transform(imputer.transform(test[p3['cols']]))
                for i,r in enumerate(test.itertuples()):
                    distance=np.mean(np.square(candidate_x-query_x[i]),axis=1);order=np.argsort(distance,kind='stable');used={r.team_id};rank=0
                    for j in order:
                        c=candidates.iloc[int(j)]
                        if c.team_id in used:continue
                        used.add(c.team_id);rank+=1
                        cohort=d[d.season_start_year.eq(c.season_start_year)]
                        position=np.flatnonzero(cohort.team_id.eq(c.team_id).to_numpy())[0]
                        comparables.append({'team_id':r.team_id,'comp_rank':rank,'comp_team_id':c.team_id,'comp_team':c.team_name,
                            'comp_season':c.season,'comp_season_start_year':int(c.season_start_year),'comp_standing_pct':c.standing_pct,
                            'comp_actual_score_1yr':actual_score(int(c.season_start_year),'1yr')[position],
                            'comp_actual_score_3yr':actual_score(int(c.season_start_year),'3yr')[position],
                            'distance':float(distance[j]),'latest_comparable_outcome_year':int(c.season_start_year)+2})
                        if rank==3:break
                    assert rank==3
                for horizon,result in [('1yr',p1),('3yr',p3)]:
                    im,sc,model=[step[1] for step in result['pipeline'].steps]
                    artifact={'league':league,'horizon':horizon,'forecast_season':2026,'seed':SEED,'alpha':result['alpha'],'l1_ratio':result['l1_ratio'],
                        'input_columns':result['cols'],'transformed_columns':result['names'],'imputer_statistics':im.statistics_.tolist(),
                        'missing_indicator_columns':im.indicator_.features_.tolist(),'scaler_mean':sc.mean_.tolist(),'scaler_scale':sc.scale_.tolist(),
                        'coefficients':model.coef_.tolist(),'intercept':float(model.intercept_),'forecast_mean':float(result['pred'].mean()),'forecast_sample_sd':result['sd'],
                        'last_training_outcome_year':result['last_training_outcome_year'],'score_formula':'clip(round(100*Phi((linear_forecast-cohort_mean)/cohort_sample_sd)),1,100)'}
                    (MODELS/f'{league.lower()}_{horizon}_model.json').write_text(json.dumps(artifact,indent=2))
            print('Website exports',league,year,'headline',int(p1['score'].min()),'to',int(p1['score'].max()),flush=True)
    current=pd.concat(currents,ignore_index=True);history=pd.concat(histories,ignore_index=True)
    # Exact website schema, with extra audit/timing fields ignored by the UI.
    for frame in [current,history]:
        for c in [c for c in frame if c.startswith(('doom_score','score_3yr','score_lo80','score_hi80','actual_score'))]:
            frame[c]=frame[c].astype('Int64')
    current.to_csv(OUT/'doom_scores_nba_nfl_current.csv',index=False)
    history.to_csv(OUT/'doom_scores_nba_nfl_history.csv',index=False)
    pd.DataFrame(comparables).to_csv(OUT/'comparables_current.csv',index=False)
    pd.concat(profiles,ignore_index=True).to_csv(OUT/'team_profile_current.csv',index=False)
    pd.DataFrame(long_drivers).to_csv(OUT/'feature_contributions_long.csv',index=False)
    pd.DataFrame(model_audit).to_csv(OUT/'model_cutoff_audit.csv',index=False)
    evaluation=pd.DataFrame(metrics);evaluation.to_csv(OUT/'backtest_by_year.csv',index=False)
    totals=[]
    for (league,horizon),g in evaluation.groupby(['league','horizon']):
        totals.append({'league':league,'horizon':horizon,'tested_cohorts':len(g),'team_seasons':int(g.rows.sum()),
            'mean_raw_mae':g.raw_target_mae.mean(),'mean_rank_correlation':g.rank_correlation.mean(),
            'standing_only_mean_raw_mae':g.standing_only_mae.mean(),'standing_only_mean_rank_correlation':g.standing_only_rank_correlation.mean(),
            'mean_side_of50_accuracy':g.side_of50_accuracy.mean(),
            'nominal80_coverage':g.nominal80_coverage.mean() if 'nominal80_coverage' in g else np.nan})
    summary=pd.DataFrame(totals);summary.to_csv(OUT/'backtest_summary.csv',index=False)
    assert len(current)==62 and not current.team_id.duplicated().any()
    audit=pd.DataFrame(model_audit)
    assert audit.last_training_outcome_year.le(audit.allowed_outcome_year).all()
    assert audit.last_selection_outcome_year.dropna().le(audit.loc[audit.last_selection_outcome_year.notna(),'allowed_outcome_year']).all()
    print(summary.to_string(index=False));return current,history,summary


if __name__=='__main__':run()
