import { useCallback, useEffect, useRef, useState } from 'react'
import { openLink, sendAnswer, sendMessage } from '../shared/family'
import { supabase } from '../shared/supabase'
import Mascot from './Mascot'

const CHECK_EVERY = 3000
const LONGEST = 1000 // the same limit as the reports and questions tables

// The page behind the private link: /report?code=...
// One message box, then "We got your message", with the agent's question below it like a chat.
export default function FamilyPage({ code }) {
  const [link, setLink] = useState(null) // { ok, sent, question }, or null until the first reply
  const [offline, setOffline] = useState(false)
  const [notice, setNotice] = useState('')
  const [chat, setChat] = useState([]) // only what was typed on this screen. It is never read back from Supabase
  const latest = useRef(0)
  const heading = useRef(null)

  // Only the newest check counts, so a slow old reply cannot bring back an old screen.
  const check = useCallback(async () => {
    const mine = ++latest.current
    try {
      const now = await openLink(code)
      if (mine !== latest.current) return
      setLink(now)
      setOffline(false)
    } catch {
      if (mine === latest.current) setOffline(true)
    }
  }, [code])

  // Wait for each reply before asking again: on a weak signal a reply can take longer than 3 seconds.
  useEffect(() => {
    let timer
    let open = true
    const keepChecking = async () => {
      await check()
      if (open) timer = setTimeout(keepChecking, CHECK_EVERY)
    }
    keepChecking()
    return () => {
      open = false
      latest.current++
      clearTimeout(timer)
    }
  }, [check])

  const screen = !link ? 'opening' : !link.ok ? 'closed' : !link.sent ? 'message' : link.question ? `question ${link.question}` : 'sent'

  // Screen readers read each new screen.
  useEffect(() => {
    heading.current?.focus()
    // After a long message, keep the question and its Send button on the screen.
    if (screen.startsWith('question')) heading.current?.closest('.card').scrollIntoView({ block: 'end' })
  }, [screen])

  // We say "We got your message" only after Supabase says it was saved.
  const saved = (...lines) => {
    setChat((old) => [...old, ...lines])
    setLink({ ok: true, sent: true, question: null })
    check()
  }

  const submitMessage = async (text) => {
    setNotice('')
    if (await sendMessage(code, text)) return saved({ text, mine: true })
    setNotice('This link already has a message or is closed, so nothing new was saved.')
    await check()
  }

  const submitAnswer = async (text) => {
    setNotice('')
    // An answer is saved to the newest question, so make sure it is still the one on the screen.
    const now = await openLink(code)
    if (now.question === link.question && (await sendAnswer(code, text))) return saved({ text: link.question }, { text, mine: true })
    setNotice('The question changed, so that answer was not saved.')
    await check()
  }

  const title = (text) => <h1 ref={heading} tabIndex={-1} dir="auto">{text}</h1>

  return (
    <main className="screen">
      <Mascot searching={screen === 'opening' || screen === 'sent'} />
      <section className="card">
        {screen === 'opening' && title('Opening your link')}

        {screen === 'closed' && (
          <>
            {title('This link is not open')}
            <p>Check that you opened the whole link from the SMS. If it still does not open, call the control room again.</p>
          </>
        )}

        {screen === 'message' && (
          <>
            {title('Who is missing?')}
            <p>Write in Urdu, Roman Urdu or English. If you know, tell us:</p>
            <ul className="hints">
              <li>their names and how many people</li>
              <li>their car and its colour</li>
              <li>where they were, and where they were going</li>
              <li>when you last spoke to them</li>
            </ul>
            <Box label="Your message" rows={4} onSend={submitMessage} />
          </>
        )}

        {link?.ok && link.sent && (
          <>
            {link.question ? <h1>We got your message</h1> : title('We got your message')}
            {(chat.length > 0 || link.question) && (
              <ol className="chat">
                {chat.map((line, i) => <li key={i} className={line.mine ? 'mine' : ''} dir="auto">{line.text}</li>)}
                {link.question && <li><h2 ref={heading} tabIndex={-1} dir="auto">{link.question}</h2></li>}
              </ol>
            )}
            {link.question ? (
              <>
                <p>For a time, say the day and if it was morning, afternoon or night. If you do not know, write that.</p>
                <Box key={link.question} label="Your answer" rows={2} onSend={submitAnswer} />
              </>
            ) : (
              <p>Keep this page open. If we need to ask you something, it will show here.</p>
            )}
          </>
        )}

        {(notice || offline) && <p className="problem" role="alert">{notice || 'No connection. We keep trying.'}</p>}
        {!supabase && <small>Practice page: not connected yet, so messages are not sent to anyone.</small>}
      </section>
    </main>
  )
}

// One text box and a Send button. The text stays in the box until it is saved.
function Box({ label, rows, onSend }) {
  const [text, setText] = useState('')
  const [problem, setProblem] = useState('')
  const [busy, setBusy] = useState(false)
  const sending = useRef(false) // a double press must not send twice

  const send = async (e) => {
    e.preventDefault()
    if (sending.current) return
    if (!text.trim()) return setProblem('Write something first.')
    sending.current = true
    setBusy(true)
    setProblem('')
    try {
      await onSend(text.trim())
    } catch {
      setProblem('Not sent. Check your signal and press Send again.')
    }
    sending.current = false
    setBusy(false)
  }

  return (
    <form onSubmit={send} noValidate>
      <div className="field">
        <label htmlFor="family-text">{label}</label>
        <textarea id="family-text" dir="auto" rows={rows} maxLength={LONGEST} value={text} readOnly={busy} onChange={(e) => { setText(e.target.value); setProblem('') }} />
      </div>
      {problem && <p className="problem" role="alert">{problem}</p>}
      <div className="actions"><button className="button main" disabled={busy}>{busy ? 'Sending...' : 'Send'}</button></div>
    </form>
  )
}
