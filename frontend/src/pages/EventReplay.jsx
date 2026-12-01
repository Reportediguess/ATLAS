import { useEffect, useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import {
  Activity,
  ArrowLeft,
  BookOpen,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  ExternalLink,
  Gauge,
  MapPin,
  Pause,
  Play,
  RotateCcw,
  Skull,
  Sparkles,
  TriangleAlert,
  Users,
  Wind,
} from 'lucide-react'
import { PageHeader } from '../components/ui/PageHeader'
import { Panel, PanelHeader } from '../components/ui/Panel'
import { Badge, DataTag } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { ProgressBar } from '../components/ui/Progress'
import { HazardIcon } from '../components/ui/HazardIcon'
import { InfoNote, EmptyState } from '../components/ui/EmptyState'
import { AtlasMap } from '../components/map/AtlasMap'
import { ReplayConditionsChart } from '../components/charts/HistoricalCharts'
import { getEvent, TYPE_META } from '../data/disasters'
import { compactNumber, cn, fmtDate, fmtDateTime, usd } from '../lib/utils'

const PHASE_META = {
  before: { label: 'Before', tone: 'cyan', description: 'Pre-event context and early signals' },
  during: { label: 'During', tone: 'red', description: 'Peak impact and response' },
  after: { label: 'After', tone: 'amber', description: 'Recovery and lessons' },
}

export default function EventReplay() {
  const { eventId } = useParams()
  const event = useMemo(() => getEvent(eventId), [eventId])
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(false)

  const timeline = event?.timeline || []
  const current = timeline[index] || null

  useEffect(() => {
    setIndex(0)
    setPlaying(false)
  }, [eventId])

  useEffect(() => {
    if (!playing || timeline.length === 0) return undefined
    const timer = setInterval(() => {
      setIndex((i) => {
        if (i >= timeline.length - 1) {
          setPlaying(false)
          return i
        }
        return i + 1
      })
    }, 2200)
    return () => clearInterval(timer)
  }, [playing, timeline.length])

  if (!event) {
    return (
      <div>
        <PageHeader eyebrow="Historical replay" title="Event not found" backTo="/app/historical" backLabel="Back to historical events" />
        <Panel>
          <EmptyState
            icon={CircleHelp}
            title="This event is not in the curated sample"
            description="The link may be out of date, or the event was not included in this demonstration dataset."
            action={<Button size="sm" variant="primary" onClick={() => window.history.back()}>Go back</Button>}
          />
        </Panel>
      </div>
    )
  }

  const meta = TYPE_META[event.type] || TYPE_META.Flood
  const phase = PHASE_META[current?.phase] || PHASE_META.before
  const progress = timeline.length > 1 ? (index / (timeline.length - 1)) * 100 : 100
  const isWeatherEvent = !['Earthquake', 'Tsunami'].includes(event.type)

  return (
    <div>
      <PageHeader
        eyebrow="ATLAS Historical Event Replay"
        title={event.name}
        description={`${event.subtitle}. A guided replay through ${timeline.length} reconstructed timeline points, with sources and explicit caveats.`}
        backTo="/app/historical"
        backLabel="Back to historical events"
        tags={
          <>
            <Badge tone={meta.tone} icon={() => <HazardIcon name={meta.icon} size={10} className="text-atlas-cyan" />}>{event.type}</Badge>
            <DataTag kind="demo" />
            <Badge tone="amber">Reconstruction</Badge>
          </>
        }
        actions={
          <Button size="sm" variant="secondary" icon={BookOpen} onClick={() => window.print()}>
            Print brief
          </Button>
        }
      />

      <div className="grid gap-3 xl:grid-cols-12">
        <Panel className="xl:col-span-8">
          <div className="relative overflow-hidden p-4 sm:p-5">
            <div className="pointer-events-none absolute -right-10 -top-10 h-48 w-48 rounded-full" style={{ backgroundColor: `${meta.hex}12`, filter: 'blur(40px)' }} aria-hidden="true" />
            <div className="relative flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-2xl">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="grid h-9 w-9 place-items-center rounded-lg border"
                    style={{ borderColor: `${meta.hex}45`, backgroundColor: `${meta.hex}16`, color: meta.hex }}
                  >
                    <HazardIcon name={meta.icon} size={17} />
                  </span>
                  <div>
                    <p className="text-[9px] uppercase tracking-[0.12em] text-atlas-faint">{event.severityScale}</p>
                    <p className="text-[11px] font-medium text-slate-200">{event.severityLabel}</p>
                  </div>
                  <Badge tone="violet">Severity {event.severity}/5</Badge>
                </div>
                <p className="mt-3 text-[11.5px] leading-relaxed text-atlas-muted">{event.description}</p>
                <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[9.5px] text-atlas-faint">
                  <span className="flex items-center gap-1.5"><CalendarDays size={11} /> {fmtDate(event.dateStart)} – {fmtDate(event.dateEnd)}</span>
                  <span className="flex items-center gap-1.5"><MapPin size={11} /> {event.district}, {event.state}</span>
                  <span className="mono">{event.lat.toFixed(2)}°N {event.lon.toFixed(2)}°E</span>
                </div>
              </div>
              <div className="flex flex-col items-end gap-1 text-right">
                <span className="label-xs">Reported deaths</span>
                <span className="num text-[30px] font-semibold leading-none text-white">{event.deaths != null ? compactNumber(event.deaths) : '—'}</span>
                <span className="text-[8.5px] text-atlas-faint">Often revised · see sources</span>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-px border-t border-white/[0.055] bg-white/[0.05] sm:grid-cols-4">
            {[
              { label: 'Injured', value: event.injured != null ? compactNumber(event.injured) : '—', icon: Activity },
              { label: 'Affected', value: event.affected != null ? compactNumber(event.affected) : '—', icon: Users },
              { label: 'Displaced', value: event.displaced != null ? compactNumber(event.displaced) : '—', icon: MapPin },
              { label: 'Damage (est.)', value: usd(event.damageUsd), icon: Gauge },
            ].map((s) => (
              <div key={s.label} className="bg-[#0a1626] px-3 py-2.5">
                <p className="flex items-center gap-1.5 text-[8px] uppercase tracking-[0.1em] text-atlas-faint"><s.icon size={9} /> {s.label}</p>
                <p className="num mt-1 text-[13px] font-semibold text-slate-200">{s.value}</p>
              </div>
            ))}
          </div>
        </Panel>

        <Panel className="xl:col-span-4">
          <PanelHeader title="Weather context" eyebrow="Indicative reconstruction" icon={Wind} tag={<DataTag kind={event.weather?.reconstruction ? 'estimate' : 'observation'} />} dense />
          {event.weather ? (
            <div className="p-3">
              <div className="grid grid-cols-2 gap-2">
                {[
                  ['Rainfall', `${event.weather.rainfallMm} mm`],
                  ['Wind', `${event.weather.windKph} km/h`],
                  ['Pressure', `${event.weather.pressureHpa} hPa`],
                  ['Temperature', `${event.weather.tempC} °C`],
                  ['Humidity', `${event.weather.humidityPct}%`],
                  ['Reconstruction', event.weather.reconstruction ? 'Yes' : 'Official record'],
                ].map(([l, v]) => (
                  <div key={l} className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-2">
                    <p className="text-[8px] uppercase tracking-[0.1em] text-atlas-faint">{l}</p>
                    <p className="num mt-0.5 text-[11.5px] text-slate-200">{v}</p>
                  </div>
                ))}
              </div>
              <p className="mt-2 text-[9.5px] leading-relaxed text-atlas-muted">{event.weather.summary}</p>
              {!isWeatherEvent && (
                <p className="mt-2 rounded-md border border-atlas-amber/20 bg-atlas-amber/[0.04] p-2 text-[9px] leading-relaxed text-[#e0b370]">
                  This was not a weather-driven disaster. Weather is shown only as environmental context and does not explain the event.
                </p>
              )}
            </div>
          ) : (
            <p className="p-3 text-[10px] text-atlas-muted">No reconstructed weather context is available for this event.</p>
          )}
        </Panel>

        <Panel className="xl:col-span-12">
          <PanelHeader
            title="Replay console"
            eyebrow="Step through the documented timeline"
            icon={Play}
            tag={<DataTag kind="demo" />}
            actions={
              <div className="flex items-center gap-1.5">
                <Button size="xs" variant="ghost" icon={RotateCcw} onClick={() => { setIndex(0); setPlaying(false) }}>
                  Restart
                </Button>
                <Button size="xs" variant={playing ? 'secondary' : 'primary'} icon={playing ? Pause : Play} onClick={() => setPlaying((v) => !v)}>
                  {playing ? 'Pause' : 'Play replay'}
                </Button>
              </div>
            }
          />
          <div className="p-3 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {Object.entries(PHASE_META).map(([key, p]) => (
                  <button
                    key={key}
                    onClick={() => { const i = timeline.findIndex((t) => t.phase === key); if (i >= 0) setIndex(i) }}
                    className={cn(
                      'rounded-full border px-2.5 py-1 text-[9.5px] font-medium transition-colors',
                      current?.phase === key ? 'border-atlas-cyan/35 bg-atlas-cyan/[0.08] text-atlas-cyan' : 'border-white/[0.07] bg-white/[0.025] text-atlas-muted hover:text-slate-200',
                    )}
                  >
                    {p.label}
                  </button>
                ))}
                <span className="ml-1 flex items-center gap-1 text-[9px] text-atlas-faint">
                  <Sparkles size={9} /> Reconstructed timeline
                </span>
              </div>
              <span className="mono text-[9.5px] text-atlas-muted">Step {index + 1} / {timeline.length}</span>
            </div>

            <div className="mt-3">
              <ProgressBar value={progress} tone={current?.phase === 'during' ? 'red' : current?.phase === 'after' ? 'amber' : 'cyan'} height="h-1.5" />
              <div className="mt-1 flex justify-between text-[8.5px] text-atlas-faint">
                <span>{fmtDate(event.dateStart)}</span>
                <span>{fmtDate(event.dateEnd)}</span>
              </div>
            </div>

            {current && (
              <div className="mt-3 grid gap-3 lg:grid-cols-[minmax(0,1fr)_320px]">
                <div className="rounded-xl border border-white/[0.07] bg-[#07111f]/70 p-3.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={phase.tone} dot>{phase.label}</Badge>
                    <span className="mono text-[10px] text-atlas-faint">{fmtDateTime(current.time)}</span>
                  </div>
                  <h3 className="mt-2 text-[15px] font-semibold text-white">{current.title}</h3>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-atlas-muted">{current.detail}</p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {[
                      ['Wind', `${current.metrics?.windKph ?? '—'} km/h`],
                      ['Pressure', `${current.metrics?.pressureHpa ?? '—'} hPa`],
                      ['Rainfall', `${current.metrics?.rainfallMm ?? '—'} mm`],
                    ].map(([l, v]) => (
                      <span key={l} className="rounded-md border border-white/[0.07] bg-white/[0.03] px-2 py-1 text-[9.5px] text-atlas-muted">
                        {l}: <span className="mono text-slate-200">{v}</span>
                      </span>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-white/[0.07] bg-[#07111f]/70 p-3">
                  <div className="flex items-center justify-between">
                    <p className="label-xs">Timeline</p>
                    <div className="flex gap-1">
                      <button onClick={() => { setPlaying(false); setIndex((i) => Math.max(0, i - 1)) }} disabled={index === 0} className="rounded p-1 text-atlas-faint hover:bg-white/5 hover:text-white disabled:opacity-30" aria-label="Previous step">
                        <ChevronLeft size={12} />
                      </button>
                      <button onClick={() => { setPlaying(false); setIndex((i) => Math.min(timeline.length - 1, i + 1)) }} disabled={index >= timeline.length - 1} className="rounded p-1 text-atlas-faint hover:bg-white/5 hover:text-white disabled:opacity-30" aria-label="Next step">
                        <ChevronRight size={12} />
                      </button>
                    </div>
                  </div>
                  <div className="mt-1.5 max-h-[210px] space-y-1 overflow-y-auto pr-1">
                    {timeline.map((t, i) => (
                      <button
                        key={`${t.time}-${i}`}
                        onClick={() => { setPlaying(false); setIndex(i) }}
                        className={cn(
                          'flex w-full items-start gap-2 rounded-md px-1.5 py-1.5 text-left transition-colors',
                          i === index ? 'bg-atlas-cyan/[0.08]' : 'hover:bg-white/[0.035]',
                        )}
                      >
                        <span className={cn('mt-1 h-1.5 w-1.5 shrink-0 rounded-full', i === index ? 'bg-atlas-cyan' : t.phase === 'during' ? 'bg-atlas-red/70' : t.phase === 'after' ? 'bg-atlas-amber/70' : 'bg-atlas-faint')} />
                        <span className="min-w-0">
                          <span className={cn('block truncate text-[9.5px]', i === index ? 'font-medium text-slate-100' : 'text-atlas-muted')}>{t.title}</span>
                          <span className="block text-[8px] text-atlas-faint">{fmtDate(t.time)} · {PHASE_META[t.phase]?.label || t.phase}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        </Panel>

        <Panel className="xl:col-span-7">
          <PanelHeader title="Reconstructed conditions" eyebrow="Rainfall and wind across timeline points" icon={Activity} tag={<DataTag kind="estimate" />} dense />
          <div className="p-3">
            <ReplayConditionsChart timeline={timeline} height={230} />
            <p className="mt-1 text-[8.5px] leading-relaxed text-atlas-faint">
              Blue bars: reconstructed rainfall (mm). Amber line: reconstructed wind (km/h). Values are illustrative unless the event record marks an official observation.
            </p>
          </div>
        </Panel>

        <Panel className="xl:col-span-5">
          <PanelHeader title="Location" eyebrow="Approximate event centre" icon={MapPin} tag={<DataTag kind="demo" />} dense />
          <div className="p-2">
            <AtlasMap
              className="h-[236px] rounded-lg"
              events={[event]}
              overlays={{ historical: true }}
              showLayerControl={false}
              showLegend={false}
              zoom={6}
            />
          </div>
          <p className="px-3 py-2 text-[8.5px] text-atlas-faint">Approximate centroid, not an event footprint or impact polygon.</p>
        </Panel>

        <Panel className="xl:col-span-7">
          <PanelHeader title="Documented impacts" eyebrow="As recorded in the sample" icon={TriangleAlert} tag={<DataTag kind="static" />} />
          <ul className="space-y-2 p-3">
            {event.impacts.map((impact) => (
              <li key={impact} className="flex items-start gap-2 text-[10.5px] leading-relaxed text-atlas-muted">
                <span className="mt-[6px] h-1 w-1 shrink-0 rounded-full bg-atlas-amber/70" />
                {impact}
              </li>
            ))}
          </ul>
          <div className="border-t border-white/[0.055] p-3">
            <p className="label-xs mb-1">Lessons</p>
            <p className="text-[10.5px] leading-relaxed text-slate-300">{event.lessons}</p>
          </div>
        </Panel>

        <div className="space-y-3 xl:col-span-5">
          <Panel>
            <PanelHeader title="Weather narrative" eyebrow="Before · during · after" icon={Wind} dense />
            <div className="space-y-2 p-3 text-[10px] leading-relaxed text-atlas-muted">
              <p><span className="font-semibold text-slate-200">Before.</span> {event.weatherBefore}</p>
              <p><span className="font-semibold text-slate-200">During.</span> {event.weatherDuring}</p>
              <p><span className="font-semibold text-slate-200">After.</span> {event.weatherAfter}</p>
            </div>
          </Panel>

          <Panel>
            <PanelHeader title="Sources & verification" eyebrow="Attribution" icon={BookOpen} tag={<DataTag kind="static" />} dense />
            <div className="space-y-1.5 p-3">
              {event.sources.map((s) => (
                <a key={s.name} href={s.url} target="_blank" rel="noreferrer" className="flex items-center justify-between gap-2 rounded-md border border-white/[0.06] bg-white/[0.02] px-2 py-1.5 text-[9.5px] text-atlas-muted hover:border-atlas-cyan/25 hover:text-slate-200">
                  <span className="min-w-0 truncate">{s.name}</span>
                  <ExternalLink size={10} className="shrink-0 text-atlas-cyan/70" />
                </a>
              ))}
              <p className="pt-1 text-[9px] leading-relaxed text-atlas-faint">{event.verification}</p>
              <p className="text-[8.5px] leading-relaxed text-atlas-faint">{event.figureNote}</p>
            </div>
          </Panel>
        </div>
      </div>

      <div className="mt-3">
        <InfoNote variant="warning" title="Replay limitations">
          The ATLAS Historical Event Replay is a curated educational reconstruction. It is not an official record, a reanalysis product or a simulation of what responders knew at the time. Some weather values are indicative reconstructions and casualty/damage figures may be incomplete, disputed or revised. Always consult the cited agencies for authoritative data.
        </InfoNote>
      </div>

      <div className="mt-3 flex justify-between gap-2 no-print">
        <Button size="sm" variant="ghost" icon={ArrowLeft} onClick={() => window.history.back()}>
          Back
        </Button>
        <span className="text-[9px] text-atlas-faint">ATLAS Historical Event Replay · demonstration</span>
      </div>
    </div>
  )
}
