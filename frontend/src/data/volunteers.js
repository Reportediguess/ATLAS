/**
 * ATLAS AI — demonstration volunteer network.
 * All profiles are fictional sample accounts for the demonstration portal.
 */

export const SKILLS = [
  'First Aid',
  'Search & Rescue',
  'Flood Response',
  'Cyclone Shelter Management',
  'Medical Support',
  'Logistics',
  'Boat Operations',
  'Ham Radio',
  'Translation',
  'Psychological First Aid',
  'Drone Mapping',
  'Fire Safety',
]

export const SKILL_TRAINING = {
  'First Aid': 'Red Cross / St John Ambulance basic first aid',
  'Search & Rescue': 'NDRF familiarisation and local search drills',
  'Flood Response': 'Swift-water awareness and flood safety',
  'Cyclone Shelter Management': 'Shelter operations and crowd safety',
  'Medical Support': 'Clinical support under supervision',
  Logistics: 'Relief supply chain and warehouse operations',
  'Boat Operations': 'Local boat handling and water rescue support',
  'Ham Radio': 'Amateur radio emergency communications',
  Translation: 'Hindi / English / regional language support',
  'Psychological First Aid': 'PFA and community support',
  'Drone Mapping': 'Aerial survey and damage mapping',
  'Fire Safety': 'Basic fire safety and evacuation marshalling',
}

export const DEMO_VOLUNTEERS = [
  {
    id: 'vol-priya',
    userId: 'u-volunteer',
    name: 'Priya Nair',
    initials: 'PN',
    city: 'Kochi',
    district: 'Ernakulam',
    state: 'Kerala',
    lat: 9.98,
    lon: 76.28,
    verification: 'verified',
    verificationNote: 'ID and first-aid certificate verified (demo).',
    availability: 'available',
    skills: ['First Aid', 'Flood Response', 'Psychological First Aid', 'Translation'],
    languages: ['Malayalam', 'English', 'Hindi'],
    completedMissions: 14,
    rating: 4.8,
    joined: '2024-03-12',
    responseRadiusKm: 35,
    phoneMasked: '+91 ••••• 41027',
  },
  {
    id: 'vol-arjun',
    userId: 'u-vol-arjun',
    name: 'Arjun Deshmukh',
    initials: 'AD',
    city: 'Mumbai',
    district: 'Mumbai Suburban',
    state: 'Maharashtra',
    lat: 19.12,
    lon: 72.88,
    verification: 'verified',
    verificationNote: 'Community responder ID verified (demo).',
    availability: 'available',
    skills: ['Search & Rescue', 'Flood Response', 'Boat Operations', 'First Aid'],
    languages: ['Marathi', 'Hindi', 'English'],
    completedMissions: 22,
    rating: 4.9,
    joined: '2023-08-04',
    responseRadiusKm: 25,
    phoneMasked: '+91 ••••• 88214',
  },
  {
    id: 'vol-fatima',
    userId: 'u-vol-fatima',
    name: 'Fatima Sheikh',
    initials: 'FS',
    city: 'Hyderabad',
    district: 'Hyderabad',
    state: 'Telangana',
    lat: 17.4,
    lon: 78.49,
    verification: 'verified',
    verificationNote: 'Medical volunteer credentials verified (demo).',
    availability: 'busy',
    skills: ['Medical Support', 'First Aid', 'Logistics'],
    languages: ['Telugu', 'Hindi', 'English', 'Urdu'],
    completedMissions: 31,
    rating: 4.7,
    joined: '2023-01-19',
    responseRadiusKm: 30,
    phoneMasked: '+91 ••••• 03942',
  },
  {
    id: 'vol-tenzin',
    userId: 'u-vol-tenzin',
    name: 'Tenzin Dorje',
    initials: 'TD',
    city: 'Gangtok',
    district: 'Gangtok',
    state: 'Sikkim',
    lat: 27.34,
    lon: 88.61,
    verification: 'verified',
    verificationNote: 'Mountain rescue training verified (demo).',
    availability: 'available',
    skills: ['Search & Rescue', 'Drone Mapping', 'First Aid', 'Logistics'],
    languages: ['Nepali', 'Hindi', 'English'],
    completedMissions: 9,
    rating: 4.8,
    joined: '2024-06-02',
    responseRadiusKm: 40,
    phoneMasked: '+91 ••••• 77106',
  },
  {
    id: 'vol-meera',
    userId: 'u-vol-meera',
    name: 'Meera Iyer',
    initials: 'MI',
    city: 'Chennai',
    district: 'Chennai',
    state: 'Tamil Nadu',
    lat: 13.08,
    lon: 80.27,
    verification: 'pending',
    verificationNote: 'Training certificate awaiting review (demo).',
    availability: 'available',
    skills: ['First Aid', 'Translation', 'Logistics'],
    languages: ['Tamil', 'English', 'Hindi'],
    completedMissions: 0,
    rating: null,
    joined: '2026-10-18',
    responseRadiusKm: 20,
    phoneMasked: '+91 ••••• 30018',
  },
  {
    id: 'vol-rohan',
    userId: 'u-vol-rohan',
    name: 'Rohan Das',
    initials: 'RD',
    city: 'Guwahati',
    district: 'Kamrup Metropolitan',
    state: 'Assam',
    lat: 26.14,
    lon: 91.74,
    verification: 'verified',
    verificationNote: 'Flood response training verified (demo).',
    availability: 'available',
    skills: ['Flood Response', 'Boat Operations', 'Ham Radio', 'First Aid'],
    languages: ['Assamese', 'Bengali', 'Hindi', 'English'],
    completedMissions: 18,
    rating: 4.9,
    joined: '2023-05-27',
    responseRadiusKm: 45,
    phoneMasked: '+91 ••••• 90277',
  },
  {
    id: 'vol-kavya',
    userId: 'u-vol-kavya',
    name: 'Kavya Reddy',
    initials: 'KR',
    city: 'Bengaluru',
    district: 'Bengaluru Urban',
    state: 'Karnataka',
    lat: 12.97,
    lon: 77.59,
    verification: 'verified',
    verificationNote: 'Shelter management certification (demo).',
    availability: 'offline',
    skills: ['Cyclone Shelter Management', 'Logistics', 'First Aid'],
    languages: ['Kannada', 'Telugu', 'English'],
    completedMissions: 12,
    rating: 4.6,
    joined: '2024-02-11',
    responseRadiusKm: 30,
    phoneMasked: '+91 ••••• 11935',
  },
  {
    id: 'vol-imran',
    userId: 'u-vol-imran',
    name: 'Imran Khan',
    initials: 'IK',
    city: 'Lucknow',
    district: 'Lucknow',
    state: 'Uttar Pradesh',
    lat: 26.85,
    lon: 80.95,
    verification: 'suspended',
    verificationNote: 'Credentials expired — renewal required (demo).',
    availability: 'unavailable',
    skills: ['First Aid', 'Fire Safety'],
    languages: ['Hindi', 'Urdu', 'English'],
    completedMissions: 4,
    rating: 4.2,
    joined: '2025-01-07',
    responseRadiusKm: 20,
    phoneMasked: '+91 ••••• 77420',
  },
]

