/**
 * ATLAS AI — local demo assistant (fallback).
 *
 * This is a deterministic, context-grounded rule-based responder. It is used only
 * when the backend AI service is unavailable. The UI labels the engine clearly:
 * it is NOT a generative model and must not be represented as one.
 *
 * The backend exposes the same contract with an optional LLM adapter; see
 * backend/app/services/ai_service.py.
 */

import { HAZARDS, RISK_DISCLAIMER } from '../data/hazards'
import { EMERGENCY_GUIDES, EMERGENCY_LIMITS } from '../data/guides'
import { DEMO_ALERTS } from '../data/alerts'
import { HISTORICAL_EVENTS } from '../data/disasters'
import { windBand, fmtNumber } from './utils'

const has = (text, words) => words.some((w) => text.includes(w))

// Risk summaries may carry `level` as a label string or as `{ label }`.
const levelText = (level) => (typeof level === 'string' ? level : level?.label || '—')
const riskFactors = (risk) => risk?.factors || risk?.topFactors || risk?.drivers || []

const HINDI = {
  demoNote: 'यह उत्तर डैशबोर्ड डेटा और निर्धारित सुरक्षा मार्गदर्शन से बनाया गया है — यह वास्तविक जनरेटिव एआई मॉडल नहीं है।',
  floodRisk: 'बाढ़ जोखिम सूचकांक',
  notProbability: 'यह 0–100 का असंशोधित (uncalibrated) संयुक्त सूचकांक है, संभाव्यता (probability) नहीं।',
  drivers: 'मुख्य कारक',
  coverage: 'उपलब्ध इनपुट कवरेज',
  riverMissing: 'नदी जलस्तर (CWC गेज) डेटा उपलब्ध नहीं है, इसलिए बाढ़ की सीमा और समय की पुष्टि नहीं हो सकती।',
  official: 'आधिकारिक चेतावनी के लिए IMD, NDMA, CWC और जिला प्रशासन पर भरोसा करें।',
  precautions: 'सावधानियाँ',
  current: 'वर्तमान स्थिति',
  wind: 'हवा की गति',
  rain: 'बारिश',
  temp: 'तापमान',
  humidity: 'आर्द्रता',
  warning: 'चेतावनी',
  demoAlerts: 'सभी अलर्ट डेमो नमूने हैं, आधिकारिक चेतावनी नहीं।',
  sos: 'आपातकाल में 112 पर कॉल करें। ऑफ़लाइन SOS आपके डिवाइस में सुरक्षित रहता है और कनेक्टिविटी लौटने पर भेजने का प्रयास होता है।',
  noGuarantee: 'बिना संचार कनेक्शन के वॉलंटियर तक संदेश पहुँचने की गारंटी नहीं है।',
}

function pickHazard(message, risks) {
  const t = message.toLowerCase()
  if (has(t, ['flood', 'rain', 'बाढ़', 'बारिश', 'badh', 'paani'])) return 'flood'
  if (has(t, ['cyclone', 'storm', 'तूफान', 'चक्रवात', 'toofan'])) return 'cyclone'
  if (has(t, ['thunder', 'lightning', 'बिजली', 'गरज'])) return 'thunderstorm'
  if (has(t, ['heat', 'hot', 'गर्मी', 'लू', 'loop'])) return 'heatwave'
  if (has(t, ['landslide', 'भूस्खलन', 'धसान'])) return 'landslide'
  if (has(t, ['fire', 'wildfire', 'आग', 'जंगल'])) return 'wildfire'
  if (risks?.length) {
    // If the user asks a generic risk question, use the highest current index.
    return risks.slice().sort((a, b) => b.index - a.index)[0].hazard
  }
  return 'flood'
}

