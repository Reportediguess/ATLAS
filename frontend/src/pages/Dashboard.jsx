import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowUpRight,
  BellRing,
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSun,
  Compass,
  Droplets,
  Eye,
  FileText,
  Gauge,
  History,
  MapPin,
  RefreshCw,
  ShieldAlert,
  Siren,
  Sparkles,
  Sun,
  Thermometer,
  Users,
  Waves,
  Wind,
  Zap,
} from 'lucide-react'
import { PageHeader } from '../components/ui/PageHeader'
import { Panel, PanelHeader } from '../components/ui/Panel'
import { KpiTile, MetricCard, TinyStat } from '../components/ui/MetricCard'
import { Badge, DataTag, SeverityBadge, StatusDot } from '../components/ui/Badge'
import { Button, IconButton } from '../components/ui/Button'
import { RiskGauge, ProgressBar, FactorBar } from '../components/ui/Progress'
import { WeatherTrendChart, ForecastWeekChart } from '../components/charts/WeatherTrendChart'
import { WindCompass } from '../components/charts/WindCompass'
import { AtlasMap } from '../components/map/AtlasMap'
import { Skeleton } from '../components/ui/EmptyState'
import { InfoNote } from '../components/ui/EmptyState'
import { HazardIcon } from '../components/ui/HazardIcon'
import { useData } from '../context/DataContext'
import { useLocation } from '../context/LocationContext'
import { useChat } from '../context/ChatContext'
import { resolveAssistantStatus } from '../lib/assistantStatus'
import { useAuth } from '../context/AuthContext'
import { generateWeather } from '../data/weather'
import { computeHazardRisk } from '../lib/risk'
import { LOCATION_CATALOGUE } from '../data/locations'
import { fmtDate, fmtDateTime, fmtShortDay, fmtTime, relativeTime } from '../lib/utils'
import { RISK_DISCLAIMER } from '../data/hazards'
import { useSettings } from '../context/SettingsContext'

const CONDITION_ICON = {
  Clear: Sun,
  'Mostly clear': Sun,
  'Partly cloudy': CloudSun,
  Overcast: Cloud,
  'Light rain': CloudDrizzle,
  Rain: CloudRain,
  'Heavy rain': CloudRain,
  Thunderstorm: CloudLightning,
  Fog: CloudFog,
}

const RISK_TONE = { green: 'green', cyan: 'cyan', amber: 'amber', red: 'red', violet: 'violet' }

function Loading() {
  return (
    <div className="grid gap-3 lg:grid-cols-12">
      <Skeleton className="h-56 lg:col-span-7" />
      <Skeleton className="h-56 lg:col-span-5" />
      <Skeleton className="h-28 lg:col-span-12" />
      <Skeleton className="h-64 lg:col-span-8" />
      <Skeleton className="h-64 lg:col-span-4" />
    </div>
  )
}

