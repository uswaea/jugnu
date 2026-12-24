// Picks one search: the first state in this order that has one, and the newest of those.
// pickSearch(searches, ['suggested', 'approved', 'done'])
export function pickSearch(searches, order) {
  const newest = [...searches].sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
  return order.map((state) => newest.find((s) => s.state === state)).find(Boolean) || null
}
