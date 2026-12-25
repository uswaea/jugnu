import { useRef, useState } from 'react'
import { save, useJugnu } from '../shared/useJugnu'
import Icon from './Icons'
import PeopleCount from './PeopleCount'
import Decision from './Decision'
import './ReportDetails.css'

// The open report: what the family said, what we know, and the Confirmed button.
// Give it one row of reports from useJugnu(): <ReportDetails report={report} />
export default function ReportDetails({ report, onUpdate }) {
  // Until Dashboard.jsx uses useJugnu(), it sends the old demo reports. They keep the old panel.
  if ('people_reported' in report) return <OldPanel report={report} onUpdate={onUpdate} />
  return <ReportCard key={report.id} report={report} />
}

const when = (t) => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })

// icon, field in the reports table, label, how to show it, and the input for typing it
const FIELDS = [
  ['person', 'people', 'Who', String, { maxLength: 200 }],
  ['people', 'people_count', 'How many people', String, { type: 'number', min: 1, max: 999, step: 1 }],
  ['route', 'vehicle', 'Vehicle', String, { maxLength: 200 }],
  ['pin', 'last_place', 'Last place', String, { maxLength: 200 }],
  ['pin', 'last_km', 'Km from the start of the road', (km) => `${km} km`, { type: 'number', step: 'any' }],
  ['eye', 'last_time', 'Last contact', when, { type: 'datetime-local' }],
  ['route', 'direction', 'Going towards', String, { maxLength: 200 }],
]

function ReportCard({ report: r }) {
  const { questions, reports } = useJugnu()
  const [editing, setEditing] = useState(false)
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const saving = useRef(false) // a double press must not save twice

  const store = async (changes) => {
    if (saving.current) return false
    saving.current = true
    setBusy(true)
    setProblem('')
    let done = true
    try {
      await save('reports', r.id, changes)
    } catch {
      done = false
      setProblem('Not saved. Check the connection and try again.')
    }
    saving.current = false
    setBusy(false)
    return done
  }

  const missing = r.state === 'open' || r.state === 'seen'
  const call = missing && r.needs_check && !r.checked
  const status = { found: 'Found', safe: 'Safe' }[r.state] || (r.checked ? 'Confirmed' : 'Not checked yet')
  // The road score cannot use a report without these two.
  const needed = [r.last_time == null && 'the time of the last contact', r.last_km == null && 'the km'].filter(Boolean).join(' and ')
  const asked = questions.filter((q) => q.report_id === r.id)
  // The agent thinks these are the same people. Confirmed merges them, so there must be a way to say no first.
  const copyOf = missing && !r.checked && reports.find((other) => other.id === r.same_as)

  return (
    <aside className="panel report-card" aria-label="Open report">
      <div className="panel-scroll">
        <section className="block" aria-label="Message">
          <div className="report-head">
            <h3 className="label">Family&rsquo;s message</h3>
            <span className={`chip ${missing && !r.checked ? 'alert' : ''}`}>{status}</span>
          </div>
          {r.message ? <p className="said" dir="auto">{r.message}</p> : <p className="soft">No message yet.</p>}
          {asked.map((q) => (
            <div key={q.id} className="asked">
              <p className="soft" dir="auto">{q.question}</p>
              {q.answer ? <p dir="auto">{q.answer}</p> : <span className="chip">No answer yet</span>}
            </div>
          ))}
        </section>

        {editing ? (
          <DetailsForm report={r} busy={busy} problem={problem} onSave={store} onClose={() => { setEditing(false); setProblem('') }} />
        ) : (
          <section className="block" aria-label="Details">
            <dl className="lines">
              {FIELDS.map(([icon, field, label, show]) => (
                <div key={field}>
                  <dt><Icon name={icon} />{label}</dt>
                  {/* null means nobody knows yet. Never show it as 0. */}
                  <dd dir="auto">{r[field] == null ? <span className="chip">Not known yet</span> : show(r[field])}</dd>
                </div>
              ))}
            </dl>
          </section>
        )}
      </div>

      {!editing && (
        <section className="decision">
          {call && (
            <>
              <p className="label">Jugnu asks you to check</p>
              <h3>Call this family</h3>
            </>
          )}
          {copyOf && (
            <div className="maybe-same">
              <p>Maybe the same people as <b dir="auto">{copyOf.people || 'a report with no name yet'}</b>{copyOf.vehicle && <> in <span dir="auto">{copyOf.vehicle}</span></>}. Confirmed will count them once.</p>
              <button disabled={busy} onClick={() => store({ same_as: null })}>Not the same people</button>
            </div>
          )}
          {r.phone && <p>Phone: <a href={`tel:${r.phone.replace(/[^+\d]/g, '')}`}>{r.phone}</a></p>}
          {missing && needed && <p className="warn">The road score cannot use this report without {needed}.</p>}
          {problem && <p className="warn" role="alert">{problem}</p>}
          <div className="actions">
            {missing && !r.checked && <button className="main" disabled={busy} onClick={() => store({ checked: true })}>Confirmed</button>}
            <button disabled={busy} onClick={() => { setEditing(true); setProblem('') }}>Fix details</button>
          </div>
          {missing && !r.checked && <small>Press Confirmed only after the family says the details are right.</small>}
        </section>
      )}
    </aside>
  )
}

