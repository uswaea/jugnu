// SARIA: this page is yours. Build the public app inside src/public.
//
// To send a report to the dashboard:
//   import { useReports } from '../shared/ReportsContext'
//   const { addReport } = useReports()
//   addReport({ type: 'flood', place: 'Madyan, Swat', lat: 35.14, lng: 72.53,
//     people_reported: 6, injured: true, female_rescuer: false,
//     location_clear: true, hard_to_reach: false, note: 'Stuck on a roof' })
//
// All field names are explained in src/shared/reports.js
export default function PublicApp() {
  return (
    <main style={{ padding: 40, maxWidth: 480, margin: '0 auto', textAlign: 'center' }}>
      <img src="/jugnu.svg" alt="" width="140" />
      <h1>Report someone missing</h1>
      <p>The public app goes here.</p>
    </main>
  )
}
