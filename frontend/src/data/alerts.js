/**
 * ATLAS AI — demonstration alert bulletins.
 *
 * These are SAMPLE bulletins for interface demonstration. They are NOT official
 * IMD / NDMA warnings and must never be treated as live. Every object carries
 * `isDemo: true`, and the UI renders a persistent demo-data banner.
 *
 * Public warnings are deliberately kept separate from individual SOS requests.
 */

const hoursAgo = (h) => new Date(Date.now() - h * 3600000).toISOString()
const hoursAhead = (h) => new Date(Date.now() + h * 3600000).toISOString()

export const DEMO_ALERTS = [
  {
    id: 'alert-cyclone-bob-01',
    hazard: 'Cyclone',
    severity: 'orange',
    title: 'Cyclone watch — Bay of Bengal (SAMPLE)',
    shortTitle: 'Cyclone watch, Odisha coast',
    region: 'Odisha coast',
    areas: ['Puri', 'Khordha', 'Ganjam', 'Jagatsinghpur'],
    issuedAt: hoursAgo(5),
    validUntil: hoursAhead(31),
    sourceName: 'Sample bulletin (not IMD)',
    sourceUrl: null,
    bulletinId: 'DEMO-IMD-CYC-001',
    isDemo: true,
    official: false,
    status: 'Demo watch',
    instructions: [
      'This is demonstration content — verify all warnings with IMD and local authorities.',
      'In a real cyclone watch, secure loose objects and identify your nearest cyclone shelter.',
      'Keep phones charged, store drinking water and essential medicines.',
      'Follow official evacuation orders immediately if issued.',
    ],
    affectedPopulation: 2400000,
    polygon: [
      [21.7, 85.2],
      [21.9, 87.4],
      [19.4, 87.2],
      [19.1, 84.9],
    ],
    confidenceNote: 'Sample track and timing. No official storm-track data is connected.',
  },
  {
    id: 'alert-rain-kerala-02',
    hazard: 'Flood',
    severity: 'orange',
    title: 'Heavy rainfall watch — central Kerala (SAMPLE)',
    shortTitle: 'Heavy rain watch, Kerala',
    region: 'Kerala',
    areas: ['Idukki', 'Wayanad', 'Ernakulam', 'Pathanamthitta'],
    issuedAt: hoursAgo(2.5),
    validUntil: hoursAhead(21.5),
    sourceName: 'Sample bulletin (not IMD)',
    sourceUrl: null,
    bulletinId: 'DEMO-IMD-RAIN-014',
    isDemo: true,
    official: false,
    status: 'Demo watch',
    instructions: [
      'Demonstration only. Check IMD rainfall warnings before travelling.',
      'Avoid crossing flooded roads or bridges; 15 cm of moving water can knock a person down.',
      'Move to higher ground if water begins to rise around your home.',
      'Landslide-prone slopes should be evacuated early during prolonged rain.',
    ],
    affectedPopulation: 1800000,
    polygon: [
      [11.8, 75.4],
      [11.6, 77.4],
      [9.2, 77.3],
      [9.1, 75.2],
    ],
    confidenceNote: 'Sample warning polygon. Not an official nowcast.',
  },
  {
    id: 'alert-heat-rajasthan-03',
    hazard: 'Heatwave',
    severity: 'yellow',
    title: 'Heat advisory — western Rajasthan (SAMPLE)',
    shortTitle: 'Heat advisory, Rajasthan',
    region: 'Western Rajasthan',
    areas: ['Jodhpur', 'Jaisalmer', 'Barmer', 'Bikaner'],
    issuedAt: hoursAgo(9),
    validUntil: hoursAhead(39),
    sourceName: 'Sample bulletin (not IMD)',
    sourceUrl: null,
    bulletinId: 'DEMO-IMD-HEAT-007',
    isDemo: true,
    official: false,
    status: 'Demo advisory',
    instructions: [
      'Demonstration only. Follow IMD and district health advisories.',
      'Avoid outdoor exertion between 12:00 and 16:00.',
      'Drink water regularly even if you do not feel thirsty.',
      'Check on older people, outdoor workers and anyone living alone.',
    ],
    affectedPopulation: 900000,
    polygon: [
      [28.4, 69.6],
      [28.6, 74.4],
      [25.2, 74.8],
      [25.0, 69.9],
    ],
    confidenceNote: 'Sample advisory. Not an official heatwave declaration.',
  },
  {
    id: 'alert-storm-assam-04',
    hazard: 'Thunderstorm',
    severity: 'yellow',
    title: 'Thunderstorm advisory — lower Assam (SAMPLE)',
    shortTitle: 'Storm advisory, Assam',
    region: 'Lower Assam',
    areas: ['Kamrup Metropolitan', 'Nagaon', 'Morigaon', 'Darrang'],
    issuedAt: hoursAgo(1),
    validUntil: hoursAhead(11),
    sourceName: 'Sample bulletin (not IMD)',
    sourceUrl: null,
    bulletinId: 'DEMO-IMD-STOR-022',
    isDemo: true,
    official: false,
    status: 'Demo advisory',
    instructions: [
      'Demonstration only. Check IMD nowcasts for your district.',
      'Move indoors when thunder is heard; avoid isolated trees and open fields.',
      'Unplug sensitive electronics if lightning is nearby.',
      'Avoid riverbanks and low-lying areas during intense rain.',
    ],
    affectedPopulation: 620000,
    polygon: [
      [26.6, 90.6],
      [26.7, 93.2],
      [25.2, 93.1],
      [25.1, 90.5],
    ],
    confidenceNote: 'Sample advisory. No radar or lightning data connected.',
  },
  {
    id: 'alert-flood-assam-05',
    hazard: 'Flood',
    severity: 'red',
    title: 'Flood watch — Brahmaputra valley (SAMPLE)',
    shortTitle: 'Flood watch, Brahmaputra valley',
    region: 'Assam',
    areas: ['Dibrugarh', 'Jorhat', 'Golaghat', 'Sivasagar', 'Majuli'],
    issuedAt: hoursAgo(7),
    validUntil: hoursAhead(41),
    sourceName: 'Sample bulletin (not IMD/CWC)',
    sourceUrl: null,
    bulletinId: 'DEMO-CWC-FLOOD-003',
    isDemo: true,
    official: false,
    status: 'Demo watch',
    instructions: [
      'Demonstration only. Check CWC and ASDMA flood bulletins.',
      'Prepare an emergency bag with documents, medicines and drinking water.',
      'Move livestock and valuables to higher ground.',
      'Do not ignore evacuation instructions from district authorities.',
    ],
    affectedPopulation: 3200000,
    polygon: [
      [27.9, 93.6],
      [27.8, 95.6],
      [26.0, 95.4],
      [26.1, 92.9],
    ],
    confidenceNote: 'Sample flood watch. River-gauge data is not connected.',
  },
]

export const ALERT_SEVERITY = {
  red: { label: 'Red', tone: 'red', description: 'Take action — sample severity' },
  orange: { label: 'Orange', tone: 'amber', description: 'Be prepared — sample severity' },
  yellow: { label: 'Yellow', tone: 'amber', description: 'Be aware — sample severity' },
  green: { label: 'Green', tone: 'green', description: 'No warning — sample' },
}

export const ALERT_DISCLAIMER =
  'All bulletins shown are demonstration samples. They are not official warnings and must not be used for safety decisions. For real warnings, consult the India Meteorological Department, NDMA, CWC and your district administration.'

/** Separate, clearly-labelled illustration of the public-warning → volunteer workflow. */
export const ALERT_WORKFLOW_NOTE =
  'Public warnings are not individual rescue requests. A warning can trigger preparedness and volunteer standby, but it is never converted into a person-level SOS. Only a user-submitted SOS (with consent and connectivity) reaches the volunteer queue.'
