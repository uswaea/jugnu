// The public app. Each screen is one file in this folder.
// The look follows src/dashboard/DESIGN.md. Reports are sent with addReport().
// The screen is kept in the address (/report?screen=sos) so the phone's back button works.
import { useSearchParams } from 'react-router-dom'
import Home from './Home'
import Sos from './Sos'
import ReportForm from './ReportForm'
import Page from './Page'

const SCREENS = { sos: Sos, form: ReportForm }

export default function PublicApp() {
  const [params, setParams] = useSearchParams()
  const Screen = SCREENS[params.get('screen')] || Home

  return (
    <Page>
      <Screen
        onOpen={(screen) => setParams({ screen })}
        onHome={() => setParams({}, { replace: true })}
      />
    </Page>
  )
}
