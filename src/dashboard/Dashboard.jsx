import { useState } from 'react'
import { useJugnu } from '../shared/useJugnu'
import Backdrop from './Backdrop'
import TopBar from './TopBar'
import ReportList from './ReportList'
import Stage from './Stage'
import ReportDetails from './ReportDetails'
import AgentSteps from './AgentSteps'
import NewFlood from './NewFlood'
import NewLink from './NewLink'
import { hasStarted, stillMissing } from './people'
import './dashboard.css'

export default function Dashboard() {
  const { incident, floods, road_parts, reports: all, searches, agent_steps } = useJugnu()
  const reports = all.filter(hasStarted)
  const [selectedId, setSelectedId] = useState(null)
  const [listOpen, setListOpen] = useState(false)
  const [side, setSide] = useState('report') // what the right column shows: 'report' or 'steps'
  const [linkOpen, setLinkOpen] = useState(false)
  const [floodOpen, setFloodOpen] = useState(false)
  const { people, unknown } = stillMissing(reports)
  const selected = reports.find((r) => r.id === selectedId) || reports[0]
  // Remember the first report too, so a new one coming in cannot replace the one being read.
  if (selected && selected.id !== selectedId) setSelectedId(selected.id)

  const show = (id) => {
    setSelectedId(id)
    setSide('report')
  }
  const openFromList = (id) => {
    show(id)
    // On phones the list covers the page, so close it after a choice.
    if (window.matchMedia('(max-width: 860px)').matches) setListOpen(false)
  }

  return (
    <div className="dash">
      <Backdrop />
      <TopBar reports={reports} listOpen={listOpen} onToggleList={() => setListOpen(!listOpen)} onNewFlood={() => setFloodOpen(true)} onNewLink={incident && (() => setLinkOpen(true))} />
      <ReportList reports={reports} selected={selected} open={listOpen} onOpen={openFromList} onMark={show} onClose={() => setListOpen(false)} />
      <Stage incident={incident} floods={floods} canClose={people + unknown === 0} parts={road_parts} searches={searches} />
      {incident && (
        <div className="side">
          <div className="segmented" role="group" aria-label="Right column">
            <button aria-pressed={side === 'report'} onClick={() => setSide('report')}>Report</button>
            <button aria-pressed={side === 'steps'} onClick={() => setSide('steps')}>Agent steps <span>{agent_steps.length}</span></button>
          </div>
          {/* The card stays loaded behind the steps, so details being typed are not lost. */}
          <div className="side-body" hidden={side !== 'report'}>
            {selected ? <ReportDetails report={selected} /> : <aside className="panel"><p className="empty">No reports yet.</p></aside>}
          </div>
          {side === 'steps' && <div className="side-body"><AgentSteps steps={agent_steps} /></div>}
        </div>
      )}
      {floodOpen && <NewFlood onClose={() => setFloodOpen(false)} />}
      {linkOpen && <NewLink onClose={() => setLinkOpen(false)} />}
    </div>
  )
}
