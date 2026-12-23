import { useState } from 'react'
import { useReports } from '../shared/ReportsContext'
import ReportList from './ReportList'
import ReportDetails from './ReportDetails'
import MapPanel from './MapPanel'
import VideoPanel from './VideoPanel'
import './dashboard.css'

export default function Dashboard() {
  const { reports, updateReport, resetDemo } = useReports()
  const [selectedId, setSelectedId] = useState(reports[0]?.id)
  const selected = reports.find((r) => r.id === selectedId) || reports[0]

  return (
    <div className="dash">
      <header className="top">
        <img src="/jugnu.svg" alt="" />
        <h1>Jugnu</h1>
        <span>Rescue dashboard</span>
        <button className="reset" onClick={resetDemo}>Reset demo data</button>
      </header>
      <ReportList reports={reports} selectedId={selected?.id} onSelect={setSelectedId} />
      {/* key: start fresh when another report is opened */}
      {selected && <ReportDetails key={selected.id} report={selected} onUpdate={(c) => updateReport(selected.id, c)} />}
      <aside className="side">
        <MapPanel reports={reports} selected={selected} onSelect={setSelectedId} />
        {selected && <VideoPanel key={selected.id} report={selected} />}
      </aside>
    </div>
  )
}
