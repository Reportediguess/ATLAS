/**
 * ATLAS AI — offline emergency guidance.
 *
 * These instructions are stored in the application bundle so they remain available
 * without a network connection. They summarise widely-published Indian and
 * international public-safety guidance (NDMA, NDRF, Red Cross). They are NOT a
 * substitute for official instructions or trained responders.
 */

export const EMERGENCY_GUIDES = [
  {
    id: 'earthquake',
    title: 'Earthquake',
    icon: 'Activity',
    tone: 'amber',
    summary: 'Drop, cover and hold on. Protect your head and neck.',
    immediate: [
      'Drop to your hands and knees before the shaking knocks you down.',
      'Cover your head and neck under a sturdy table or desk if possible.',
      'Hold on until the shaking stops. Stay away from windows, shelves and heavy objects.',
      'If you are outdoors, move to an open area away from buildings, trees and power lines.',
      'If you are in bed, stay there and cover your head with a pillow.',
      'After shaking stops, check for injuries and exit carefully — aftershocks are likely.',
    ],
    avoid: [
      'Do not use lifts during or after shaking.',
      'Do not run outside during strong shaking.',
      'Do not light matches or use electrical switches if you smell gas.',
      'Do not re-enter damaged buildings until authorities declare them safe.',
    ],
    after: ['Expect aftershocks.', 'Check on neighbours who may need help.', 'Follow official instructions and avoid rumours.'],
  },
  {
    id: 'flood',
    title: 'Flood',
    icon: 'Waves',
    tone: 'blue',
    summary: 'Move to higher ground early. Never walk or drive through floodwater.',
    immediate: [
      'Move to higher ground or a higher floor immediately if water is rising.',
      'Avoid walking or driving through moving water. Even 15 cm can knock you down; 30 cm can move a car.',
      'Stay away from riverbanks, drains, underpasses and low-lying roads.',
      'If trapped, move to the highest safe point and signal for help. Call 112 if you can.',
      'Turn off electricity at the main switch if it is safe to reach and you are not standing in water.',
      'Use clean, covered drinking water only. Assume floodwater is contaminated.',
    ],
    avoid: [
      'Do not enter floodwater — hidden currents, open drains and debris are dangerous.',
      'Do not touch electrical equipment or wires in wet areas.',
      'Do not drink tap water unless authorities confirm it is safe.',
      'Do not ignore evacuation orders.',
    ],
    after: ['Boil or disinfect water.', 'Wear boots and gloves during clean-up.', 'Document damage for insurance or assistance.'],
  },
  {
    id: 'fire',
    title: 'Fire',
    icon: 'Flame',
    tone: 'red',
    summary: 'Get out, stay out, and call 101 or 112.',
    immediate: [
      'Raise the alarm and get everyone out of the building immediately.',
      'Stay low under smoke and cover your nose and mouth with a cloth.',
      'Feel doors with the back of your hand before opening. If hot, use another route.',
      'Close doors behind you to slow the spread of fire.',
      'Once outside, stay out. Call 101 or 112 and give your exact location.',
      'If your clothes catch fire: stop, drop and roll.',
    ],
    avoid: [
      'Do not re-enter a burning building for belongings.',
      'Do not use water on electrical or oil fires.',
      'Do not use lifts during a fire.',
      'Do not open a hot door.',
    ],
    after: ['Meet at a pre-agreed assembly point.', 'Do not re-enter until the fire service says it is safe.', 'Seek medical help for burns and smoke inhalation.'],
  },
  {
    id: 'cyclone',
    title: 'Cyclone',
    icon: 'Tornado',
    tone: 'violet',
    summary: 'Shelter in a sturdy building or official cyclone shelter. Stay away from the coast.',
    immediate: [
      'Move to a designated cyclone shelter or a sturdy concrete building before landfall.',
      'Stay away from the coast, riverbanks and low-lying areas — storm surge can arrive quickly.',
      'Close windows and shutters; stay in an interior room away from glass.',
      'Keep drinking water, medicines, a torch, a radio and documents in a waterproof bag.',
      'Charge phones and power banks while electricity is available.',
      'Beware of the calm eye — do not go outside until authorities say the storm has passed.',
    ],
    avoid: [
      'Do not go to the beach to watch the waves.',
      'Do not shelter under trees or in weak structures.',
      'Do not touch fallen power lines.',
      'Do not believe rumours — follow IMD and district administration updates.',
    ],
    after: ['Watch for flooding and landslides.', 'Avoid damaged structures and live wires.', 'Use safe water and report public-health risks.'],
  },
  {
    id: 'landslide',
    title: 'Landslide',
    icon: 'Mountain',
    tone: 'amber',
    summary: 'Move away from the slope and debris path. Do not return until authorities declare it safe.',
    immediate: [
      'Move quickly away from the slope, downhill path and any stream or gully below it.',
      'Warn others nearby and call 112 if there is immediate danger.',
      'If escape is impossible, curl into a tight ball and protect your head and neck.',
      'Stay alert for cracking trees, tilting poles, rumbling sounds and muddy water — these can precede a slide.',
      'Move to higher, stable ground away from steep slopes and riverbanks.',
      'Follow evacuation instructions from the district administration.',
    ],
    avoid: [
      'Do not cross a debris flow, even if it looks shallow or slow.',
      'Do not return to the slide area to retrieve belongings.',
      'Do not shelter at the base of a slope or under an overhang.',
      'Do not ignore new cracks, bulging ground or sudden water changes.',
    ],
    after: ['Do not enter the debris field until declared safe.', 'Report trapped people to responders — do not dig alone.', 'Watch for further slides and flooding.'],
  },
  {
    id: 'heatwave',
    title: 'Heatwave',
    icon: 'ThermometerSun',
    tone: 'red',
    summary: 'Stay cool, drink water, and avoid outdoor exertion in the afternoon.',
    immediate: [
      'Move to the coolest available room, preferably with a fan or air conditioning.',
      'Drink water regularly — do not wait until you are thirsty.',
      'Avoid outdoor work between 12:00 and 16:00. If you must go out, wear light, loose clothing and a hat.',
      'Use a damp cloth on your neck, face and arms to cool down.',
      'Check on older people, young children, outdoor workers and anyone living alone.',
      'Never leave children or pets in a parked vehicle.',
    ],
    avoid: [
      'Do not drink alcohol or sugary drinks to cope with heat.',
      'Do not do strenuous activity in peak heat.',
      'Do not leave anyone in a parked vehicle.',
      'Do not ignore signs of heat illness.',
    ],
    after: ['Continue hydration.', 'Watch for heat exhaustion and heat stroke.', 'Follow local health advisories.'],
  },
  {
    id: 'general',
    title: 'General emergency',
    icon: 'LifeBuoy',
    tone: 'cyan',
    summary: 'Call 112. Stay calm, give your location, and follow official instructions.',
    immediate: [
      'Call 112 (national emergency number) if there is immediate danger to life.',
      'State your exact location, the nature of the emergency and how many people need help.',
      'Follow the dispatcher’s instructions and keep the line free afterwards.',
      'Move to a safe place if you can do so without putting yourself at greater risk.',
      'Stay informed through official channels and avoid spreading unverified information.',
      'Keep a charged phone, water, medicines and identity documents with you if you must evacuate.',
    ],
    avoid: [
      'Do not enter a hazard zone to rescue others unless you are trained and equipped.',
      'Do not block emergency vehicles or phone lines with non-urgent calls.',
      'Do not share precise locations of vulnerable people publicly.',
      'Do not assume a remote alert has reached responders.',
    ],
    after: ['Check on vulnerable people.', 'Follow official recovery guidance.', 'Seek medical and psychological support if needed.'],
  },
]