// A time input has no time zone, so it uses the one of this computer. Supabase gets the exact moment.
export const toInput = (field, value) => {
  if (value == null) return ''
  if (field !== 'last_time') return String(value)
  const time = new Date(value)
  return new Date(time - time.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}
const toValue = (field, text) => {
  if (!text) return null // an empty box means not known, never 0
  if (field === 'last_time') return new Date(text).toISOString()
  return field === 'people_count' || field === 'last_km' ? Number(text) : text
}

function DetailsForm({ report, busy, problem, onSave, onClose }) {
  const { road_parts, incident } = useJugnu()
  const places = incident?.places ?? []
  const [before] = useState(() => Object.fromEntries(FIELDS.map(([, field]) => [field, toInput(field, report[field])])))
  const [form, setForm] = useState(before)
  const limits = {
    last_km: road_parts.length ? { min: Math.min(...road_parts.map((p) => p.start_km)), max: Math.max(...road_parts.map((p) => p.end_km)) } : {},
    last_time: { max: toInput('last_time', Date.now()) },
  }

  const submit = async (e) => {
    e.preventDefault()
    // Save only what was typed here, so details the agent added in the meantime are kept.
    const changed = FIELDS.map(([, field]) => field).filter((field) => form[field].trim() !== before[field])
    if (!changed.length) return onClose()
    if (await onSave(Object.fromEntries(changed.map((field) => [field, toValue(field, form[field].trim())])))) onClose()
  }

  return (
    <form className="block details-form" aria-label="Fix details" onSubmit={submit}>
      {FIELDS.map(([, field, label, , input]) => (
        <label key={field}>
          <span>{label}</span>
          {field === 'direction' && places.length > 1 ? (
            // The road score only knows its two ends, so choose one
            <select value={form[field]} onChange={(e) => setForm({ ...form, [field]: e.target.value })}>
              <option value="">Not known</option>
              {[...new Set([places[0].name, places.at(-1).name, before[field]].filter(Boolean))].map((name) => <option key={name}>{name}</option>)}
            </select>
          ) : (
            <input dir="auto" autoComplete="off" {...input} {...limits[field]} value={form[field]} onChange={(e) => setForm({ ...form, [field]: e.target.value })} />
          )}
          {field === 'last_km' && places.length > 0 && <small className="soft">{places.map((p) => `${p.name} ${p.km}`).join(', ')}</small>}
        </label>
      ))}
      <p className="soft">Leave a box empty if nobody knows.</p>
      {problem && <p role="alert">{problem}</p>}
      <div className="actions">
        <button className="main" disabled={busy}>Save details</button>
        <button type="button" disabled={busy} onClick={onClose}>Cancel</button>
      </div>
    </form>
  )
}

// The panel for the old demo reports. Delete it, and its two imports, when Dashboard.jsx uses useJugnu().
function OldPanel({ report: r, onUpdate }) {
  const facts = [
    ['injury', 'Injuries', r.injured ? 'Reported' : 'None reported', r.injured],
    ['pin', 'Location', r.location_clear ? 'Exact' : 'Not exact', !r.location_clear],
    ['route', 'Access', r.hard_to_reach ? 'Hard to reach' : 'Team can reach', r.hard_to_reach],
    r.female_rescuer && ['person', 'Female rescuer', 'Requested', true],
  ].filter(Boolean)

  return (
    <aside className="panel" aria-label="Open report">
      <div className="panel-scroll">
        <PeopleCount report={r} />
        <section className="block" aria-label="Situation">
          <dl className="lines">
            {facts.map(([icon, label, value, alert]) => (
              <div key={label}><dt><Icon name={icon} />{label}</dt><dd><span className={`chip ${alert ? 'alert' : ''}`}>{value}</span></dd></div>
            ))}
          </dl>
          {r.note && <p className="note">{r.note}</p>}
        </section>
      </div>
      <Decision report={r} onUpdate={onUpdate} />
    </aside>
  )
}
