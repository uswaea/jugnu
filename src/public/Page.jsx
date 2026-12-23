import Night from './Night'
import './public.css'

// Every public page sits inside this.
export default function Page({ children }) {
  return (
    <div className="jugnu-page">
      <Night />
      {children}
    </div>
  )
}
