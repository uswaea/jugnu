// What the list and the top bar need to know about reports from useJugnu().
export const NOT_KNOWN = 'Not known yet'

// "seen" means a drone saw them. They are still missing until someone marks them Found or Safe.
export const isMissing = (r) => r.state === 'open' || r.state === 'seen'

// How many people are still missing: { people, unknown }.
// unknown = how many groups have no number yet. They are counted on their own, never added in as 0.
// Merged reports (same_as) are the same people, so they count once, and if one of them is found the
// group is found. agent/tools/score_road.py follows the same rule.
export function stillMissing(reports) {
  const group = Object.fromEntries(reports.map((r) => [r.id, r.id]))
  // Again and again, because a report can be merged into one that is merged too.
  reports.forEach(() =>
    reports.forEach((r) => {
      if (r.same_as in group) group[r.id] = group[r.same_as] = [group[r.id], group[r.same_as]].sort()[0]
    }),
  )

  const total = { people: 0, unknown: 0 }
  for (const id of new Set(Object.values(group))) {
    const rows = reports.filter((r) => group[r.id] === id)
    if (!rows.every(isMissing)) continue
    const known = rows.filter((r) => r.people_count != null)
    const main = known.find((r) => r.same_as == null) || known[0]
    if (main) total.people += main.people_count
    else total.unknown += 1
  }
  return total
}
