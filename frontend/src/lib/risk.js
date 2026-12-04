/**
 * ATLAS AI — transparent hazard risk index engine (rule-based, uncalibrated).
 *
 * DESIGN PRINCIPLES
 * 1. The output is an INDEX (0–100), never a probability.
 * 2. Every factor exposes its raw value, source, kind and contribution.
 * 3. Missing data is surfaced and reduces input coverage — it is never imputed
 *    silently or replaced with invented official observations.
 * 4. The demo engine only consumes the synthetic weather bundle. Hydrological,
 *    geological and exposure layers are marked unavailable.
 * 5. No earthquake assessment: earthquakes cannot be predicted from weather.
 */

import { HAZARDS, RISK_DISCLAIMER, riskLevel } from '../data/hazards'

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n))
const round = (n, d = 0) => {
  if (n == null || Number.isNaN(Number(n))) return null
  return Math.round(Number(n) * 10 ** d) / 10 ** d
}
const sum = (arr, key) => {
  const values = arr.map((x) => x[key]).filter((v) => v != null && Number.isFinite(Number(v)))
  return values.length ? values.reduce((acc, v) => acc + Number(v), 0) : null
}
const maxOf = (values) => {
  const nums = values.filter((v) => v != null && Number.isFinite(Number(v))).map(Number)
  return nums.length ? Math.max(...nums) : null
}
const minOf = (values) => {
  const nums = values.filter((v) => v != null && Number.isFinite(Number(v))).map(Number)
  return nums.length ? Math.min(...nums) : null
}
// Null-safe scaling. Plain `null * 100` evaluates to 0 in JS, which would
// silently pretend missing data is a real measurement.
const scaled = (value, factor) =>
  value == null || !Number.isFinite(Number(value)) ? null : Number(value) * factor
const dryProxy = (soilMoisture) =>
  soilMoisture == null || !Number.isFinite(Number(soilMoisture)) ? null : 1 - Number(soilMoisture)

/** Linear ramp. Supports descending ranges (lo > hi). */
function ramp(value, lo, hi) {
  if (value == null || Number.isNaN(value)) return null
  if (lo === hi) return 50
  return clamp(((value - lo) / (hi - lo)) * 100, 0, 100)
}

function makeFactor({ key, label, value, unit, score, weight, kind, source, note, group }) {
  const available = score != null && Number.isFinite(score)
  return {
    key,
    label,
    value,
    unit,
    display: value == null ? 'Unavailable' : `${value}${unit ? ` ${unit}` : ''}`,
    score: available ? Math.round(score) : null,
    weight,
    kind,
    source,
    note,
    group: group || 'Meteorological',
    available,
  }
}

const SOURCE = {
  synthetic: 'Synthetic demo observation',
  syntheticForecast: 'Synthetic demo forecast',
  derived: 'Derived from demo weather (proxy)',
  unavailable: 'Not connected in this deployment',
}

function sourcesFor(weather) {
  const live = weather?.meta?.dataMode === 'live' && !weather?.meta?.isSynthetic
  if (!live) return SOURCE
  return {
    synthetic: 'Open-Meteo model current conditions',
    syntheticForecast: 'Open-Meteo model forecast',
    derived: 'Derived from Open-Meteo weather (proxy)',
    unavailable: SOURCE.unavailable,
  }
}

function relabelNote(note, live) {
  if (!live) return note
  return note
    .replaceAll('Derived from synthetic', 'Derived from Open-Meteo')
    .replaceAll('Synthetic', 'Open-Meteo')
    .replaceAll('synthetic', 'Open-Meteo')
    .replaceAll('demo weather', 'Open-Meteo weather')
}

