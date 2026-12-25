import Icon from './Icons'
import { NOT_KNOWN, stillMissing } from './people'

export default function TopBar({ reports, listOpen, onToggleList, onNewFlood, onNewLink, onReset }) {
  const { people, unknown } = stillMissing(reports)
  // Without a number, or before any report comes in, use words, never a 0.
  const known = people > 0 || (reports.length > 0 && unknown === 0)

  return (
    <header className="top">
      <button className="icon-button" aria-label={listOpen ? 'Close reports' : 'Open reports'} title="Reports" aria-expanded={listOpen} aria-controls="reports" onClick={onToggleList}>
        <Icon name="menu" />
      </button>
      <div className="brand">
        <img src="/jugnu.svg" alt="" />
        <h1>Jugnu</h1>
      </div>
      <dl className="stats">
        <div>
          <dt>People still missing</dt>
          {known ? <dd>{people}</dd> : <dd className="words">{NOT_KNOWN}</dd>}
          {people > 0 && unknown > 0 && <dd className="more">{unknown} {unknown === 1 ? 'report has' : 'reports have'} no number yet</dd>}
        </div>
      </dl>
      {onReset && <button className="link-button quiet" aria-label="Reset demo" onClick={onReset}><Icon name="reset" size={18} /><span>Reset demo</span></button>}
      <button className="link-button" aria-label="New incident area" onClick={onNewFlood}><Icon name="pin" size={18} /><span>New incident area</span></button>
      <button className="link-button" aria-label="New private link" disabled={!onNewLink} onClick={onNewLink}><Icon name="link" size={18} /><span>New private link</span></button>
    </header>
  )
}