function riskAnswer(hazardId, { location, weather, risks }, hindi) {
  const risk = risks?.find((r) => r.hazard === hazardId)
  const hazard = HAZARDS.find((h) => h.id === hazardId)
  if (!risk || !hazard) {
    return hindi
      ? `इस स्थान के लिए ${hazard?.label || 'जोखिम'} का आकलन अभी उपलब्ध नहीं है। ${HINDI.official}`
      : `A ${hazard?.label || 'hazard'} assessment is not available for this location right now. Follow official IMD and district guidance.`
  }
  const top = riskFactors(risk).slice(0, 3)
  if (hindi) {
    return [
      `${location?.name || 'इस स्थान'} के लिए ${hazard.label} जोखिम सूचकांक ${risk.index}/100 है — स्तर "${levelText(risk.level)}"।`,
      `${HINDI.notProbability} मॉडल अंशांकित नहीं है और यह आधिकारिक चेतावनी नहीं है।`,
      top.length ? `${HINDI.drivers}: ${top.map((f) => `${f.label} ${f.display}`).join('; ')}।` : '',
      `${HINDI.coverage}: ${risk.coveragePct}%। ${['flood', 'cyclone', 'landslide'].includes(hazardId) ? HINDI.riverMissing : ''}`,
      `${HINDI.official}`,
    ].filter(Boolean).join('\n\n')
  }
  return [
    `The ${hazard.label.toLowerCase()} risk index for ${location?.name || 'this location'} is ${risk.index}/100 — "${levelText(risk.level)}" on the ATLAS composite index.`,
    `This is an uncalibrated 0–100 index, not a probability. It has not been validated against observed outcomes${risk.coveragePct < 100 ? `, and input coverage is ${risk.coveragePct}%` : ''}.`,
    top.length
      ? `The largest contributors in the available data are: ${top.map((f) => `${f.label.toLowerCase()} (${f.display}, ${f.score}/100)`).join('; ')}.`
      : '',
    risk.summary,
    `What to do: ${safetyLine(hazardId)}`,
    RISK_DISCLAIMER,
  ]
    .filter(Boolean)
    .join('\n\n')
}

function safetyLine(id) {
  const map = {
    flood: 'move to higher ground early, avoid moving water, and follow evacuation orders.',
    cyclone: 'shelter in a sturdy building, stay away from the coast, and wait for the all-clear.',
    thunderstorm: 'go indoors when thunder is heard and avoid open ground and isolated trees.',
    heatwave: 'avoid afternoon outdoor exertion, drink water regularly, and check on vulnerable people.',
    landslide: 'evacuate steep slopes during prolonged rain and follow local warnings.',
    wildfire: 'avoid dry vegetation and open flames, and follow fire-service instructions.',
  }
  return map[id] || 'follow official guidance and call 112 for immediate danger.'
}

function weatherAnswer({ location, weather }, hindi) {
  if (!weather) {
    return hindi ? 'मौसम डेटा अभी उपलब्ध नहीं है।' : 'Weather data is not available right now.'
  }
  const c = weather.current || {}
  const live = weather.meta?.dataMode === 'live' && !weather.meta?.isSynthetic
  const source = weather.meta?.source?.name || (live ? 'Open-Meteo' : 'the ATLAS synthetic demo generator')
  const value = (v) => (v == null ? '—' : v)
  if (hindi) {
    return [
      `${location?.name || 'स्थान'} में अभी ${value(c.tempC)}°C (महसूस ${value(c.feelsLikeC)}°C) है, ${c.condition || 'स्थिति अनुपलब्ध'}।`,
      `${HINDI.humidity} ${value(c.humidityPct)}%, ${HINDI.wind} ${value(c.windKph)} किमी/घंटा (${c.windDirCompass || '—'}), दबाव ${value(c.pressureHpa)} hPa, ${HINDI.rain} ${value(c.rainfallMm)} मिमी।`,
      live
        ? `${source} मॉडल डेटा; यह स्टेशन अवलोकन नहीं है। आधिकारिक चेतावनी के लिए IMD देखें।`
        : 'यह डेमो/सिंथेटिक डेटा है और वास्तविक मौसम अवलोकन नहीं है। आधिकारिक जानकारी के लिए IMD देखें।',
    ].join('\n\n')
  }
  return [
    `At ${location?.name || 'the selected location'} it is currently ${value(c.tempC)}°C (feels like ${value(c.feelsLikeC)}°C), with ${(c.condition || 'conditions unavailable').toLowerCase()}.`,
    `Humidity is ${value(c.humidityPct)}%, wind is ${value(c.windKph)} km/h from ${c.windDirCompass || '—'} (gusts ${value(c.gustKph)} km/h), pressure ${value(c.pressureHpa)} hPa, and rainfall ${value(c.rainfallMm)} mm in the latest step.`,
    live
      ? `${source} model data is in use. Current conditions are model-based, not station observations, and are not an official warning. Use IMD for official forecasts.`
      : 'This dashboard is in demonstration mode: the values are synthetic and are not real observations or forecasts. Use IMD for live weather.',
  ].join('\n\n')
}

