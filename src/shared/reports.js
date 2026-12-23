// DEMO DATA. These reports are made up.
// Both pages use these exact field names. Tell the team before changing them.
//
// people_seen      null = nobody has searched yet. Never treat null as 0.
// location_clear   does the reporter know the exact place?
// hard_to_reach    can a rescue team NOT get there easily?
// status           new | assigned | done
// decision         null | team | drone | both
export const demoReports = [
  {
    id: 'R-001', type: 'flood', place: 'Near Madyan, Swat',
    lat: 35.141, lng: 72.537,
    people_reported: 6, people_seen: 4,
    injured: true, female_rescuer: false,
    location_clear: true, hard_to_reach: true,
    note: 'Family stuck on a roof. Water is still rising and the road is gone.',
    status: 'new', decision: null, created_at: '2026-12-24T00:30:00',
  },
  {
    id: 'R-002', type: 'mountain', place: 'Above Naltar valley, Gilgit',
    lat: 36.166, lng: 74.176,
    people_reported: 3, people_seen: null,
    injured: false, female_rescuer: false,
    location_clear: false, hard_to_reach: true,
    note: 'Three skiers did not come back before dark. Last seen near the upper slope.',
    status: 'new', decision: null, created_at: '2026-12-23T21:10:00',
  },
  {
    id: 'R-003', type: 'flood', place: 'Pir Baba, Buner',
    lat: 34.607, lng: 72.436,
    people_reported: 5, people_seen: null,
    injured: true, female_rescuer: true,
    location_clear: true, hard_to_reach: true,
    note: 'Women and children on the upper floor. One has a broken leg.',
    status: 'new', decision: null, created_at: '2026-12-23T23:45:00',
  },
  {
    id: 'R-004', type: 'sinkhole', place: 'Village road, Upper Hunza',
    lat: 36.459, lng: 74.882,
    people_reported: 2, people_seen: null,
    injured: false, female_rescuer: false,
    location_clear: true, hard_to_reach: false,
    note: 'The road fell in. Two people from a car are calling from below.',
    status: 'new', decision: null, created_at: '2026-12-23T22:20:00',
  },
  {
    id: 'R-005', type: 'mountain', place: 'Fairy Meadows track, Diamer',
    lat: 35.387, lng: 74.579,
    people_reported: 4, people_seen: 1,
    injured: false, female_rescuer: true,
    location_clear: true, hard_to_reach: true,
    note: 'Trekking group split up in the snow. One person was seen near the track.',
    status: 'assigned', decision: 'both', created_at: '2026-12-23T18:05:00',
  },
  {
    id: 'R-006', type: 'flood', place: 'Alpuri, Shangla',
    lat: 34.9, lng: 72.655,
    people_reported: 3, people_seen: 3,
    injured: false, female_rescuer: false,
    location_clear: true, hard_to_reach: false,
    note: 'Three people waiting beside the bridge.',
    status: 'done', decision: 'team', created_at: '2026-12-23T16:40:00',
  },
]
