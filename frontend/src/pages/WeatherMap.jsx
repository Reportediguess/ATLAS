import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowUpRight,
  BellRing,
  Crosshair,
  Layers,
  MapPin,
  Pin,
  ShieldAlert,
  Sparkles,
  TriangleAlert,
  Wind,
} from 'lucide-react'
import { PageHeader } from '../components/ui/PageHeader'
import { Panel, PanelHeader } from '../components/ui/Panel'
import { Badge, DataTag, SeverityBadge, StatusDot } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { ProgressBar } from '../components/ui/Progress'
import { AtlasMap } from '../components/map/AtlasMap'
import { MAP_LAYER_MAP, MAP_LAYERS, layerSummary, fieldValue } from '../components/map/field'
import { HazardIcon } from '../components/ui/HazardIcon'
import { InfoNote } from '../components/ui/EmptyState'
import { useData } from '../context/DataContext'
import { useLocation } from '../context/LocationContext'
import { LOCATION_CATALOGUE, customLocation, findLocation, nearestLocation } from '../data/locations'
import { generateWeather } from '../data/weather'
import { computeHazardRisk } from '../lib/risk'
import { useActiveBaseMap } from '../lib/useBaseMap'
import { HISTORICAL_EVENTS } from '../data/disasters'
import { cn, fmtDateTime, relativeTime } from '../lib/utils'

const RISK_TONE = { green: 'green', cyan: 'cyan', amber: 'amber', red: 'red', violet: 'violet' }

