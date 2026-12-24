// WHO IS LOGGED IN to the control room.
//
//   const officer = useOfficer()        their email, null for nobody, undefined while we check
//   await logIn(email, password)        throws an error with words to show the person
//   await logOut()                      useJugnu() empties itself too
//
// A login counts only if supabase/3_control_room.sql let it in. The database checks this again
// on every read and change, so this file only decides which screen to show.
import { useSyncExternalStore } from 'react'
import { supabase } from './supabase'

// Without a .env file there is only made-up data, so nobody has to log in.
export const madeUp = !supabase

const inControlRoom = (user) => user?.app_metadata?.control_room === true

let officer = madeUp ? null : undefined
const listeners = new Set()

supabase?.auth.onAuthStateChange((_event, session) => {
  officer = inControlRoom(session?.user) ? session.user.email : null
  listeners.forEach((tell) => tell())
})

const listen = (tell) => {
  listeners.add(tell)
  return () => listeners.delete(tell)
}

export const useOfficer = () => useSyncExternalStore(listen, () => officer)

const REASONS = {
  invalid_credentials: 'Wrong email or password.',
  email_not_confirmed: 'This email is not confirmed yet. Confirm it in Supabase first.',
  over_request_rate_limit: 'Too many tries. Wait a few minutes, then try again.',
  user_banned: 'This login is blocked.',
}

function explain(error) {
  if (error.name === 'AuthRetryableFetchError') return new Error('We could not reach the server. Check your internet and try again.')
  return new Error(REASONS[error.code] ?? error.message)
}

export async function logIn(email, password) {
  if (madeUp) return
  const { data, error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
  if (error) throw explain(error)
  if (inControlRoom(data.user)) return
  await logOut()
  throw new Error('This login is not in the control room. Ask the person who runs Jugnu to add it.')
}

export async function logOut() {
  if (madeUp) return
  // Only this browser: other officers may share the login.
  const { error } = await supabase.auth.signOut({ scope: 'local' })
  if (error) throw explain(error)
}
