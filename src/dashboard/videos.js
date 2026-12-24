// Drone videos. video_path is one of these, and the agent reads both:
//   three-people-thermal.mp4   a demo clip in public/videos on this computer (see the README there)
//   <search id>/<name>.mp4     any other video, in the private "videos" bucket that only the control room can open
// Without Supabase the other videos stay in memory, and a refresh clears them.
import { supabase } from '../shared/supabase'

const MAX_MB = 50 // the bucket has the same limit
const LINK_LASTS = 60 * 60 // seconds
const inMemory = new Map() // path -> a link to the file

// Why this file cannot be used, or '' if it can.
export function problemWith(file) {
  if (!file.type.startsWith('video/')) return 'That is not a video. Choose a video file.'
  if (file.size === 0) return 'That video is empty. Choose another one.'
  if (file.size > MAX_MB * 1024 * 1024) return `That video is ${Math.ceil(file.size / 1024 / 1024)} MB. The limit is ${MAX_MB} MB.`
  return ''
}

export const isDemoClip = (path) => !path.includes('/')
const clipUrl = (name) => `/videos/${encodeURIComponent(name)}`

// The same name and size as a clip in public/videos. A missing file gives the app's own page, not a video.
async function inPublicVideos(file) {
  try {
    const found = await fetch(clipUrl(file.name), { method: 'HEAD' })
    return found.ok && Boolean(found.headers.get('content-type')?.startsWith('video/')) && Number(found.headers.get('content-length')) === file.size
  } catch {
    return false
  }
}

// Gives the path to save as video_path.
export async function addVideo(searchId, file) {
  if (await inPublicVideos(file)) return file.name
  // A new name, because Supabase refuses names with spaces or Urdu letters.
  const ending = file.name.match(/\.([a-z0-9]{2,4})$/i)?.[1].toLowerCase() || 'mp4'
  const path = `${searchId}/${crypto.randomUUID()}.${ending}`
  if (supabase) {
    const { error } = await supabase.storage.from('videos').upload(path, file, { contentType: file.type })
    if (error) throw error
  } else inMemory.set(path, URL.createObjectURL(file))
  return path
}

// A link that plays the video. The Supabase one works for an hour.
export async function videoUrl(path) {
  if (isDemoClip(path)) return clipUrl(path)
  if (!supabase) {
    if (!inMemory.has(path)) throw new Error('This video is not in memory.')
    return inMemory.get(path)
  }
  const { data, error } = await supabase.storage.from('videos').createSignedUrl(path, LINK_LASTS)
  if (error) throw error
  return data.signedUrl
}
