import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useReports } from '../shared/ReportsContext'
import { TYPES } from '../dashboard/decide'
import Icon from '../dashboard/Icons'
import Mascot from './Mascot'
import { getLocation } from './location'

const QUESTIONS = ['What happened?', 'Where?', 'How many people are missing?', 'What else do you know?', 'Anything else?']
const LAST = QUESTIONS.length
const EMPTY = {
  type: null, place: '', spot: null,
  people: '1', // '' means "not known"
  exact: null, injured: null, hard: null, female: null, // null means "not answered"
  note: '',
}

// Yes / No. Pressing the chosen answer again clears it.
function YesNo({ icon, label, value, onChange }) {
  return (
    <div className="yes-no" role="group" aria-label={label}>
      <span><Icon name={icon} size={24} />{label}</span>
      <div className="segmented">
        {[[true, 'Yes'], [false, 'No']].map(([answer, text]) => (
          <button key={text} type="button" aria-pressed={value === answer} onClick={() => onChange(value === answer ? null : answer)}>{text}</button>
        ))}
      </div>
    </div>
  )
}

// The dashboard only knows yes or no, so anything left out is written in the note.
function toReport(f) {
  const unknown = [f.injured === null && 'injuries', f.hard === null && 'access'].filter(Boolean)
  return {
    type: f.type,
    place: f.place.trim() || 'Phone location',
    lat: f.spot?.lat ?? null,
    lng: f.spot?.lng ?? null,
    people_reported: f.people === '' ? null : Number(f.people),
    injured: f.injured === true,
    hard_to_reach: f.hard === true,
    female_rescuer: f.female === true,
    location_clear: f.exact === true,
    note: [
      f.note.trim(),
      unknown.length > 0 && `[Not known: ${unknown.join(', ')}]`,
      f.spot && `[Map point: the reporter's phone, accurate to about ${f.spot.accuracy} m]`,
    ].filter(Boolean).join(' '),
  }
}

