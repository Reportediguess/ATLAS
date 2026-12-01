/**
 * ATLAS AI — synthetic meteorological field generator for the map.
 *
 * These fields are DEMONSTRATION ONLY. They are generated deterministically from
 * coarse climatological patterns and should not be read as measurements or model
 * output. The map labels them "SYNTHETIC FIELD".
 */

export const INDIA_BOUNDS = [
  [6.2, 67.5],
  [36.0, 97.8],
]

export const MAP_LAYERS = [
  {
    id: 'temperature',
    label: 'Temperature',
    icon: 'Thermometer',
    unit: '°C',
    kind: 'synthetic',
    description: 'Surface air temperature pattern (synthetic)',
    stops: [
      { at: 0, color: '#7c5cff', label: '-5' },
      { at: 25, color: '#2f81f7', label: '12' },
      { at: 50, color: '#2dd4e8', label: '24' },
      { at: 72, color: '#f5a524', label: '33' },
      { at: 100, color: '#f04452', label: '42+' },
    ],
    min: 5,
    max: 45,
  },
  {
    id: 'rainfall',
    label: 'Rainfall',
    icon: 'CloudRain',
    unit: 'mm/h',
    kind: 'synthetic',
    description: 'Hourly rainfall intensity (synthetic)',
    stops: [
      { at: 0, color: '#0b1a2e', label: '0' },
      { at: 28, color: '#1c5c9e', label: '2' },
      { at: 58, color: '#2f81f7', label: '8' },
      { at: 80, color: '#8b7cf6', label: '20' },
      { at: 100, color: '#f04452', label: '40+' },
    ],
    min: 0,
    max: 40,
  },
  {
    id: 'wind',
    label: 'Wind',
    icon: 'Wind',
    unit: 'km/h',
    kind: 'synthetic',
    description: 'Wind speed with direction arrows (synthetic)',
    stops: [
      { at: 0, color: '#0c2433', label: '0' },
      { at: 30, color: '#1b7d8f', label: '18' },
      { at: 60, color: '#2dd4e8', label: '38' },
      { at: 82, color: '#f5a524', label: '55' },
      { at: 100, color: '#f04452', label: '75+' },
    ],
    min: 0,
    max: 80,
  },
  {
    id: 'clouds',
    label: 'Clouds',
    icon: 'Cloud',
    unit: '%',
    kind: 'synthetic',
    description: 'Cloud-cover fraction (synthetic)',
    stops: [
      { at: 0, color: '#071322', label: '0' },
      { at: 35, color: '#31465f', label: '35' },
      { at: 65, color: '#6c819e', label: '65' },
      { at: 100, color: '#d4e1f1', label: '100' },
    ],
    min: 0,
    max: 100,
  },
  {
    id: 'pressure',
    label: 'Pressure',
    icon: 'Gauge',
    unit: 'hPa',
    kind: 'synthetic',
    description: 'Mean sea-level pressure proxy (synthetic)',
    stops: [
      { at: 0, color: '#f04452', label: '996' },
      { at: 30, color: '#8b7cf6', label: '1004' },
      { at: 60, color: '#2f81f7', label: '1010' },
      { at: 85, color: '#2dd4e8', label: '1016' },
      { at: 100, color: '#2fbf71', label: '1022' },
    ],
    min: 996,
    max: 1022,
  },
]

export const MAP_LAYER_MAP = Object.fromEntries(MAP_LAYERS.map((l) => [l.id, l]))

function hash(str) {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0) / 4294967296
}

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n))

function noise(lat, lon, seed = 1) {
  // Deterministic, smooth-ish multi-frequency pattern.
  return (
    Math.sin(lat * 0.38 + seed * 1.7) * 0.42 +
    Math.cos(lon * 0.31 - seed * 0.9) * 0.33 +
    Math.sin((lat + lon) * 0.63 + seed * 2.3) * 0.18 +
    (hash(`${lat.toFixed(1)}:${lon.toFixed(1)}:${seed}`) - 0.5) * 0.7
  )
}

function gaussian(lat, lon, cLat, cLon, spread = 3) {
  const d = ((lat - cLat) / spread) ** 2 + ((lon - cLon) / (spread * 1.1)) ** 2
  return Math.exp(-d)
}

