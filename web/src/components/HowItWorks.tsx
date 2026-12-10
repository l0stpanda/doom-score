import { useEffect, useState } from 'react'
import { copy } from '../copy'
import { resetHints } from '../hints'
import { useStore } from '../store'

const REPO = 'https://github.com/l0stpanda/doom-score'

export function HowItWorks() {
  const { model } = useStore()
  const [reset, setReset] = useState(false)
  useEffect(() => {
    const target = document.getElementById(window.location.hash.slice(1))
    target?.scrollIntoView?.({block:'start'})
  }, [])
  const forecasts = model.leagues.map((league) => {
    const teams = model.teams.filter((team) => team.league === league && team.row !== null)
    const first = teams.find((team) => typeof team.row?.doom_score_1yr === 'number')
    const three = teams.find((team) => model.score3yr(team) !== null)
    const dates = [...new Set(teams.flatMap((team) => {
      const date = team.row?.forecast_as_of || team.row?.record_as_of
      return typeof date === 'string' && date ? [date] : []
    }))].sort()
    return {league, first, three, dates}
  })
  return (
    <main className="help-page how-page">
      <header className="how-intro">
        <p className="how-eyebrow">A guide to Doom Viz</p>
        <h1>How it works</h1>
        <p className="lede">Understand the score, explore the evidence, and see where the forecast is uncertain.</p>
      </header>
      <nav className="how-nav" aria-label="On this page">
        <a href="#doom-score">The score</a>
        <a href="#forecast-windows">Forecast windows</a>
        <a href="#charts">Reading the charts</a>
        <a href="#reliability">Reliability</a>
        <a href="#data-sources">Data and sources</a>
      </nav>

      <section id="doom-score" className="how-section" aria-labelledby="score-title">
        <h2 id="score-title">What is Doom Score?</h2>
        <p>Doom Score is a 1–100 measure of a team’s predicted performance relative to other teams in its own league. Higher means a worse outlook; 50 means a league-average forecast.</p>
        <ol className="score-guide" aria-label="Doom Score scale">
          <li><strong className="safe-ink">1</strong><span>Better outlook</span></li>
          <li><strong>50</strong><span>League average</span></li>
          <li><strong className="doom-ink">100</strong><span>Worse outlook</span></li>
        </ol>
        <p><strong>It is not a probability or a predicted win rate.</strong> A score of 80 does not mean an 80% chance of losing, and 50 does not mean a .500 win rate. It also does not mean the team is guaranteed to finish at a particular rank.</p>
        <p>Each team is compared with its own league. An NBA team and an NFL team with the same score have similar relative outlooks within their leagues, not equal absolute strength or equally reliable predictions.</p>
        <p>Scores from 45 through 55 use a neutral “Near league average” label. This is a display grouping to avoid overstating small differences, not a confidence interval or a change to the forecast.</p>
        <details className="how-technical">
          <summary>How is the number calculated?</summary>
          <p>The models first estimate performance. A raw doom forecast describes worse performance with a higher value. That forecast is standardized relative to the other forecasts in the same league and season, then converted using the standard normal cumulative distribution function.</p>
          <code>z = (forecast − league mean forecast) / league forecast standard deviation<br />score = round(100 × Φ(z)), clipped to 1–100</code>
          <p>This conversion puts a league-average forecast at 50. Approximately 16 and 84 are one standard deviation below and above average. The transformation is a display scale, not a calibrated probability or an empirical percentile rank.</p>
        </details>
      </section>

      <section id="forecast-windows" className="how-section" aria-labelledby="windows-title">
        <h2 id="windows-title">What period does it predict?</h2>
        <p>Use “One season” or “Three seasons” in the header to choose the forecast horizon. The main score, charts and explanations update together. “Three-season outlook” summarizes average relative performance over the named forecast season and the following two seasons. The team page shows the actual forecast years; it is not just a prediction for the third year.</p>
        <p>For NBA and NFL, the one-season forecast estimates the final result of the season already underway, using the dated snapshot. Their three-season window includes <strong>this season plus the next two</strong>. NHL forecasts also include a season-so-far update. MLB, WNBA and PWHL use entering-season forecasts based on available prior records and roster inputs.</p>
        <div className="how-table-wrap" role="region" aria-label="Available league forecasts" tabIndex={0}>
          <table className="how-table">
            <caption>Available forecast seasons in the loaded dataset</caption>
            <thead><tr><th scope="col">League</th><th scope="col">One season</th><th scope="col">Three-season window</th><th scope="col">Forecast snapshot</th></tr></thead>
            <tbody>{forecasts.map(({league, first, three, dates}) => <tr key={league}>
              <th scope="row">{league}</th>
              <td>{first ? model.forecastWindow(first, '1yr') ?? 'Season not supplied' : 'Unavailable'}</td>
              <td>{three ? model.forecastWindow(three, '3yr') ?? 'Season not supplied' : 'Unavailable'}</td>
              <td>{dates.length ? dates.join(', ') : 'No dated in-season update supplied'}</td>
            </tr>)}</tbody>
          </table>
        </div>
        <p className="muted">Snapshot dates describe information included in the saved forecast; scores are not live updates. WNBA and PWHL currently have no three-season forecasts.</p>
      </section>

      <section id="charts" className="how-section" aria-labelledby="charts-title">
        <h2 id="charts-title">How do I read the charts?</h2>
        <h3>Record and outlook are different</h3>
        <p>“Most recent season” shows the latest available observed win rate, with its season and cutoff date. Some leagues have season-so-far records; others have only a completed season. A team can have a strong previous record and a poor current outlook if its newer results or other inputs indicate a decline.</p>
        <p>On the chart, the horizontal position compares that record with the team’s league; it is not the raw win rate. The vertical position shows Doom Score, with better outlooks toward the top. Dashed lines mark the two league-relative midpoints. The displayed NHL record is win rate; the NHL forecasting model still uses standings points percentage among its inputs.</p>
        <h3>The attribute bars explain the model</h3>
        <p>Record, Rebuild, Continuity, Finances, Age, Star dependence, Context and Contracts group related inputs. Bars to the right push the forecast toward a worse outlook; bars to the left pull it toward a better one. Hover, focus or tap an attribute label for its league-specific definition.</p>
        <p>A longer bar means a larger contribution to this forecast, not a larger raw measurement. Record combines several performance measures and often has the most influence. A zero contribution means the attribute has no effect in that fitted forecast; “n/a” means no measured contribution is available. Neither proves that the underlying attribute is unimportant in real sports.</p>
        <p>The contributions combine on the model’s standardized scale before conversion to the displayed score. They are model associations, not proven causes. An upward Finances bar does not, by itself, establish that spending caused worse performance.</p>
        <h3>The map shows predicted outlook</h3>
        <p>The map’s colors blend nearby teams’ predicted outlooks using distance weights. The regional summary is the simple average for teams assigned to that region, so it need not exactly match the local heat color. League filters change which teams contribute. Gray areas indicate no nearby located teams, not a score of zero.</p>
        <h3>A forecast range expresses uncertainty</h3>
        <p>The three-season range is a nominal 80% prediction range based on historical errors. Wide ranges mean the future is difficult to pin down. They are not guarantees, and a range that crosses 50 allows outcomes on either side of the league average.</p>
      </section>

      <section id="reliability" className="how-section" aria-labelledby="reliability-title">
        <h2 id="reliability-title">How reliable is it?</h2>
        <p>The project evaluates forecasts against historical outcomes and compares models with simpler record-based baselines. Validation methods, available seasons and prediction timing differ by league. A model using games already played has an information advantage over a preseason model, so headline accuracy numbers should not be compared directly across leagues.</p>
        <p>“Right side of 50” counts past forecasts that agreed with the observed result about being above or below league average. It does <strong>not</strong> measure how close the numerical scores were. Predicting 95 when the observed score was 51 counts as the correct side, despite a large numerical error.</p>
        <p>Current records explain much of the signal. The NBA/NFL multivariate models showed modest reductions in historical prediction error over their standing-only baselines; that is not evidence of a decisive breakthrough. MLB’s documented advantage over a record-only baseline is also small. Three-season outcomes overlap across neighboring seasons, and WNBA/PWHL have especially short histories.</p>
        <p>Live updates are not a new untouched test, historical sources can be revised, and small score differences can be noise. Use the score and its range as evidence for exploration, not certainty about a team’s future.</p>
        <ul className="how-source-list">
          <li><a href={`${REPO}/blob/main/ADAM-DATA/docs/MODEL.md`}>MLB/NHL methods, backtests and limitations</a></li>
          <li><a href={`${REPO}/blob/main/LEO-DATA/doom_nba_nfl_csv/LEO-MODELS/exports/backtest_summary.csv`}>NBA/NFL validation results and record-only comparisons</a></li>
          <li><a href={`${REPO}/blob/main/BEN-MODELS/02_doom_model.ipynb`}>WNBA/PWHL model and evaluation notebook</a></li>
        </ul>
      </section>

      <section id="data-sources" className="how-section" aria-labelledby="data-title">
        <h2 id="data-title">Where does the data come from?</h2>
        <ul className="how-source-list">
          <li><strong>NBA/NFL:</strong> collected game, player and draft records, plus available prior payroll measures and dated cap projections. See the <a href={`${REPO}/blob/main/LEO-DATA/doom_nba_nfl_csv/README.md`}>data dictionary, sources and model notes</a>.</li>
          <li><strong>MLB/NHL:</strong> league statistics, player and draft records, front-office references, and available MoneyPuck/Cot’s measures. Coverage differs between baseball and hockey. See the <a href={`${REPO}/blob/main/ADAM-DATA/docs/MODEL.md`}>source and feature definitions</a>.</li>
          <li><strong>WNBA/PWHL:</strong> project team-season datasets covering performance, roster age, concentration, continuity, drafts, contracts and team context where available. See the <a href={`${REPO}/blob/main/BEN-DATA/README.md`}>dataset definitions</a>.</li>
        </ul>
        <p>Missing data is not a verified zero. Some inputs use proxies or historical values, and some pillars are unmeasured. For example, NBA finances are not current cap space, NFL cap measures are dated projections, and NHL/PWHL financial pillars are unmeasured. Expansion teams can have estimated historical records because they have not played a prior season.</p>
        <p>Map locations for WNBA/PWHL are representative city/metro points, not verified arena entrances. Adding locations changes geographic coverage, not the team statistics or forecasts.</p>
        <p><a href="/data/doom_scores_all_leagues.csv" download>Download current score data (CSV)</a> · <a href={REPO}>View the project repository</a></p>
      </section>

      <section className="how-section" aria-labelledby="tips-title">
        <h2 id="tips-title">Explore with the first-time tips</h2>
        <p>Search for a favorite team, choose a league, or use “Most doomed” and “Safest” to find a starting point. Open a team’s full page to inspect its forecast and compare it with another team.</p>
        <button type="button" className="chip" onClick={() => { resetHints(); setReset(true) }}>{copy.resetHints}</button>
        {reset && <span className="muted" role="status"> {copy.hintsReset}</span>}
        <p><a className="link" href="/">{copy.backHome}</a></p>
      </section>
    </main>
  )
}
