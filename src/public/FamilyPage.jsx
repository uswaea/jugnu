import { useCallback, useEffect, useRef, useState } from 'react'
import { openLink, sendAnswer, sendMessage } from '../shared/family'
import { supabase } from '../shared/supabase'
import Icon from '../dashboard/Icons'
import Mascot from './Mascot'
import { canFinish, kindOf, LANGUAGES, LONGEST, nextStep, spaceLeft, TEXT, toMessage } from './familyText'

const CHECK_EVERY = 3000
const EMPTY = { lang: null, answers: [], done: false, tried: false }

// Say only what really happens. This page cannot see if a report was checked or a team was sent.
const STEPS = [
  ['person', 'You tell us who is missing', 'Leave out anything you do not know.'],
  ['eye', 'The control room checks your report', 'We may ask a short question here, or call you. Keep your phone on.'],
  ['route', 'Rescuers decide where to look first', 'What you tell us helps them choose.'],
]

// What was typed stays in this tab until it is sent, so a refresh does not lose it. Then only the language stays.
const draftKey = (code) => `jugnu-talk-${code}`
function readDraft(code) {
  try {
    return { ...EMPTY, ...JSON.parse(sessionStorage.getItem(draftKey(code))) }
  } catch {
    return EMPTY
  }
}

// The page behind the private link: /report?code=...
// A chat. Jugnu asks one thing at a time, then everything is saved as the one message this link can hold.
// Later questions from the agent show up in the same chat.
export default function FamilyPage({ code }) {
  const [link, setLink] = useState(null) // { ok, sent, question }, or null until the first reply
  const [wasOpen, setWasOpen] = useState(false)
  const [offline, setOffline] = useState(false)
  const [notice, setNotice] = useState('')
  const [draft, setDraft] = useState(() => readDraft(code)) // answers: see familyText.js
  const [later, setLater] = useState([]) // the agent's questions answered on this screen: [{ question, answer }]
  const [thinking, setThinking] = useState(false)
  const [busy, setBusy] = useState(false)
  const latest = useRef(0)
  const working = useRef(false) // a double press must not send twice
  const heading = useRef(null)
  const log = useRef(null)

  // Only the newest check counts, so a slow old reply cannot bring back an old screen.
  const check = useCallback(async () => {
    const mine = ++latest.current
    try {
      const now = await openLink(code)
      if (mine !== latest.current) return
      setLink(now)
      if (now.ok) setWasOpen(true)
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

  const { lang, answers, done, tried } = draft
  const t = TEXT[lang || 'en']
  const screen = !link ? 'opening' : link.ok ? 'chat' : wasOpen ? 'ended' : 'closed'
  const sent = Boolean(link?.ok && link.sent)
  const step = nextStep(answers)

  useEffect(() => {
    try {
      sessionStorage.setItem(draftKey(code), JSON.stringify(sent ? { lang } : draft))
    } catch { /* a private window may not allow it */ }
  }, [code, draft, lang, sent])

  // Send when the chat is finished. link is new after every check that worked, so after a lost signal this tries again.
  // Trying again is safe: the database saves a message only while the link has none.
  useEffect(() => {
    if (!done || !link?.ok || link.sent || working.current) return
    working.current = true
    setDraft((d) => ({ ...d, tried: true }))
    sendMessage(code, toMessage(answers, t)).then((saved) => {
      setNotice('')
      // We say that the control room has it only after Supabase says it was saved.
      if (saved) setLink({ ok: true, sent: true, question: null })
      else if (!tried) setDraft((d) => ({ ...d, tried: false })) // another phone was first
      return check()
    }).catch(() => setNotice(t.failed)).finally(() => { working.current = false })
  }, [done, link, code, answers, t, tried, check])

  // A short pause, so the next question does not jump in.
  const think = () => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    setThinking(true)
    setTimeout(() => setThinking(false), 800)
  }

  const reply = (kind, said, finish = false) => {
    if (thinking) return
    const all = kind ? [...answers, { q: step.q, kind, said }] : answers
    setDraft({ ...draft, answers: all, done: finish || !nextStep(all) })
    think()
  }

  const answerAgent = async (text) => {
    if (working.current) return false
    working.current = true
    setBusy(true)
    setNotice('')
    const question = link.question
    let saved = false
    try {
      // An answer is saved to the newest question, so make sure it is still the one on the screen.
      const now = await openLink(code)
      saved = now.question === question && (await sendAnswer(code, text))
      if (saved) {
        setLater((old) => [...old, { question, answer: text }])
        setLink({ ok: true, sent: true, question: null })
      } else setNotice(t.changed)
      check()
    } catch {
      setNotice(t.failedAnswer)
    }
    working.current = false
    setBusy(false)
    return saved
  }

  // THE CHAT, from top to bottom
  const lines = []
  const jugnu = (text, extra) => lines.push({ text, ...extra })
  const me = (text) => lines.push({ text, mine: true })
  const asking = lang && !sent && !done // Jugnu's own questions. The agent's come after the message is sent

  if (lang) {
    if (!sent || answers.length) {
      t.hello.forEach((text) => jugnu(text))
      jugnu(t.questions[0], { asks: asking && !answers.length })
    }
    answers.forEach(({ q, kind, said }, i) => {
      me(said)
      const next = nextStep(answers.slice(0, i + 1))
      if (!next) return
      const helped = answers[i - 1]?.q === q
      jugnu(kind === 'unknown' ? (helped ? t.fineAgain : t.fine) : kind === 'already' ? t.haveIt : t.thanks[q])
      const last = i === answers.length - 1
      if (!last || asking) jugnu(next.again ? t.help[next.q] : t.questions[next.q], { asks: last })
    })
    if (done && !sent) jugnu(t.sending)
    if (sent) (answers.length && !tried ? [t.other] : t.sent).forEach((text) => jugnu(text))
    later.forEach(({ question, answer }) => { jugnu(t.oneMore); jugnu(question); me(answer); jugnu(t.passed) })
    if (link?.question) {
      jugnu(t.oneMore)
      jugnu(link.question, { asks: true })
    }
  }
  // While Jugnu "writes", stop after the family's last words
  const shown = thinking && !sent && answers.length ? lines.slice(0, lines.findLastIndex((line) => line.mine) + 1) : lines

  useEffect(() => {
    log.current?.scrollTo({ top: log.current.scrollHeight })
  }, [shown.length, thinking, screen, notice, offline])

  // Screen readers read each new screen. In the chat they read each new line.
  useEffect(() => heading.current?.focus(), [screen])

  const title = (text) => <h1 ref={heading} tabIndex={-1}>{text}</h1>
  const problem = notice || (offline && t.offline)
  const practice = !supabase && <small>Practice page: not connected yet, so messages are not sent to anyone.</small>

  return (
    <main className="screen family">
      <header className="family-head">
        <Mascot searching={screen === 'opening' || sent} />
        <div>
          <p className="family-name">Jugnu</p>
          <p>For families of missing people</p>
        </div>
      </header>

      {screen !== 'chat' ? (
        <section className="card">
          {screen === 'opening' && title('Opening your link')}
          {screen === 'closed' && (
            <>
              {title('This link is not open')}
              <p>Check that you opened the whole link from the SMS. If it still does not open, call the control room again.</p>
            </>
          )}
          {/* It was open on this screen, so the link is right. The control room closed the report. */}
          {screen === 'ended' && (
            <>
              {title('This report is closed')}
              <p>Please call the control room for news.</p>
            </>
          )}
          {screen === 'opening' && offline && <p className="problem" role="alert">{t.offline}</p>}
          {practice}
        </section>
      ) : (
        <section className="card talk" aria-label="Chat with Jugnu">
          <ol className="chat" ref={log} role="log" tabIndex={0} aria-label="Messages">
            <li className="face" aria-hidden="true"><Mascot /></li>
            {!lang && <Line text="Which language is easiest for you?" />}
            {!lang && <Line text="آپ کے لیے کون سی زبان آسان ہے؟" />}
            {shown.map((line, i) => <Line key={i} {...line} />)}
            {thinking && !sent && <li className="dots" aria-hidden="true"><i /><i /><i /></li>}
          </ol>

          {problem && <p className="problem" role="alert" dir="auto">{problem}</p>}

          {!lang && (
            <div className="replies languages">
              {LANGUAGES.map(([id, name]) => <button key={id} type="button" onClick={() => setDraft({ ...draft, lang: id })}>{name}</button>)}
            </div>
          )}

          {asking && !thinking && answers.length > 0 && (
            <div className="replies" dir={lang === 'ur' ? 'rtl' : 'ltr'}>
              {step.q < t.questions.length - 1 ? (
                <>
                  <button type="button" onClick={() => reply('unknown', t.dontKnow)}>{t.dontKnow}</button>
                  <button type="button" onClick={() => reply('already', t.already)}>{t.already}</button>
                  {canFinish(step) && <button type="button" onClick={() => reply(null, '', true)}>{t.sendNow}</button>}
                </>
              ) : <button type="button" onClick={() => reply(null, '', true)}>{t.noMore}</button>}
            </div>
          )}
          {asking && <Box key="chat" t={t} lang={lang} limit={spaceLeft(answers, t, step)} wait={thinking} onSend={(said) => { reply(kindOf(said), said); return true }} />}

          {lang && link.question && (
            <>
              <div className="replies" dir={lang === 'ur' ? 'rtl' : 'ltr'}>
                <button type="button" disabled={busy} onClick={() => answerAgent(t.dontKnow)}>{t.dontKnow}</button>
              </div>
              <Box key={link.question} t={t} lang={lang} limit={LONGEST} wait={busy} onSend={answerAgent} />
            </>
          )}

          {lang && (
            <footer dir={lang === 'ur' ? 'rtl' : 'ltr'}>
              {asking && <span>{t.notYet}</span>}
              {(asking || sent) && <button type="button" onClick={() => setDraft({ ...draft, lang: null })}>{t.change}</button>}
            </footer>
          )}
          {practice}
        </section>
      )}

      {link?.ok && (
        <section className="next" aria-labelledby="next">
          <h2 id="next" className="label">What happens</h2>
          <ol>
            {STEPS.map(([icon, what, more], i) => {
              const now = i === (sent ? 1 : 0)
              return (
                <li key={what} className={now ? 'now' : ''} aria-current={now ? 'step' : undefined}>
                  <span className="tile"><Icon name={icon} size={24} /></span>
                  <div><strong>{what}</strong><p>{more}</p></div>
                </li>
              )
            })}
          </ol>
        </section>
      )}
    </main>
  )
}

function Line({ text, mine, asks }) {
  return <li className={mine ? 'mine' : asks ? 'asks' : ''} dir="auto">{text}</li>
}

// The text box and the Send button. The text stays in the box until onSend gives true.
function Box({ t, lang, limit, wait, onSend }) {
  const [text, setText] = useState('')
  const box = useRef(null)

  // On a laptop the family can start typing. On a phone this would open the keyboard over the question.
  useEffect(() => {
    if (window.matchMedia('(pointer: fine)').matches) box.current.focus()
  }, [])

  const send = async (e) => {
    e?.preventDefault()
    if (wait || !text.trim()) return
    box.current.focus() // keeps the phone's keyboard open for the next answer
    if (await onSend(text.trim())) setText('')
  }

  // Enter sends on a laptop. On a phone it starts a new line, because Send is next to it.
  const onKeyDown = (e) => {
    if (e.key !== 'Enter' || e.shiftKey || e.nativeEvent.isComposing || !window.matchMedia('(pointer: fine)').matches) return
    e.preventDefault()
    send()
  }

  return (
    <form className="write" onSubmit={send} dir={lang === 'ur' ? 'rtl' : 'ltr'}>
      <textarea ref={box} dir="auto" rows={1} aria-label={t.write} placeholder={t.write} maxLength={limit} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={onKeyDown} />
      <button className="button main" disabled={wait || !text.trim()}>{t.send}</button>
      {text.length >= limit && <p role="status">{t.full}</p>}
    </form>
  )
}
