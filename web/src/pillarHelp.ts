// Definitions describe measured inputs, not a promise that every input has a nonzero coefficient.
import type { Pillar } from './config'

const common: Record<Pillar, string> = {
  Record: 'Recent results and scoring performance. This can combine several inputs; it is not just the record printed on the page.',
  Rebuild: 'Draft selections and incoming-player experience. This is not a complete inventory of future draft picks owned.',
  Continuity: 'How much player involvement carries over from the previous team roster.',
  Finances: 'The payroll or salary-cap measures collected for this league. Coverage differs between leagues.',
  Age: 'Player ages and the share of involvement from younger players, weighted by the available playing-time measures.',
  'Star dependence': 'How much measured production or playing time is concentrated in a small group of players.',
  Context: 'Available team circumstances, such as coaching changes, expansion, relocation or data history. Inputs differ by league.',
  Contracts: 'Available information about players signed beyond the next contract expiry. This is not a full contract ledger.',
}

const definitions: Record<string, Partial<Record<Pillar, string>>> = {
  NBA: {
    Record: 'Current-season win rate, previous-season record, scoring margin, schedule-adjusted strength, scoring-based luck and prior core-player quality. The displayed record is only one part of this group.',
    Rebuild: 'First-round selections and best pick in the preceding completed draft, plus minutes from players without prior-season NBA statistics. It does not measure all future picks owned.',
    Continuity: 'Share of observed current-season minutes from players who appeared for the same team last season.',
    Finances: 'Previous completed-season payroll resources and salary paid to players with no same-team minutes. These are exposure proxies, not current cap space or a full dead-money ledger.',
    Age: 'Player age weighted by observed minutes and the share of minutes played by players under 25.',
    'Star dependence': 'The current top three players by minutes and their share of the top ten players’ positive GameScore production. GameScore is a box-score performance proxy.',
    Context: 'Available seasons of team data and shortened schedules known at the snapshot. This does not measure front-office quality.',
    Contracts: 'Consistently verified current contract exposure was not collected for this NBA model.',
  },
  NFL: {
    Record: 'Current win rate, previous-season record, scoring margin, schedule-adjusted strength, scoring-based luck and passing efficiency. The displayed record is only one part of this group.',
    Rebuild: 'First-round selections and best pick in the preceding completed draft. It does not measure all future picks owned.',
    Continuity: 'Returning offensive-player involvement and quarterback continuity. Skill-player involvement uses carries plus targets, not whole-roster snaps.',
    Finances: 'Previously published cap-room projections and previous-season dead cap. These are dated financial proxies, not a complete current guaranteed-contract ledger.',
    Age: 'Offensive skill-player age and youth share, weighted by carries plus targets, together with quarterback age. It is not a whole-roster age measure.',
    'Star dependence': 'The top three players’ share of the top ten players’ offensive opportunities, measured as carries plus targets. This is not whole-team player value.',
    Context: 'Observed head-coach changes, coaching tenure and available seasons of team data. This does not measure uncollected general-manager quality.',
    Contracts: 'Consistently verified current contract exposure was not collected for this NFL model.',
  },
  MLB: {
    Record: 'Win percentage, recent multi-season results, run differential, scoring-based luck and underlying run strength.',
    Rebuild: 'Selections among the first league-sized group of picks in the completed June draft. It is not a complete future-pick inventory.',
    Continuity: 'Share of plate appearances and batters faced from players who were on the same team the preceding season.',
    Finances: 'Opening Day payroll relative to the league average. It is not salary-cap space.',
    Age: 'Roster age weighted by plate appearances and batters faced, plus the share of that involvement from players under 25.',
    'Star dependence': 'The top three players’ share of the top ten players’ runs above replacement.',
    Context: 'General-manager and manager tenure, leadership vacancies, shortened-season flags and available data history.',
    Contracts: 'Contract exposure is not measured in this MLB model.',
  },
  NHL: {
    Record: 'Standings points percentage, recent results, goal differential, scoring-based luck and underlying shot strength. The live update also uses season-so-far standings. The displayed win rate is a separate measure.',
    Rebuild: 'Selections among the first league-sized group of picks in the completed draft. It is not a complete future-pick inventory.',
    Continuity: 'Share of time on ice from players who were on the same team the preceding season.',
    Finances: 'Payroll and cap-space measures are not collected in this NHL model.',
    Age: 'Player age weighted by time on ice and the share of time on ice from players under 25.',
    'Star dependence': 'The top three players’ share of the top ten players’ scoring points.',
    Context: 'General-manager and head-coach tenure, leadership vacancies, shortened seasons and available data history.',
    Contracts: 'Contract exposure is not measured in this NHL model.',
  },
  WNBA: {
    Record: 'Previous completed-season win percentage and point margin. Expansion teams use estimated starting records when no past season exists.',
    Rebuild: 'Number of draft selections relative to the league average, first-round selections and best pick.',
    Continuity: 'Share of previous-season playing time retained. This measure is unavailable for current WNBA rows.',
    Finances: 'Payroll as a share of the salary cap and the share of payroll guaranteed, using available prior-season measures.',
    Age: 'Playing-time-weighted age, age of the top five players by playing time and the share of playing time from under-25 players.',
    'Star dependence': 'The top three players’ share of the top ten players’ Win Shares production and playing time.',
    Context: 'Expansion, relocation and the share of roster players without statistics in the season used.',
    Contracts: 'Share of roster players signed beyond the next contract expiry. It does not describe every contract’s cost or guarantees.',
  },
  PWHL: {
    Record: 'Previous completed-season win percentage and goal margin. This model uses win percentage, not standings points percentage. New teams use estimated starting records.',
    Rebuild: 'Number of draft selections relative to the league average, first-round selections and best pick.',
    Continuity: 'Share of previous-season playing time retained in the entering roster.',
    Finances: 'Payroll and cap-space measures are not collected in this PWHL model.',
    Age: 'Playing-time-weighted age, age of the top eight players by playing time and the share of playing time from under-25 players.',
    'Star dependence': 'The top three players’ share of the top ten players’ scoring points and playing time.',
    Context: 'Expansion, relocation and the share of roster players without statistics in the season used.',
    Contracts: 'Share of players known to be signed beyond the next contract expiry. The calculation covers known contract terms only.',
  },
}

export function pillarHelp(league: string, pillar: Pillar): string {
  return definitions[league]?.[pillar] ?? common[pillar]
}

export function pillarEffect(value: number | null): string {
  if (value === null) return 'n/a: no measured contribution is available for this team and forecast. This is different from zero.'
  if (value === 0) return 'This attribute contributes zero to this forecast.'
  return value > 0 ? 'This attribute pushes this forecast toward a worse outlook.' : 'This attribute pulls this forecast toward a better outlook.'
}