function getWindows(weather) {
  const current = weather.current || {}
  const hourly = weather.hourly || []
  const daily = weather.daily || []
  const rain24 = sum(hourly.slice(0, 24), 'rainfallMm')
  const rain48 = sum(hourly.slice(0, 48), 'rainfallMm')
  return {
    rain24,
    rain48,
    rain72: rain48 == null ? null : rain48 + (daily[2]?.rainfallMm || 0),
    rain7d: sum(daily, 'rainfallMm'),
    maxTemp: maxOf([current.tempC, ...daily.slice(0, 3).map((d) => d.maxC)]),
    minTemp: minOf(daily.slice(0, 3).map((d) => d.minC)),
    hotDays: daily.slice(0, 5).some((d) => d.maxC != null)
      ? daily.slice(0, 5).filter((d) => d.maxC >= 37).length
      : null,
    windyMax: maxOf([current.gustKph, ...daily.slice(0, 2).map((d) => d.windMaxKph)]),
  }
}

function floodFactors(weather, location, win, src) {
  const c = weather.current || {}
  return [
    makeFactor({ key: 'rain24', label: '24-hour rainfall', value: round(win.rain24, 1), unit: 'mm', score: ramp(win.rain24, 0, 120), weight: 0.3, kind: 'forecast', source: src.syntheticForecast, group: 'Meteorological', note: 'Accumulated from the next 24 hourly forecast steps.' }),
    makeFactor({ key: 'rain72', label: '72-hour rainfall', value: round(win.rain72, 1), unit: 'mm', score: ramp(win.rain72, 0, 260), weight: 0.2, kind: 'forecast', source: src.syntheticForecast, group: 'Meteorological', note: '48 hourly steps plus the third daily total.' }),
    makeFactor({ key: 'soil', label: 'Soil moisture', value: round(scaled(c.soilMoisture, 100), 0), unit: '% saturation', score: ramp(c.soilMoisture, 0.15, 0.9), weight: 0.22, kind: 'estimate', source: src.derived, group: 'Hydrological', note: 'Derived proxy, not a gauge or satellite retrieval.' }),
    makeFactor({ key: 'humidity', label: 'Relative humidity', value: c.humidityPct, unit: '%', score: ramp(c.humidityPct, 40, 95), weight: 0.08, kind: 'observation', source: src.synthetic, note: 'Synthetic local humidity.' }),
    makeFactor({ key: 'terrain', label: 'Terrain / drainage proxy', value: location.elevation, unit: 'm elevation', score: ramp(location.elevation, 900, 5), weight: 0.1, kind: 'estimate', source: src.derived, group: 'Terrain', note: 'Low elevation is used as a coarse drainage proxy. No DEM or drainage network is connected.' }),
    makeFactor({ key: 'river', label: 'River gauge level', value: null, score: null, weight: 0.1, kind: 'unavailable', source: src.unavailable, group: 'Hydrological', note: 'Central Water Commission gauge feed not configured.' }),
  ]
}

function cycloneFactors(weather, location, win, src) {
  const c = weather.current || {}
  return [
    makeFactor({ key: 'wind', label: 'Sustained wind', value: c.windKph, unit: 'km/h', score: ramp(c.windKph, 20, 160), weight: 0.3, kind: 'observation', source: src.synthetic, note: 'Synthetic 10-minute mean wind proxy.' }),
    makeFactor({ key: 'gust', label: 'Wind gusts', value: c.gustKph, unit: 'km/h', score: ramp(c.gustKph, 30, 220), weight: 0.18, kind: 'estimate', source: src.derived, note: 'Derived gust multiplier.' }),
    makeFactor({ key: 'pressure', label: 'Sea-level pressure', value: c.pressureHpa, unit: 'hPa', score: ramp(c.pressureHpa, 1012, 955), weight: 0.2, kind: 'observation', source: src.synthetic, note: 'Lower pressure increases the score.' }),
    makeFactor({ key: 'rain24', label: '24-hour rainfall', value: round(win.rain24, 1), unit: 'mm', score: ramp(win.rain24, 0, 220), weight: 0.12, kind: 'forecast', source: src.syntheticForecast, note: 'Rainband proxy from synthetic forecast.' }),
    makeFactor({ key: 'exposure', label: 'Coastal exposure', value: location.coastal ? 'Coastal' : 'Inland', score: location.coastal ? 88 : 22, weight: 0.1, kind: 'static', source: 'Curated location catalogue', group: 'Exposure', note: 'Coarse coastal flag only; distance to coast is not modelled.' }),
    makeFactor({ key: 'sst', label: 'Sea-surface temperature', value: null, score: null, weight: 0.1, kind: 'unavailable', source: src.unavailable, group: 'Ocean', note: 'No ocean/SST feed connected.' }),
  ]
}

