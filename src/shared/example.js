// MADE-UP DATA with the same field names as the Supabase tables (supabase/1_tables.sql).
// Build your screen with this first. Swap it for Supabase when your screen works.
// null = nobody knows yet. Never show null as 0.

export const incident = { id: 'incident-1', name: 'Naran to Babusar flood', started_at: '2026-08-10T16:00:00+05:00', state: 'active',
  places: [{ name: 'Naran', km: 0 }, { name: 'Batakundi', km: 18 }, { name: 'Jalkhad', km: 42 }, { name: 'Lulusar', km: 54 }, { name: 'Babusar Top', km: 70 }] }

// Scores after an empty search of part 4. Use them to test that the colours change.
export const scoresAfterEmptySearch = [5, 5, 47, 25, 18]

// line: [lat, lng] points, ready for Leaflet's <Polyline positions={part.line} />
// Road line: OpenStreetMap contributors.
export const roadParts = [
  { id: 'part-1', incident_id: 'incident-1', number: 1, start_km: 0, end_km: 14, score: 3,
    line: [[34.90956,73.65112],[34.91312,73.65928],[34.92552,73.65989],[34.93044,73.66526],[34.93188,73.67122],[34.92811,73.67875],[34.93773,73.69995],[34.9405,73.71608],[34.93962,73.73013],[34.93556,73.73479],[34.93236,73.74507],[34.93492,73.75531]] },
  { id: 'part-2', incident_id: 'incident-1', number: 2, start_km: 14, end_km: 28, score: 3,
    line: [[34.93492,73.75531],[34.93688,73.76317],[34.93291,73.76805],[34.93376,73.77147],[34.92683,73.77392],[34.92632,73.77746],[34.92921,73.77646],[34.92403,73.78372],[34.91646,73.78868],[34.91613,73.79912],[34.91321,73.80571],[34.91591,73.80521],[34.91411,73.81142],[34.9227,73.82527],[34.92483,73.82317],[34.92774,73.82527],[34.93492,73.83869],[34.93727,73.84535]] },
  { id: 'part-3', incident_id: 'incident-1', number: 3, start_km: 28, end_km: 42, score: 30,
    line: [[34.93727,73.84535],[34.93891,73.85002],[34.9393,73.86716],[34.94368,73.87273],[34.94436,73.88271],[34.94956,73.89099],[34.95706,73.91559],[34.97191,73.92939],[34.99686,73.93703]] },
  { id: 'part-4', incident_id: 'incident-1', number: 4, start_km: 42, end_km: 56, score: 53,
    line: [[34.99686,73.93703],[35.01212,73.94171],[35.03321,73.93582],[35.06041,73.93577],[35.06707,73.94057],[35.07813,73.93736],[35.08125,73.92889],[35.08514,73.92773],[35.09096,73.94045]] },
  { id: 'part-5', incident_id: 'incident-1', number: 5, start_km: 56, end_km: 70, score: 11,
    line: [[35.09096,73.94045],[35.09635,73.95224],[35.09693,73.9615],[35.10021,73.96919],[35.10924,73.97796],[35.12332,74.00494],[35.13127,74.01122],[35.13533,74.0256],[35.14514,74.04213],[35.14621,74.04828]] },
]

export const reports = [
  { id: 'report-1', incident_id: 'incident-1',
    message: 'My brother Hamza left Naran in a white Corolla with two friends. They were going to Chilas.',
    people: 'Hamza and 2 friends', people_count: 3, vehicle: 'White Corolla',
    last_place: 'Naran', last_km: 0, last_time: '2026-08-10T14:10:00+05:00', direction: 'Babusar',
    phone: '0300 0000000', private_code: 'example-1', state: 'open', same_as: null,
    checked: true, needs_check: false, created_at: '2026-08-10T16:20:00+05:00' },
  { id: 'report-2', incident_id: 'incident-1',
    message: 'Meri behan ka phone band hai, woh Naran se nikli thi.',
    people: 'One woman', people_count: 1, vehicle: null,
    last_place: 'Naran', last_km: 0, last_time: null, direction: null,
    phone: '0300 0000001', private_code: 'example-2', state: 'open', same_as: null,
    checked: false, needs_check: true, created_at: '2026-08-10T16:32:00+05:00' },
]

export const questions = [
  { id: 'question-1', report_id: 'report-1', question: 'When did you last speak to him?', answer: '2:10', created_at: '2026-08-10T16:21:00+05:00' },
  { id: 'question-2', report_id: 'report-2', question: 'When did you last speak to her?', answer: null, created_at: '2026-08-10T16:33:00+05:00' },
]

export const searches = [
  { id: 'search-1', incident_id: 'incident-1', part_number: 4,
    reason: 'Hamza left Naran at 2:10. By 4:00 he was most likely in part 4.',
    state: 'suggested', view: 'thermal', video_path: null, ai_count: null, checked_count: null,
    approved_by: null, approved_at: null, found_lat: null, found_lng: null, created_at: '2026-08-10T16:30:00+05:00' },
]

export const agentSteps = [
  { id: 'step-1', incident_id: 'incident-1', tool: 'read_message', summary: 'Read a report: 3 people, white Corolla. The time is missing.', created_at: '2026-08-10T16:20:30+05:00' },
  { id: 'step-2', incident_id: 'incident-1', tool: 'ask_family', summary: 'Asked: When did you last speak to him?', created_at: '2026-08-10T16:21:00+05:00' },
  { id: 'step-3', incident_id: 'incident-1', tool: 'score_road', summary: 'Part 4 is the most likely, at 53%.', created_at: '2026-08-10T16:29:00+05:00' },
  { id: 'step-4', incident_id: 'incident-1', tool: 'propose_search', summary: 'Suggested part 4. Waiting for approval.', created_at: '2026-08-10T16:30:00+05:00' },
]