function windAnswer({ weather }, hindi) {
  if (!weather) return hindi ? 'हवा का डेटा उपलब्ध नहीं है।' : 'Wind data is not available.'
  const c = weather.current
  const band = windBand(c.windKph)
  if (hindi) {
    return [
      `हवा ${c.windKph} किमी/घंटा (${c.windDirCompass} दिशा से) है और झोंके ${c.gustKph} किमी/घंटा तक पहुँचते हैं।`,
      `यह "${band.label}" श्रेणी में आता है। ${band.description}`,
      'निरंतर हवा और झोंके अलग होते हैं। ऊँची इमारतों, पुलों और खुले क्षेत्रों में झोंके अधिक महसूस होते हैं।',
    ].join('\n\n')
  }
  return [
    `Wind is ${c.windKph} km/h from ${c.windDirCompass} (${c.windDirDeg}°), with gusts reaching ${c.gustKph} km/h.`,
    `That places the sustained wind in the "${band.label}" band: ${band.description}`,
    `Sustained wind and gusts are different. A 40 km/h sustained wind with 65 km/h gusts can already make umbrellas unusable and bring down weak branches. For cyclones, official IMD classifications use 3-minute sustained winds, not local gusts.`,
  ].join('\n\n')
}

function rainComparison({ location, weather }, hindi) {
  const currentRain = weather?.hourly?.slice(0, 24).reduce((a, h) => a + h.rainfallMm, 0) || 0
  const candidates = HISTORICAL_EVENTS.filter((e) => ['Flood', 'Cyclone', 'Landslide'].includes(e.type))
  const sameState = candidates.filter((e) => e.state.includes(location?.state || ''))
  const event = (sameState[0] || candidates.sort((a, b) => (b.weather?.rainfallMm || 0) - (a.weather?.rainfallMm || 0))[0])
  if (hindi) {
    return [
      `${location?.name || 'इस स्थान'} में अगले 24 घंटे में लगभग ${fmtNumber(currentRain, 1)} मिमी बारिश का अनुमान है (डेमो)।`,
      event
        ? `तुलना के लिए, ${event.name} (${event.dateStart.slice(0, 4)}) में लगभग ${fmtNumber(event.weather?.rainfallMm || 0)} मिमी बारिश दर्ज/पुनर्निर्मित की गई थी। ये आँकड़े अलग अवधि और स्थान के हैं, इसलिए सीधी तुलना नहीं की जा सकती।`
        : 'ऐतिहासिक तुलना उपलब्ध नहीं है।',
      'ऐतिहासिक आँकड़े सार्वजनिक स्रोतों से हैं और अलग-अलग एजेंसियों में भिन्न हो सकते हैं। यह वर्तमान बाढ़ की भविष्यवाणी नहीं है।',
    ].join('\n\n')
  }
  return [
    `The demonstration forecast shows about ${fmtNumber(currentRain, 1)} mm of rainfall at ${location?.name || 'this location'} over the next 24 hours.`,
    event
      ? `For context, ${event.name} (${event.dateStart.slice(0, 4)}) is associated with roughly ${fmtNumber(event.weather?.rainfallMm || 0)} mm in the curated record. Those figures cover different durations, locations and measurement methods, so they cannot be compared directly as "more" or "less" dangerous.`
      : 'No comparable historical event is available in the curated sample.',
    `Rainfall alone does not determine flooding: soil moisture, terrain, drainage and river levels matter. Historical figures here are a curated demonstration sample, not a live record.`,
  ].join('\n\n')
}

function guideAnswer(hazardId, hindi) {
  const guide = EMERGENCY_GUIDES.find((g) => g.id === hazardId) || EMERGENCY_GUIDES.find((g) => g.id === 'general')
  if (hindi) {
    return [
      `${guide.title} के लिए तुरंत करें:`,
      guide.immediate.slice(0, 5).map((s, i) => `${i + 1}. ${s}`).join('\n'),
      `इनसे बचें: ${guide.avoid.slice(0, 3).join(' ')}`,
      `${HINDI.sos} ${HINDI.noGuarantee}`,
    ].join('\n\n')
  }
  return [
    `Immediate safety guidance for ${guide.title.toLowerCase()}:`,
    guide.immediate.slice(0, 6).map((s, i) => `${i + 1}. ${s}`).join('\n'),
    `Avoid: ${guide.avoid.slice(0, 3).join(' ')}`,
    `${EMERGENCY_LIMITS}`,
  ].join('\n\n')
}

