import Icon from './Icons'
import PeopleCount from './PeopleCount'
import Decision from './Decision'

// The mission panel: who is missing, what we know, what to do.
export default function ReportDetails({ report: r, onUpdate }) {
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