export const VERIFICATION_META = {
  verified: { label: 'Verified', tone: 'green' },
  pending: { label: 'Pending review', tone: 'amber' },
  suspended: { label: 'Suspended', tone: 'red' },
  rejected: { label: 'Rejected', tone: 'red' },
}

export const AVAILABILITY_META = {
  available: { label: 'Available', tone: 'green' },
  busy: { label: 'On assignment', tone: 'amber' },
  offline: { label: 'Offline', tone: 'muted' },
  unavailable: { label: 'Unavailable', tone: 'muted' },
}

/** Very small distance helper (haversine) for matching demonstrations. */
export function distanceKm(a, b) {
  if (!a || !b) return null
  const R = 6371
  const dLat = ((b.lat - a.lat) * Math.PI) / 180
  const dLon = ((b.lon - a.lon) * Math.PI) / 180
  const lat1 = (a.lat * Math.PI) / 180
  const lat2 = (b.lat * Math.PI) / 180
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2
  return Math.round(2 * R * Math.asin(Math.sqrt(h)))
}

/** Rank verified + available volunteers by distance and skill match. */
export function matchVolunteers({ lat, lon, skills = [], volunteers = DEMO_VOLUNTEERS, limit = 5 }) {
  return volunteers
    .filter((v) => v.verification === 'verified' && v.availability === 'available')
    .map((v) => {
      const d = distanceKm({ lat, lon }, { lat: v.lat, lon: v.lon })
      const skillMatches = v.skills.filter((s) => skills.includes(s)).length
      const score = Math.max(0, 100 - (d ?? 100) * 0.9) + skillMatches * 12
      return { ...v, distanceKm: d, skillMatches, matchScore: Math.round(score), withinRadius: d != null && d <= (v.responseRadiusKm || 30) }
    })
    .sort((a, b) => b.matchScore - a.matchScore)
    .slice(0, limit)
}
