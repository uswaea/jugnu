const when = (t) => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

// What the AI agent has done, newest first.
export default function AgentSteps({ steps }) {
  const newest = [...steps].sort((a, b) => new Date(b.created_at) - new Date(a.created_at))

  return (
    <aside className="panel" aria-label="Agent steps">
      <div className="panel-scroll">
        {newest.length === 0 && <p className="empty">The agent has not done anything yet.</p>}
        <ol className="steps">
          {newest.map((s) => (
            <li key={s.id}>
              <time dateTime={s.created_at}>{when(s.created_at)}</time>
              <p dir="auto">{s.summary}</p>
            </li>
          ))}
        </ol>
      </div>
    </aside>
  )
}
