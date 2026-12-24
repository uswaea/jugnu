// The website's connection to Supabase. The keys come from the .env file in the main folder.
// Only the publishable key belongs here. The secret key is for the agent and never goes in the website.
import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

// null until .env is filled in, so the app still opens with made-up data.
export const supabase = url && key ? createClient(url, key) : null
