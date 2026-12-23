import { useState } from 'react'
import { useReports } from '../shared/ReportsContext'
import TopBar from './TopBar'
import ReportList from './ReportList'
import Stage from './Stage'
import ReportDetails from './ReportDetails'
import './dashboard.css'

export default function Dashboard() {
  const { reports, updateReport, resetDemo } = useReports()
  const [selectedId, setSelectedId] = useState(reports[0]?.id)
  const [listOpen, setListOpen] = useState(false)
  const selected = reports.find((r) => r.id === selectedId) || reports[0]

  const openFromList = (id) => {
    setSelectedId(id)
    // On phones the list covers the page, so close it after a choice.
    if (window.matchMedia('(max-width: 860px)').matches) setListOpen(false)
  }

  return (
    <div className="dash">
      <TopBar reports={reports} listOpen={listOpen} onToggleList={() => setListOpen(!listOpen)} onReset={resetDemo} />
      <ReportList reports={reports} selected={selected} open={listOpen} onSelect={openFromList} onClose={() => setListOpen(false)} />
      <Stage reports={reports} selected={selected} onSelect={setSelectedId} />
      {/* key: start fresh when another report is opened */}
      {selected && <ReportDetails key={selected.id} report={selected} onUpdate={(c) => updateReport(selected.id, c)} />}
    </div>
  )
}
