/**
 * ATLAS AI — hazard definitions.
 *
 * These definitions describe the INPUTS the risk index would use in an operational
 * deployment, and the limitations that apply when those inputs are not connected.
 * The demonstration engine can only use synthetic weather; hydrological, geological
 * and exposure datasets are intentionally marked unavailable rather than invented.
 */

export const HAZARDS = [
  {
    id: 'flood',
    label: 'Flood',
    short: 'Flood',
    icon: 'Waves',
    tone: 'blue',
    hex: '#2F81F7',
    periodHours: 24,
    tagline: 'Rainfall, soil moisture, terrain and river response',
    inputs: ['Rainfall accumulations', 'Soil moisture', 'River gauge levels', 'Terrain / drainage', 'Official flood warnings'],
    limitations: ['No official CWC river-gauge feed is connected.', 'Terrain is represented by a coarse elevation proxy, not a hydrological model.', 'Urban drainage capacity is not modelled.'],
    description:
      'Flood risk combines rainfall intensity and accumulation with antecedent soil moisture and terrain. Operational flood forecasting also requires river gauge observations, catchment hydrology and reservoir operations, which are not part of this demonstration.',
  },
  {
    id: 'cyclone',
    label: 'Cyclone',
    short: 'Cyclone',
    icon: 'Tornado',
    tone: 'violet',
    hex: '#8B7CF6',
    periodHours: 48,
    tagline: 'Wind, pressure, rainfall and coastal exposure',
    inputs: ['Sustained wind and gusts', 'Mean sea-level pressure', 'Rainfall', 'Storm track / position', 'Sea-surface temperature'],
    limitations: ['No official storm-track or JTWC/IMD cyclone advisory feed is connected.', 'Sea-surface temperature and ocean heat content are unavailable.', 'Wind radii and landfall timing are not modelled.'],
    description:
      'Tropical cyclone hazard depends on the storm track, intensity, size and coastal exposure. The index shown here uses only synthetic local weather proxies. It cannot determine whether a cyclone exists, where it will go, or when it will make landfall.',
  },
  {
    id: 'thunderstorm',
    label: 'Thunderstorm',
    short: 'Storm',
    icon: 'CloudLightning',
    tone: 'amber',
    hex: '#F5A524',
    periodHours: 12,
    tagline: 'Instability, moisture, wind and rainfall',
    inputs: ['CAPE / instability', 'Relative humidity', 'Wind gusts', 'Rainfall intensity', 'Vertical wind shear'],
    limitations: ['Vertical wind shear and convective inhibition are not available.', 'No radar or lightning detection feed is connected.', 'Local nowcasting requires Doppler radar, which is not part of this demo.'],
    description:
      'Thunderstorm potential is influenced by atmospheric instability, moisture, lift and wind shear. The demonstration index is a coarse weather-based indicator only and cannot identify individual storm cells or issue nowcasts.',
  },
  {
    id: 'heatwave',
    label: 'Heatwave',
    short: 'Heat',
    icon: 'ThermometerSun',
    tone: 'red',
    hex: '#F04452',
    periodHours: 72,
    tagline: 'Temperature, humidity and persistence',
    inputs: ['Maximum temperature', 'Apparent temperature', 'Humidity', 'Duration of heat', 'Night-time relief'],
    limitations: ['Official IMD heatwave criteria are district-specific and not applied here.', 'Urban heat island effects are not modelled.', 'Vulnerability and acclimatisation are not included.'],
    description:
      'Heat hazard depends on how hot it gets, how humid it feels, how long the heat lasts, and whether nights provide relief. The index is not an official heatwave declaration. Always follow IMD and district health guidance.',
  },
  {
    id: 'landslide',
    label: 'Landslide',
    short: 'Landslide',
    icon: 'Mountain',
    tone: 'amber',
    hex: '#D98B4A',
    periodHours: 72,
    tagline: 'Rainfall, soil moisture, slope and geology',
    inputs: ['72-hour rainfall', 'Rainfall intensity', 'Soil moisture', 'Slope / terrain', 'Geology and land use'],
    limitations: ['No geological or slope-stability dataset is connected.', 'Terrain is approximated by elevation only.', 'Local road-cut and construction effects are not included.'],
    description:
      'Rainfall-triggered landslides depend on slope, geology, land use and antecedent moisture as well as rainfall. Without a validated slope-stability model and geological survey data, this index can only indicate broadly favourable conditions.',
  },
  {
    id: 'wildfire',
    label: 'Wildfire',
    short: 'Fire',
    icon: 'Flame',
    tone: 'red',
    hex: '#F97316',
    periodHours: 48,
    tagline: 'Heat, dryness, wind and fuel conditions',
    inputs: ['Temperature', 'Relative humidity', 'Wind speed', 'Recent rainfall', 'Vegetation / fuel moisture'],
    limitations: ['No satellite fuel-moisture or active-fire product is connected.', 'Vegetation type and fuel load are not modelled.', 'Lightning ignition risk is not included.'],
    description:
      'Wildfire danger is driven by fuel moisture, temperature, humidity, wind and recent rainfall. The index shown here excludes satellite hotspots and fuel data, so it must not be used to judge whether a fire is burning or will start.',
  },
]

