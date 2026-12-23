import Icon from './Icons'
import { lightOf } from './JugnuMarker'
import { unaccounted } from './decide'

export default function TopBar({ reports, listOpen, onToggleList, onReset }) {
  const active = reports.filter((r) => r.status !== 'done')
  const missing = active.reduce((sum, r) => sum + (unaccounted(r) ?? 0), 0)
  // Reports without a search are counted on their own, never added in as 0.
  const unsearched = active.filter((r) => r.people_seen == null).length
  const flying = active.filter((r) => lightOf(r) === 'flying').length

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
        <div className="hot"><dt>People unaccounted for</dt><dd>{missing}</dd></div>
        <div><dt>Reports not searched yet</dt><dd>{unsearched}</dd></div>
        <div><dt>Drones approved</dt><dd>{flying}</dd></div>
      </dl>
      <button className="reset" title="Reset demo data" onClick={onReset}><Icon name="reset" size={18} /><span>Reset demo data</span></button>
    </header>
  )
}
