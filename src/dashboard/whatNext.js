import { isMerged, isMissing } from './people'

const canScore = (r) => r.last_time != null && r.last_km != null

// Why there is no search to approve, and what brings the next one: { text, report }.
// report is the one to open, if a person has to do something. The rules are the agent's (jobs in agent/main.py).
export function whatNext(reports, searches) {
  if (!reports.length) return { text: 'Waiting for the first report.' }
  const missing = reports.filter((r) => isMissing(r) && !isMerged(r))
  if (!missing.length) return { text: 'None. Everyone reported missing is marked Found or Safe.' }

  if (!missing.some((r) => r.checked && canScore(r))) {
    const report = missing.find((r) => !r.checked && canScore(r)) || missing.find((r) => !r.checked) || missing[0]
    const who = report.people || 'this report'
    const need = [report.last_time == null && 'last contact', report.last_km == null && 'km'].filter(Boolean).join(' and ') // the names on the report card
    const steps = [need ? `add the ${need} for ${who}` : `check ${who}`, !report.checked && 'press Confirmed'].filter(Boolean)
    return { report, text: `The agent suggests it after you ${steps.join(' and ')}.` }
  }

  const seen = searches.reduce((sum, s) => sum + (s.state === 'done' ? s.checked_count ?? 0 : 0), 0)
  const reported = reports.reduce((sum, r) => sum + (r.checked && !isMerged(r) ? r.people_count || 1 : 0), 0)
  if (seen >= reported) return { report: missing[0], text: 'The drones have counted as many people as were reported. Mark who was found.' }
  return { text: 'The agent suggests it here. If nothing comes in a minute, check that it is running.' }
}
