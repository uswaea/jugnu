// Simple rules for now. The AI agent will replace this function later.
// Keep the same output: { choice: 'team' | 'drone' | 'both', reason: '...' }
export function decide(r) {
  const missing = unaccounted(r)

  if (missing !== null) {
    if (missing > 0) {
      const people = missing === 1 ? '1 person is' : `${missing} people are`
      return { choice: 'both', reason: `${people} still unaccounted for. Send a team to those seen and search again for the rest.` }
    }
    return { choice: 'team', reason: 'The drone saw as many people as were reported. Send a team to reach them.' }
  }
  if (r.injured && r.hard_to_reach)
    return { choice: 'both', reason: 'Someone is injured and the place is hard to reach. Start a team now and let the drone guide them.' }
  if (!r.location_clear)
    return { choice: 'drone', reason: 'The exact location is not known. Find the people first, then send a team.' }
  if (r.hard_to_reach)
    return { choice: 'drone', reason: 'The place is hard to reach. Check it from the air before sending a team.' }
  return { choice: 'team', reason: 'The location is known and a team can reach it. No drone is needed.' }
}

// null means we cannot say yet. Never show null as 0.
export function unaccounted(r) {
  if (r.people_seen == null || r.people_reported == null) return null
  return Math.max(0, r.people_reported - r.people_seen)
}

export const CHOICES = {
  team: 'Send a rescue team',
  drone: 'Start a drone search',
  both: 'Send a team and a drone',
}
export const TYPES = { flood: 'Flood', mountain: 'Lost on a mountain', sinkhole: 'Sinkhole', other: 'Other' }
export const STATUSES = { new: 'New', assigned: 'Assigned', done: 'Done' }
