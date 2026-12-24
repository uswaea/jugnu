// The public side is only the family page. It opens from a private link: /report?code=...
// Without a working link it shows nothing about any report.
import { useSearchParams } from 'react-router-dom'
import FamilyPage from './FamilyPage'
import Page from './Page'

export default function PublicApp() {
  const [params] = useSearchParams()
  const code = params.get('code') || ''
  return <Page><FamilyPage key={code} code={code} /></Page>
}
