// The Jugnu from the logo, with the same slow glow as the jugnus on the dashboard map.
// searching: adds the turning ring that a flying jugnu has on the map.
export default function Mascot({ searching = false }) {
  return (
    <div className={`mascot ${searching ? 'searching' : ''}`} aria-hidden="true">
      {searching && <svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="29" /></svg>}
      <img src="/jugnu.svg" alt="" />
    </div>
  )
}
