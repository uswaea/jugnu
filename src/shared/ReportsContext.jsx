import { createContext, useContext, useEffect, useState } from 'react'
import { demoReports } from './reports'

// Reports are kept in this browser for now, so a report sent on /report shows up
// on /dashboard, even in another tab. The Django API will replace this file later.
const KEY = 'jugnu-reports-v1'
const Ctx = createContext(null)

function load() {
  try {
    return JSON.parse(localStorage.getItem(KEY)) || demoReports
  } catch {
    return demoReports
  }
}

function save(reports) {
  try {
    localStorage.setItem(KEY, JSON.stringify(reports))
  } catch {
    // Storage is blocked or full: the app still works until the page is refreshed.
  }
  return reports
}

export function ReportsProvider({ children }) {
  const [reports, setReports] = useState(load)

  useEffect(() => {
    const sync = (e) => (e.key === KEY || e.key === null) && setReports(load())
    window.addEventListener('storage', sync)
    return () => window.removeEventListener('storage', sync)
  }, [])

  const updateReport = (id, changes) =>
    setReports(save(load().map((r) => (r.id === id ? { ...r, ...changes } : r))))

  // Pass the form fields. The id, time and status are filled in here.
  const addReport = (fields) => {
    const all = load()
    const last = Math.max(0, ...all.map((r) => Number(r.id.slice(2)) || 0))
    const report = {
      people_seen: null, injured: false, female_rescuer: false,
      location_clear: true, hard_to_reach: false, note: '',
      ...fields,
      id: `R-${String(last + 1).padStart(3, '0')}`,
      status: 'new', decision: null, created_at: new Date().toISOString(),
    }
    setReports(save([report, ...all]))
    return report
  }

  const resetDemo = () => setReports(save(demoReports))

  return <Ctx.Provider value={{ reports, addReport, updateReport, resetDemo }}>{children}</Ctx.Provider>
}

export const useReports = () => useContext(Ctx)
