import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowUpRight,
  BookOpen,
  CalendarDays,
  ExternalLink,
  Filter,
  History,
  MapPin,
  Search,
  Skull,
  Users,
  X,
} from 'lucide-react'
import { PageHeader } from '../components/ui/PageHeader'
import { Panel, PanelHeader } from '../components/ui/Panel'
import { Badge, DataTag } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { KpiTile } from '../components/ui/MetricCard'
import { FilterPill } from '../components/ui/Tabs'
import { HazardIcon } from '../components/ui/HazardIcon'
import { InfoNote } from '../components/ui/EmptyState'
import { AtlasMap } from '../components/map/AtlasMap'
import {
  DisasterFrequencyChart,
  StateImpactChart,
  TypeDonut,
} from '../components/charts/HistoricalCharts'
import {
  aggregateByState,
  aggregateByType,
  aggregateByYear,
  DISASTER_TYPES,
  HISTORICAL_DISCLAIMER,
  HISTORICAL_EVENTS,
  HISTORICAL_SOURCES,
  TYPE_META,
} from '../data/disasters'
import { cn, compactNumber, fmtDate } from '../lib/utils'

const SORTS = [
  { value: 'date', label: 'Newest first' },
  { value: 'deaths', label: 'Deadliest first' },
  { value: 'name', label: 'Name A–Z' },
]