function thunderstormFactors(weather, location, win, src) {
  const c = weather.current || {}
  return [
    makeFactor({ key: 'cape', label: 'CAPE (instability)', value: round(c.capeJkg), unit: 'J/kg', score: ramp(c.capeJkg, 400, 4500), weight: 0.32, kind: 'estimate', source: src.derived, note: 'Derived from synthetic temperature and humidity — not a sounding.' }),
    makeFactor({ key: 'humidity', label: 'Relative humidity', value: c.humidityPct, unit: '%', score: ramp(c.humidityPct, 45, 95), weight: 0.18, kind: 'observation', source: src.synthetic, note: 'Moisture availability proxy.' }),
    makeFactor({ key: 'gust', label: 'Wind gusts', value: c.gustKph, unit: 'km/h', score: ramp(c.gustKph, 25, 110), weight: 0.18, kind: 'estimate', source: src.derived, note: 'Downburst potential proxy.' }),
    makeFactor({ key: 'rain', label: 'Rainfall intensity', value: c.rainfallMm, unit: 'mm/h', score: ramp(c.rainfallMm, 0, 30), weight: 0.12, kind: 'observation', source: src.synthetic, note: 'Synthetic hourly intensity.' }),
    makeFactor({ key: 'cloud', label: 'Cloud cover', value: c.cloudCoverPct, unit: '%', score: ramp(c.cloudCoverPct, 30, 100), weight: 0.1, kind: 'observation', source: src.synthetic, note: 'Convective cloud proxy.' }),
    makeFactor({ key: 'shear', label: 'Vertical wind shear', value: null, score: null, weight: 0.1, kind: 'unavailable', source: src.unavailable, group: 'Atmospheric', note: 'No upper-air sounding or shear product connected.' }),
  ]
}

function heatwaveFactors(weather, location, win, src) {
  const c = weather.current || {}
  return [
    makeFactor({ key: 'maxTemp', label: 'Maximum temperature', value: round(win.maxTemp, 1), unit: '°C', score: ramp(win.maxTemp, 32, 47), weight: 0.34, kind: 'forecast', source: src.syntheticForecast, note: 'Highest forecast maximum in the next 3 days.' }),
    makeFactor({ key: 'feels', label: 'Apparent temperature', value: c.feelsLikeC, unit: '°C', score: ramp(c.feelsLikeC, 34, 54), weight: 0.18, kind: 'estimate', source: src.derived, note: 'Heat-index style approximation.' }),
    makeFactor({ key: 'humidity', label: 'Relative humidity', value: c.humidityPct, unit: '%', score: ramp(c.humidityPct, 30, 92), weight: 0.1, kind: 'observation', source: src.synthetic, note: 'Humidity increases heat stress in hot conditions.' }),
    makeFactor({ key: 'duration', label: 'Hot-day duration', value: win.hotDays, unit: 'days ≥37°C', score: ramp(win.hotDays, 0, 5), weight: 0.18, kind: 'forecast', source: src.syntheticForecast, note: 'Counts forecast days at or above 37°C.' }),
    makeFactor({ key: 'night', label: 'Night-time relief', value: round(win.minTemp, 1), unit: '°C min', score: ramp(win.minTemp, 24, 34), weight: 0.1, kind: 'forecast', source: src.syntheticForecast, note: 'Warmer nights reduce recovery.' }),
    makeFactor({ key: 'dryness', label: 'Surface dryness', value: round(scaled(dryProxy(c.soilMoisture), 100), 0), unit: '% dry proxy', score: ramp(dryProxy(c.soilMoisture), 0.15, 0.85), weight: 0.1, kind: 'estimate', source: src.derived, group: 'Land surface', note: 'Low soil moisture amplifies surface heating.' }),
  ]
}