export function fieldValue(layerId, lat, lon, now = new Date()) {
  const month = now.getMonth()
  const seasonal = Math.cos((2 * Math.PI * (month - 3)) / 12) // warm in Mar–Jun
  if (layerId === 'temperature') {
    const north = (30 - lat) * 0.58
    const west = (lon - 77) * 0.1
    return clamp(20 + north + west + seasonal * 5 + noise(lat, lon, 1) * 4.2 - (lat > 30 ? 7 : 0), 0, 45)
  }
  if (layerId === 'rainfall') {
    const monsoon = gaussian(lat, lon, 15, 74, 2.6) * 9 + gaussian(lat, lon, 10, 76.4, 2.1) * 12 + gaussian(lat, lon, 26, 92, 2.8) * 10 + gaussian(lat, lon, 20, 86, 1.7) * 7 + gaussian(lat, lon, 19, 73, 1.2) * 5
    const broad = Math.max(0, noise(lat, lon, 3)) * 6
    return clamp(monsoon * (0.55 + 0.2 * seasonal) + broad, 0, 45)
  }
  if (layerId === 'wind') {
    const coastal = Math.max(gaussian(lat, lon, 18, 72.5, 3) * 26, gaussian(lat, lon, 15, 81, 3.4) * 20, gaussian(lat, lon, 21, 87, 2.6) * 22, gaussian(lat, lon, 10, 76, 2.2) * 18)
    return clamp(8 + coastal + Math.abs(noise(lat, lon, 4)) * 18, 0, 90)
  }
  if (layerId === 'clouds') {
    const rain = fieldValue('rainfall', lat, lon, now)
    return clamp(rain * 2.4 + 18 + noise(lat, lon, 5) * 22, 0, 100)
  }
  if (layerId === 'pressure') {
    return clamp(1013 - (lat - 20) * 0.22 + noise(lat, lon, 6) * 4.8 - gaussian(lat, lon, 16, 87, 3) * 8, 992, 1026)
  }
  return 0
}

export function windDirection(lat, lon) {
  return Math.round((215 + Math.sin(lat * 0.7) * 38 + Math.cos(lon * 0.5) * 30 + noise(lat, lon, 8) * 40 + 360) % 360)
}

function hexToRgb(hex) {
  const v = hex.replace('#', '')
  return [parseInt(v.slice(0, 2), 16), parseInt(v.slice(2, 4), 16), parseInt(v.slice(4, 6), 16)]
}

function lerp(a, b, t) {
  return Math.round(a + (b - a) * t)
}

export function colorForValue(layerId, value) {
  const layer = MAP_LAYER_MAP[layerId]
  if (!layer) return '#2dd4e8'
  const pct = clamp(((value - layer.min) / (layer.max - layer.min)) * 100, 0, 100)
  const stops = layer.stops
  let lo = stops[0]
  let hi = stops[stops.length - 1]
  for (let i = 0; i < stops.length - 1; i++) {
    if (pct >= stops[i].at && pct <= stops[i + 1].at) {
      lo = stops[i]
      hi = stops[i + 1]
      break
    }
  }
  const span = hi.at - lo.at || 1
  const t = clamp((pct - lo.at) / span, 0, 1)
  const [r1, g1, b1] = hexToRgb(lo.color)
  const [r2, g2, b2] = hexToRgb(hi.color)
  return `rgb(${lerp(r1, r2, t)}, ${lerp(g1, g2, t)}, ${lerp(b1, b2, t)})`
}

/** Grid cells used for the heat overlay. */
export function buildFieldCells(layerId, now = new Date(), step = 1.7) {
  const cells = []
  for (let lat = 7; lat <= 35.5; lat += step) {
    for (let lon = 68; lon <= 97.3; lon += step) {
      const value = fieldValue(layerId, lat, lon, now)
      cells.push({
        lat: Number(lat.toFixed(2)),
        lon: Number(lon.toFixed(2)),
        value: Math.round(value * 10) / 10,
        color: colorForValue(layerId, value),
      })
    }
  }
  return cells
}

export function buildWindArrows(now = new Date(), step = 3.4) {
  const arrows = []
  for (let lat = 8.5; lat <= 34.5; lat += step) {
    for (let lon = 69; lon <= 96.5; lon += step) {
      const speed = fieldValue('wind', lat, lon, now)
      arrows.push({
        lat: Number(lat.toFixed(2)),
        lon: Number(lon.toFixed(2)),
        speed: Math.round(speed),
        direction: windDirection(lat, lon),
      })
    }
  }
  return arrows
}

export function layerSummary(layerId, value) {
  if (layerId === 'temperature') return `${Math.round(value)}°C`
  if (layerId === 'rainfall') return `${value.toFixed(1)} mm/h`
  if (layerId === 'wind') return `${Math.round(value)} km/h`
  if (layerId === 'clouds') return `${Math.round(value)}%`
  if (layerId === 'pressure') return `${Math.round(value)} hPa`
  return String(value)
}