export const EARTHQUAKE_NOTE =
  'Earthquakes are not included in this weather-driven risk index. Earthquakes cannot be predicted from temperature, rainfall, wind or pressure. Seismic hazard requires geological and seismological assessment; follow NDMA and National Center for Seismology guidance.'

export const RISK_LEVELS = [
  { max: 24, label: 'Low', tone: 'green', description: 'Limited weather-driven hazard signal' },
  { max: 44, label: 'Moderate', tone: 'cyan', description: 'Some contributing factors are present' },
  { max: 64, label: 'High', tone: 'amber', description: 'Multiple factors support elevated hazard' },
  { max: 84, label: 'Severe', tone: 'red', description: 'Strong contributing signal in available data' },
  { max: 100, label: 'Extreme', tone: 'violet', description: 'Very strong signal — verify with official warnings' },
]

export function riskLevel(index) {
  return RISK_LEVELS.find((l) => index <= l.max) || RISK_LEVELS[RISK_LEVELS.length - 1]
}

export const RISK_DISCLAIMER =
  'The ATLAS Risk Index is an uncalibrated composite index from 0–100, not a probability. It is not a return period, forecast confidence, or official warning. It has not been validated against observed disaster outcomes. Always follow IMD, NDMA, CWC and district authority guidance.'

export const TONE_CLASSES = {
  blue: { text: 'text-atlas-blue', bg: 'bg-atlas-blue/10', border: 'border-atlas-blue/25', dot: 'bg-atlas-blue', hex: '#2F81F7' },
  cyan: { text: 'text-atlas-cyan', bg: 'bg-atlas-cyan/10', border: 'border-atlas-cyan/25', dot: 'bg-atlas-cyan', hex: '#2DD4E8' },
  amber: { text: 'text-atlas-amber', bg: 'bg-atlas-amber/10', border: 'border-atlas-amber/25', dot: 'bg-atlas-amber', hex: '#F5A524' },
  red: { text: 'text-atlas-red', bg: 'bg-atlas-red/10', border: 'border-atlas-red/25', dot: 'bg-atlas-red', hex: '#F04452' },
  violet: { text: 'text-atlas-violet', bg: 'bg-atlas-violet/10', border: 'border-atlas-violet/25', dot: 'bg-atlas-violet', hex: '#8B7CF6' },
  green: { text: 'text-atlas-green', bg: 'bg-atlas-green/10', border: 'border-atlas-green/25', dot: 'bg-atlas-green', hex: '#2FBF71' },
  muted: { text: 'text-atlas-muted', bg: 'bg-white/[0.04]', border: 'border-white/10', dot: 'bg-atlas-muted', hex: '#8298B7' },
}
