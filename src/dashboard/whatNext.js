import { isMerged, isMissing } from './people'

const canScore = (r) => r.last_time != null && r.last_km != null

// Why there is no search to approve, and what brings the next one: { text, report }.
// report is the one to open, if a person has to do something. The rules are the agent's (jobs and searches in agent/main.py).
export function whatNext(reports, searches) {
  if (!reports.length) return { text: 'Waiting for the first report.' }
  const missing = reports.filter((r) => isMissing(r) && !isMerged(r))
  if (!missing.length) return { text: 'None. Everyone reported missing is marked Found or Safe.' }

  if (!reports.some((r) => isMissing(r) && r.checked && canScore(r))) {
    const report = missing.find((r) => !r.checked && canScore(r)) || missing.find((r) => !r.checked) || missing[0]
    const who = report.people || 'this report'
    const need = [report.last_time == null && 'last contact', report.last_km == null && 'km'].filter(Boolean).join(' and ') // the names on the report card
    const steps = [need ? `add the ${need} for ${who}` : `check ${who}`, !report.checked && 'press Confirmed'].filter(Boolean)
    return { report, text: `The agent suggests it after you ${steps.join(' and ')}.` }
  }

  // The same rule as searches() in agent/main.py. Two searches of one part can see the same people, so only the higher count is used.
  const counted = searches.filter((s) => s.state === 'done' && s.checked_count)
  const most = {}
  for (const s of counted) most[s.part_number] = Math.max(most[s.part_number] ?? 0, s.checked_count)
  const size = (rows) => rows.reduce((sum, r) => sum + (r.people_count || 1), 0)
  const found = reports.filter((r) => !isMissing(r) && !isMerged(r))
  const left = reports.filter((r) => isMissing(r) && r.checked && !(isMerged(r) && reports.find((main) => main.id === r.same_as)?.checked))
  const last = counted.at(-1)
  // A family that reported after the last sighting was not part of it, so the agent keeps searching for them.
  const isNew = last && left.some((r) => Date.parse(r.created_at) > Date.parse(last.created_at))
  const seen = Object.values(most).reduce((sum, n) => sum + n, 0) - size(found)
  if (last && !isNew && seen >= size(left)) return { report: left[0], text: 'Enough people were seen. Mark who was found, or another search comes after 30 minutes.' }
  return { text: 'The agent suggests it here. If nothing comes in a minute, check that it is running.' }
}
