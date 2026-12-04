import { useEffect, useState } from 'react'
import { loadDoomScores, type DoomRow } from './data'

function App() {
  const [rows, setRows] = useState<DoomRow[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    loadDoomScores()
      .then((r) => setRows([...r].sort((a, b) => b.doom_score - a.doom_score)))
      .catch((e: Error) => setError(e.message))
  }, [])

  return (
    <main>
      <h1>Doom Score</h1>
      <p>How doomed is each WNBA and PWHL team heading into next season?</p>

      {error && <p role="alert">{error}</p>}
      {!rows && !error && <p>Loading…</p>}

      {rows && (
        <table>
          <thead>
            <tr>
              <th>Team</th>
              <th>League</th>
              <th>Season</th>
              <th className="num">Doom score</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.team_id}>
                <td>{r.team_name}</td>
                <td>{r.league}</td>
                <td>{r.season}</td>
                <td className="num">{r.doom_score}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </main>
  )
}

export default App
