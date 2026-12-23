import { useEffect, useRef, useState } from 'react'
import { useReports } from '../shared/ReportsContext'
import Icon from '../dashboard/Icons'
import Mascot from './Mascot'
import { getLocation } from './location'

const EXACT_METRES = 200 // a less accurate location is not an exact place

// ask > finding > sent, or ask > finding > place > sent when the phone gives no location
export default function Sos({ onHome }) {
  const { addReport } = useReports()
  const [step, setStep] = useState('ask')
  const [place, setPlace] = useState('')
  const [sent, setSent] = useState(null)
  const open = useRef(false)
  const heading = useRef(null)
  const sending = useRef(false) // a double press must not send two reports

  // If the person leaves while we look for them, nothing must be sent.
  useEffect(() => {
    open.current = true
    return () => { open.current = false }
  }, [])

  // Screen readers read the new heading at each step.
  useEffect(() => heading.current?.focus(), [step])

  const send = (fields) => {
    if (sending.current) return
    sending.current = true
    // SOS does not ask how many people. null means "not known", never 0.
    setSent(addReport({ type: 'other', people_reported: null, ...fields }))
    setStep('sent')
  }

  const start = async () => {
    setStep('finding')
    const spot = await getLocation()
    if (!open.current) return
    if (!spot) return setStep('place')
    send({
      place: 'SOS from a phone',
      lat: spot.lat, lng: spot.lng,
      location_clear: spot.accuracy <= EXACT_METRES,
      note: `SOS pressed. Phone location, accurate to about ${spot.accuracy} m. No other details.`,
    })
  }

  const sendPlace = (e) => {
    e.preventDefault()
    const typed = place.trim()
    send({
      place: typed ? `SOS: ${typed}` : 'SOS, place not known',
      lat: null, lng: null,
      location_clear: false,
      note: 'SOS pressed. The phone could not give its location. No other details.',
    })
  }

  const title = (text) => <h1 ref={heading} tabIndex={-1}>{text}</h1>
  const cancel = <button type="button" className="button" onClick={onHome}>Cancel</button>

  return (
    <main className="screen">
      <Mascot searching={step === 'finding'} />

      {step === 'ask' && (
        <section className="card">
          {title('Send SOS?')}
          <p>Rescuers will see your location.</p>
          <div className="actions">
            <button className="button main" onClick={start}>Send SOS</button>
            {cancel}
          </div>
        </section>
      )}

      {step === 'finding' && (
        <section className="card">
          {title('Finding your location')}
          <p>If your phone asks, press Allow.</p>
          <div className="actions">{cancel}</div>
        </section>
      )}

      {step === 'place' && (
        <form className="card" onSubmit={sendPlace}>
          {title('Where are you?')}
          <p>SOS not sent yet. We could not get your location.</p>
          <div className="field">
            <label htmlFor="sos-place">Village, road or landmark</label>
            <input id="sos-place" value={place} onChange={(e) => setPlace(e.target.value)} maxLength={120} autoComplete="off" />
          </div>
          <div className="actions">
            <button className="button main">Send SOS</button>
            {cancel}
          </div>
        </form>
      )}

      {step === 'sent' && (
        <section className="card">
          {title('SOS sent')}
          <p>Keep your phone on.</p>
          <dl className="lines">
            <div><dt className="label"><Icon name="other" />Report</dt><dd><span className="chip">{sent.id}</span></dd></div>
            <div>
              <dt className="label"><Icon name="pin" />Location</dt>
              <dd><span className={`chip ${sent.location_clear ? '' : 'alert'}`}>{sent.location_clear ? 'Exact' : 'Not exact'}</span></dd>
            </div>
          </dl>
          <div className="actions"><button className="button main" onClick={onHome}>Done</button></div>
        </section>
      )}
    </main>
  )
}
