import { useState } from 'react'
import { save } from '../shared/useJugnu'

// An error with a code means that the database answered and refused, so the connection is fine.
const why = (error) =>
  error?.code && typeof error.code === 'string' ? `Not saved. The database says: ${error.message}` : 'Not saved. Check the connection and try again.'

// For a button that saves something: const { busy, problem, run } = useAction()
// Turn the button off while busy, so a double press does not save twice. Show problem if there is one.
// run gives back what the work gives, or undefined if it failed.
export function useAction() {
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')

  const run = async (work) => {
    setBusy(true)
    setProblem('')
    let result
    try {
      result = await work()
    } catch (error) {
      console.error('Not saved.', error)
      setProblem(why(error))
    }
    setBusy(false)
    return result
  }
  return { busy, problem, run }
}

// Saves changes to one row: const { busy, problem, store } = useSave('reports', id)
// store takes the changes, or a function that makes them (such as an upload). It gives true if they were saved.
export default function useSave(table, id) {
  const { busy, problem, run } = useAction()
  const store = (changes) =>
    run(async () => {
      await save(table, id, typeof changes === 'function' ? await changes() : changes)
      return true
    })
  return { busy, problem, store }
}
