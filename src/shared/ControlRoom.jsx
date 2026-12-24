import { Navigate } from 'react-router-dom'
import { madeUp, useOfficer } from './session'

// Shows a page only to the control room. Everyone else goes to the login page.
export default function ControlRoom({ children }) {
  const officer = useOfficer()
  if (madeUp || officer) return children
  if (officer === undefined) return null // still checking, for a moment
  return <Navigate to="/" replace />
}