function landslideFactors(weather, location, win, src) {
  const c = weather.current || {}
  const slopeScore = location.elevation > 1200 ? 92 : location.elevation > 500 ? 74 : location.elevation > 150 ? 48 : 16
  return [
    makeFactor({ key: 'rain72', label: '72-hour rainfall', value: round(win.rain72, 1), unit: 'mm', score: ramp(win.rain72, 0, 320), weight: 0.3, kind: 'forecast', source: src.syntheticForecast, note: 'Accumulated rainfall proxy.' }),
    makeFactor({ key: 'rain24', label: '24-hour rainfall', value: round(win.rain24, 1), unit: 'mm', score: ramp(win.rain24, 0, 160), weight: 0.2, kind: 'forecast', source: src.syntheticForecast, note: 'Short-duration trigger proxy.' }),
    makeFactor({ key: 'soil', label: 'Soil moisture', value: round(c.soilMoisture * 100, 0), unit: '% saturation', score: ramp(c.soilMoisture, 0.2, 0.95), weight: 0.2, kind: 'estimate', source: src.derived, group: 'Hydrological', note: 'Antecedent moisture proxy.' }),
    makeFactor({ key: 'slope', label: 'Terrain / slope proxy', value: location.elevation, unit: 'm elevation', score: slopeScore, weight: 0.15, kind: 'estimate', source: src.derived, group: 'Terrain', note: 'Elevation is a weak proxy for slope; no DEM or slope-stability model.' }),
    makeFactor({ key: 'geology', label: 'Geology / land use', value: null, score: null, weight: 0.15, kind: 'unavailable', source: src.unavailable, group: 'Terrain', note: 'No geological survey or land-use layer connected.' }),
  ]
}

function wildfireFactors(weather, location, win, src) {
  const c = weather.current || {}
  return [
    makeFactor({ key: 'temp', label: 'Temperature', value: c.tempC, unit: '°C', score: ramp(c.tempC, 24, 46), weight: 0.2, kind: 'observation', source: src.synthetic, note: 'Synthetic air temperature.' }),
    makeFactor({ key: 'humidity', label: 'Relative humidity', value: c.humidityPct, unit: '%', score: ramp(c.humidityPct, 85, 15), weight: 0.26, kind: 'observation', source: src.synthetic, note: 'Lower humidity increases the score.' }),
    makeFactor({ key: 'wind', label: 'Wind speed', value: c.windKph, unit: 'km/h', score: ramp(c.windKph, 5, 60), weight: 0.2, kind: 'observation', source: src.synthetic, note: 'Wind-driven spread potential.' }),
    makeFactor({ key: 'dryDays', label: '7-day rainfall deficit', value: round(win.rain7d, 1), unit: 'mm', score: ramp(win.rain7d, 35, 0), weight: 0.16, kind: 'forecast', source: src.syntheticForecast, group: 'Land surface', note: 'Lower accumulated rainfall increases the score.' }),
    makeFactor({ key: 'dryness', label: 'Soil dryness proxy', value: round(scaled(dryProxy(c.soilMoisture), 100), 0), unit: '% dry proxy', score: ramp(dryProxy(c.soilMoisture), 0.15, 0.85), weight: 0.12, kind: 'estimate', source: src.derived, group: 'Land surface', note: 'Not equivalent to dead fuel moisture.' }),
    makeFactor({ key: 'fuel', label: 'Fuel moisture / load', value: null, score: null, weight: 0.06, kind: 'unavailable', source: src.unavailable, group: 'Land surface', note: 'No vegetation or fuel-moisture dataset connected.' }),
  ]
}

const FACTOR_BUILDERS = {
  flood: floodFactors,
  cyclone: cycloneFactors,
  thunderstorm: thunderstormFactors,
  heatwave: heatwaveFactors,
  landslide: landslideFactors,
  wildfire: wildfireFactors,
}

