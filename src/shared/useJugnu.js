// THE DASHBOARD'S DATA. Every dashboard screen uses only these three things:
//
//   const { incident, road_parts, reports, questions, searches, agent_steps } = useJugnu()
//   save('searches', id, { state: 'approved' })     change one row
//   add('reports', { phone: '0300 0000000' })       add one row
//
// MADE-UP VERSION: it keeps the example data in memory, and a refresh resets it.
// Khadija replaces the inside with Supabase and live updates. The three names above stay the same,
// so nobody else has to change their screens.
import { useSyncExternalStore } from 'react'
import { agentSteps, incident, questions, reports, roadParts, searches } from './example'

let data = { incident, road_parts: roadParts, reports, questions, searches, agent_steps: agentSteps }
const listeners = new Set()

function change(table, rows) {
  data = { ...data, [table]: rows }
  listeners.forEach((tell) => tell())
}

const listen = (tell) => {
  listeners.add(tell)
  return () => listeners.delete(tell)
}

export const useJugnu = () => useSyncExternalStore(listen, () => data)

export async function save(table, id, changes) {
  change(table, data[table].map((row) => (row.id === id ? { ...row, ...changes } : row)))
}

export async function add(table, row) {
  const made = { id: crypto.randomUUID(), incident_id: data.incident.id, created_at: new Date().toISOString() }
  if (table === 'reports') Object.assign(made, { message: null, state: 'open', checked: false, needs_check: false, private_code: crypto.randomUUID().replaceAll('-', '') })
  change(table, [...data[table], { ...made, ...row }])
  return { ...made, ...row }
}
