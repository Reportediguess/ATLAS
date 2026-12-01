/**
 * ATLAS AI — curated historical disaster dataset (DEMONSTRATION).
 *
 * This is a small, curated sample of documented disasters that affected India.
 * Figures are compiled from public records (NDMA, state SDMAs, IMD, EM-DAT) and
 * may differ between agencies or be revised. They are included for interface
 * demonstration and historical context — not as a live or authoritative feed.
 *
 * Every record carries source attribution. `verification` describes provenance.
 * Weather values are indicative reconstructions for the replay experience unless
 * explicitly marked as an official observation.
 */

export const DISASTER_TYPES = [
  { id: 'Cyclone', label: 'Cyclone', hex: '#8B7CF6', tone: 'violet', icon: 'Tornado' },
  { id: 'Flood', label: 'Flood', hex: '#2F81F7', tone: 'blue', icon: 'Waves' },
  { id: 'Earthquake', label: 'Earthquake', hex: '#F5A524', tone: 'amber', icon: 'Activity' },
  { id: 'Tsunami', label: 'Tsunami', hex: '#2DD4E8', tone: 'cyan', icon: 'Waves' },
  { id: 'Landslide', label: 'Landslide / GLOF', hex: '#D98B4A', tone: 'amber', icon: 'Mountain' },
  { id: 'Heatwave', label: 'Heatwave', hex: '#F04452', tone: 'red', icon: 'ThermometerSun' },
]

export const TYPE_META = Object.fromEntries(DISASTER_TYPES.map((t) => [t.id, t]))

const PUBLIC_NOTE = 'Figures compiled from public records; numbers may differ between agencies and may be revised.'

