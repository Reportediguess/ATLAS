import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowUpRight,
  BellRing,
  CheckCircle2,
  Clock3,
  ExternalLink,
  MapPin,
  Megaphone,
  ShieldAlert,
  Siren,
  Sparkles,
  TriangleAlert,
  Users,
} from 'lucide-react'
import { PageHeader } from '../components/ui/PageHeader'
import { Panel, PanelHeader } from '../components/ui/Panel'
import { Badge, DataTag, SeverityBadge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { KpiTile } from '../components/ui/MetricCard'
import { FilterPill, Tabs } from '../components/ui/Tabs'
import { HazardIcon } from '../components/ui/HazardIcon'
import { InfoNote, EmptyState } from '../components/ui/EmptyState'
import { AtlasMap } from '../components/map/AtlasMap'
import { useData } from '../context/DataContext'
import { useToast } from '../context/ToastContext'
import { ALERT_DISCLAIMER, ALERT_WORKFLOW_NOTE, ALERT_SEVERITY } from '../data/alerts'
import { cn, compactNumber, fmtDateTime, relativeTime } from '../lib/utils'

const HAZARD_ICON = {
  Cyclone: 'Tornado',
  Flood: 'Waves',
  Heatwave: 'ThermometerSun',
  Thunderstorm: 'CloudLightning',
  Wildfire: 'Flame',
  Landslide: 'Mountain',
}

const SEVERITY_ORDER = { red: 0, orange: 1, yellow: 2, green: 3 }

const TABS = [
  { value: 'bulletins', label: 'Bulletins', icon: BellRing },
  { value: 'workflow', label: 'Warning workflow', icon: Megaphone },
]

export default function Alerts() {
  const { alerts } = useData()
  const { push } = useToast()
  const [tab, setTab] = useState('bulletins')
  const [severity, setSeverity] = useState('all')
  const [selectedId, setSelectedId] = useState(null)
  const [standby, setStandby] = useState(false)

  const sorted = useMemo(
    () => [...alerts].sort((a, b) => (SEVERITY_ORDER[a.severity] ?? 9) - (SEVERITY_ORDER[b.severity] ?? 9)),
    [alerts],
  )

  const filtered = useMemo(
    () => sorted.filter((a) => severity === 'all' || a.severity === severity),
    [sorted, severity],
  )

  const selected = useMemo(
    () => filtered.find((a) => a.id === selectedId) || filtered[0] || sorted[0] || null,
    [filtered, selectedId, sorted],
  )

  const redOrange = alerts.filter((a) => a.severity === 'red' || a.severity === 'orange').length
  const regions = new Set(alerts.map((a) => a.region)).size
  const affected = alerts.reduce((a, x) => a + (x.affectedPopulation || 0), 0)

  const standbyDemo = () => {
    setStandby(true)
    push({
      title: 'Standby interest recorded locally',
      message: 'No notification was sent. This demonstration models a warning-to-volunteer workflow; it never converts a public warning into an individual SOS.',
      type: 'info',
      duration: 6500,
    })
  }

  return (
    <div>
      <PageHeader
        eyebrow="Alert centre · sample bulletins"
        title="Warnings & bulletins"
        description="Demonstration bulletins for exploring the alert interface and the public-warning workflow. They are not official IMD/NDMA/CWC warnings and must not be used for safety decisions."
        tags={
          <>
            <DataTag kind="demo" />
            <Badge tone="amber">Sample warnings</Badge>
            <Badge tone="red">Not official</Badge>
          </>
        }
        actions={
          <Button size="sm" variant="secondary" icon={ShieldAlert} onClick={() => window.open('https://mausam.imd.gov.in/', '_blank', 'noreferrer')}>
            IMD warnings
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiTile label="Sample bulletins" value={alerts.length} unit="active" icon={BellRing} tone="cyan" sub="Demonstration content only" tag={<DataTag kind="demo" />} />
        <KpiTile label="Red / orange" value={redOrange} unit={`of ${alerts.length}`} icon={TriangleAlert} tone="red" sub="Sample severity, not official" tag={<DataTag kind="demo" />} />
        <KpiTile label="Regions covered" value={regions} icon={MapPin} tone="violet" sub="Approximate sample polygons" tag={<DataTag kind="demo" />} />
        <KpiTile label="People in sample areas" value={compactNumber(affected)} icon={Users} tone="amber" sub="Illustrative exposure figure" tag={<DataTag kind="estimate" />} />
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <Tabs tabs={TABS} value={tab} onChange={setTab} />
        {tab === 'bulletins' && (
          <div className="flex flex-wrap gap-1.5">
            <FilterPill active={severity === 'all'} onClick={() => setSeverity('all')} count={alerts.length}>All</FilterPill>
            {Object.entries(ALERT_SEVERITY).map(([key, meta]) => {
              const count = alerts.filter((a) => a.severity === key).length
              return (
                <FilterPill key={key} active={severity === key} onClick={() => setSeverity(key)} count={count}>
                  <span className={cn('h-1.5 w-1.5 rounded-full', key === 'red' ? 'bg-atlas-red' : key === 'green' ? 'bg-atlas-green' : 'bg-atlas-amber')} />
                  {meta.label}
                </FilterPill>
              )
            })}
          </div>
        )}
      </div>

      {tab === 'bulletins' && (
        <>
          {filtered.length === 0 ? (
            <Panel className="mt-3">
              <EmptyState
                icon={BellRing}
                title="No bulletins match this filter"
                description="The demonstration dataset does not include a bulletin at this severity."
                action={<Button size="sm" variant="secondary" onClick={() => setSeverity('all')}>Show all bulletins</Button>}
              />
            </Panel>
          ) : (
            <div className="mt-3 grid gap-3 xl:grid-cols-[380px_minmax(0,1fr)]">
              <Panel>
                <PanelHeader title="Bulletin list" eyebrow="Ordered by sample severity" icon={BellRing} tag={<DataTag kind="demo" />} dense />
                <div className="max-h-[560px] divide-y divide-white/[0.045] overflow-y-auto">
                  {filtered.map((a) => {
                    const active = selected?.id === a.id
                    return (
                      <button
                        key={a.id}
                        onClick={() => setSelectedId(a.id)}
                        className={cn('block w-full px-3 py-2.5 text-left transition-colors', active ? 'bg-atlas-cyan/[0.06]' : 'hover:bg-white/[0.03]')}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 items-start gap-2">
                            <span className={cn('mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md border', active ? 'border-atlas-cyan/30 bg-atlas-cyan/[0.08] text-atlas-cyan' : 'border-white/[0.06] bg-white/[0.03] text-atlas-faint')}>
                              <HazardIcon name={HAZARD_ICON[a.hazard] || 'ShieldAlert'} size={12} />
                            </span>
                            <span className="min-w-0">
                              <span className="line-clamp-2 text-[10.5px] font-medium leading-snug text-slate-200">{a.title}</span>
                              <span className="mt-1 flex items-center gap-1.5 text-[8.5px] text-atlas-faint">
                                <MapPin size={8} /> {a.region} · {relativeTime(a.issuedAt)}
                              </span>
                            </span>
                          </div>
                          <SeverityBadge severity={a.severity} />
                        </div>
                      </button>
                    )
                  })}
                </div>
                <div className="border-t border-white/[0.055] px-3 py-2">
                  <p className="text-[8.5px] leading-relaxed text-atlas-faint">
                    Public warnings are never converted into person-level SOS requests. Only an explicit user submission creates a request.
                  </p>
                </div>
              </Panel>

              {selected && (
                <div className="space-y-3">
                  <Panel>
                    <div className="relative overflow-hidden p-4">
                      <div className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-atlas-amber/[0.08] blur-3xl" aria-hidden="true" />
                      <div className="relative flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <SeverityBadge severity={selected.severity} />
                            <Badge tone="muted">{selected.hazard}</Badge>
                            <DataTag kind="demo" />
                          </div>
                          <h2 className="mt-2 text-[17px] font-semibold leading-snug text-white">{selected.title}</h2>
                          <p className="mt-1 text-[10px] text-atlas-muted">
                            {selected.region} · {selected.areas.join(', ')}
                          </p>
                          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[9px] text-atlas-faint">
                            <span className="flex items-center gap-1"><Clock3 size={9} /> Issued {fmtDateTime(selected.issuedAt)}</span>
                            <span className="flex items-center gap-1"><Clock3 size={9} /> Valid until {fmtDateTime(selected.validUntil)}</span>
                          </div>
                        </div>
                        <div className="flex flex-col items-end gap-1">
                          <span className="mono text-[9px] text-atlas-faint">{selected.bulletinId}</span>
                          <Badge tone="amber">{selected.status}</Badge>
                        </div>
                      </div>
                    </div>

                    <div className="grid gap-0 border-t border-white/[0.055] sm:grid-cols-2">
                      <div className="p-3">
                        <p className="label-xs mb-1.5">Sample instructions</p>
                        <ul className="space-y-1.5">
                          {selected.instructions.map((line) => (
                            <li key={line} className="flex items-start gap-2 text-[10px] leading-relaxed text-atlas-muted">
                              <CheckCircle2 size={10} className="mt-0.5 shrink-0 text-atlas-cyan/70" />
                              {line}
                            </li>
                          ))}
                        </ul>
                      </div>
                      <div className="border-t border-white/[0.055] p-3 sm:border-l sm:border-t-0">
                        <div className="grid grid-cols-2 gap-2">
                          <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-2">
                            <p className="text-[8px] uppercase tracking-[0.1em] text-atlas-faint">Sample exposure</p>
                            <p className="num mt-0.5 text-[13px] font-semibold text-slate-200">{compactNumber(selected.affectedPopulation)}</p>
                            <p className="text-[8px] text-atlas-faint">people in sample areas</p>
                          </div>
                          <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-2">
                            <p className="text-[8px] uppercase tracking-[0.1em] text-atlas-faint">Source</p>
                            <p className="mt-0.5 text-[10px] font-medium leading-snug text-slate-200">{selected.sourceName}</p>
                            <p className="text-[8px] text-atlas-faint">No official feed connected</p>
                          </div>
                        </div>
                        <p className="mt-2 flex items-start gap-1.5 text-[8.5px] leading-relaxed text-atlas-amber/80">
                          <TriangleAlert size={10} className="mt-0.5 shrink-0" />
                          {selected.confidenceNote}
                        </p>
                        <div className="mt-2 rounded-lg border border-atlas-red/20 bg-atlas-red/[0.04] p-2">
                          <p className="text-[9px] font-medium text-[#f0a0a7]">This warning is not an SOS</p>
                          <p className="mt-0.5 text-[8.5px] leading-relaxed text-atlas-muted">A bulletin cannot summon help for an individual. If you are in danger, submit a separate SOS or call 112.</p>
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            <Link to="/app/sos" className="inline-flex h-7 items-center gap-1.5 rounded-md bg-atlas-red px-2 text-[9.5px] font-semibold text-white hover:bg-[#ff5563]">
                              <Siren size={10} /> Open SOS
                            </Link>
                            <a href="tel:112" className="inline-flex h-7 items-center gap-1.5 rounded-md border border-white/10 bg-white/[0.04] px-2 text-[9.5px] text-slate-200 hover:border-white/20">
                              Dial 112
                            </a>
                          </div>
                        </div>
                      </div>
                    </div>
                  </Panel>

                  <Panel>
                    <PanelHeader title="Warning polygon" eyebrow="Approximate sample area" icon={MapPin} tag={<DataTag kind="demo" />} dense />
                    <div className="p-2">
                      <AtlasMap
                        className="h-[260px] rounded-lg"
                        alerts={filtered}
                        overlays={{ warnings: true }}
                        showLayerControl={false}
                        showLegend={false}
                        scrollWheelZoom={false}
                      />
                    </div>
                    <p className="border-t border-white/[0.055] px-3 py-2 text-[8.5px] text-atlas-faint">
                      Polygons are illustrative sample shapes, not official warning boundaries or administrative areas.
                    </p>
                  </Panel>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {tab === 'workflow' && (
        <div className="mt-3 grid gap-3 xl:grid-cols-[minmax(0,1fr)_380px]">
          <Panel>
            <PanelHeader
              title="From public warning to community response"
              eyebrow="Illustrative workflow"
              icon={Megaphone}
              tag={<DataTag kind="demo" />}
              description="The workflow separates broad public warnings from individual requests for help. Nothing here sends a real notification."
            />
            <div className="p-4">
              <div className="grid gap-2 md:grid-cols-3">
                {[
                  {
                    step: '01',
                    title: 'Public bulletin',
                    body: 'A sample warning describes a region and a hazard. It is broadcast information, not a request from a person.',
                    tone: 'amber',
                    icon: BellRing,
                  },
                  {
                    step: '02',
                    title: 'Volunteer standby',
                    body: 'Verified volunteers in the region may record standby interest and review preparedness guidance.',
                    tone: 'cyan',
                    icon: Users,
                  },
                  {
                    step: '03',
                    title: 'Individual SOS',
                    body: 'A person in danger submits a separate SOS with consent. Only this creates a person-level request.',
                    tone: 'red',
                    icon: Siren,
                  },
                ].map((s) => (
                  <div key={s.step} className={cn('relative overflow-hidden rounded-xl border p-3', s.tone === 'red' ? 'border-atlas-red/20 bg-atlas-red/[0.035]' : s.tone === 'cyan' ? 'border-atlas-cyan/20 bg-atlas-cyan/[0.035]' : 'border-atlas-amber/20 bg-atlas-amber/[0.035]')}>
                    <span className="mono text-[9px] text-atlas-faint">STEP {s.step}</span>
                    <span className={cn('mt-2 grid h-8 w-8 place-items-center rounded-lg border', s.tone === 'red' ? 'border-atlas-red/25 bg-atlas-red/[0.08] text-atlas-red' : s.tone === 'cyan' ? 'border-atlas-cyan/25 bg-atlas-cyan/[0.08] text-atlas-cyan' : 'border-atlas-amber/25 bg-atlas-amber/[0.08] text-atlas-amber')}>
                      <s.icon size={15} />
                    </span>
                    <h3 className="mt-2 text-[12px] font-semibold text-slate-100">{s.title}</h3>
                    <p className="mt-1 text-[10px] leading-relaxed text-atlas-muted">{s.body}</p>
                  </div>
                ))}
              </div>

              <div className="mt-3 rounded-xl border border-white/[0.07] bg-[#07111f]/70 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-medium text-slate-200">Demonstrate volunteer standby</p>
                    <p className="mt-0.5 text-[9.5px] text-atlas-muted">Records interest on this device only. No SMS, push or email is sent.</p>
                  </div>
                  <Button size="sm" variant={standby ? 'secondary' : 'outline'} icon={standby ? CheckCircle2 : Sparkles} onClick={standbyDemo} disabled={standby}>
                    {standby ? 'Standby interest recorded' : 'Record standby (demo)'}
                  </Button>
                </div>
                {standby && (
                  <p className="mt-2 rounded-md border border-atlas-green/20 bg-atlas-green/[0.04] px-2 py-1.5 text-[9px] leading-relaxed text-[#8fd9ad]">
                    Local demonstration state only. This does not mean any volunteer network has been alerted.
                  </p>
                )}
              </div>

              <div className="mt-3 rounded-lg border border-atlas-amber/20 bg-atlas-amber/[0.04] p-3">
                <p className="flex items-start gap-2 text-[10px] leading-relaxed text-[#e7bc7a]">
                  <TriangleAlert size={12} className="mt-0.5 shrink-0" />
                  {ALERT_WORKFLOW_NOTE}
                </p>
              </div>
            </div>
          </Panel>

          <div className="space-y-3">
            <Panel>
              <PanelHeader title="Sample bulletin rules" eyebrow="What is modelled" icon={ShieldAlert} dense />
              <div className="space-y-2 p-3 text-[10px] leading-relaxed text-atlas-muted">
                <p>A bulletin has a hazard, a severity, affected areas and instructions.</p>
                <p>A bulletin can raise preparedness. It cannot create a person-level request, assign a volunteer or summon rescue.</p>
                <p>Only an SOS submitted by a person (with location consent) can enter the volunteer assistance queue.</p>
                <p>Every status shown is demonstration state unless a backend explicitly confirms an action.</p>
              </div>
            </Panel>
            <InfoNote variant="danger" title="Not an official warning">
              {ALERT_DISCLAIMER}
            </InfoNote>
            <Panel className="p-3">
              <p className="label-xs mb-1">Official channels</p>
              <div className="space-y-1">
                {[
                  ['India Meteorological Department', 'https://mausam.imd.gov.in/'],
                  ['NDMA', 'https://ndma.gov.in/'],
                  ['Central Water Commission', 'https://cwc.gov.in/'],
                ].map(([name, url]) => (
                  <a key={name} href={url} target="_blank" rel="noreferrer" className="flex items-center justify-between gap-2 rounded-md px-1.5 py-1 text-[9.5px] text-atlas-muted hover:bg-white/[0.035] hover:text-atlas-cyan">
                    {name} <ExternalLink size={9} />
                  </a>
                ))}
              </div>
            </Panel>
          </div>
        </div>
      )}

      <div className="mt-3">
        <InfoNote variant="warning" title="Alert centre limitations">
          {ALERT_DISCLAIMER} No official CAP/IMD/NDMA feed is connected in this demonstration. Warning polygons, exposure figures and confidence notes are illustrative. For real decisions, always consult the issuing authority and your district administration.
        </InfoNote>
      </div>
    </div>
  )
}
