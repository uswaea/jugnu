// THE FAMILY PAGE'S DATA. The code comes from the private link: /report?code=...
// The page can only do these three things. It never sees names, numbers or other reports.
// Without a .env file it uses a made-up conversation, so the page can be built first.
import { supabase } from './supabase'

let made = { sent: false, question: null }

async function call(name, values) {
  const { data, error } = await supabase.rpc(name, values)
  if (error) throw error
  return data
}

// Gives { ok, sent, question }. ok is false when the link is wrong or closed.
// question is null when there is nothing to answer. Call it every 3 seconds to notice a new question.
export async function openLink(code) {
  return supabase ? call('family_open', { code }) : { ok: Boolean(code), ...made }
}

// Gives true if it was saved. One link holds one message, of up to 1000 characters.
export async function sendMessage(code, message) {
  if (supabase) return call('family_send', { code, message })
  made = { sent: true, question: 'When did you last speak to them?' }
  return true
}

export async function sendAnswer(code, answer) {
  if (supabase) return call('family_answer', { code, answer })
  made = { sent: true, question: null }
  return true
}