export default function WeatherMap() {
  const { location, setLocation, privacy } = useLocation()
  const { alerts, risks, topRisk, dataMode, weather, connection } = useData()
  const [layer, setLayer] = useState('temperature')
  const [overlays, setOverlays] = useState({ risk: false, warnings: true, historical: false, volunteers: false })
  const [pinned, setPinned] = useState(null)
  const activeBaseMap = useActiveBaseMap()

  const activeLayer = MAP_LAYER_MAP[layer] || MAP_LAYER_MAP.temperature

  const riskZones = useMemo(() => {
    const now = new Date()
    return LOCATION_CATALOGUE.map((loc) => ({
      location: loc,
      risk: computeHazardRisk('flood', generateWeather(loc, now), loc, now),
    }))
  }, [])

  const toggleOverlay = (id) => setOverlays((prev) => ({ ...prev, [id]: !prev[id] }))

  const centreValue = fieldValue(layer, location?.lat ?? 22, location?.lon ?? 79)
  const nearest = pinned ? nearestLocation(pinned.lat, pinned.lon) : null

  const usePinned = () => {
    if (!pinned) return
    setLocation(customLocation(pinned.lat, pinned.lon, `Pinned · near ${nearest?.name || 'point'}`), 'map')
    setPinned(null)
  }

  return (
    <div>
      <PageHeader
        eyebrow="Geospatial intelligence"
        title="Weather map"
        description="Explore an illustrative synthetic weather field, composite hazard zones, sample warning polygons and curated historical events on an OpenStreetMap base. The selected location panel uses the current weather bundle. Click any city marker or the map to change context."
        tags={
          <>
            <DataTag kind="demo" />
            <Badge tone="amber" dot>Illustrative fields</Badge>
          </>
        }
        actions={
          <Button size="sm" variant="secondary" icon={Crosshair} onClick={() => setLocation(findLocation('mumbai'), 'reset')}>
            Reset to Mumbai
          </Button>
        }
      />

      <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_330px]">
        <Panel className="overflow-hidden">
          <PanelHeader
            title={`${activeLayer.label} field`}
            eyebrow={`Base map · ${activeBaseMap.label}`}
            icon={Layers}
            tag={<DataTag kind="synthetic-forecast" />}
            dense
            actions={
              <div className="flex items-center gap-2">
                <span className="hidden text-[9px] text-atlas-faint sm:block">Scroll zoom off</span>
                <Badge tone="muted">WGS84</Badge>
              </div>
            }
          />
          <div className="relative">
            <AtlasMap
              className="h-[460px] sm:h-[560px] xl:h-[calc(100vh-250px)] xl:min-h-[520px]"
              selectedLocation={location}
              onSelectLocation={(loc) => setLocation(loc, 'map')}
              riskZones={riskZones}
              alerts={alerts}
              events={HISTORICAL_EVENTS}
              overlays={overlays}
              onToggleOverlay={toggleOverlay}
              activeLayer={layer}
              onLayerChange={setLayer}
              onMapClick={({ lat, lon }) => setPinned({ lat, lon })}
              pinnedPoint={pinned}
              scrollWheelZoom
            />

            {pinned && (
              <div className="absolute inset-x-3 bottom-14 z-[520] mx-auto max-w-sm animate-fade-up rounded-lg border border-white/[0.12] bg-[#071322]/97 p-2.5 shadow-2xl backdrop-blur-xl">
                <div className="flex items-center gap-2">
                  <span className="grid h-7 w-7 place-items-center rounded-md border border-atlas-cyan/25 bg-atlas-cyan/[0.08] text-atlas-cyan">
                    <Pin size={13} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[10.5px] font-medium text-slate-100">Pinned point</p>
                    <p className="mono text-[9px] text-atlas-faint">{pinned.lat.toFixed(3)}°N, {pinned.lon.toFixed(3)}°E</p>
                  </div>
                  <Button size="xs" variant="primary" onClick={usePinned}>Use point</Button>
                  <Button size="xs" variant="ghost" onClick={() => setPinned(null)}>Clear</Button>
                </div>
                <p className="mt-1 text-[8.5px] leading-relaxed text-atlas-faint">
                  Nearest reference location: {nearest?.name}, {nearest?.state} (~{nearest?.distanceKm} km). Weather for a custom point is generated from coarse climatology only.
                </p>
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] px-3 py-2 text-[9px] text-atlas-faint">
            <span className="flex items-center gap-1.5">
              <StatusDot tone="amber" /> Synthetic field at {activeLayer.label.toLowerCase()} · {layerSummary(layer, centreValue)} at selected point
            </span>
            <span>Base map © {activeBaseMap.textAttribution} · {activeBaseMap.requiresKey ? 'provider key' : 'no API key required'}</span>
          </div>
        </Panel>

        <div className="space-y-3">
          <Panel>
            <PanelHeader title="Selected location" eyebrow="Context" icon={MapPin} tag={<DataTag kind={dataMode} />} dense />
            <div className="p-3">
              <h3 className="text-[15px] font-semibold text-white">{location?.name}</h3>
              <p className="text-[10px] text-atlas-muted">{location?.district}, {location?.state}</p>
              <div className="mono mt-1 flex items-center gap-2 text-[9px] text-atlas-faint">
                <span>{location?.lat?.toFixed(3)}°N {location?.lon?.toFixed(3)}°E</span>
                <span>·</span>
                <span>{location?.elevation || 0} m</span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Badge tone={location?.coastal ? 'cyan' : 'muted'}>{location?.coastal ? 'Coastal' : 'Inland'}</Badge>
                <Badge tone="muted">{location?.region || 'Custom'}</Badge>
                {location?.custom && <Badge tone="violet">Custom point</Badge>}
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-white/[0.06] pt-2">
                {[
                  ['Temperature', `${weather?.current?.tempC ?? '—'}°C`],
                  ['Wind', `${weather?.current?.windKph ?? '—'} km/h`],
                  ['Humidity', `${weather?.current?.humidityPct ?? '—'}%`],
                  ['Pressure', `${weather?.current?.pressureHpa ?? '—'} hPa`],
                ].map(([l, v]) => (
                  <div key={l}>
                    <p className="text-[8px] uppercase tracking-[0.1em] text-atlas-faint">{l}</p>
                    <p className="num text-[11px] text-slate-200">{v}</p>
                  </div>
                ))}
              </div>
              <div className="mt-2 flex items-center justify-between text-[8.5px] text-atlas-faint">
                <span>{weather?.meta?.fetchedAt ? `Last successful update ${relativeTime(weather.meta.fetchedAt)}` : '—'}</span>
                <Link to="/app/dashboard" className="text-atlas-cyan hover:underline">Dashboard →</Link>
              </div>
              {weather?.meta?.attribution && (
                <p className="mt-1 text-[8px] text-atlas-faint">
                  <a href={weather.meta.attributionUrl || 'https://open-meteo.com/'} target="_blank" rel="noreferrer" className="text-atlas-cyan hover:underline">
                    {weather.meta.attribution}
                  </a>
                </p>
              )}
            </div>
          </Panel>

          <Panel>
            <PanelHeader title="Hazard at this location" eyebrow="Composite index" icon={ShieldAlert} tag={<DataTag kind="estimate" />} dense />
            <div className="p-3">
              {topRisk ? (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2">
                      <HazardIcon name={topRisk.hazard} size={15} className="text-atlas-cyan" />
                      <span className="text-[12px] font-medium text-slate-100">{topRisk.hazardLabel}</span>
                    </span>
                    <span className="num text-[18px] font-semibold text-white">{topRisk.index}<span className="text-[9px] text-atlas-faint">/100</span></span>
                  </div>
                  <div className="mt-2">
                    <ProgressBar value={topRisk.index} tone={RISK_TONE[topRisk.level.tone] || 'cyan'} />
                  </div>
                  <p className="mt-1.5 text-[9px] text-atlas-muted">{topRisk.level.label} · coverage {topRisk.coveragePct}% · not a probability</p>
                  <div className="mt-2 space-y-1 border-t border-white/[0.06] pt-2">
                    {risks.slice(0, 3).map((r) => (
                      <div key={r.hazard} className="flex items-center justify-between gap-2 text-[9.5px]">
                        <span className="text-atlas-muted">{r.hazardLabel}</span>
                        <span className="num text-slate-300">{r.index}/100</span>
                      </div>
                    ))}
                  </div>
                  <Link to="/app/risk" className="mt-2 flex items-center justify-between rounded-md border border-white/[0.07] bg-white/[0.025] px-2 py-1.5 text-[9.5px] text-atlas-muted hover:text-atlas-cyan">
                    Open full assessment <ArrowUpRight size={10} />
                  </Link>
                </>
              ) : (
                <p className="text-[10.5px] text-atlas-muted">No assessment available.</p>
              )}
            </div>
          </Panel>

          <Panel>
            <PanelHeader title="Layer guide" eyebrow="What you are seeing" icon={Layers} dense />
            <div className="p-3">
              <p className="text-[10.5px] font-medium text-slate-200">{activeLayer.label} · {activeLayer.unit}</p>
              <p className="mt-0.5 text-[9.5px] leading-relaxed text-atlas-muted">{activeLayer.description}. Deterministic synthetic field for interface demonstration.</p>
              <div className="mt-2 h-2 rounded-full" style={{ background: `linear-gradient(90deg, ${activeLayer.stops.map((s) => `${s.color} ${s.at}%`).join(', ')})` }} />
              <div className="mt-1 flex justify-between text-[8px] text-atlas-faint">
                {activeLayer.stops.map((s) => <span key={s.at}>{s.label}</span>)}
              </div>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                {MAP_LAYERS.map((l) => (
                  <button
                    key={l.id}
                    onClick={() => setLayer(l.id)}
                    className={cn('rounded-md border px-2 py-1 text-left text-[9px] transition-colors', layer === l.id ? 'border-atlas-cyan/30 bg-atlas-cyan/[0.07] text-atlas-cyan' : 'border-white/[0.06] bg-white/[0.02] text-atlas-muted hover:text-slate-200')}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
              <p className="mt-2 flex items-start gap-1.5 text-[8.5px] leading-relaxed text-atlas-faint">
                <TriangleAlert size={10} className="mt-0.5 shrink-0 text-atlas-amber/70" />
                Fields are not observations, radar or model output. Do not use them for navigation or safety decisions.
              </p>
            </div>
          </Panel>

          <Panel>
            <PanelHeader title="Sample warnings" eyebrow="Overlay" icon={BellRing} tag={<DataTag kind="demo" />} dense />
            <div className="divide-y divide-white/[0.045]">
              {alerts.slice(0, 3).map((a) => (
                <Link key={a.id} to="/app/alerts" className="block px-3 py-2 hover:bg-white/[0.03]">
                  <div className="flex items-start justify-between gap-2">
                    <p className="line-clamp-2 text-[10px] font-medium text-slate-200">{a.title}</p>
                    <SeverityBadge severity={a.severity} />
                  </div>
                  <p className="mt-0.5 text-[8.5px] text-atlas-faint">{a.region}</p>
                </Link>
              ))}
            </div>
          </Panel>

          {privacy.deviceLocationEnabled && (
            <InfoNote variant="info" title="Device location enabled">
              Your last-known point is stored on this device. It is not shared with volunteers unless you separately enable that setting. <Link to="/app/settings" className="text-atlas-cyan hover:underline">Manage privacy</Link>.
            </InfoNote>
          )}
        </div>
      </div>

      <div className="mt-3">
        <InfoNote variant="warning" title="Map limitations">
          The heat overlay is a deterministic synthetic pattern over a dark basemap — it is not a meteorological analysis. Warning polygons and historical markers are sample/curated overlays. Risk circles represent an uncalibrated index, not probability or expected damage. The base map uses OpenStreetMap tiles by default and needs no API key; an optional CARTO key can switch the dark base.
        </InfoNote>
      </div>
    </div>
  )
}
