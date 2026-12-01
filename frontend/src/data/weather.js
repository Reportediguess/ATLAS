/**
 * ATLAS AI — synthetic weather generator (DEMONSTRATION MODE).
 *
 * IMPORTANT: everything in this module is deterministic, clearly-labelled sample
 * data. It is NOT an observation, forecast, reanalysis or model output. The UI
 * marks it "SYNTHETIC" / "DEMO" wherever it appears. The backend can replace this
 * with Open-Meteo (or another licensed provider) when configured.
 *
 * The generator is deterministic for a given location + timestamp so charts and
 * AI context stay consistent across renders.
 */

import { LOCATION_CATALOGUE } from './locations'

const DAY_MS = 86400000

/* ----------------------------- deterministic RNG ----------------------------- */

function hashString(str) {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

function mulberry32(seed) {
  let a = seed >>> 0
  return function next() {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const clamp = (n, min, max) => Math.min(max, Math.max(min, n))
const round = (n, d = 0) => {
  const f = 10 ** d
  return Math.round(n * f) / f
}

/** Smooth pseudo-noise made from a few incommensurate sine waves. */
function smoothNoise(rand, t, scale = 1) {
  const a = rand() * Math.PI * 2
  const b = rand() * Math.PI * 2
  const c = rand() * Math.PI * 2
  return (Math.sin(t * 0.7 + a) * 0.5 + Math.sin(t * 1.9 + b) * 0.3 + Math.sin(t * 4.3 + c) * 0.2) * scale
}

/* --------------------------------- helpers ---------------------------------- */

// India Standard Time (UTC+5:30) is used for all human-facing weather times.
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000

function getISTParts(date) {
  const d = new Date(date.getTime() + IST_OFFSET_MS)
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth(),
    day: d.getUTCDate(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
    dayOfYear:
      Math.floor((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(d.getUTCFullYear(), 0, 0)) / DAY_MS),
  }
}

/** ISO string representing a real instant. */
const iso = (d) => new Date(d).toISOString()

export const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW']

export function windCompass(deg) {
  return COMPASS[Math.round(((deg % 360) / 22.5)) % 16]
}

export function conditionMeta(condition) {
  const map = {
    Clear: { tone: 'amber', label: 'Clear sky' },
    'Mostly clear': { tone: 'amber', label: 'Mostly clear' },
    'Partly cloudy': { tone: 'cyan', label: 'Partly cloudy' },
    Overcast: { tone: 'muted', label: 'Overcast' },
    'Light rain': { tone: 'blue', label: 'Light rain' },
    Rain: { tone: 'blue', label: 'Rain' },
    'Heavy rain': { tone: 'violet', label: 'Heavy rain' },
    Thunderstorm: { tone: 'red', label: 'Thunderstorm' },
    Fog: { tone: 'muted', label: 'Fog' },
  }
  return map[condition] || { tone: 'muted', label: condition }
}

/* ---------------------------- main synthesizer ------------------------------ */

/**
 * Build a full synthetic weather bundle for a location at a given instant.
 * @param {object} location - entry from LOCATION_CATALOGUE (or customLocation)
 * @param {Date|number} [now=new Date()]
 */
export function generateWeather(location, now = new Date()) {
  const at = new Date(now)
  const parts = getISTParts(at)
  const dateKey = `${parts.year}-${String(parts.month + 1).padStart(2, '0')}-${String(parts.day).padStart(2, '0')}`
  const seed = hashString(`${location.id}|${dateKey}|v3`)
  const rand = mulberry32(seed)

  const doy = parts.dayOfYear
  const hour = parts.hour + parts.minute / 60

  // Seasonal cycle — broad climatological tendency only (peak around mid-May).
  const seasonal = Math.cos((2 * Math.PI * (doy - 135)) / 365)
  // Core south-west monsoon envelope (Jun–Sep) + north-east monsoon (Oct–Dec, south/east coast).
  const swMonsoon = Math.exp(-Math.pow((doy - 205) / 46, 2))
  const neMonsoon = location.coastal && location.lat < 21 ? Math.exp(-Math.pow((doy - 318) / 34, 2)) : 0
  const monsoon = clamp(swMonsoon * 0.9 + neMonsoon * 0.8, 0, 1)
  const dry = 1 - monsoon

  const elevationCooling = Math.min(12, location.elevation / 300)
  const baseTemp = location.tempMean + location.tempAmp * 0.44 * seasonal - elevationCooling + smoothNoise(rand, doy / 9, 0.7)
  const diurnalAmp = clamp(3.4 + 2.2 * (1 - location.humidity / 100) - elevationCooling * 0.15, 1.4, 7)
  const diurnal = diurnalAmp * Math.cos((2 * Math.PI * (hour - 15)) / 24)

  const tempC = round(baseTemp + diurnal, 1)
  const humidityPct = Math.round(
    clamp(location.humidity + 16 * monsoon - 6 * seasonal + smoothNoise(rand, doy / 7, 5) - diurnal * 1.6, 18, 99),
  )

  const rainPotential = clamp(location.rainBase * monsoon * 1.15 + (location.rainBase / 8) * 0.35, 0, 14)
  const rainPulse = clamp(0.25 + 1.4 * rand() + 0.7 * Math.max(0, smoothNoise(rand, hour / 3, 1)), 0, 2.6)
  const rainfallMm = round(rainPotential * rainPulse * (0.35 + 0.65 * Math.min(1, monsoon + 0.25)), 1)

  const cloudCoverPct = Math.round(
    clamp(18 + monsoon * 58 + (rainfallMm > 0.4 ? 22 : 0) + smoothNoise(rand, hour / 5, 16) + (humidityPct - 60) * 0.5, 2, 100),
  )

  const windBase = location.windBase + monsoon * 5 + (location.coastal ? 3 : 0)
  const windKph = Math.round(clamp(windBase + smoothNoise(rand, hour / 4, 9) + rainfallMm * 0.5, 2, 72))
  const gustKph = Math.round(windKph * (1.35 + rand() * 0.45) + (rainfallMm > 4 ? 8 : 0))
  // Prevailing direction: south-westerly during the SW monsoon, north-easterly in winter.
  const windDirDeg = Math.round((225 + 150 * dry + smoothNoise(rand, hour / 6, 38) + 360) % 360)

  const pressureHpa = round(1013.25 - location.elevation * 0.115 - monsoon * 4.2 + smoothNoise(rand, doy / 6, 2.4), 1)

  const rainVisibility = rainfallMm > 0.5 ? clamp(10 - rainfallMm * 0.55, 1.2, 10) : 10
  const humidityVisibility = humidityPct > 90 && tempC < 22 ? 2.4 : 10
  const visibilityKm = round(Math.min(rainVisibility, humidityVisibility) + smoothNoise(rand, hour / 8, 0.6), 1)

  const soilMoisture = round(clamp(0.12 + monsoon * 0.48 + (humidityPct / 100) * 0.18 + smoothNoise(rand, doy / 10, 0.05), 0.05, 0.95), 2)
  const capeJkg = Math.round(
    clamp((tempC - 18) * 95 * (humidityPct / 100) * (1.15 - monsoon * 0.3) + smoothNoise(rand, hour / 5, 240), 0, 5200),
  )
  const dewPointC = round(tempC - (100 - humidityPct) / 5, 1)
  const uvIndex = Math.round(clamp(10.5 - cloudCoverPct / 14 - Math.abs(seasonal) * 1.8, 0, 12) * 10) / 10

  // Apparent temperature: simple heat-index / wind-chill style approximation, labelled as estimate.
  let feelsLikeC
  if (tempC >= 27) {
    feelsLikeC = round(tempC + (humidityPct - 45) * 0.055 + Math.max(0, tempC - 32) * 0.18, 1)
  } else if (tempC <= 10) {
    feelsLikeC = round(tempC - Math.max(0, windKph - 10) * 0.09, 1)
  } else {
    feelsLikeC = round(tempC + (humidityPct - 55) * 0.012, 1)
  }

  let condition
  if (capeJkg > 2200 && rainfallMm > 3.5) condition = 'Thunderstorm'
  else if (rainfallMm >= 7.5) condition = 'Heavy rain'
  else if (rainfallMm >= 2.5) condition = 'Rain'
  else if (rainfallMm >= 0.2) condition = 'Light rain'
  else if (humidityPct > 90 && visibilityKm < 3) condition = 'Fog'
  else if (cloudCoverPct > 78) condition = 'Overcast'
  else if (cloudCoverPct > 42) condition = 'Partly cloudy'
  else if (cloudCoverPct > 20) condition = 'Mostly clear'
  else condition = 'Clear'

  const current = {
    tempC,
    feelsLikeC,
    condition,
    windKph,
    windDirDeg,
    windDirCompass: windCompass(windDirDeg),
    gustKph,
    humidityPct,
    pressureHpa,
    rainfallMm,
    precipProbPct: Math.round(clamp(rainfallMm * 12 + monsoon * 32 + cloudCoverPct * 0.3, 0, 96)),
    cloudCoverPct,
    visibilityKm,
    soilMoisture,
    capeJkg,
    dewPointC,
    uvIndex,
    kind: 'synthetic-observation',
  }

  /* ------------------------------- hourly 48h ------------------------------- */
  const hourly = []
  for (let i = 0; i < 48; i++) {
    const t = new Date(at.getTime() + i * 3600000)
    const p = getISTParts(t)
    const h = p.hour + p.minute / 60
    const diurnalOffset = diurnalAmp * Math.cos((2 * Math.PI * (h - 15)) / 24) - diurnal
    const noise = smoothNoise(rand, (i + hour) / 3.2, 1)
    const temp = round(tempC + diurnalOffset + noise * 1.1, 1)
    const rainFactor = clamp(0.35 + 0.9 * Math.max(0, Math.sin((i + hour) / 5.3 + seed % 7)), 0, 1.8)
    const rain = round(Math.max(0, rainfallMm * rainFactor * (0.45 + 0.55 * monsoon) + (i > 20 ? 0 : 0)), 1)
    hourly.push({
      time: iso(t),
      tempC: temp,
      feelsLikeC: round(temp + (humidityPct > 70 ? (humidityPct - 60) * 0.04 : 0), 1),
      precipProbPct: Math.round(clamp(rain * 13 + monsoon * 25 + cloudCoverPct * 0.22 + noise * 8, 0, 97)),
      rainfallMm: rain,
      windKph: Math.round(clamp(windKph + noise * 7, 2, 82)),
      windDirDeg: Math.round((windDirDeg + noise * 24 + 360) % 360),
      humidityPct: Math.round(clamp(humidityPct - diurnalOffset * 2.1 + noise * 4, 20, 99)),
      pressureHpa: round(pressureHpa + Math.sin(i / 6) * 0.8, 1),
      cloudCoverPct: Math.round(clamp(cloudCoverPct + noise * 14 + rain * 4, 1, 100)),
      capeJkg: Math.round(clamp(capeJkg + noise * 260 + rain * 30, 0, 5200)),
      kind: i < 2 ? 'synthetic-observation' : 'synthetic-forecast',
    })
  }

  /* -------------------------------- daily 7d -------------------------------- */
  const daily = []
  for (let d = 0; d < 7; d++) {
    const dayStart = new Date(at.getTime() + d * DAY_MS)
    const dp = getISTParts(dayStart)
    const factor = 0.72 + 0.55 * Math.abs(Math.sin((dp.dayOfYear + seed % 19) / 4.7))
    const rain = round(Math.max(0, rainfallMm * factor * (0.7 + 0.6 * monsoon) + (d === 0 ? 0 : Math.max(0, smoothNoise(rand, d, 2.2)))), 1)
    const maxC = round(tempC + 2.6 + Math.sin((dp.dayOfYear + d) / 3) * 1.7, 1)
    const minC = round(maxC - (5.5 + (1 - location.humidity / 100) * 4.5), 1)
    daily.push({
      date: iso(dayStart),
      minC,
      maxC,
      rainfallMm: rain,
      precipProbPct: Math.round(clamp(rain * 11 + monsoon * 30 + 8, 0, 96)),
      windMaxKph: Math.round(clamp(windKph + 6 + smoothNoise(rand, d, 5), 4, 88)),
      humidityPct: Math.round(clamp(humidityPct + smoothNoise(rand, d, 5), 20, 99)),
      condition:
        rain > 8 ? 'Heavy rain' : rain > 2.5 ? 'Rain' : rain > 0.3 ? 'Light rain' : cloudCoverPct > 60 ? 'Partly cloudy' : 'Mostly clear',
      sunrise: `${String(6 + (location.lon > 85 ? 0 : 1)).padStart(2, '0')}:${location.lat > 24 ? '05' : '20'}`,
      sunset: `${location.lat > 24 ? '17' : '18'}:${location.lat > 24 ? '35' : '15'}`,
      kind: 'synthetic-forecast',
    })
  }

  /* --------------------- monthly climatology (for comparison) ---------------- */
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const climatology = months.map((label, m) => {
    const midDoy = 15 + m * 30.4
    const s = Math.cos((2 * Math.PI * (midDoy - 135)) / 365)
    return {
      month: label,
      tempC: round(location.tempMean + location.tempAmp * 0.44 * s - elevationCooling, 1),
      rainfallMm: round(location.rainBase * 30 * Math.max(0.05, Math.exp(-Math.pow((midDoy - 205) / 46, 2)) * 0.9 + 0.15), 0),
      humidityPct: Math.round(clamp(location.humidity - 8 * s + 10 * Math.exp(-Math.pow((midDoy - 205) / 46, 2)), 20, 99)),
      kind: 'synthetic-climatology',
    }
  })

  return {
    location: {
      id: location.id,
      name: location.name,
      state: location.state,
      district: location.district,
      lat: location.lat,
      lon: location.lon,
      elevation: location.elevation,
    },
    current,
    hourly,
    daily,
    climatology,
    meta: {
      dataMode: 'demo',
      isSynthetic: true,
      generatedAt: iso(at),
      observedAt: iso(at),
      observationType: 'Synthetic demonstration observation',
      forecastHorizonHours: 48,
      forecastHorizonDays: 7,
      source: {
        name: 'ATLAS synthetic demo generator',
        kind: 'synthetic',
        licence: 'Sample data — no real-world validity',
        url: null,
      },
      completenessPct: 96,
      limitations: [
        'Synthetic sample data generated for interface demonstration only.',
        'Not an observation, forecast, reanalysis or official warning.',
        'Do not use for safety, operational or emergency decisions.',
      ],
    },
  }
}

/** A light, comparable bundle for all curated locations (map + rankings). */
export function generateRegionalSnapshot(now = new Date()) {
  return LOCATION_CATALOGUE.map((location) => {
    const w = generateWeather(location, now)
    return {
      location,
      current: w.current,
      daily: w.daily[0],
    }
  })
}
