import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import '@fontsource-variable/inter'
import 'leaflet/dist/leaflet.css'
import './shared/theme.css'
import { ReportsProvider } from './shared/ReportsContext'
import ControlRoom from './shared/ControlRoom'
import Dashboard from './dashboard/Dashboard'
import PublicApp from './public/PublicApp'
import Login from './public/Login'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ReportsProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Login />} />
          <Route path="/report" element={<PublicApp />} />
          <Route path="/dashboard" element={<ControlRoom><Dashboard /></ControlRoom>} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
    </ReportsProvider>
  </StrictMode>,
)
