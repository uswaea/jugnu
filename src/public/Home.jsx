import { Link } from 'react-router-dom'
import Icon from '../dashboard/Icons'
import Brand from './Brand'

export default function Home({ onOpen }) {
  return (
    <main className="screen home">
      <Brand />

      <section className="frame" aria-label="Emergency">
        <button className="sos" aria-describedby="sos-hint" onClick={() => onOpen('sos')}>
          <svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="29" /></svg>
          SOS
        </button>
        <p id="sos-hint">Press if you are in danger</p>
      </section>

      <button className="button" onClick={() => onOpen('form')}><Icon name="people" size={24} />Report someone missing</button>
      <Link className="quiet" to="/">Rescue team login</Link>
    </main>
  )
}
