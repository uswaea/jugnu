// What the list and the top bar need to know about reports from useJugnu().
export const NOT_KNOWN = 'Not known yet'

// Show a report once we know something: the family wrote, or someone typed the people in from a phone call.
// Before that it is only a private link that nobody has used.
export const hasStarted = (r) => Boolean(r.message?.trim() || r.people?.trim() || r.people_count != null)

// "seen" means a drone saw them. They are still missing until someone marks them Found or Safe.
export const isMissing = (r) => r.state === 'open' || r.state === 'seen'

// same_as on its own is only the agent's guess. It is merged after a person confirms the report.
export const isMerged = (r) => r.same_as != null && r.checked

// How many people are still missing: { people, unknown }.
// unknown = how many groups have no number yet. They are counted on their own, never added in as 0.
// Merged reports are the same people, so they count once, and if one of them is found the group is found.
export function stillMissing(reports) {
  const group = Object.fromEntries(reports.map((r) => [r.id, r.id]))
  // Again and again, because a report can be merged into one that is merged too.
  reports.forEach(() =>
    reports.forEach((r) => {
      if (isMerged(r) && r.same_as in group) group[r.id] = group[r.same_as] = [group[r.id], group[r.same_as]].sort()[0]
    }),
  )

  const total = { people: 0, unknown: 0 }
  for (const id of new Set(Object.values(group))) {
    const rows = reports.filter((r) => group[r.id] === id)
    if (!rows.every(isMissing)) continue
    const known = rows.filter((r) => r.people_count != null)
    const main = known.find((r) => !isMerged(r)) || known[0]
    if (main) total.people += main.people_count
    else total.unknown += 1
  }
  return total
}
