/**
 * ATLAS AI — demonstration accounts.
 * These credentials only exist in the demo environment and are seeded in the
 * backend. They must never be used in a production deployment.
 */

export const DEMO_PASSWORD = 'AtlasDemo#2026'

export const DEMO_ACCOUNTS = {
  user: {
    email: 'demo.user@atlas.ai',
    password: DEMO_PASSWORD,
    role: 'user',
    name: 'Aarav Mehta',
    phone: '+91 ••••• 21044',
    language: 'en',
    homeLocationId: 'mumbai',
    initials: 'AM',
  },
  volunteer: {
    email: 'demo.volunteer@atlas.ai',
    password: DEMO_PASSWORD,
    role: 'volunteer',
    name: 'Priya Nair',
    phone: '+91 ••••• 41027',
    language: 'en',
    homeLocationId: 'kochi',
    initials: 'PN',
  },
  admin: {
    email: 'demo.admin@atlas.ai',
    password: DEMO_PASSWORD,
    role: 'admin',
    name: 'ATLAS Operations',
    phone: '+91 ••••• 00000',
    language: 'en',
    homeLocationId: 'delhi',
    initials: 'AO',
  },
}

export const ROLE_LABELS = {
  user: 'Community member',
  volunteer: 'Verified volunteer',
  admin: 'Operations administrator',
}

export const DISCLAIMER =
  'ATLAS AI is a demonstration disaster-intelligence interface. It is not an official warning service and does not replace IMD, NDMA, CWC, INCOIS, NCS or local emergency responders. Demonstration data is synthetic or curated and is labelled accordingly.'
