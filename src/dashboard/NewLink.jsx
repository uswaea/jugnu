import { useEffect, useRef, useState } from 'react'
import { add, useJugnu } from '../shared/useJugnu'
import Icon from './Icons'
import { useAction } from './useSave'

const smsFor = (code) =>
  `Jugnu rescue: please tell us who is missing. Open your private link: ${location.origin}/report?code=${encodeURIComponent(code)} Do not share it.`

// Someone calls: type their phone number, and get the SMS with their own private link.
export default function NewLink({ onClose }) {
  const { incident } = useJugnu()
  const { busy, problem, run } = useAction()
  const [phone, setPhone] = useState('')
  const [sms, setSms] = useState('')
  const [copied, setCopied] = useState('')
  const dialog = useRef(null)
  const number = useRef(null)
  const text = useRef(null)

  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal()
    number.current.focus() // the window would start on its Close button
  }, [])

  const create = async (e) => {
    e.preventDefault()
    const report = await run(() => add('reports', { phone: phone.trim() }))
    if (report) setSms(smsFor(report.private_code))
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(sms)
      setCopied('Copied')
    } catch {
      // Some browsers do not allow it. Then select the text, so one key press copies it.
      text.current.select()
      setCopied('Press Ctrl+C to copy')
    }
  }

  return (
    <dialog ref={dialog} className="new-link" aria-labelledby="new-link-title" onClose={onClose}>
      <header>
        <h2 id="new-link-title">New private link</h2>
        <button className="icon-button" aria-label="Close" onClick={() => dialog.current.close()}><Icon name="close" /></button>
      </header>
      {!sms ? (
        <form onSubmit={create}>
          <p>For people missing in the {incident.name}</p>
          <label htmlFor="caller">Caller&rsquo;s phone number</label>
          <input id="caller" ref={number} type="tel" autoComplete="off" required maxLength={20} pattern="\+?[0-9 \-]{7,19}" title="Numbers only, such as 0300 1234567" placeholder="0300 1234567" value={phone} onChange={(e) => setPhone(e.target.value)} />
          {problem && <p role="alert">{problem}</p>}
          <button className="main" disabled={busy}>Create link</button>
        </form>
      ) : (
        <div className="sms">
          <label htmlFor="sms">SMS to {phone.trim()}</label>
          <textarea id="sms" ref={text} readOnly rows={5} value={sms} />
          <button className="main" autoFocus onClick={copy}>Copy</button>
          <p role="status">{copied}</p>
          <p>Demo: the SMS is not really sent</p>
        </div>
      )}
    </dialog>
  )
}