function explainAssessment({ risks, location }, hindi) {
  const top = risks?.slice().sort((a, b) => b.index - a.index)[0]
  if (!top) return hindi ? 'इस समय कोई जोखिम आकलन उपलब्ध नहीं है।' : 'No risk assessment is available right now.'
  const hazard = HAZARDS.find((h) => h.id === top.hazard)
  if (hindi) {
    return [
      `सबसे ऊँचा सूचकांक ${hazard.label} का ${top.index}/100 है (${levelText(top.level)})।`,
      `यह एक नियम-आधारित भारित सूचकांक है। उपलब्ध कारकों का भार पुनः सामान्यीकृत किया जाता है; अनुपलब्ध डेटा कवरेज घटाता है।`,
      `कारक: ${riskFactors(top).map((f) => `${f.label}: ${f.available ? `${f.score}/100 (भार ${Math.round(f.weight * 100)}%)` : 'अनुपलब्ध'}`).join('; ')}।`,
      `इनपुट कवरेज ${top.coveragePct}% है। यह संभाव्यता नहीं है और सत्यापित पूर्वानुमान मॉडल नहीं है। ${HINDI.official}`,
    ].join('\n\n')
  }
  return [
    `The highest current index is ${hazard.label} at ${top.index}/100 ("${levelText(top.level)}") for ${location?.name || 'the selected location'}.`,
    `ATLAS uses a transparent rule-based composite: each factor is scored 0–100, multiplied by its weight, and renormalised across available inputs. Missing inputs reduce coverage instead of being silently filled in.`,
    `Factors: ${riskFactors(top).map((f) => `${f.label} ${f.available ? `${f.score}/100 (weight ${Math.round(f.weight * 100)}%)` : 'unavailable'}`).join('; ')}.`,
    `Input coverage is ${top.coveragePct}%. The output is an index, not a probability, and has not been calibrated or validated against outcomes. ${RISK_DISCLAIMER}`,
  ].join('\n\n')
}

function alertAnswer({ alerts }, hindi) {
  const list = alerts?.length ? alerts : DEMO_ALERTS
  if (hindi) {
    return [
      `इस समय ${list.length} डेमो बुलेटिन उपलब्ध हैं:`,
      list.map((a) => `• ${a.title} — ${a.region} (${a.severity.toUpperCase()})`).join('\n'),
      `${HINDI.demoAlerts} वास्तविक चेतावनी के लिए IMD और जिला प्रशासन देखें।`,
    ].join('\n\n')
  }
  return [
    `There ${list.length === 1 ? 'is' : 'are'} ${list.length} demonstration bulletin${list.length === 1 ? '' : 's'} in the Alert Centre:`,
    list.map((a) => `• ${a.title} — ${a.region} (${a.severity.toUpperCase()}, valid to ${new Date(a.validUntil).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })})`).join('\n'),
    `Every bulletin is a sample (not IMD/NDMA) and clearly marked. For real warnings, use IMD, NDMA, CWC and your district administration. Public warnings are separate from individual SOS requests.`,
  ].join('\n\n')
}

function sosAnswer(hindi) {
  if (hindi) {
    return [
      'SOS मॉड्यूल आपातकालीन निर्देश ऑफ़लाइन उपलब्ध रखता है और अनुरोध को IndexedDB में सुरक्षित रखता है।',
      'यदि इंटरनेट नहीं है तो स्थिति "PENDING — OFFLINE" दिखाई देगी। कनेक्टिविटी लौटने पर ATLAS भेजने का प्रयास करेगा; सर्वर पुष्टि के बाद ही SENT/ACKNOWLEDGED दिखेगा।',
      `${HINDI.noGuarantee} तत्काल खतरे में 112 पर कॉल करें।`,
    ].join('\n\n')
  }
  return [
    'The SOS module keeps emergency instructions available offline and stores each request in IndexedDB with its original timestamp.',
    'Without a connection, the request shows "PENDING — OFFLINE". ATLAS retries when connectivity returns; SENT or ACKNOWLEDGED appears only after a real backend response. Duplicate delivery is prevented with a client idempotency key.',
    `Remote volunteer notifications and calls cannot be guaranteed without a communication link. For immediate danger, call 112 using the dialler button.`,
  ].join('\n\n')
}

