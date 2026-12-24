import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { logIn, logOut, madeUp, useOfficer } from '../shared/session'
import Brand from './Brand'
import Page from './Page'

// The first page: the control room logs in here. Families never log in. They open their private link.
export default function Login() {
  const officer = useOfficer()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')

  const run = async (action) => {
    setBusy(true)
    setProblem('')
    try {
      await action()
    } catch (error) {
      setProblem(error.message)
    } finally {
      setBusy(false)
    }
  }

  const submit = (e) => {
    e.preventDefault()
    const { email, password } = e.target.elements
    run(async () => {
      await logIn(email.value, password.value)
      navigate('/dashboard')
    })
  }

  return (
    <Page>
      <main className="screen login">
        <Brand />

        {officer && !busy ? (
          <section className="card">
            <h2>Control room</h2>
            <p>You are logged in as {officer}.</p>
            <div className="actions">
              <Link className="button main" to="/dashboard">Open the dashboard</Link>
              <button className="button" onClick={() => run(logOut)}>Log out</button>
            </div>
            {problem && <div className="problem" role="alert">{problem}</div>}
          </section>
        ) : (
          <form className="card" onSubmit={submit}>
            <h2>Control room</h2>
            <div className="field">
              <label htmlFor="email">Email</label>
              <input id="email" type="email" autoComplete="username" required={!madeUp} />
            </div>
            <div className="field">
              <label htmlFor="password">Password</label>
              <input id="password" type="password" autoComplete="current-password" required={!madeUp} />
            </div>
            <div className="problem" role="alert">{problem}</div>
            <button className="button main" disabled={busy}>{busy ? 'Please wait...' : 'Log in'}</button>
            {madeUp && <small>Made-up data: there is no .env file, so just press Log in.</small>}
          </form>
        )}

        <p className="quiet">Is someone missing? Open the private link from the rescue team.</p>
      </main>
    </Page>
  )
}