export default function ReportForm({ onHome }) {
  const { addReport } = useReports()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [form, setForm] = useState(EMPTY)
  const [finding, setFinding] = useState(false)
  const [problem, setProblem] = useState('')
  const [sent, setSent] = useState(null)
  const heading = useRef(null)
  const sending = useRef(false) // a double press must not send two reports
  const set = (changes) => { setForm((f) => ({ ...f, ...changes })); setProblem('') }

  // The step is in the address, so the phone's back button goes back one question.
  const asked = Math.min(Math.max(Math.trunc(Number(params.get('step'))) || 1, 1), LAST)
  const step = form.type ? asked : 1
  const goTo = (n, options) => setParams({ screen: 'form', step: n }, options)

  // After a page refresh the answers are gone, so start again at question 1.
  useEffect(() => { if (asked !== step) goTo(step, { replace: true }) }, [asked, step])

  // Screen readers read each new question.
  useEffect(() => { setProblem(''); heading.current?.focus(); window.scrollTo(0, 0) }, [step, sent])

  const findMe = async () => {
    setFinding(true)
    setProblem('')
    const spot = await getLocation()
    setFinding(false)
    if (spot) setForm((f) => ({ ...f, spot }))
    else setProblem('We could not get your location. Write the place.')
  }

  const next = (e) => {
    e.preventDefault()
    if (step === 2 && !form.place.trim() && !form.spot) return setProblem('Write a place, or use your location.')
    if (step < LAST) return goTo(step + 1)
    if (sending.current) return
    sending.current = true
    setSent(addReport(toReport(form)))
  }

  const count = (by) => set({ people: String(Math.min(999, Math.max(1, (Number(form.people) || 0) + by))) })

  if (sent)
    return (
      <main className="screen">
        <Mascot />
        <section className="card">
          <h1 ref={heading} tabIndex={-1}>Report sent</h1>
          <p>Keep your phone on.</p>
          <dl className="lines">
            <div><dt className="label"><Icon name={sent.type} />Report</dt><dd><span className="chip">{sent.id}</span></dd></div>
            <div><dt className="label"><Icon name="people" />Missing</dt><dd><span className="chip">{sent.people_reported ?? 'Not known'}</span></dd></div>
          </dl>
          <div className="actions"><button className="button main" onClick={onHome}>Done</button></div>
        </section>
      </main>
    )

  return (
    <main className="screen">
      <form className="steps" onSubmit={next} noValidate>
        <div className="progress" role="img" aria-label={`Question ${step} of ${LAST}`}>
          {QUESTIONS.map((q, i) => <i key={q} className={i < step ? 'lit' : ''} />)}
        </div>
        <header className="question">
          <Mascot />
          <h1 ref={heading} tabIndex={-1}>{QUESTIONS[step - 1]}</h1>
        </header>

        {step === 1 && (
          <div className="types">
            {Object.entries(TYPES).map(([type, label]) => (
              <button key={type} type="button" aria-pressed={form.type === type} onClick={() => { set({ type }); goTo(2) }}>
                <Icon name={type} size={36} />{label}
              </button>
            ))}
          </div>
        )}

        {step === 2 && (
          <section className="card">
            <div className="field">
              <label htmlFor="place">Village, road or landmark</label>
              <input id="place" value={form.place} onChange={(e) => set({ place: e.target.value })} maxLength={120} autoComplete="off" />
            </div>
            {form.spot ? (
              <div className="added">
                <span><Icon name="pin" size={24} />Location added</span>
                <button type="button" className="icon-button" aria-label="Remove location" onClick={() => set({ spot: null })}><Icon name="close" size={24} /></button>
              </div>
            ) : (
              <button type="button" className="button" disabled={finding} onClick={findMe}>
                <Icon name="pin" size={24} />{finding ? 'Finding you...' : 'Use my location'}
              </button>
            )}
            <small>Use your location only if they are near you.</small>
            <YesNo icon="eye" label="Do you know the exact location?" value={form.exact} onChange={(exact) => set({ exact })} />
          </section>
        )}

        {step === 3 && (
          <section className="card">
            <div className="counter">
              <button type="button" aria-label="One less" disabled={Number(form.people) <= 1} onClick={() => count(-1)}><Icon name="minus" size={28} /></button>
              <input
                aria-label="Number of people missing" inputMode="numeric" placeholder="?" value={form.people} autoComplete="off"
                onChange={(e) => set({ people: e.target.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 3) })}
              />
              <button type="button" aria-label="One more" onClick={() => count(1)}><Icon name="plus" size={28} /></button>
            </div>
            {/* One light for each missing person, like the dashboard */}
            <div className="people-lights" aria-hidden="true">
              {Array.from({ length: Math.min(Number(form.people) || 0, 40) }, (_, i) => <i key={i} />)}
            </div>
            <button type="button" className="button" aria-pressed={form.people === ''} onClick={() => set({ people: '' })}>I do not know</button>
          </section>
        )}

        {step === 4 && (
          <section className="card">
            <YesNo icon="injury" label="Is anyone injured?" value={form.injured} onChange={(injured) => set({ injured })} />
            <YesNo icon="route" label="Is it hard to reach?" value={form.hard} onChange={(hard) => set({ hard })} />
            <YesNo icon="person" label="Do you want a female rescuer?" value={form.female} onChange={(female) => set({ female })} />
            <small>Skip what you do not know.</small>
          </section>
        )}

        {step === 5 && (
          <section className="card">
            <div className="field">
              <label htmlFor="note">Note (you can skip this)</label>
              <textarea id="note" rows={4} value={form.note} onChange={(e) => set({ note: e.target.value })} maxLength={500} />
            </div>
            <dl className="lines">
              <div><dt className="label"><Icon name={form.type} />What</dt><dd>{TYPES[form.type]}</dd></div>
              <div><dt className="label"><Icon name="pin" />Where</dt><dd>{form.place.trim() || 'Your location'}</dd></div>
              <div><dt className="label"><Icon name="people" />Missing</dt><dd>{form.people || 'Not known'}</dd></div>
            </dl>
          </section>
        )}

        <p className="problem" role="alert">{problem}</p>

        <div className="step-actions">
          <button type="button" className="button" onClick={() => (step === 1 ? onHome() : navigate(-1))}>{step === 1 ? 'Cancel' : 'Back'}</button>
          {form.type && <button className="button main">{step === LAST ? 'Send report' : 'Next'}</button>}
        </div>
      </form>
    </main>
  )
}