export default function Historical() {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [typeFilter, setTypeFilter] = useState('All')
  const [sort, setSort] = useState('date')

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    let rows = HISTORICAL_EVENTS.filter((e) => {
      const matchesType = typeFilter === 'All' || e.type === typeFilter
      const matchesQuery =
        !q ||
        [e.name, e.state, e.district, e.type, e.summary, e.severityLabel].some((v) =>
          String(v || '').toLowerCase().includes(q),
        )
      return matchesType && matchesQuery
    })
    if (sort === 'deaths') rows = [...rows].sort((a, b) => (b.deaths || 0) - (a.deaths || 0))
    else if (sort === 'name') rows = [...rows].sort((a, b) => a.name.localeCompare(b.name))
    else rows = [...rows].sort((a, b) => b.dateStart.localeCompare(a.dateStart))
    return rows
  }, [query, typeFilter, sort])

  const stats = useMemo(() => {
    const totalDeaths = HISTORICAL_EVENTS.reduce((a, e) => a + (e.deaths || 0), 0)
    const totalAffected = HISTORICAL_EVENTS.reduce((a, e) => a + (e.affected || 0), 0)
    const states = new Set(HISTORICAL_EVENTS.map((e) => e.state.split(' / ')[0]))
    return { totalDeaths, totalAffected, states: states.size }
  }, [])

  const yearData = useMemo(() => aggregateByYear(HISTORICAL_EVENTS), [])
  const stateData = useMemo(() => aggregateByState(HISTORICAL_EVENTS), [])
  const typeData = useMemo(() => aggregateByType(HISTORICAL_EVENTS), [])
  const mapEvents = filtered.length ? filtered : HISTORICAL_EVENTS

  return (
    <div>
      <PageHeader
        eyebrow="Historical intelligence · curated sample"
        title="Historical events"
        description="A curated sample of documented Indian disasters with source attribution, reconstructed conditions and an interactive replay. Figures may be revised and differ between agencies."
        tags={
          <>
            <DataTag kind="demo" />
            <Badge tone="violet">Curated public records</Badge>
            <Badge tone="amber">Not a live feed</Badge>
          </>
        }
        actions={
          <Button size="sm" variant="secondary" icon={BookOpen} onClick={() => navigate('/app/reports')}>
            Build report
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiTile label="Documented events" value={HISTORICAL_EVENTS.length} unit="in sample" icon={History} tone="cyan" sub="Curated, not exhaustive" tag={<DataTag kind="demo" />} />
        <KpiTile label="Reported deaths" value={compactNumber(stats.totalDeaths)} icon={Skull} tone="red" sub="Sum of commonly cited figures" tag={<DataTag kind="static" />} />
        <KpiTile label="People affected" value={compactNumber(stats.totalAffected)} icon={Users} tone="amber" sub="Where a figure is available" tag={<DataTag kind="estimate" />} />
        <KpiTile label="States represented" value={stats.states} icon={MapPin} tone="violet" sub="Multiple records span states" tag={<DataTag kind="static" />} />
      </div>

      <div className="mt-3 grid gap-3 xl:grid-cols-12">
        <Panel className="xl:col-span-8">
          <PanelHeader
            title="Event map"
            eyebrow="Curated locations · WGS84"
            icon={MapPin}
            tag={<DataTag kind="demo" />}
            description="Markers show approximate event locations. Click a marker or a card to open the replay workspace."
            dense
          />
          <div className="p-2">
            <AtlasMap
              className="h-[330px] rounded-lg sm:h-[390px]"
              events={mapEvents}
              overlays={{ historical: true }}
              showLayerControl={false}
              showLegend={false}
              scrollWheelZoom={false}
              onEventClick={(e) => navigate(`/app/historical/${e.id}`)}
            />
          </div>
          <p className="border-t border-white/[0.055] px-3 py-2 text-[9px] leading-relaxed text-atlas-faint">
            Locations are approximate district/landfall centroids. Base map © OpenStreetMap contributors · © CARTO.
          </p>
        </Panel>

        <Panel className="xl:col-span-4">
          <PanelHeader title="Disaster mix" eyebrow="Sample composition" icon={Filter} tag={<DataTag kind="demo" />} dense />
          <div className="p-3">
            <TypeDonut data={typeData} height={180} />
          </div>
          <div className="border-t border-white/[0.055] px-3 py-2">
            <p className="text-[9px] leading-relaxed text-atlas-faint">
              This is a deliberately small teaching dataset, not a complete disaster inventory. Earthquakes and tsunamis are included as historical context even though they are not weather-predicted.
            </p>
          </div>
        </Panel>

        <Panel className="xl:col-span-7">
          <PanelHeader title="Events by year" eyebrow="When records occur in this sample" icon={CalendarDays} tag={<DataTag kind="static" />} dense />
          <div className="p-3">
            <DisasterFrequencyChart data={yearData} height={190} />
          </div>
        </Panel>

        <Panel className="xl:col-span-5">
          <PanelHeader title="Reported deaths by state" eyebrow="Where figures are available" icon={Skull} tag={<DataTag kind="estimate" />} dense />
          <div className="p-3">
            <StateImpactChart data={stateData} metric="deaths" height={190} />
          </div>
        </Panel>
      </div>

      <div className="mt-3">
        <Panel>
          <PanelHeader
            title="Event library"
            eyebrow="Search and filter"
            icon={History}
            tag={<DataTag kind="demo" />}
            actions={<span className="text-[9px] text-atlas-faint">{filtered.length} of {HISTORICAL_EVENTS.length}</span>}
          />
          <div className="flex flex-col gap-2 border-b border-white/[0.055] p-3 lg:flex-row lg:items-center">
            <div className="relative min-w-0 flex-1">
              <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-atlas-faint" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search events, states or districts…"
                className="input h-8 py-0 pl-8 pr-8 text-[11px]"
                aria-label="Search historical events"
              />
              {query && (
                <button onClick={() => setQuery('')} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-atlas-faint hover:text-white" aria-label="Clear search">
                  <X size={12} />
                </button>
              )}
            </div>
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="select h-8 py-0 text-[10.5px] lg:w-[150px]"
              aria-label="Sort historical events"
            >
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap gap-1.5 border-b border-white/[0.055] px-3 py-2">
            <FilterPill active={typeFilter === 'All'} onClick={() => setTypeFilter('All')} count={HISTORICAL_EVENTS.length}>
              All types
            </FilterPill>
            {DISASTER_TYPES.map((t) => {
              const count = HISTORICAL_EVENTS.filter((e) => e.type === t.id).length
              if (!count) return null
              return (
                <FilterPill key={t.id} active={typeFilter === t.id} onClick={() => setTypeFilter(t.id)} count={count}>
                  <span className="h-1.5 w-1.5 rounded-sm" style={{ backgroundColor: t.hex }} />
                  {t.label}
                </FilterPill>
              )
            })}
          </div>

          {filtered.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-sm font-medium text-slate-200">No events match this filter</p>
              <p className="mt-1 text-xs text-atlas-muted">Try a different search term or reset the disaster type.</p>
              <Button size="sm" variant="secondary" className="mt-3" onClick={() => { setQuery(''); setTypeFilter('All') }}>
                Reset filters
              </Button>
            </div>
          ) : (
            <div className="grid gap-2 p-3 sm:grid-cols-2 xl:grid-cols-3">
              {filtered.map((e) => {
                const meta = TYPE_META[e.type] || TYPE_META.Flood
                return (
                  <Link
                    key={e.id}
                    to={`/app/historical/${e.id}`}
                    className="group relative overflow-hidden rounded-xl border border-white/[0.06] bg-[#07111f]/70 p-3 transition-colors hover:border-atlas-cyan/25 hover:bg-[#0a1829]"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border"
                        style={{ borderColor: `${meta.hex}40`, backgroundColor: `${meta.hex}14`, color: meta.hex }}
                      >
                        <HazardIcon name={meta.icon} size={15} />
                      </span>
                      <div className="flex flex-col items-end gap-1">
                        <Badge tone={meta.tone}>{e.type}</Badge>
                        <span className="text-[8.5px] uppercase tracking-[0.08em] text-atlas-faint">{fmtDate(e.dateStart)}</span>
                      </div>
                    </div>
                    <h3 className="mt-2 text-[12px] font-semibold leading-snug text-slate-100 group-hover:text-white">{e.name}</h3>
                    <p className="mt-0.5 text-[9.5px] text-atlas-faint">{e.district}, {e.state}</p>
                    <p className="mt-1.5 line-clamp-2 text-[10px] leading-relaxed text-atlas-muted">{e.summary}</p>
                    <div className="mt-2 flex items-center justify-between gap-2 border-t border-white/[0.05] pt-2">
                      <span className="flex items-center gap-1 text-[9px] text-atlas-faint">
                        <Skull size={9} /> {e.deaths != null ? compactNumber(e.deaths) : '—'} reported
                      </span>
                      <span className="flex items-center gap-1 text-[9px] font-medium text-atlas-cyan">
                        Replay <ArrowUpRight size={10} />
                      </span>
                    </div>
                  </Link>
                )
              })}
            </div>
          )}
        </Panel>
      </div>

      <div className="mt-3 grid gap-3 xl:grid-cols-[minmax(0,1fr)_380px]">
        <Panel>
          <PanelHeader title="Source attribution" eyebrow="Where this sample comes from" icon={BookOpen} tag={<DataTag kind="static" />} dense />
          <div className="grid gap-2 p-3 sm:grid-cols-2">
            {HISTORICAL_SOURCES.map((s) => (
              <a
                key={s.name}
                href={s.url}
                target="_blank"
                rel="noreferrer"
                className="flex items-start gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] p-2.5 transition-colors hover:border-atlas-cyan/20 hover:bg-white/[0.035]"
              >
                <ExternalLink size={11} className="mt-0.5 shrink-0 text-atlas-cyan/80" />
                <span className="min-w-0">
                  <span className="block text-[10px] font-medium text-slate-200">{s.name}</span>
                  <span className="mt-0.5 block text-[8.5px] leading-relaxed text-atlas-faint">{s.description}</span>
                </span>
              </a>
            ))}
          </div>
        </Panel>

        <div className="space-y-3">
          <InfoNote variant="warning" title="Read before using these figures">
            {HISTORICAL_DISCLAIMER}
          </InfoNote>
          <InfoNote variant="info" title="Weather in the replay">
            Conditions shown during a replay are indicative reconstructions unless explicitly marked as an official observation. They are provided for context, not as a verified meteorological record.
          </InfoNote>
        </div>
      </div>
    </div>
  )
}