function defaultAnswer({ location, weather, risks }, hindi) {
  const top = risks?.slice().sort((a, b) => b.index - a.index)[0]
  if (hindi) {
    return [
      `मैं ${location?.name || 'चयनित स्थान'} के डेमो मौसम और जोखिम डेटा के आधार पर उत्तर दे सकता हूँ।`,
      top ? `अभी सबसे ऊँचा संकेत ${top.hazardLabel} का ${top.index}/100 (${levelText(top.level)}) है।` : '',
      'पूछ सकते हैं: बाढ़ जोखिम क्यों बढ़ा है? हवा की गति का क्या अर्थ है? चक्रवात में क्या सावधानी रखें?',
    ].filter(Boolean).join('\n\n')
  }
  return [
    `I can explain the demonstration weather and risk data for ${location?.name || 'the selected location'}.`,
    top ? `The highest current hazard signal is ${top.hazardLabel} at ${top.index}/100 (${levelText(top.level)}).` : '',
    `Try asking: "Why is flood risk elevated?", "What does this wind speed indicate?", "Compare this rainfall with historical events", or "What precautions should I take during a cyclone?"`,
    `This is a rule-based demonstration assistant, not a generative AI model. For live warnings, use IMD and NDMA.`,
  ].filter(Boolean).join('\n\n')
}

export function localAssistantReply({ message, language = 'en', context = {} }) {
  const hindi = language === 'hi'
  const text = (message || '').toLowerCase()
  const hazardId = pickHazard(text, context.risks)
  const wantsPrecautions = has(text, ['precaution', 'safety', 'prepare', 'protect', 'बचाव', 'सुरक्षा', 'तैयारी', 'kya karein', 'what should'])
  const wantsExplain = has(text, ['explain', 'why', 'how does', 'method', 'index', 'क्यों', 'समझाएं', 'kaise'])
  const wantsComparison = has(text, ['compare', 'historical', 'history', 'तुलना', 'इतिहास', 'past'])
  const wantsWind = has(text, ['wind', 'gust', 'हवा', 'झोंका'])
  const wantsWeather = has(text, ['temperature', 'weather now', 'humidity', 'मौसम', 'तापमान', 'current conditions'])
  const wantsAlert = has(text, ['alert', 'warning', 'advisory', 'चेतावनी', 'अलर्ट'])
  const wantsSos = has(text, ['sos', 'emergency', 'rescue', 'आपात', 'मदद'])

  let reply
  if (wantsSos && !has(text, ['flood', 'cyclone', 'heat', 'बाढ़', 'तूफान'])) reply = sosAnswer(hindi)
  else if (wantsComparison) reply = rainComparison(context, hindi)
  else if (wantsAlert) reply = alertAnswer(context, hindi)
  else if (wantsWind) reply = windAnswer(context, hindi)
  else if (wantsWeather && !wantsExplain) reply = weatherAnswer(context, hindi)
  else if (wantsPrecautions) reply = guideAnswer(hazardId === 'wildfire' ? 'fire' : hazardId, hindi)
  else if (wantsExplain) reply = explainAssessment(context, hindi)
  else if (has(text, ['flood', 'cyclone', 'heat', 'landslide', 'storm', 'rain', 'बाढ़', 'तूफान', 'गर्मी', 'बारिश'])) reply = riskAnswer(hazardId, context, hindi)
  else reply = defaultAnswer(context, hindi)

  const suggestions = hindi
    ? ['बाढ़ जोखिम क्यों बढ़ा है?', 'हवा की गति का क्या अर्थ है?', 'चक्रवात में क्या सावधानी रखें?', 'इस आकलन को समझाएं']
    : ['Why is flood risk elevated?', 'What does this wind speed indicate?', 'What precautions should I take during a cyclone?', 'Explain this risk assessment', 'Compare rainfall with historical events']

  return {
    reply,
    engine: 'demo-rule-based',
    engineLabel: 'Demo reasoning engine (rule-based)',
    isGenerative: false,
    language,
    groundedOn: [
      `Location: ${context.location?.name || 'selected location'}`,
      `Weather: ${context.weather?.meta?.dataMode === 'live' ? context.weather?.meta?.source?.name || 'live provider' : 'synthetic demo'} (${context.weather?.current?.tempC ?? '—'}°C, ${context.weather?.current?.rainfallMm ?? '—'} mm)`,
      context.risks?.length ? `Risk: ${context.risks.slice().sort((a, b) => b.index - a.index)[0].hazardLabel} index ${context.risks.slice().sort((a, b) => b.index - a.index)[0].index}/100` : 'Risk: unavailable',
    ],
    suggestions,
    disclaimer: 'Rule-based demonstration response. Not a generative model, official warning, or safety guarantee.',
  }
}
