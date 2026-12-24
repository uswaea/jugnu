import { useState } from 'react'
import { save } from '../shared/useJugnu'

// Saves changes to one row, for a button: const { busy, problem, store } = useSave('reports', id)
// Turn the button off while busy, so a double press does not save twice. Show problem if there is one.
export default function useSave(table, id) {
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')

  const store = async (changes) => {
    setBusy(true)
    setProblem('')
    try {
      await save(table, id, changes)
    } catch {
      setProblem('Not saved. Check the connection and try again.')
    }
    setBusy(false)
  }
  return { busy, problem, store }
}