export const LOCAL_EMERGENCY_CONTACTS = [
  { id: '112', label: 'National emergency', number: '112', note: 'Unified emergency response — police, fire, ambulance.', primary: true },
  { id: '108', label: 'Ambulance', number: '108', note: 'Emergency medical services in many states.' },
  { id: '101', label: 'Fire service', number: '101', note: 'Fire and rescue.' },
  { id: '100', label: 'Police', number: '100', note: 'Local police control room.' },
  { id: '1078', label: 'Disaster helpline', number: '1078', note: 'National disaster-management helpline.' },
  { id: '104', label: 'Health helpline', number: '104', note: 'State health advice lines (availability varies).' },
]

export const EMERGENCY_LIMITS =
  'ATLAS cannot guarantee that a remote volunteer, responder or telephone call has been reached. Without a working communication link, no message leaves your device. Only the on-screen offline instructions are guaranteed to be available. Never assume that help is coming until you receive confirmation.'

export const SOS_STATUS = {
  draft: { label: 'DRAFT', tone: 'muted' },
  pending_offline: { label: 'PENDING_OFFLINE', tone: 'amber' },
  queued: { label: 'PENDING', tone: 'cyan' },
  sending: { label: 'SYNCING', tone: 'cyan' },
  sent: { label: 'SENT_TO_SERVER', tone: 'green' },
  acknowledged: { label: 'ACKNOWLEDGED', tone: 'cyan' },
  accepted: { label: 'ACCEPTED', tone: 'cyan' },
  en_route: { label: 'ACCEPTED · EN ROUTE', tone: 'blue' },
  on_scene: { label: 'ACCEPTED · ON SCENE', tone: 'blue' },
  completed: { label: 'COMPLETED', tone: 'green' },
  failed: { label: 'DELIVERY_FAILED', tone: 'red' },
  cancelled: { label: 'CANCELLED', tone: 'muted' },
}