export const HISTORICAL_EVENTS = [
  {
    id: 'odisha-super-cyclone-1999',
    name: '1999 Odisha Super Cyclone',
    type: 'Cyclone',
    subtitle: 'Category 5-equivalent Bay of Bengal cyclone',
    dateStart: '1999-10-29',
    dateEnd: '1999-11-01',
    country: 'India',
    state: 'Odisha',
    district: 'Jagatsinghpur / Ersama',
    lat: 20.25,
    lon: 86.55,
    severity: 5,
    severityLabel: 'Extremely severe cyclonic storm',
    severityScale: 'IMD classification (reconstructed)',
    deaths: 9887,
    injured: null,
    affected: 20000000,
    displaced: 2000000,
    damageUsd: 4500000000,
    damageNote: 'Estimated economic loss, 1999 USD.',
    weather: {
      rainfallMm: 400,
      windKph: 260,
      pressureHpa: 912,
      tempC: 27,
      humidityPct: 92,
      summary: 'Storm surge of 5–6 m combined with extreme wind and torrential rain along the Odisha coast.',
      reconstruction: true,
    },
    summary:
      'One of the deadliest tropical cyclones recorded in the North Indian Ocean. A 5–6 m storm surge inundated low-lying coastal districts and destroyed large areas of housing and agriculture.',
    description:
      'The cyclone formed over the Bay of Bengal, intensified rapidly and made landfall near Paradip on 29 October 1999. Coastal districts including Jagatsinghpur, Kendrapara and Puri were severely affected. The disaster reshaped India’s approach to cyclone preparedness and led to the creation of the Odisha State Disaster Management Authority (OSDMA).',
    weatherBefore:
      'A depression in the Bay of Bengal deepened while sea-surface temperatures remained high; coastal Odisha experienced increasing rain and wind from 27 October.',
    weatherDuring:
      'Landfall brought sustained winds reported near 260 km/h, a storm surge of 5–6 m and intense rainfall. Pressure is reconstructed and should be treated as indicative.',
    weatherAfter:
      'Flooding persisted for weeks as embankments failed and saline water contaminated fields and drinking-water sources.',
    impacts: [
      '~9,887 official deaths; some estimates are higher.',
      'Around 20 million people affected across coastal districts.',
      'Extensive loss of housing, crops and livestock.',
      'Crop and infrastructure losses estimated in the billions of USD.',
    ],
    lessons:
      'Cyclone shelters, early warning and community evacuation drills are life-saving. Coastal communities should know the nearest shelter before a warning is issued.',
    timeline: [
      { phase: 'before', time: '1999-10-25T06:00:00+05:30', title: 'Depression forms over the Bay of Bengal', detail: 'The system begins organising east of the Indian coast. Coastal districts receive early rain bands.', metrics: { windKph: 55, pressureHpa: 998, rainfallMm: 18 } },
      { phase: 'before', time: '1999-10-27T18:00:00+05:30', title: 'Rapid intensification', detail: 'The cyclone strengthens while moving northwest. Fishing communities are warned and evacuations begin in some districts.', metrics: { windKph: 150, pressureHpa: 960, rainfallMm: 60 } },
      { phase: 'during', time: '1999-10-29T06:00:00+05:30', title: 'Landfall near Paradip', detail: 'Extreme wind and a multi-metre storm surge strike the coast. Communications and roads fail.', metrics: { windKph: 260, pressureHpa: 912, rainfallMm: 180 } },
      { phase: 'during', time: '1999-10-29T18:00:00+05:30', title: 'Surge inundation', detail: 'Seawater penetrates several kilometres inland in low-lying areas; villages are cut off.', metrics: { windKph: 210, pressureHpa: 930, rainfallMm: 110 } },
      { phase: 'after', time: '1999-11-02T06:00:00+05:30', title: 'Flooding and response', detail: 'Water recedes slowly. Relief camps, aerial surveys and embankment repairs begin.', metrics: { windKph: 35, pressureHpa: 1004, rainfallMm: 12 } },
    ],
    sources: [
      { name: 'Odisha State Disaster Management Authority (OSDMA)', url: 'https://osdma.org/' },
      { name: 'NDMA — disaster management records', url: 'https://ndma.gov.in/' },
      { name: 'EM-DAT international disaster database', url: 'https://www.emdat.be/' },
    ],
    verification: 'Public secondary sources. Death toll is the commonly cited official figure; other estimates exist.',
    figureNote: PUBLIC_NOTE,
  },
  {
    id: 'gujarat-earthquake-2001',
    name: '2001 Gujarat (Bhuj) Earthquake',
    type: 'Earthquake',
    subtitle: 'M7.7 intraplate earthquake',
    dateStart: '2001-01-26',
    dateEnd: '2001-01-26',
    country: 'India',
    state: 'Gujarat',
    district: 'Kachchh (Bhuj)',
    lat: 23.42,
    lon: 70.23,
    severity: 5,
    severityLabel: 'Major earthquake',
    severityScale: 'Moment magnitude 7.7',
    deaths: 20023,
    injured: 166800,
    affected: 6300000,
    displaced: 600000,
    damageUsd: 4500000000,
    damageNote: 'Estimated direct economic loss; estimates vary widely.',
    weather: {
      rainfallMm: 0,
      windKph: 8,
      pressureHpa: 1015,
      tempC: 18,
      humidityPct: 42,
      summary: 'Cool, dry winter conditions. Weather played no role in the earthquake and is shown only for context.',
      reconstruction: true,
    },
    summary:
      'A devastating intraplate earthquake struck Kachchh on Republic Day, causing widespread collapse of buildings in Bhuj and surrounding towns.',
    description:
      'The M7.7 earthquake occurred on the Kachchh Mainland Fault. Poorly engineered masonry buildings collapsed across the region. The event is included to document seismic risk and to make an explicit point: earthquakes are not weather-related and cannot be predicted from meteorological measurements.',
    weatherBefore: 'Dry winter conditions with cool nights. No weather precursor is known or implied.',
    weatherDuring: 'Clear, cool conditions; rescue operations faced cold nights rather than rainfall.',
    weatherAfter: 'Aftershocks continued for months. Temporary shelter and rebuilding dominated the response.',
    impacts: [
      '~20,023 deaths and ~166,800 injured (official figures).',
      'Hundreds of thousands of buildings destroyed or damaged.',
      'Major economic losses and prolonged displacement.',
    ],
    lessons:
      'Earthquake risk is addressed through building codes, retrofitting, drills and rapid response — not weather forecasting. Know safe spots and evacuation routes in your building.',
    timeline: [
      { phase: 'before', time: '2001-01-25T18:00:00+05:30', title: 'Winter conditions across Kachchh', detail: 'No weather signal precedes the earthquake. Seismic hazard exists independently of weather.', metrics: { windKph: 8, pressureHpa: 1015, rainfallMm: 0 } },
      { phase: 'during', time: '2001-01-26T08:46:00+05:30', title: 'M7.7 earthquake', detail: 'Strong shaking lasts under a minute but collapses masonry buildings across Bhuj and nearby towns.', metrics: { windKph: 8, pressureHpa: 1015, rainfallMm: 0 } },
      { phase: 'during', time: '2001-01-26T12:00:00+05:30', title: 'Rescue and aftershocks', detail: 'Local responders and the army begin search-and-rescue; aftershocks continue.', metrics: { windKph: 12, pressureHpa: 1013, rainfallMm: 0 } },
      { phase: 'after', time: '2001-02-10T09:00:00+05:30', title: 'Relief and reconstruction', detail: 'Temporary shelters and long-term reconstruction begin; building codes are revisited.', metrics: { windKph: 10, pressureHpa: 1014, rainfallMm: 0 } },
    ],
    sources: [
      { name: 'National Center for Seismology', url: 'https://seismo.gov.in/' },
      { name: 'NDMA — earthquake risk', url: 'https://ndma.gov.in/' },
      { name: 'EM-DAT international disaster database', url: 'https://www.emdat.be/' },
    ],
    verification: 'Official Indian figures are commonly cited; EM-DAT and other databases may list different totals.',
    figureNote: PUBLIC_NOTE,
  },
  {
    id: 'indian-ocean-tsunami-2004',
    name: '2004 Indian Ocean Tsunami',
    type: 'Tsunami',
    subtitle: 'M9.1 Sumatra–Andaman megathrust earthquake',
    dateStart: '2004-12-26',
    dateEnd: '2004-12-26',
    country: 'India',
    state: 'Tamil Nadu',
    district: 'Nagapattinam / Cuddalore',
    lat: 10.77,
    lon: 79.84,
    severity: 5,
    severityLabel: 'Ocean-wide tsunami',
    severityScale: 'Moment magnitude 9.1 (source earthquake)',
    deaths: 10749,
    injured: null,
    affected: 2700000,
    displaced: 647000,
    damageUsd: 1600000000,
    damageNote: 'Reported damage across Indian coastal states; estimates vary.',
    weather: {
      rainfallMm: 0,
      windKph: 11,
      pressureHpa: 1011,
      tempC: 27,
      humidityPct: 74,
      summary: 'Clear coastal weather. The tsunami was seismically generated and unrelated to local weather.',
      reconstruction: true,
    },
    summary:
      'Tsunami waves generated by the 2004 Sumatra–Andaman earthquake struck India’s eastern coast, causing severe loss of life in Tamil Nadu and the Andaman & Nicobar Islands.',
    description:
      'The earthquake ruptured a ~1,300 km section of the Sunda megathrust. Tsunami waves reached the Indian coast within a few hours. The event led to the Indian Tsunami Early Warning Centre and major changes in coastal preparedness.',
    weatherBefore: 'Normal clear weather; there was no local weather warning before the waves arrived.',
    weatherDuring: 'Clear skies during inundation — a reminder that tsunamis are not weather events.',
    weatherAfter: 'Relief and reconstruction continued for years; coastal buffer zones and warning systems were strengthened.',
    impacts: [
      '~10,749 deaths in India (official).',
      '~2.7 million people affected; hundreds of thousands displaced.',
      'Severe damage to housing, fishing livelihoods and infrastructure.',
      'The Andaman & Nicobar Islands were also heavily affected.',
    ],
    lessons:
      'If you feel strong shaking or see the sea receding, move immediately to higher ground without waiting for an official alert. Know tsunami evacuation routes in coastal areas.',
    timeline: [
      { phase: 'before', time: '2004-12-26T06:00:00+05:30', title: 'Ordinary coastal morning', detail: 'Clear weather with no local indication of an approaching tsunami.', metrics: { windKph: 9, pressureHpa: 1012, rainfallMm: 0 } },
      { phase: 'during', time: '2004-12-26T06:58:00+05:30', title: 'Megathrust earthquake', detail: 'The Sumatra–Andaman earthquake generates a basin-wide tsunami.', metrics: { windKph: 11, pressureHpa: 1011, rainfallMm: 0 } },
      { phase: 'during', time: '2004-12-26T08:30:00+05:30', title: 'Waves reach Tamil Nadu', detail: 'Multiple waves inundate coastal villages; communications are overwhelmed.', metrics: { windKph: 14, pressureHpa: 1010, rainfallMm: 0 } },
      { phase: 'after', time: '2004-12-28T09:00:00+05:30', title: 'Regional relief operation', detail: 'Relief camps, identification of missing persons and coastal rebuilding begin.', metrics: { windKph: 12, pressureHpa: 1012, rainfallMm: 2 } },
    ],
    sources: [
      { name: 'NDMA — tsunami preparedness', url: 'https://ndma.gov.in/' },
      { name: 'Indian National Centre for Ocean Information Services (INCOIS)', url: 'https://incois.gov.in/' },
      { name: 'EM-DAT international disaster database', url: 'https://www.emdat.be/' },
    ],
    verification: 'Indian government figures are commonly cited for national casualties; international databases may differ.',
    figureNote: PUBLIC_NOTE,
  },
  {
    id: 'mumbai-floods-2005',
    name: '2005 Mumbai Floods',
    type: 'Flood',
    subtitle: 'Record 24-hour rainfall and urban inundation',
    dateStart: '2005-07-26',
    dateEnd: '2005-07-27',
    country: 'India',
    state: 'Maharashtra',
    district: 'Mumbai',
    lat: 19.076,
    lon: 72.8777,
    severity: 4,
    severityLabel: 'Extreme urban flood',
    severityScale: 'Record rainfall event',
    deaths: 1094,
    injured: null,
    affected: 20000000,
    displaced: null,
    damageUsd: 3500000000,
    damageNote: 'Estimated economic loss for Maharashtra; widely cited, with variations.',
    weather: {
      rainfallMm: 944,
      windKph: 45,
      pressureHpa: 1002,
      tempC: 27,
      humidityPct: 94,
      summary: 'Santa Cruz recorded 944 mm of rain in 24 hours on 26 July 2005 — among the highest 24-hour totals recorded in India.',
      reconstruction: false,
    },
    summary:
      'An extraordinary monsoon downpour paralysed Mumbai, stranding commuters, triggering landslides and exposing severe urban drainage vulnerabilities.',
    description:
      'A monsoon system produced exceptional rainfall over Mumbai. The Santa Cruz observatory recorded 944 mm in 24 hours. Drainage systems were overwhelmed, transport halted, and flooding caused over a thousand deaths in Maharashtra. The event transformed urban flood risk planning in India.',
    weatherBefore: 'The monsoon was active over the west coast, with persistent onshore moisture flux.',
    weatherDuring: 'Extreme rainfall rates over a densely built city; high tide limited drainage outfall.',
    weatherAfter: 'Floodwater receded over several days; waterborne disease and transport disruption followed.',
    impacts: [
      '~1,094 deaths across Maharashtra (commonly cited).',
      'City transport, power and communications severely disrupted.',
      'Landslides in hilly suburbs.',
      'Major economic losses and long-term urban drainage reforms.',
    ],
    lessons:
      'Urban flooding can occur with little warning. Avoid underpasses and flooded roads; never walk or drive through moving water. Keep emergency supplies at home and office.',
    timeline: [
      { phase: 'before', time: '2005-07-25T09:00:00+05:30', title: 'Active monsoon over the Konkan coast', detail: 'Moist onshore flow persists; moderate to heavy rain falls across Mumbai.', metrics: { windKph: 35, pressureHpa: 1004, rainfallMm: 82 } },
      { phase: 'during', time: '2005-07-26T08:30:00+05:30', title: 'Cloudburst-scale rainfall', detail: 'Intense rain overwhelms drainage; roads and rail services begin to flood.', metrics: { windKph: 45, pressureHpa: 1002, rainfallMm: 380 } },
      { phase: 'during', time: '2005-07-26T14:30:00+05:30', title: 'City paralysed', detail: '944 mm is recorded in 24 hours at Santa Cruz; high tide slows drainage.', metrics: { windKph: 50, pressureHpa: 1001, rainfallMm: 944 } },
      { phase: 'after', time: '2005-07-28T09:00:00+05:30', title: 'Water recedes, disease risk rises', detail: 'Clean-up and health surveillance begin; transport gradually resumes.', metrics: { windKph: 22, pressureHpa: 1006, rainfallMm: 46 } },
    ],
    sources: [
      { name: 'India Meteorological Department', url: 'https://mausam.imd.gov.in/' },
      { name: 'NDMA — urban flooding', url: 'https://ndma.gov.in/' },
      { name: 'EM-DAT international disaster database', url: 'https://www.emdat.be/' },
    ],
    verification: 'Rainfall total from IMD observatory records. Casualty and damage estimates vary by source.',
    figureNote: PUBLIC_NOTE,
  },
  {
    id: 'uttarakhand-floods-2013',
    name: '2013 Uttarakhand Floods',
    type: 'Flood',
    subtitle: 'Multi-day extreme rainfall and cloudbursts',
    dateStart: '2013-06-16',
    dateEnd: '2013-06-18',
    country: 'India',
    state: 'Uttarakhand',
    district: 'Rudraprayag / Chamoli / Uttarkashi',
    lat: 30.73,
    lon: 79.07,
    severity: 5,
    severityLabel: 'Catastrophic flash flooding',
    severityScale: 'Multi-district disaster',
    deaths: 5700,
    injured: null,
    affected: 300000,
    displaced: null,
    damageUsd: 1100000000,
    damageNote: 'Estimated reconstruction and loss figures vary significantly.',
    weather: {
      rainfallMm: 375,
      windKph: 30,
      pressureHpa: 1008,
      tempC: 12,
      humidityPct: 95,
      summary: 'Very heavy monsoon rainfall over steep Himalayan terrain triggered flash floods, landslides and debris flows.',
      reconstruction: true,
    },
    summary:
      'Extreme monsoon rainfall over Uttarakhand triggered devastating flash floods, landslides and debris flows, particularly around Kedarnath. Thousands of pilgrims and residents were killed or reported missing.',
    description:
      'A combination of monsoon moisture and orographic lifting produced extremely heavy rainfall across Uttarakhand. The Mandakini and Alaknanda valleys were severely affected. Kedarnath town was hit by a debris-laden flood. The event exposed risks from unplanned tourism infrastructure in fragile mountain terrain.',
    weatherBefore: 'Monsoon onset had saturated soils; rivers were already running high.',
    weatherDuring: 'Cloudburst-type rainfall and landslides cut roads and stranded thousands of pilgrims.',
    weatherAfter: 'Landslides and damaged roads hampered rescue for days; rebuilding continued for years.',
    impacts: [
      '~5,700 people presumed dead or missing (widely cited official estimate).',
      'Kedarnath and surrounding settlements severely damaged.',
      'Thousands of pilgrims stranded; major road and bridge losses.',
      'Long-term restrictions on construction in flood-prone corridors.',
    ],
    lessons:
      'Avoid riverbanks and steep valleys during heavy rain. Do not attempt river crossings on foot. In mountain areas, monitor local landslide warnings and keep escape routes in mind.',
    timeline: [
      { phase: 'before', time: '2013-06-14T09:00:00+05:30', title: 'Monsoon moisture builds over the Himalaya', detail: 'Soils are saturated after earlier rain; river levels rise.', metrics: { windKph: 18, pressureHpa: 1010, rainfallMm: 55 } },
      { phase: 'during', time: '2013-06-16T12:00:00+05:30', title: 'Extreme rainfall and cloudbursts', detail: 'Heavy rain triggers landslides and flash floods in multiple valleys.', metrics: { windKph: 28, pressureHpa: 1008, rainfallMm: 180 } },
      { phase: 'during', time: '2013-06-17T05:00:00+05:30', title: 'Kedarnath debris flow', detail: 'A debris-laden flood sweeps through Kedarnath; access roads are destroyed.', metrics: { windKph: 30, pressureHpa: 1006, rainfallMm: 375 } },
      { phase: 'after', time: '2013-06-21T09:00:00+05:30', title: 'Rescue in cut-off valleys', detail: 'Helicopters and teams evacuate stranded pilgrims as rain eases.', metrics: { windKph: 15, pressureHpa: 1012, rainfallMm: 20 } },
    ],
    sources: [
      { name: 'Uttarakhand State Disaster Management Authority', url: 'https://usdma.uk.gov.in/' },
      { name: 'India Meteorological Department', url: 'https://mausam.imd.gov.in/' },
      { name: 'NDMA', url: 'https://ndma.gov.in/' },
    ],
    verification: 'Casualty figures are estimates because many people were never recovered. Rainfall is indicative.',
    figureNote: PUBLIC_NOTE,
  },
  {
    id: 'south-india-heatwave-2015',
    name: '2015 South India Heatwave',
    type: 'Heatwave',
    subtitle: 'Prolonged pre-monsoon heat in Andhra Pradesh and Telangana',
    dateStart: '2015-05-15',
    dateEnd: '2015-05-31',
    country: 'India',
    state: 'Andhra Pradesh / Telangana',
    district: 'Multiple districts',
    lat: 17.385,
    lon: 78.4867,
    severity: 4,
    severityLabel: 'Severe heatwave',
    severityScale: 'Multi-district heat emergency',
    deaths: 2500,
    injured: null,
    affected: null,
    displaced: null,
    damageUsd: null,
    damageNote: 'Economic loss not consolidated in this sample.',
    weather: {
      rainfallMm: 0,
      windKph: 12,
      pressureHpa: 1004,
      tempC: 45,
      humidityPct: 28,
      summary: 'Prolonged maximum temperatures near 45°C with warm nights and little pre-monsoon rainfall.',
      reconstruction: true,
    },
    summary:
      'A multi-week pre-monsoon heatwave across Andhra Pradesh and Telangana caused thousands of heat-related deaths, particularly among outdoor workers and older people.',
    description:
      'Persistent high pressure and dry conditions produced extreme daytime temperatures and limited night-time relief. The event highlighted the need for heat action plans, working-hour restrictions and public cooling spaces.',
    weatherBefore: 'Soil moisture was low after a weak pre-monsoon season; temperatures climbed steadily.',
    weatherDuring: 'Several districts recorded maxima around 45–47°C; nights remained unusually warm.',
    weatherAfter: 'The monsoon onset brought gradual relief in June, but heat-health impacts persisted.',
    impacts: [
      '~2,500 heat-related deaths reported (estimates vary).',
      'Large numbers of outdoor workers affected.',
      'Pressure on power and water supplies.',
      'Catalysed heat action plans in several cities.',
    ],
    lessons:
      'During a heatwave, avoid outdoor work in the afternoon, drink water frequently, check on older neighbours, and never leave children or pets in parked vehicles.',
    timeline: [
      { phase: 'before', time: '2015-05-10T14:00:00+05:30', title: 'Dry pre-monsoon heat builds', detail: 'Rainfall is scarce and soil moisture is low; daytime temperatures rise.', metrics: { windKph: 10, pressureHpa: 1006, rainfallMm: 0 } },
      { phase: 'during', time: '2015-05-20T14:00:00+05:30', title: 'Peak heat', detail: 'Maximum temperatures approach 45–47°C in parts of Andhra Pradesh and Telangana.', metrics: { windKph: 12, pressureHpa: 1004, rainfallMm: 0 } },
      { phase: 'during', time: '2015-05-26T02:00:00+05:30', title: 'Warm nights limit recovery', detail: 'Minimum temperatures stay high, increasing heat stress on vulnerable people.', metrics: { windKph: 8, pressureHpa: 1005, rainfallMm: 0 } },
      { phase: 'after', time: '2015-06-05T14:00:00+05:30', title: 'Monsoon relief', detail: 'Pre-monsoon showers and cloud cover reduce temperatures.', metrics: { windKph: 18, pressureHpa: 1002, rainfallMm: 8 } },
    ],
    sources: [
      { name: 'India Meteorological Department', url: 'https://mausam.imd.gov.in/' },
      { name: 'NDMA — heatwave guidance', url: 'https://ndma.gov.in/' },
      { name: 'EM-DAT international disaster database', url: 'https://www.emdat.be/' },
    ],
    verification: 'Heat-related death counts are often under-reported and vary between agencies.',
    figureNote: PUBLIC_NOTE,
  },
  {
    id: 'chennai-floods-2015',
    name: '2015 Chennai Floods',
    type: 'Flood',
    subtitle: 'Northeast monsoon extreme rainfall',
    dateStart: '2015-11-01',
    dateEnd: '2015-12-05',
    country: 'India',
    state: 'Tamil Nadu',
    district: 'Chennai / Kancheepuram / Tiruvallur',
    lat: 13.0827,
    lon: 80.2707,
    severity: 4,
    severityLabel: 'Severe urban flood',
    severityScale: 'Multi-week monsoon flooding',
    deaths: 400,
    injured: null,
    affected: 4000000,
    displaced: null,
    damageUsd: 3000000000,
    damageNote: 'Estimated losses; widely cited with variations.',
    weather: {
      rainfallMm: 246,
      windKph: 38,
      pressureHpa: 1005,
      tempC: 26,
      humidityPct: 92,
      summary: 'An exceptional northeast monsoon season: Chennai recorded over 1,000 mm in November 2015, with a 246 mm day on 1 December.',
      reconstruction: false,
    },
    summary:
      'Record northeast-monsoon rainfall inundated Chennai and surrounding districts, shutting down transport, power and communications for days.',
    description:
      'A strong northeast monsoon brought repeated heavy rain to coastal Tamil Nadu. Chennai’s reservoirs filled and released water while drainage was overwhelmed. The event exposed the interaction of urbanisation, encroached waterways and extreme rainfall.',
    weatherBefore: 'Northeast monsoon rains had already saturated the region through November.',
    weatherDuring: 'A 246 mm single-day total on 1 December followed weeks of heavy rain; reservoirs released water.',
    weatherAfter: 'Floodwater took weeks to recede in some areas; vector-borne disease and displacement followed.',
    impacts: [
      '~400 deaths reported in Tamil Nadu (estimates vary).',
      '~4 million people affected.',
      'Airport, rail and road transport suspended.',
      'Major economic losses and long recovery.',
    ],
    lessons:
      'Prepare for multi-day urban flooding, not just single storms. Keep documents in waterproof bags, charge devices, and know the higher floors or shelters available nearby.',
    timeline: [
      { phase: 'before', time: '2015-11-15T09:00:00+05:30', title: 'Northeast monsoon active', detail: 'Persistent rain saturates Chennai; reservoirs approach capacity.', metrics: { windKph: 25, pressureHpa: 1008, rainfallMm: 65 } },
      { phase: 'during', time: '2015-12-01T12:00:00+05:30', title: 'Record single-day rainfall', detail: '246 mm falls in a day; large parts of the city flood.', metrics: { windKph: 38, pressureHpa: 1005, rainfallMm: 246 } },
      { phase: 'during', time: '2015-12-02T09:00:00+05:30', title: 'Transport and power disrupted', detail: 'Airport operations halt; roads and rail links are submerged.', metrics: { windKph: 30, pressureHpa: 1006, rainfallMm: 120 } },
      { phase: 'after', time: '2015-12-10T09:00:00+05:30', title: 'Water recedes slowly', detail: 'Relief camps and clean-up begin; disease surveillance is stepped up.', metrics: { windKph: 16, pressureHpa: 1010, rainfallMm: 12 } },
    ],
    sources: [
      { name: 'India Meteorological Department', url: 'https://mausam.imd.gov.in/' },
      { name: 'Tamil Nadu State Disaster Management Authority', url: 'https://www.tnsdma.tn.gov.in/' },
      { name: 'NDMA', url: 'https://ndma.gov.in/' },
    ],
    verification: 'Rainfall values are from IMD station records. Impact figures vary across official and academic sources.',
    figureNote: PUBLIC_NOTE,
  },
  {
    id: 'kerala-floods-2018',
    name: '2018 Kerala Floods',
    type: 'Flood',
    subtitle: 'Extreme southwest monsoon and reservoir releases',
    dateStart: '2018-08-08',
    dateEnd: '2018-08-31',
    country: 'India',
    state: 'Kerala',
    district: 'Idukki / Pathanamthitta / Ernakulam / Wayanad',
    lat: 9.9312,
    lon: 76.2673,
    severity: 5,
    severityLabel: 'Catastrophic monsoon flood',
    severityScale: 'State-wide disaster',
    deaths: 483,
    injured: null,
    affected: 5400000,
    displaced: 1400000,
    damageUsd: 4400000000,
    damageNote: 'Estimated losses; government and multilateral estimates vary.',
    weather: {
      rainfallMm: 400,
      windKph: 55,
      pressureHpa: 1000,
      tempC: 25,
      humidityPct: 96,
      summary: 'Exceptionally heavy southwest monsoon rainfall, with some districts receiving over 400 mm in 24 hours.',
      reconstruction: true,
    },
    summary:
      'Sustained extreme monsoon rainfall across Kerala led to widespread flooding, landslides and the release of water from nearly full reservoirs, affecting millions.',
    description:
      'Kerala received unusually heavy August rainfall. With soils saturated and reservoirs near capacity, dam releases added to river flows. Flooding affected all 14 districts. The response involved large-scale rescue by fishing communities, the armed forces and volunteers.',
    weatherBefore: 'The monsoon was active for weeks; cumulative rainfall was far above normal.',
    weatherDuring: 'Extremely heavy rain fell over central Kerala; landslides struck hilly districts.',
    weatherAfter: 'Floodwaters receded slowly; rebuilding and disease prevention continued for months.',
    impacts: [
      '~483 deaths (official).',
      '~5.4 million people affected; over a million displaced at peak.',
      'Widespread crop loss and damage to roads, bridges and homes.',
      'Major economic losses and long-term reconstruction.',
    ],
    lessons:
      'Follow reservoir and river warnings, evacuate early from landslide-prone slopes, and keep a family communication plan. Community boats and local knowledge are critical in floods.',
    timeline: [
      { phase: 'before', time: '2018-08-08T09:00:00+05:30', title: 'Monsoon intensifies', detail: 'Cumulative rainfall is well above normal; soils are saturated.', metrics: { windKph: 40, pressureHpa: 1004, rainfallMm: 90 } },
      { phase: 'during', time: '2018-08-15T12:00:00+05:30', title: 'Extreme rainfall and dam releases', detail: 'Reservoirs release water as inflows surge; rivers overflow.', metrics: { windKph: 55, pressureHpa: 1000, rainfallMm: 280 } },
      { phase: 'during', time: '2018-08-16T18:00:00+05:30', title: 'Landslides and inundation', detail: 'Hilly districts report landslides; low-lying areas are submerged.', metrics: { windKph: 48, pressureHpa: 1002, rainfallMm: 180 } },
      { phase: 'after', time: '2018-09-01T09:00:00+05:30', title: 'Receding and rebuilding', detail: 'Relief camps remain open; reconstruction and health surveillance begin.', metrics: { windKph: 18, pressureHpa: 1010, rainfallMm: 15 } },
    ],
    sources: [
      { name: 'Kerala State Disaster Management Authority', url: 'https://sdma.kerala.gov.in/' },
      { name: 'India Meteorological Department', url: 'https://mausam.imd.gov.in/' },
      { name: 'NDMA', url: 'https://ndma.gov.in/' },
    ],
    verification: 'Deaths and damage are official/commonly cited estimates; different agencies report different totals.',
    figureNote: PUBLIC_NOTE,
  },
  {
    id: 'cyclone-fani-2019',
    name: 'Cyclone Fani',
    type: 'Cyclone',
    subtitle: 'Extremely severe cyclonic storm, Odisha',
    dateStart: '2019-05-03',
    dateEnd: '2019-05-04',
    country: 'India',
    state: 'Odisha',
    district: 'Puri / Khordha',
    lat: 19.8135,
    lon: 85.8312,
    severity: 4,
    severityLabel: 'Extremely severe cyclonic storm',
    severityScale: 'IMD classification',
    deaths: 64,
    injured: null,
    affected: 16500000,
    displaced: 1200000,
    damageUsd: 8000000000,
    damageNote: 'Estimated losses; widely cited.',
    weather: {
      rainfallMm: 220,
      windKph: 200,
      pressureHpa: 932,
      tempC: 29,
      humidityPct: 90,
      summary: 'Landfall near Puri with wind speeds around 175–200 km/h and a storm surge, followed by heavy rain.',
      reconstruction: false,
    },
    summary:
      'Cyclone Fani made landfall near Puri with extreme winds. A massive evacuation prevented a much higher death toll, demonstrating the value of early warning.',
    description:
      'Fani intensified into an extremely severe cyclonic storm over the Bay of Bengal and struck the Odisha coast in May 2019. Around 1.2 million people were evacuated. Damage to housing, power and agriculture was extensive, but mortality was far lower than in 1999.',
    weatherBefore: 'Sea-surface temperatures were high and the system intensified steadily as it approached the coast.',
    weatherDuring: 'Extreme wind, storm surge and heavy rain affected Puri, Khordha and nearby districts.',
    weatherAfter: 'Restoration of power and water took weeks; heat and waterborne disease became concerns.',
    impacts: [
      '~64 deaths in Odisha (official).',
      '~16.5 million people affected.',
      '~1.2 million evacuated ahead of landfall.',
      'Extensive damage to housing, power and crops.',
    ],
    lessons:
      'Evacuation works. When a cyclone warning is issued, move to a designated shelter early and carry drinking water, medicines and documents.',
    timeline: [
      { phase: 'before', time: '2019-05-01T09:00:00+05:30', title: 'Cyclone approaches Odisha', detail: 'Warnings are issued and large-scale evacuation begins.', metrics: { windKph: 150, pressureHpa: 965, rainfallMm: 40 } },
      { phase: 'during', time: '2019-05-03T08:00:00+05:30', title: 'Landfall near Puri', detail: 'Extreme winds and storm surge strike the coast; power fails across districts.', metrics: { windKph: 200, pressureHpa: 932, rainfallMm: 120 } },
      { phase: 'during', time: '2019-05-03T18:00:00+05:30', title: 'Inland weakening', detail: 'The storm weakens as it moves inland, but heavy rain continues.', metrics: { windKph: 110, pressureHpa: 975, rainfallMm: 220 } },
      { phase: 'after', time: '2019-05-08T09:00:00+05:30', title: 'Recovery', detail: 'Power, water and transport restoration accelerates; relief camps close gradually.', metrics: { windKph: 20, pressureHpa: 1006, rainfallMm: 8 } },
    ],
    sources: [
      { name: 'India Meteorological Department', url: 'https://mausam.imd.gov.in/' },
      { name: 'Odisha State Disaster Management Authority', url: 'https://osdma.org/' },
      { name: 'NDMA', url: 'https://ndma.gov.in/' },
    ],
    verification: 'IMD track/intensity records and official state impact figures.',
    figureNote: PUBLIC_NOTE,
  },
  {
    id: 'cyclone-amphan-2020',
    name: 'Cyclone Amphan',
    type: 'Cyclone',
    subtitle: 'Super cyclonic storm, Sundarbans and Kolkata',
    dateStart: '2020-05-20',
    dateEnd: '2020-05-21',
    country: 'India',
    state: 'West Bengal',
    district: 'South 24 Parganas / Kolkata',
    lat: 22.5726,
    lon: 88.3639,
    severity: 5,
    severityLabel: 'Super cyclonic storm',
    severityScale: 'IMD classification',
    deaths: 86,
    injured: null,
    affected: 13000000,
    displaced: 500000,
    damageUsd: 13000000000,
    damageNote: 'Estimated losses across West Bengal; widely cited with variation.',
    weather: {
      rainfallMm: 180,
      windKph: 185,
      pressureHpa: 940,
      tempC: 29,
      humidityPct: 90,
      summary: 'Very strong winds, a storm surge in the Sundarbans and heavy rain across coastal West Bengal.',
      reconstruction: false,
    },
    summary:
      'Amphan struck during the COVID-19 pandemic, compounding evacuation and relief challenges. It caused severe damage in the Sundarbans and Kolkata.',
    description:
      'A super cyclonic storm formed in the Bay of Bengal and tracked north, making landfall near the Sundarbans. Wind and surge damage was severe. Evacuation had to be organised under pandemic conditions, making shelter management exceptionally difficult.',
    weatherBefore: 'Rapid intensification over a warm Bay of Bengal.',
    weatherDuring: 'High winds and storm surge affected the Sundarbans; Kolkata experienced prolonged strong winds and rain.',
    weatherAfter: 'Power, communications and embankments required extensive repair; saline intrusion affected farmland.',
    impacts: [
      '~86 deaths in West Bengal (official); higher totals reported across the region.',
      '~13 million people affected.',
      'Severe damage to embankments, housing and power infrastructure.',
      'COVID-19 complicated shelter and relief operations.',
    ],
    lessons:
      'Compound emergencies happen. Prepare for disasters while also considering health, water and power disruptions. Follow official evacuation orders and shelter protocols.',
    timeline: [
      { phase: 'before', time: '2020-05-18T09:00:00+05:30', title: 'Rapid intensification', detail: 'Amphan becomes a super cyclonic storm; coastal warnings are issued.', metrics: { windKph: 210, pressureHpa: 925, rainfallMm: 35 } },
      { phase: 'during', time: '2020-05-20T14:00:00+05:30', title: 'Landfall near Sundarbans', detail: 'Storm surge and extreme wind damage embankments and settlements.', metrics: { windKph: 185, pressureHpa: 940, rainfallMm: 120 } },
      { phase: 'during', time: '2020-05-20T20:00:00+05:30', title: 'Kolkata affected', detail: 'Prolonged strong winds bring down trees and disrupt power.', metrics: { windKph: 130, pressureHpa: 960, rainfallMm: 180 } },
      { phase: 'after', time: '2020-05-25T09:00:00+05:30', title: 'Repair and relief', detail: 'Embankment repairs and relief distribution begin amid pandemic restrictions.', metrics: { windKph: 18, pressureHpa: 1004, rainfallMm: 10 } },
    ],
    sources: [
      { name: 'India Meteorological Department', url: 'https://mausam.imd.gov.in/' },
      { name: 'West Bengal State Disaster Management Authority', url: 'https://wbsdma.org/' },
      { name: 'NDMA', url: 'https://ndma.gov.in/' },
    ],
    verification: 'IMD classification and official state figures. Regional totals vary.',
    figureNote: PUBLIC_NOTE,
  },
  {
    id: 'sikkim-glof-2023',
    name: '2023 Sikkim GLOF',
    type: 'Landslide',
    subtitle: 'South Lhonak glacial lake outburst flood',
    dateStart: '2023-10-04',
    dateEnd: '2023-10-06',
    country: 'India',
    state: 'Sikkim',
    district: 'Mangan / Gangtok',
    lat: 27.3389,
    lon: 88.6065,
    severity: 4,
    severityLabel: 'Glacial lake outburst flood',
    severityScale: 'Cryosphere hazard',
    deaths: 100,
    injured: null,
    affected: 2000,
    displaced: null,
    damageUsd: 1400000000,
    damageNote: 'Preliminary loss estimate; may be revised.',
    weather: {
      rainfallMm: 85,
      windKph: 25,
      pressureHpa: 1006,
      tempC: 9,
      humidityPct: 90,
      summary: 'Heavy pre-event rainfall over steep terrain; the trigger was a glacial lake outburst, not rainfall alone.',
      reconstruction: true,
    },
    summary:
      'A glacial lake outburst flood from South Lhonak Lake sent a debris-laden torrent down the Teesta valley, destroying infrastructure and causing significant casualties.',
    description:
      'The South Lhonak glacial lake burst through its moraine dam after prolonged warming and heavy rainfall. The flood swept through the Teesta III hydropower project and downstream settlements. The event highlighted cryosphere and high-mountain infrastructure risk.',
    weatherBefore: 'Heavy rain fell over the catchment in the days before the breach, adding water and destabilising terrain.',
    weatherDuring: 'The outburst sent a fast-moving debris flow down the valley; downstream communities had very little warning time.',
    weatherAfter: 'Landslides and damaged roads isolated communities; search and rescue continued for weeks.',
    impacts: [
      '~100 deaths and missing persons reported in the initial months (figures revised over time).',
      'Teesta III hydropower project severely damaged.',
      'Roads, bridges and communication links destroyed.',
      'Long-term displacement and reconstruction needs.',
    ],
    lessons:
      'High-mountain areas face cascading hazards. Avoid riverbanks downstream of glacial lakes and steep valleys during heavy rain, and follow local evacuation instructions immediately.',
    timeline: [
      { phase: 'before', time: '2023-10-01T09:00:00+05:30', title: 'Heavy rain over the Teesta catchment', detail: 'Saturated slopes and rising lake levels increase concern.', metrics: { windKph: 18, pressureHpa: 1008, rainfallMm: 45 } },
      { phase: 'during', time: '2023-10-04T01:30:00+05:30', title: 'South Lhonak lake breach', detail: 'A glacial lake outburst sends a debris flow down the Teesta valley.', metrics: { windKph: 25, pressureHpa: 1006, rainfallMm: 85 } },
      { phase: 'during', time: '2023-10-04T06:00:00+05:30', title: 'Downstream destruction', detail: 'The flood damages the Teesta III project and settlements; roads are cut.', metrics: { windKph: 22, pressureHpa: 1007, rainfallMm: 40 } },
      { phase: 'after', time: '2023-10-12T09:00:00+05:30', title: 'Rescue in isolated valleys', detail: 'Teams reach cut-off areas; reconstruction planning begins.', metrics: { windKph: 12, pressureHpa: 1012, rainfallMm: 8 } },
    ],
    sources: [
      { name: 'NDMA', url: 'https://ndma.gov.in/' },
      { name: 'Sikkim State Disaster Management Authority', url: 'https://sikkimsdma.org/' },
      { name: 'India Meteorological Department', url: 'https://mausam.imd.gov.in/' },
    ],
    verification: 'Initial casualty figures were revised over time. This sample uses approximate early reporting.',
    figureNote: PUBLIC_NOTE,
  },
  {
    id: 'wayanad-landslides-2024',
    name: '2024 Wayanad Landslides',
    type: 'Landslide',
    subtitle: 'Multiple rainfall-triggered landslides in Mundakkai and Chooralmala',
    dateStart: '2024-07-30',
    dateEnd: '2024-07-31',
    country: 'India',
    state: 'Kerala',
    district: 'Wayanad',
    lat: 11.6854,
    lon: 76.132,
    severity: 5,
    severityLabel: 'Catastrophic landslide sequence',
    severityScale: 'Localised mass movement',
    deaths: 200,
    injured: null,
    affected: 1500,
    displaced: null,
    damageUsd: null,
    damageNote: 'Economic loss not consolidated in this sample.',
    weather: {
      rainfallMm: 372,
      windKph: 20,
      pressureHpa: 1003,
      tempC: 22,
      humidityPct: 98,
      summary: 'Prolonged very heavy monsoon rainfall saturated steep slopes before the landslides.',
      reconstruction: true,
    },
    summary:
      'Intense monsoon rainfall triggered devastating landslides in the Meppadi area of Wayanad, destroying settlements and cutting off communities.',
    description:
      'After days of heavy rain, multiple landslides swept down steep slopes in Mundakkai and Chooralmala. The debris flows destroyed homes and a key bridge, complicating rescue. The disaster intensified debate about land use, slope protection and early warning in the Western Ghats.',
    weatherBefore: 'Cumulative rainfall was well above normal, with continuous heavy rain saturating soils.',
    weatherDuring: 'Successive landslides occurred in the early hours, when residents were asleep.',
    weatherAfter: 'Search operations continued for weeks; rehabilitation and slope-risk assessments followed.',
    impacts: [
      '~200+ deaths reported in the initial weeks (figures were revised).',
      'Settlements destroyed; a key bridge washed away.',
      'Hundreds displaced; long-term rehabilitation required.',
      'Renewed focus on landslide early warning in the Western Ghats.',
    ],
    lessons:
      'In landslide-prone areas, heavy rain should prompt early evacuation from steep slopes. Night-time landslides are especially deadly — identify safe shelters before the monsoon.',
    timeline: [
      { phase: 'before', time: '2024-07-28T09:00:00+05:30', title: 'Sustained heavy monsoon rain', detail: 'Soils are saturated across the Western Ghats; small slope failures are reported.', metrics: { windKph: 18, pressureHpa: 1004, rainfallMm: 120 } },
      { phase: 'during', time: '2024-07-30T02:00:00+05:30', title: 'Landslides strike Mundakkai', detail: 'Debris flows sweep through settlements in the early hours.', metrics: { windKph: 20, pressureHpa: 1003, rainfallMm: 372 } },
      { phase: 'during', time: '2024-07-30T08:00:00+05:30', title: 'Rescue hampered', detail: 'A destroyed bridge and blocked roads slow access; military and NDRF teams deploy.', metrics: { windKph: 15, pressureHpa: 1005, rainfallMm: 90 } },
      { phase: 'after', time: '2024-08-10T09:00:00+05:30', title: 'Search and rehabilitation', detail: 'Search operations continue; temporary shelters and slope assessments are organised.', metrics: { windKph: 10, pressureHpa: 1010, rainfallMm: 12 } },
    ],
    sources: [
      { name: 'Kerala State Disaster Management Authority', url: 'https://sdma.kerala.gov.in/' },
      { name: 'NDMA', url: 'https://ndma.gov.in/' },
      { name: 'India Meteorological Department', url: 'https://mausam.imd.gov.in/' },
    ],
    verification: 'Casualty figures were revised during recovery. Rainfall is indicative, based on public reporting.',
    figureNote: PUBLIC_NOTE,
  },
]

