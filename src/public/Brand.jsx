import Icon from '../dashboard/Icons'
import Mascot from './Mascot'

const STEPS = [
  ['pin', 'You say who is missing and where'],
  ['eye', 'Rescuers check your report'],
  ['route', 'They send a team, a drone or both'],
]

// Phones show the name and one line. Larger screens also show what happens next.
export default function Brand() {
  return (
    <header className="brand">
      <Mascot />
      <div className="brand-name">
        <h1>Jugnu</h1>
        <p>Finds who the search missed</p>
      </div>
      <ol>
        {STEPS.map(([icon, text]) => <li key={icon}><span className="tile"><Icon name={icon} size={24} /></span>{text}</li>)}
      </ol>
    </header>
  )
}
