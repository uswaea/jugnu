import { useState } from 'react'
import { useJugnu } from '../shared/useJugnu'
import TopBar from './TopBar'
import ReportList from './ReportList'
import Stage from './Stage'
import ReportDetails from './ReportDetails'
import './dashboard.css'

export default function Dashboard() {
  const { incident, road_parts, reports: all, searches } = useJugnu()
  // An empty message means the family has the link but has not written yet.
  const reports = all.filter((r) => r.message?.trim())
  const [selectedId, setSelectedId] = useState(null)
  const [listOpen, setListOpen] = useState(false)
  const selected = reports.find((r) => r.id === selectedId) || reports[0]
  // Remember the first report too, so a new one coming in cannot replace the one being read.
  if (selected && selected.id !== selectedId) setSelectedId(selected.id)

  const openFromList = (id) => {
    setSelectedId(id)
    // On phones the list covers the page, so close it after a choice.
    if (window.matchMedia('(max-width: 860px)').matches) setListOpen(false)
  }

  return (
    <div className="dash">
      <TopBar reports={reports} listOpen={listOpen} onToggleList={() => setListOpen(!listOpen)} />
      <ReportList reports={reports} selected={selected} open={listOpen} onOpen={openFromList} onMark={setSelectedId} onClose={() => setListOpen(false)} />
      <Stage incident={incident} parts={road_parts} searches={searches} />
      {selected && <ReportDetails report={selected} />}
    </div>
  )
}