export const HISTORICAL_SOURCES = [
  { name: 'NDMA', description: 'National Disaster Management Authority — guidance and disaster records', url: 'https://ndma.gov.in/' },
  { name: 'IMD', description: 'India Meteorological Department — warnings and climate records', url: 'https://mausam.imd.gov.in/' },
  { name: 'EM-DAT', description: 'CRED international disaster database (licensing applies)', url: 'https://www.emdat.be/' },
  { name: 'CWC', description: 'Central Water Commission — river levels and flood forecasting', url: 'https://cwc.gov.in/' },
  { name: 'INCOIS', description: 'Indian National Centre for Ocean Information Services — tsunami early warning', url: 'https://incois.gov.in/' },
  { name: 'NCS', description: 'National Center for Seismology — earthquake information', url: 'https://seismo.gov.in/' },
]

export const HISTORICAL_DISCLAIMER =
  'Historical records are a curated demonstration sample compiled from public sources. Figures may be incomplete, revised or disputed. This dataset is not a live feed and must not be used as the sole basis for emergency or planning decisions.'

export function getEvent(id) {
  return HISTORICAL_EVENTS.find((e) => e.id === id) || null
}

/** Aggregations used by the historical charts. */
export function aggregateByYear(events = HISTORICAL_EVENTS) {
  const map = {}
  events.forEach((e) => {
    const y = e.dateStart.slice(0, 4)
    map[y] = (map[y] || 0) + 1
  })
  return Object.entries(map)
    .map(([year, count]) => ({ year, count }))
    .sort((a, b) => a.year.localeCompare(b.year))
}

export function aggregateByState(events = HISTORICAL_EVENTS) {
  const map = {}
  events.forEach((e) => {
    const s = e.state.split(' / ')[0]
    if (!map[s]) map[s] = { state: s, events: 0, deaths: 0 }
    map[s].events += 1
    map[s].deaths += e.deaths || 0
  })
  return Object.values(map).sort((a, b) => b.deaths - a.deaths)
}

export function aggregateByType(events = HISTORICAL_EVENTS) {
  const map = {}
  events.forEach((e) => {
    map[e.type] = (map[e.type] || 0) + 1
  })
  return Object.entries(map).map(([type, count]) => ({ type, count }))
}