const REASON_TEXT = {
  rain24: (f) => `${f.display} of rainfall is forecast within 24 hours`,
  rain72: (f) => `${f.display} is forecast over three days`,
  soil: (f) => `soil moisture is estimated at ${f.display}`,
  humidity: (f) => `relative humidity is ${f.display}`,
  terrain: (f) => `the elevation proxy is ${f.display}`,
  river: () => 'river-gauge levels are unavailable',
  wind: (f) => `sustained wind is ${f.display}`,
  gust: (f) => `gusts reach ${f.display}`,
  pressure: (f) => `sea-level pressure is ${f.display}`,
  exposure: (f) => `the location is classified as ${f.display.toLowerCase()}`,
  cape: (f) => `estimated CAPE is ${f.display}`,
  rain: (f) => `rainfall intensity is ${f.display}`,
  cloud: (f) => `cloud cover is ${f.display}`,
  shear: () => 'vertical wind shear is unavailable',
  maxTemp: (f) => `the maximum temperature is ${f.display}`,
  feels: (f) => `apparent temperature is ${f.display}`,
  duration: (f) => `${f.display} are forecast in the next five days`,
  night: (f) => `night-time minimum is ${f.display}`,
  dryness: (f) => `surface dryness proxy is ${f.display}`,
  slope: (f) => `terrain elevation is ${f.display}`,
  geology: () => 'geology and land-use data are unavailable',
  temp: (f) => `temperature is ${f.display}`,
  dryDays: (f) => `only ${f.display} of rain is forecast over seven days`,
  fuel: () => 'fuel-moisture data are unavailable',
}

function headlineFor(hazard, level) {
  const map = {
    flood: { Low: 'Limited flood signal', Moderate: 'Watch conditions for flooding', High: 'Elevated flood hazard signal', Severe: 'Strong flood hazard signal', Extreme: 'Very strong flood signal' },
    cyclone: { Low: 'No strong cyclone signal', Moderate: 'Watch coastal wind and pressure', High: 'Elevated cyclone hazard signal', Severe: 'Strong cyclone hazard signal', Extreme: 'Very strong cyclone signal' },
    thunderstorm: { Low: 'Low storm signal', Moderate: 'Isolated storm potential', High: 'Elevated thunderstorm signal', Severe: 'Strong thunderstorm signal', Extreme: 'Very strong storm signal' },
    heatwave: { Low: 'Limited heat signal', Moderate: 'Watch heat accumulation', High: 'Elevated heat hazard signal', Severe: 'Strong heat hazard signal', Extreme: 'Very strong heat signal' },
    landslide: { Low: 'Limited landslide signal', Moderate: 'Watch rainfall on slopes', High: 'Elevated landslide signal', Severe: 'Strong landslide signal', Extreme: 'Very strong landslide signal' },
    wildfire: { Low: 'Limited fire-weather signal', Moderate: 'Watch drying conditions', High: 'Elevated fire-weather signal', Severe: 'Strong fire-weather signal', Extreme: 'Very strong fire-weather signal' },
  }
  return map[hazard]?.[level.label] || `${level.label} ${hazard} signal`
}

/**
 * Compute the ATLAS hazard index for one hazard.
 * @returns a fully transparent assessment object. `index` is NOT a probability.
 */
