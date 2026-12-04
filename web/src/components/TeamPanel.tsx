// Team panel. compact (drawer): header, score + quadrant + outlook, mini strip, drive bars.
// Full (team page) adds what the data has: stand list, 3-season outlook; sections without data are omitted.
import { MARK, LEAGUE_NOTES, PILLAR_VIEW } from '../config'
import { copy } from '../copy'
import type { Team } from '../model'
import { useStore } from '../store'
import { LeagueStrip } from './LeagueStrip'
import { ScoreBadge, TeamMark } from './marks'
import { PillarDrive, PillarStand } from './Pillars'

export function TeamPanel({ team, compact = false }: { team: Team; compact?: boolean }) {
  const { model } = useStore()
  const state = model.state(team)
  const scored = model.score(team) !== null
  const win = model.winPct(team)
  const q = model.quadrantName(team)
  const range = model.range(team)
  const s3 = model.score3yr(team)
  const showDrive = PILLAR_VIEW !== 'stand'
  const showStand = PILLAR_VIEW !== 'drive' && !compact
  return (
    <article className={`team-panel${compact ? ' compact' : ''}`} aria-label={team.name}>
      <header className="tp-head">
        <TeamMark team={team} size={MARK.header} />
        <div>
          <h2>{team.name}</h2>
          <p className="muted">
            {team.league}
            {team.season ? ` · ${team.season}` : ''}
            {win !== null && ` · ${copy.lastSeason(win)}`}
            {team.expansion && <span className="tag">{copy.expansion}</span>}
            {team.demo && <span className="tag demo">{copy.demo}</span>}
          </p>
        </div>
      </header>

      <div className="tp-score">
        <ScoreBadge team={team} large />
        {scored && q && <span className="quadrant">{q}</span>}
        {scored && <span className="muted">{copy.outlook(model.horizon)}</span>}
      </div>

      {scored && <LeagueStrip league={team.league} focus={team} mini />}
      {scored && showDrive && <PillarDrive team={team} />}

      {showStand && state !== 'none' && (
        <section>
          <h3>{copy.standHeading(team.name)}</h3>
          <PillarStand team={team} />
        </section>
      )}

      {!compact && s3 !== null && model.horizon !== '3yr' && (
        <section className="outlook3">
          <h3>{copy.outlook('3yr')}: {s3}</h3>
          {range && (
            <div className="range" aria-label={`${copy.rangeCaption}: ${range[0]} to ${range[1]}`}>
              <span className="range-bar" style={{ left: `${range[0]}%`, width: `${range[1] - range[0]}%` }} />
              <span className="range-point" style={{ left: `${s3}%` }} />
              <span className="caption">{copy.rangeCaption}</span>
            </div>
          )}
        </section>
      )}

      {!compact && LEAGUE_NOTES[team.league] && <p className="note">{LEAGUE_NOTES[team.league]}</p>}
    </article>
  )
}
