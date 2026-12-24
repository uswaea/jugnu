// THE DASHBOARD'S DATA. Every dashboard screen uses only these three things:
//
//   const { incident, road_parts, reports, questions, searches, agent_steps } = useJugnu()
//   await save('searches', id, { state: 'approved' })     change one row
//   await add('reports', { phone: '0300 0000000' })       add one row, and get it back
//
// With a .env file this is Supabase, and every change by anyone shows up without a refresh.
// Until someone logs in, incident is null and the lists are empty.
// Without a .env file it is made-up data in memory, and a refresh resets it.
//
// save and add throw an error when the database refuses. Show the message, and do not show the change as saved.
import { useSyncExternalStore } from 'react'
import * as example from './example'
import { supabase } from './supabase'

const EMPTY = { incident: null, road_parts: [], reports: [], questions: [], searches: [], agent_steps: [] }
const MADE_UP = {
  incident: example.incident, road_parts: example.roadParts, reports: example.reports,
  questions: example.questions, searches: example.searches, agent_steps: example.agentSteps,
}

let data = supabase ? EMPTY : MADE_UP
const listeners = new Set()

function show(next) {
  data = next
  listeners.forEach((tell) => tell())
}

const listen = (tell) => {
  listeners.add(tell)
  return () => listeners.delete(tell)
}

export const useJugnu = () => useSyncExternalStore(listen, () => data)

export async function save(table, id, changes) {
  if (!supabase) return saveMadeUp(table, id, changes)
  await ask(supabase.from(table).update(changes).eq('id', id).select().single())
  await refresh()
}

export async function add(table, row) {
  if (!supabase) return addMadeUp(table, row)
  const belongs = ['incidents', 'questions'].includes(table) ? {} : { incident_id: data.incident?.id }
  const added = await ask(supabase.from(table).insert({ ...belongs, ...row }).select().single())
  await refresh()
  return added
}

// SUPABASE

async function ask(query) {
  const { data: rows, error } = await query
  if (error) throw error
  return rows
}

let user = null
let channel = null

async function read() {
  const reader = user
  // The active flood, or the last one if none is active.
  const [incident] = await ask(supabase.from('incidents').select().order('state').order('started_at', { ascending: false }).limit(1))
  let next = EMPTY
  if (incident) {
    const rows = (table, order = 'created_at') => ask(supabase.from(table).select().eq('incident_id', incident.id).order(order))
    const [road_parts, reports, searches, questions, steps] = await Promise.all([
      rows('road_parts', 'number'), rows('reports'), rows('searches'),
      ask(supabase.from('questions').select('*, reports!inner(incident_id)').eq('reports.incident_id', incident.id).order('created_at')),
      ask(supabase.from('agent_steps').select().eq('incident_id', incident.id).order('created_at', { ascending: false }).limit(200)),
    ])
    next = {
      incident, road_parts, reports, searches,
      questions: questions.map(({ reports: _, ...question }) => question),
      agent_steps: steps.reverse(),
    }
  }
  if (reader === user) show(next) // they may have logged out while we were reading
}

// One read at a time, so an older answer never replaces a newer one.
let reading = null
let again = false

async function readUntilFresh() {
  try {
    do {
      again = false
      await read()
    } while (again)
  } finally {
    reading = null
  }
}

function refresh() {
  if (reading) again = true
  else reading = readUntilFresh()
  return reading.catch((error) => console.error('Jugnu could not read the latest data.', error))
}

supabase?.auth.onAuthStateChange((_event, session) => {
  const now = session?.user.id ?? null
  if (now === user) return
  user = now
  if (channel) supabase.removeChannel(channel)
  channel = null
  show(EMPTY)
  if (!now) return
  // Supabase must finish this callback before it can answer anything else.
  setTimeout(() => {
    if (user !== now) return
    refresh()
    channel = supabase
      .channel(`jugnu-${now}`)
      .on('postgres_changes', { event: '*', schema: 'public' }, refresh)
      // Also runs after a lost connection, to catch up on what was missed.
      .subscribe((status, error) => (status === 'SUBSCRIBED' ? refresh() : error && console.error('Live updates lost. Trying again.', error)))
  }, 0)
})

// MADE-UP DATA

function saveMadeUp(table, id, changes) {
  if (table === 'incidents') return show({ ...data, incident: { ...data.incident, ...changes } })
  show({ ...data, [table]: data[table].map((row) => (row.id === id ? { ...row, ...changes } : row)) })
}

function addMadeUp(table, row) {
  const made = { id: crypto.randomUUID(), incident_id: data.incident.id, created_at: new Date().toISOString() }
  if (table === 'reports') Object.assign(made, { message: null, state: 'open', checked: false, needs_check: false, private_code: crypto.randomUUID().replaceAll('-', '') })
  show({ ...data, [table]: [...data[table], { ...made, ...row }] })
  return { ...made, ...row }
}