export function computeHazardRisk(hazardId, weather, location, now = new Date()) {
  const hazard = HAZARDS.find((h) => h.id === hazardId) || HAZARDS[0]
  if (!weather) return null
  const live = weather.meta?.dataMode === 'live' && !weather.meta?.isSynthetic
  const src = sourcesFor(weather)
  const win = getWindows(weather)
  const factors = FACTOR_BUILDERS[hazard.id](weather, location, win, src).map((f) => ({
    ...f,
    note: relabelNote(f.note, live),
  }))

  const available = factors.filter((f) => f.available)
  const coverage = available.reduce((a, f) => a + f.weight, 0)
  const availableWeight = coverage || 1
  const index = Math.round(
    clamp(
      available.reduce((a, f) => a + f.score * f.weight, 0) / availableWeight,
      0,
      100,
    ),
  )
  factors.forEach((f) => {
    f.contribution = f.available ? Math.round((f.score * f.weight * 100) / availableWeight) : 0
  })

  const level = riskLevel(index)
  const drivers = [...available].sort((a, b) => b.score * b.weight - a.score * a.weight).slice(0, 3)
  const missing = factors.filter((f) => !f.available)

  const reasons = drivers.map((f) => `${REASON_TEXT[f.key]?.(f) || f.label} — ${f.score}/100 on this input.`)
  if (missing.length) {
    reasons.push(`${missing.map((m) => m.label).join(', ')} ${missing.length > 1 ? 'are' : 'is'} unavailable, so input coverage is ${Math.round(coverage * 100)}%.`)
  }

  const periodEnd = new Date(new Date(now).getTime() + hazard.periodHours * 3600000)
  const confidenceLevel = coverage >= 0.85 ? 'Moderate' : coverage >= 0.7 ? 'Low' : 'Very low'

  return {
    hazard: hazard.id,
    hazardLabel: hazard.label,
    index,
    level,
    headline: headlineFor(hazard.id, level),
    summary: buildSummary(hazard.id, level, missing.length, coverage),
    isProbability: false,
    calibrated: false,
    operationalUse: false,
    confidence: {
      level: confidenceLevel,
      score: Math.round(coverage * 100),
      basis: 'Provisional confidence from input coverage and proxy reliance. The index has not been calibrated against observed outcomes.',
      calibrated: false,
    },
    coveragePct: Math.round(coverage * 100),
    factors,
    drivers,
    reasons,
    missingInputs: missing.map((m) => ({ label: m.label, note: m.note, source: m.source })),
    assessmentPeriod: { from: new Date(now).toISOString(), to: periodEnd.toISOString(), hours: hazard.periodHours },
    dataFreshness: weather.meta?.observedAt || null,
    dataMode: weather.meta?.dataMode || 'demo',
    generatedAt: new Date(now).toISOString(),
    methodology: 'ATLAS composite hazard index v0.9 — rule-based weighted factors, renormalised over available inputs. Uncalibrated.',
    disclaimer: RISK_DISCLAIMER,
    inputs: hazard.inputs,
    limitations: [...hazard.limitations, ...(weather.meta?.limitations || [])],
  }
}

function buildSummary(hazardId, level, missingCount, coverage) {
  const lead =
    level.label === 'Low'
      ? 'Only a limited weather-driven signal is present in the available inputs.'
      : level.label === 'Moderate'
        ? 'Some contributing weather factors are present, but they do not establish an emergency.'
        : level.label === 'High'
          ? 'Several available factors point to elevated hazard potential.'
          : 'Multiple available factors indicate strong hazard potential in this rule-based index.'
  const tail =
    hazardId === 'flood'
      ? ' River levels and catchment hydrology are not connected, so flood extent and timing cannot be confirmed.'
      : hazardId === 'cyclone'
        ? ' No official storm-track or intensity advisory is connected; this is not a cyclone forecast.'
        : hazardId === 'thunderstorm'
          ? ' Radar and lightning detection are not connected; local storm cells cannot be identified.'
          : hazardId === 'heatwave'
            ? ' This is not an official heatwave declaration and does not apply IMD district criteria.'
            : hazardId === 'landslide'
              ? ' Slope stability and geology are not modelled; local terrain can differ sharply.'
              : ' Satellite hotspots and fuel moisture are not connected; this does not indicate an active fire.'
  return `${lead} ${missingCount ? `Input coverage is ${Math.round(coverage * 100)}%. ` : ''}${tail}`
}

/** All six hazard indices for the current weather bundle. */
export function computeAllRisks(weather, location, now = new Date()) {
  return HAZARDS.map((h) => computeHazardRisk(h.id, weather, location, now))
}

export function overallRisk(risks) {
  if (!risks?.length) return null
  const sorted = [...risks].sort((a, b) => b.index - a.index)
  return sorted[0]
}
