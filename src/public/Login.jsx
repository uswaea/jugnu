import { Link, useNavigate } from 'react-router-dom'
import Brand from './Brand'
import Page from './Page'

// The first page. The public never has to log in: in an emergency that costs time.
// DEMO: nothing is checked yet, and nothing typed here is kept. Real accounts need the server.
export default function Login() {
  const navigate = useNavigate()
  const logIn = (e) => {
    e.preventDefault()
    navigate('/dashboard')
  }

  return (
    <Page>
      <main className="screen login">
        <Brand />

        <section className="card">
          <h2>Need help?</h2>
          <p>Send an SOS or report someone missing. No login needed.</p>
          <div className="actions"><Link className="button main" to="/report">Get help</Link></div>
        </section>

        <form className="card" onSubmit={logIn}>
          <h2>Rescue team</h2>
          <div className="field">
            <label htmlFor="email">Email</label>
            <input id="email" type="email" autoComplete="username" />
          </div>
          <div className="field">
            <label htmlFor="password">Password</label>
            <input id="password" type="password" autoComplete="current-password" />
          </div>
          <div className="actions"><button className="button">Log in</button></div>
          <small>Demo: passwords are not checked yet. Just press Log in.</small>
        </form>
      </main>
    </Page>
  )
}
