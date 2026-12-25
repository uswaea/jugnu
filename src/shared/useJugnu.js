// THE DASHBOARD'S DATA. Every dashboard screen uses only these:
//
//   const { incident, road_parts, reports, questions, searches, agent_steps, floods } = useJugnu()
//   await save('searches', id, { state: 'approved' })     change one row
//   await add('reports', { phone: '0300 0000000' })       add one row to the flood on the screen, and get it back
//   await startFlood({ name, started_at, places, parts })  a new flood with its road, and show it
//   await openFlood(id)                                    show another flood
//
// A flood here is any incident on a road, such as a landslide. The screens say incident.
// Several can happen at once. floods is every active one: { id, name, state, needsYou }.
// The rest is only the flood on the screen.
//
// With a .env file this is Supabase, and every change by anyone shows up without a refresh.
// Until someone logs in, incident is null and the lists are empty.
// Without a .env file it is made-up data in memory, and a refresh resets it.
//
// save, add and startFlood throw an error when the database refuses. Show the message, and do not show the change as saved.
import { useSyncExternalStore } from 'react'
import * as example from './example'
import { supabase } from './supabase'

const EMPTY = { incident: null, floods: [], road_parts: [], reports: [], questions: [], searches: [], agent_steps: [] }
const MADE_UP = {
  incident: example.incident, floods: [forList({ ...example.incident, reports: example.reports, searches: example.searches })], road_parts: example.roadParts, reports: example.reports,
  questions: example.questions, searches: example.searches, agent_steps: example.agentSteps,
}

// A flood for the list. needsYou: a search or a phone call waits for a person there.
function forList({ id, name, state, reports, searches }) {
  const call = reports.some((r) => r.needs_check && !r.checked && ['open', 'seen'].includes(r.state))
  return { id, name, state, needsYou: call || searches.some((s) => s.state !== 'done') }
}

let data = supabase ? EMPTY : MADE_UP
// The flood that a person chose. This computer remembers it. Without a choice it is the newest.
const CHOICE = 'jugnu-flood'
let chosen = null
try {
  chosen = localStorage.getItem(CHOICE)
} catch { /* some browsers do not allow it */ }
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

export async function openFlood(id) {
  chosen = id
  try {
    localStorage.setItem(CHOICE, id)
  } catch { /* then it is only remembered until a refresh */ }
  if (!supabase) return showMadeUp(madeUp.get(id))
  await refresh()
}

// places: [{ name, km }] from the start of the road to its end. parts: 5 times { start_km, end_km, line }.
export async function startFlood({ name, started_at, places, parts }) {
  const id = supabase
    ? await ask(supabase.rpc('start_flood', { flood_name: name, flooded_at: started_at, road_places: places, parts }))
    : startMadeUp({ name, started_at, places }, parts)
  await openFlood(id)
  return id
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
  // Every active flood, the newest first. If none is active, the last one.
  const all = await ask(supabase.from('incidents').select('*, searches(state), reports(state, checked, needs_check)').order('state').order('started_at', { ascending: false }).limit(20))
  const active = all.filter((flood) => flood.state === 'active')
  const open = active.length ? active : all.slice(0, 1)
  let next = EMPTY
  if (open.length) {
    const { searches: _, reports: __, ...incident } = open.find((flood) => flood.id === chosen) ?? open[0]
    const rows = (table, order = 'created_at') => ask(supabase.from(table).select().eq('incident_id', incident.id).order(order))
    const [road_parts, reports, searches, questions, steps] = await Promise.all([
      rows('road_parts', 'number'), rows('reports'), rows('searches'),
      ask(supabase.from('questions').select('*, reports!inner(incident_id)').eq('reports.incident_id', incident.id).order('created_at')),
      ask(supabase.from('agent_steps').select().eq('incident_id', incident.id).order('created_at', { ascending: false }).limit(200)),
    ])
    next = {
      incident, floods: open.map(forList), road_parts, reports, searches,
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

const madeUp = new Map([[MADE_UP.incident.id, MADE_UP]]) // every flood by its id. data is the one on the screen

function showMadeUp(next) {
  madeUp.set(next.incident.id, next)
  const all = [...madeUp.values()].reverse().map(({ incident, reports, searches }) => forList({ ...incident, reports, searches }))
  const active = all.filter((flood) => flood.state === 'active')
  const floods = active.length ? active : all.slice(0, 1)
  const shown = floods.find((flood) => flood.id === next.incident.id) ?? floods[0]
  show({ ...madeUp.get(shown.id), floods })
}

function startMadeUp(flood, parts) {
  const id = crypto.randomUUID()
  madeUp.set(id, {
    ...EMPTY, incident: { id, ...flood, state: 'active' },
    road_parts: parts.map((p, i) => ({ id: crypto.randomUUID(), incident_id: id, number: i + 1, score: 20, ...p })),
  })
  return id
}

function saveMadeUp(table, id, changes) {
  if (table === 'incidents') return showMadeUp({ ...data, incident: { ...data.incident, ...changes } })
  showMadeUp({ ...data, [table]: data[table].map((row) => (row.id === id ? { ...row, ...changes } : row)) })
}

function addMadeUp(table, row) {
  const made = { id: crypto.randomUUID(), incident_id: data.incident.id, created_at: new Date().toISOString() }
  if (table === 'reports') Object.assign(made, { message: null, state: 'open', checked: false, needs_check: false, private_code: crypto.randomUUID().replaceAll('-', '') })
  showMadeUp({ ...data, [table]: [...data[table], { ...made, ...row }] })
  return { ...made, ...row }
}