export default function Dashboard() {
  const { weather, risks, topRisk, alerts, loading, fetching, refresh, dataMode, connection, weatherStatus, engineStatus, error } = useData()
  const { location, setLocation } = useLocation()
  const { openPanel, browserModel } = useChat()
  const assistantStatus = resolveAssistantStatus({ connection, engineStatus, browserModel })
  const aiLabel = assistantStatus.label
  const aiTone = assistantStatus.tone
  const { user } = useAuth()
  const { settings } = useSettings()
  const navigate = useNavigate()
  const [overlays, setOverlays] = useState({ risk: false, warnings: true, historical: false, volunteers: false })

  const riskZones = useMemo(() => {
    const now = new Date()
    return LOCATION_CATALOGUE.slice(0, 20).map((loc) => {
      const w = generateWeather(loc, now)
      const risk = computeHazardRisk('flood', w, loc, now)
      return { location: loc, risk }
    })
  }, [])

  const toggleOverlay = (id) => setOverlays((prev) => ({ ...prev, [id]: !prev[id] }))

  if (loading && !weather) {
    return (
      <div>
        <PageHeader eyebrow="Command centre" title="Weather intelligence" description="Loading demonstration weather context…" />
        <Loading />
      </div>
    )
  }

  if (!weather) {
    return (
      <div>
        <PageHeader eyebrow="Command centre" title="Weather intelligence" />
        <InfoNote variant="danger" title="Weather context unavailable">
          The weather bundle could not be prepared. Try refreshing. No live data is being claimed.
        </InfoNote>
      </div>
    )
  }

  const c = weather.current
  const meta = weather.meta || {}
  const ConditionIcon = CONDITION_ICON[c.condition] || CloudSun
  const hourly = weather.hourly || []
  const daily = weather.daily || []
  const isLive = meta.dataMode === 'live' && !meta.isSynthetic
  const currentTag = isLive ? 'live-current' : 'synthetic-observation'
  const forecastTag = isLive ? 'forecast' : 'synthetic-forecast'
  const lastUpdated = meta.fetchedAt || meta.observedAt
  const sumRain = (rows) => {
    const values = (rows || [])
      .map((row) => row.rainfallMm)
      .filter((value) => value != null && Number.isFinite(Number(value)))
    return values.length ? values.reduce((total, value) => total + Number(value), 0) : null
  }
  const rain24 = sumRain(hourly.slice(0, 24))
  const rain48 = sumRain(hourly)
  const rain7d = sumRain(daily)
  const peakRain = hourly.slice(0, 24).reduce((best, h) => {
    if (h.rainfallMm == null) return best
    return best == null ? Number(h.rainfallMm) : Math.max(best, Number(h.rainfallMm))
  }, null)
  const fmtTemp = (value) => (value == null ? '—' : Math.round(value))
  const fmtRain = (value) => (value == null ? '—' : Number(value).toFixed(1))
  const topAlerts = alerts.slice(0, 3)
  const usingDevice = location?.source === 'device'
  const forecastDescription = isLive
    ? 'Open-Meteo model forecast steps. Current conditions are model-based, not station observations.'
    : 'First two hourly steps are labelled as demonstration observations; the remainder are synthetic forecast steps.'

  return (
    <div>
      <PageHeader
        eyebrow="Command centre · weather intelligence"
        title="Weather intelligence"
        description={`Context for ${location?.name}, ${location?.state}. Observations, forecasts and estimates are labelled separately; this screen is not an official warning.`}
        tags={
          <>
            <DataTag kind={dataMode} />
            <Badge
              tone={
                connection === 'offline' ? 'red' : connection === 'reconnecting' ? 'amber' : connection === 'online' ? 'green' : 'muted'
              }
              dot
            >
              {connection === 'online'
                ? 'Backend online'
                : connection === 'reconnecting'
                  ? 'Backend reconnecting'
                  : connection === 'checking'
                    ? 'Checking backend'
                    : 'Backend offline'}
            </Badge>
            <Badge
              tone={weatherStatus === 'live' ? 'green' : weatherStatus === 'demo' ? 'amber' : weatherStatus === 'checking' ? 'muted' : 'red'}
              dot
            >
              {weatherStatus === 'live'
                ? 'Live provider'
                : weatherStatus === 'demo'
                  ? 'Synthetic demo'
                  : weatherStatus === 'checking'
                    ? 'Weather checking'
                    : 'Weather unavailable'}
            </Badge>
            <Badge
              tone={aiTone}
              dot
            >
              {aiLabel}
            </Badge>
          </>
        }
        actions={
          <>
            <div className="hidden items-center gap-2 rounded-lg border border-white/[0.07] bg-white/[0.025] px-2.5 py-1.5 sm:flex">
              <MapPin size={12} className="text-atlas-cyan" />
              <div>
                <p className="text-[10px] font-medium leading-none text-slate-200">{location?.name}</p>
                <p className="mt-1 text-[8px] uppercase tracking-[0.08em] text-atlas-faint">
                  {location?.lat?.toFixed(2)}°N {location?.lon?.toFixed(2)}°E · {usingDevice ? 'device' : 'manual'}
                </p>
              </div>
            </div>
            <Button size="sm" variant="danger" icon={Siren} onClick={() => navigate('/app/sos')} className="shadow-[0_0_22px_-6px_rgba(240,68,82,0.85)]">
              SOS
            </Button>
            <Button size="sm" variant="secondary" icon={RefreshCw} onClick={refresh} loading={fetching}>
              Refresh
            </Button>
            <Button size="sm" variant="primary" icon={FileText} onClick={() => navigate('/app/reports')}>
              Report
            </Button>
          </>
        }
      />

      {error?.message && (
        <div className="mb-3">
          <InfoNote variant="warning" title={isLive ? 'Weather source notice' : 'Demonstration weather'}>
            {error.message}
            {meta.attribution && (
              <>
                {' '}
                <a href={meta.attributionUrl || 'https://open-meteo.com/'} target="_blank" rel="noreferrer" className="text-atlas-cyan hover:underline">
                  {meta.attribution}
                </a>
                .
              </>
            )}
          </InfoNote>
        </div>
      )}

      <div className="grid gap-3 xl:grid-cols-12">
        {/* Current conditions */}
        <Panel className="xl:col-span-7">
          <div className="relative overflow-hidden p-4 sm:p-5">
            <div className="pointer-events-none absolute right-0 top-0 h-40 w-40 rounded-full bg-atlas-cyan/[0.07] blur-3xl" aria-hidden="true" />
            <div className="relative flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-atlas-muted">Current conditions</p>
                  <DataTag kind={currentTag} />
                </div>
                <div className="mt-2 flex items-end gap-3">
                  <span className="num text-[56px] font-semibold leading-none tracking-tight text-white">{c.tempC ?? '—'}</span>
                  <div className="mb-2">
                    <span className="text-sm font-medium text-atlas-muted">°C</span>
                    <p className="mt-1 flex items-center gap-1 text-[10.5px] text-atlas-muted">
                      <Thermometer size={11} /> feels {c.feelsLikeC ?? '—'}°C
                    </p>
                  </div>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <ConditionIcon size={17} className="text-atlas-cyan" />
                  <p className="text-[12px] font-medium text-slate-200">{c.condition}</p>
                  <span className="text-atlas-faint">·</span>
                  <p className="text-[10px] text-atlas-faint">{meta.observationType || (isLive ? 'Provider model current conditions' : 'Synthetic demonstration observation')}</p>
                </div>
              </div>
              <div className="flex flex-col items-end gap-2">
                <WindCompass degrees={c.windDirDeg} speed={c.windKph} gust={c.gustKph} size={116} />
              </div>
            </div>

            <div className="relative mt-4 grid grid-cols-2 gap-2 border-t border-white/[0.06] pt-3 sm:grid-cols-4">
              <TinyStat label="Rain now" value={c.rainfallMm ?? '—'} unit="mm/h" />
              <TinyStat label="Humidity" value={c.humidityPct ?? '—'} unit="%" />
              <TinyStat label="Pressure" value={c.pressureHpa ?? '—'} unit="hPa" />
              <TinyStat label="Visibility" value={c.visibilityKm ?? '—'} unit="km" />
              <TinyStat label="Cloud cover" value={c.cloudCoverPct ?? '—'} unit="%" />
              <TinyStat label="Precip. chance" value={c.precipProbPct ?? '—'} unit="%" />
              <TinyStat label="UV index" value={c.uvIndex ?? '—'} />
              <TinyStat label="CAPE (est.)" value={c.capeJkg == null ? '—' : Math.round(c.capeJkg)} unit="J/kg" tone="amber" />
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-white/[0.06] pt-2.5 text-[9px] text-atlas-faint">
              <span>Last successful update {relativeTime(lastUpdated)}</span>
              <span className="mono">{fmtDateTime(lastUpdated)}</span>
              <span>{meta.source?.name || 'ATLAS synthetic generator'}</span>
              {meta.cache?.hit && <span>Cached {meta.cache.ageSeconds ?? 0}s</span>}
              {settings.showDataTimestamps && meta.generatedAt && <span>Requested {fmtTime(meta.generatedAt)}</span>}
              {meta.attribution && (
                <a href={meta.attributionUrl || 'https://open-meteo.com/'} target="_blank" rel="noreferrer" className="text-atlas-cyan hover:underline">
                  {meta.attribution}
                </a>
              )}
            </div>
          </div>
        </Panel>

        {/* Top hazard */}
        <Panel className="xl:col-span-5">
          <PanelHeader
            title="Hazard signal"
            eyebrow="ATLAS composite index"
            icon={ShieldAlert}
            tag={<DataTag kind="estimate" />}
            description="Not a probability, return period or official warning."
            actions={
              <Link to="/app/risk" className="flex items-center gap-1 rounded-md px-1.5 py-1 text-[9.5px] text-atlas-muted hover:bg-white/5 hover:text-atlas-cyan">
                Explain <ArrowUpRight size={10} />
              </Link>
            }
          />
          {topRisk ? (
            <div className="p-4">
              <div className="flex flex-wrap items-center justify-center gap-4 sm:justify-start">
                <RiskGauge value={topRisk.index} tone={RISK_TONE[topRisk.level.tone] || 'cyan'} level={topRisk.level.label} size={176} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <HazardIcon name={topRisk.hazard} size={17} className="text-atlas-cyan" />
                    <h3 className="text-[14px] font-semibold text-white">{topRisk.hazardLabel}</h3>
                    <SeverityBadge severity={topRisk.level.label === 'Low' ? 'green' : topRisk.level.label === 'Moderate' ? 'yellow' : topRisk.level.label === 'High' ? 'orange' : 'red'} />
                  </div>
                  <p className="mt-1.5 text-[10.5px] leading-relaxed text-atlas-muted">{topRisk.headline}. {topRisk.summary}</p>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    <Badge tone="violet" dot>Coverage {topRisk.coveragePct}%</Badge>
                    <Badge tone="amber">Confidence {topRisk.confidence.level.toLowerCase()}</Badge>
                    <Badge tone="muted">Not probability</Badge>
                  </div>
                </div>
              </div>
              <div className="mt-3 border-t border-white/[0.06] pt-2">
                <p className="label-xs mb-1">Largest available contributors</p>
                {(topRisk.drivers || []).slice(0, 3).map((f) => (
                  <FactorBar key={f.key} label={f.label} value={f.display} score={f.score} weight={f.weight} tone={f.score > 66 ? 'amber' : 'cyan'} />
                ))}
                {(topRisk.missingInputs || []).length > 0 && (
                  <p className="mt-1 text-[9px] leading-relaxed text-atlas-amber/80">
                    Missing: {topRisk.missingInputs.map((m) => m.label).join(', ')}. Coverage is reduced rather than imputed.
                  </p>
                )}
              </div>
              <button onClick={() => openPanel(`Explain the ${topRisk.hazardLabel.toLowerCase()} risk index for ${location?.name}.`)} className="mt-2 flex w-full items-center justify-between rounded-lg border border-white/[0.07] bg-white/[0.025] px-2.5 py-1.5 text-[9.5px] text-atlas-muted hover:border-atlas-cyan/25 hover:text-atlas-cyan">
                <span className="flex items-center gap-1.5"><Sparkles size={11} /> Ask ATLAS AI to explain this index</span>
                <span>→</span>
              </button>
            </div>
          ) : (
            <p className="p-4 text-xs text-atlas-muted">No hazard assessment available.</p>
          )}
        </Panel>

        {/* KPI row */}
        <div className="grid gap-3 sm:grid-cols-2 xl:col-span-12 xl:grid-cols-4">
          <KpiTile label="Rain next 24h" value={rain24 == null ? '—' : rain24.toFixed(1)} unit="mm" icon={Droplets} tone="blue" sub="Sum of 24 hourly steps" tag={<DataTag kind={forecastTag} />} />
          <KpiTile label="Rain next 48h" value={rain48 == null ? '—' : rain48.toFixed(1)} unit="mm" icon={Waves} tone="violet" sub={`7-day total ${rain7d == null ? '—' : rain7d.toFixed(0)} mm`} tag={<DataTag kind={forecastTag} />} />
          <KpiTile label="Wind / gusts" value={c.windKph ?? '—'} unit="km/h" icon={Wind} tone="cyan" sub={`Gusts to ${c.gustKph ?? '—'} km/h · ${c.windDirCompass ?? '—'}`} tag={<DataTag kind={currentTag} />} />
          <KpiTile
            label="Active sample bulletins"
            value={alerts.filter((a) => a.severity === 'red' || a.severity === 'orange').length}
            unit={`of ${alerts.length}`}
            icon={BellRing}
            tone="amber"
            sub="Demonstration warnings only"
            tag={<DataTag kind="demo" />}
          />
        </div>

        {/* Hourly chart */}
        <Panel className="xl:col-span-8">
          <PanelHeader
            title="48-hour outlook"
            eyebrow="Hourly temperature and rainfall"
            icon={CloudSun}
            tag={<DataTag kind={forecastTag} />}
            description={forecastDescription}
            actions={<Link to="/app/forecasts" className="text-[9.5px] text-atlas-muted hover:text-atlas-cyan">Detailed forecast →</Link>}
          />
          <div className="p-3 pt-2">
            <WeatherTrendChart hourly={hourly} mode="combined" height={212} />
            <div className="mt-1 flex items-center justify-between text-[9px] text-atlas-faint">
              <span>Time in IST · {isLive ? 'Open-Meteo model forecast' : 'synthetic values'}</span>
              <span>Peak rain hour {peakRain == null ? '—' : peakRain.toFixed(1)} mm</span>
            </div>
          </div>
        </Panel>

        {/* Sample bulletins */}
        <Panel className="xl:col-span-4">
          <PanelHeader title="Sample bulletins" eyebrow="Alert centre" icon={BellRing} tag={<DataTag kind="demo" />} actions={<Link to="/app/alerts" className="text-[9.5px] text-atlas-muted hover:text-atlas-cyan">All →</Link>} />
          <div className="divide-y divide-white/[0.045]">
            {topAlerts.map((a) => (
              <Link key={a.id} to="/app/alerts" className="block px-3.5 py-2.5 transition-colors hover:bg-white/[0.03]">
                <div className="flex items-start justify-between gap-2">
                  <p className="line-clamp-2 text-[11px] font-medium leading-snug text-slate-200">{a.title}</p>
                  <SeverityBadge severity={a.severity} />
                </div>
                <p className="mt-1 flex items-center gap-1.5 text-[9px] text-atlas-faint">
                  <MapPin size={9} /> {a.region} · {relativeTime(a.issuedAt)}
                </p>
              </Link>
            ))}
          </div>
          <div className="border-t border-white/[0.055] px-3 py-2">
            <p className="flex items-start gap-1.5 text-[8.5px] leading-relaxed text-atlas-faint">
              <ShieldAlert size={10} className="mt-0.5 shrink-0 text-atlas-amber/70" />
              Sample bulletins are not IMD/NDMA warnings and do not create person-level requests.
            </p>
          </div>
        </Panel>

        {/* 7-day */}
        <Panel className="xl:col-span-7">
          <PanelHeader title="Seven-day outlook" eyebrow="Daily range and rainfall" icon={CloudSun} tag={<DataTag kind={forecastTag} />} description={isLive ? 'Open-Meteo daily minimum and maximum temperatures with precipitation totals.' : 'Minimum and maximum synthetic temperatures with daily rainfall.'} />
          <div className="p-3">
            <ForecastWeekChart daily={daily} height={196} />
            <div className="mt-2 grid grid-cols-7 gap-1">
              {daily.map((d, i) => (
                <div key={d.date} className={`rounded-md border px-1 py-1.5 text-center ${i === 0 ? 'border-atlas-cyan/25 bg-atlas-cyan/[0.05]' : 'border-white/[0.055] bg-white/[0.02]'}`}>
                  <p className="text-[8px] uppercase tracking-[0.08em] text-atlas-faint">{i === 0 ? 'Today' : fmtShortDay(d.date).split(',')[0]}</p>
                  <p className="num mt-0.5 text-[10px] text-slate-200">{fmtTemp(d.maxC)}°<span className="text-atlas-faint">/{fmtTemp(d.minC)}°</span></p>
                  <p className="mono mt-0.5 text-[8px] text-atlas-blue">{fmtRain(d.rainfallMm)}</p>
                </div>
              ))}
            </div>
          </div>
        </Panel>

        {/* Map preview */}
        <Panel className="xl:col-span-5">
          <PanelHeader title="Regional context" eyebrow="Weather map preview" icon={MapPin} tag={<DataTag kind="demo" />} actions={<Link to="/app/map" className="text-[9.5px] text-atlas-muted hover:text-atlas-cyan">Open map →</Link>} />
          <div className="p-2">
            <AtlasMap
              className="h-[260px] rounded-lg"
              selectedLocation={location}
              onSelectLocation={(loc) => setLocation(loc, 'map')}
              overlays={overlays}
              onToggleOverlay={toggleOverlay}
              riskZones={riskZones}
              alerts={alerts}
              showLayerControl
              showLegend
              scrollWheelZoom={false}
            />
          </div>
        </Panel>

        {/* All hazards */}
        <Panel className="xl:col-span-8">
          <PanelHeader title="All hazard signals" eyebrow="Transparent index" icon={Gauge} tag={<DataTag kind="estimate" />} description={RISK_DISCLAIMER} actions={<Link to="/app/risk" className="text-[9.5px] text-atlas-muted hover:text-atlas-cyan">Open risk workspace →</Link>} />
          <div className="grid gap-2 p-3 sm:grid-cols-2 lg:grid-cols-3">
            {risks.map((r) => (
              <button
                key={r.hazard}
                onClick={() => navigate('/app/risk')}
                className="group rounded-lg border border-white/[0.06] bg-[#07111f]/70 p-2.5 text-left transition-colors hover:border-atlas-cyan/20 hover:bg-[#0a1829]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5">
                    <HazardIcon name={r.hazard} size={13} className="text-atlas-faint group-hover:text-atlas-cyan" />
                    <span className="text-[10.5px] font-medium text-slate-200">{r.hazardLabel}</span>
                  </span>
                  <span className="num text-[13px] font-semibold text-white">{r.index}<span className="text-[8px] text-atlas-faint">/100</span></span>
                </div>
                <div className="mt-1.5">
                  <ProgressBar value={r.index} tone={RISK_TONE[r.level.tone] || 'cyan'} height="h-1" />
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[8.5px] text-atlas-faint">
                  <span>{r.level.label}</span>
                  <span>coverage {r.coveragePct}%</span>
                </div>
              </button>
            ))}
          </div>
          <div className="border-t border-white/[0.055] px-3 py-2">
            <p className="flex items-start gap-1.5 text-[8.5px] leading-relaxed text-atlas-faint">
              <Zap size={10} className="mt-0.5 shrink-0 text-atlas-violet/70" />
              Earthquakes are excluded. Seismic hazard cannot be predicted from weather variables; see historical events and NCS guidance.
            </p>
          </div>
        </Panel>

        {/* Quick actions */}
        <Panel className="xl:col-span-4">
          <PanelHeader title="Fast actions" eyebrow="Response" icon={Siren} />
          <div className="space-y-1.5 p-3">
            {[
              { to: '/app/sos', icon: Siren, label: 'Emergency SOS', note: 'Offline-first request with 112 dialler', tone: 'text-atlas-red', border: 'border-atlas-red/20 bg-atlas-red/[0.04]' },
              { to: '/app/alerts', icon: BellRing, label: 'Alert centre', note: 'Sample bulletins and workflow', tone: 'text-atlas-amber', border: 'border-white/[0.06]' },
              { to: '/app/volunteers', icon: Users, label: user?.role === 'volunteer' ? 'Volunteer desk' : 'Volunteer network', note: 'Assistance requests and skills', tone: 'text-atlas-cyan', border: 'border-white/[0.06]' },
              { to: '/app/historical', icon: History, label: 'Historical replay', note: 'Documented events with sources', tone: 'text-atlas-violet', border: 'border-white/[0.06]' },
            ].map((a) => (
              <Link key={a.to} to={a.to} className={`flex items-center gap-2.5 rounded-lg border px-2.5 py-2 transition-colors hover:border-white/15 hover:bg-white/[0.035] ${a.border}`}>
                <span className={`grid h-7 w-7 place-items-center rounded-md border border-white/[0.07] bg-white/[0.03] ${a.tone}`}>
                  <a.icon size={13} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[10.5px] font-medium text-slate-200">{a.label}</span>
                  <span className="block truncate text-[8.5px] text-atlas-faint">{a.note}</span>
                </span>
                <ArrowUpRight size={11} className="text-atlas-faint" />
              </Link>
            ))}
            <button
              onClick={() => openPanel(`What should I prepare for in ${location?.name} given today's demonstration weather and risk signals?`)}
              className="mt-1 flex w-full items-center gap-2.5 rounded-lg border border-atlas-cyan/20 bg-atlas-cyan/[0.045] px-2.5 py-2 text-left hover:border-atlas-cyan/35"
            >
              <span className="grid h-7 w-7 place-items-center rounded-md border border-atlas-cyan/20 bg-atlas-cyan/[0.08] text-atlas-cyan">
                <Sparkles size={13} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[10.5px] font-medium text-slate-100">Ask ATLAS AI</span>
                <span className="block truncate text-[8.5px] text-atlas-faint">Grounded in this demo context</span>
              </span>
              <ArrowUpRight size={11} className="text-atlas-cyan" />
            </button>
          </div>
        </Panel>
      </div>

      <div className="mt-3">
        <InfoNote variant="warning" title="How to read this screen">
          Current conditions and forecasts come from Open-Meteo when the header says “Live provider”; Open-Meteo current conditions are model-based, not station observations. Otherwise the values are synthetic demonstration samples. The hazard index is a rule-based composite that renormalises over available inputs; coverage below 100% means some factors are missing. Neither is an official observation, forecast or warning. Follow IMD, NDMA, CWC and district authorities for real decisions.
        </InfoNote>
      </div>
    </div>
  )
}
