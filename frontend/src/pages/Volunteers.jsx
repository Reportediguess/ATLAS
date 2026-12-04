import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Award,
  BadgeCheck,
  CheckCircle2,
  ClipboardList,
  Clock3,
  Filter,
  HandHeart,
  MapPin,
  Navigation,
  Phone,
  Radio,
  RefreshCw,
  Route,
  Search,
  Send,
  ShieldCheck,
  Siren,
  Sparkles,
  Star,
  TriangleAlert,
  UserCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react'
import { PageHeader } from '../components/ui/PageHeader'
import { Panel, PanelHeader, SubPanel } from '../components/ui/Panel'
import { Badge, DataTag, StatusBadge } from '../components/ui/Badge'
import { Button, IconButton } from '../components/ui/Button'
import { KpiTile } from '../components/ui/MetricCard'
import { FilterPill, Tabs } from '../components/ui/Tabs'
import { Field, Select, TextArea, TextInput, Checkbox } from '../components/ui/Form'
import { Modal } from '../components/ui/Modal'
import { EmptyState, InfoNote } from '../components/ui/EmptyState'
import { Avatar } from '../components/ui/Avatar'
import { AtlasMap } from '../components/map/AtlasMap'
import { useAuth } from '../context/AuthContext'
import { useRequests } from '../context/RequestsContext'
import { useInbox } from '../context/InboxContext'
import { useLocation } from '../context/LocationContext'
import { useToast } from '../context/ToastContext'
import {
  AVAILABILITY_META,
  DEMO_VOLUNTEERS,
  SKILLS,
  VERIFICATION_META,
  distanceKm,
  matchVolunteers,
} from '../data/volunteers'
import { REQUEST_STATUS } from '../data/requests'
import { cn, fmtDateTime, relativeTime } from '../lib/utils'

const TYPE_ICON = {
  Flood: 'Waves',
  Cyclone: 'Tornado',
  Landslide: 'Mountain',
  Heatwave: 'ThermometerSun',
  Thunderstorm: 'CloudLightning',
  Medical: 'HeartPulse',
  Fire: 'Flame',
  General: 'LifeBuoy',
}

const STATUS_FLOW = [
  { value: 'en_route', label: 'En route', icon: Navigation },
  { value: 'on_scene', label: 'On scene', icon: MapPin },
  { value: 'completed', label: 'Completed', icon: CheckCircle2 },
]

const SOS_INBOX_STATUS = {
  received: { label: 'Received', tone: 'amber' },
  accepted: { label: 'Accepted', tone: 'cyan' },
  acknowledged: { label: 'Acknowledged', tone: 'cyan' },
  en_route: { label: 'En route', tone: 'blue' },
  on_scene: { label: 'On scene', tone: 'blue' },
  completed: { label: 'Completed', tone: 'green' },
}

function AvailabilityPill({ value }) {
  const meta = AVAILABILITY_META[value] || AVAILABILITY_META.offline
  return (
    <Badge tone={meta.tone} dot>
      {meta.label}
    </Badge>
  )
}

function RequestCard({ request, onOpen, footer }) {
  const status = REQUEST_STATUS[request.status] || REQUEST_STATUS.open
  return (
    <div className="rounded-xl border border-white/[0.07] bg-[#07111f]/70 p-3 transition-colors hover:border-white/15">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 items-start gap-2.5">
          <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-atlas-cyan/20 bg-atlas-cyan/[0.06] text-atlas-cyan">
            <ClipboardList size={15} />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-[12px] font-semibold text-slate-100">{request.type} · {request.people} {request.people === 1 ? 'person' : 'people'}</h3>
              <StatusBadge status={request.status} meta={status} />
              {request.isDemo && <DataTag kind="demo" />}
            </div>
            <p className="mt-0.5 text-[9.5px] text-atlas-faint">
              {request.code} · {request.assignedVolunteerName ? `Assigned to ${request.assignedVolunteerName}` : 'Unassigned'}
            </p>
          </div>
        </div>
        <span className="mono text-[8.5px] text-atlas-faint">{relativeTime(request.createdAt)}</span>
      </div>
      <p className="mt-2 line-clamp-2 text-[10.5px] leading-relaxed text-atlas-muted">{request.need}</p>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[8.5px] text-atlas-faint">
        <span className="flex items-center gap-1"><MapPin size={9} /> {request.locationName || request.district}</span>
        <span className="flex items-center gap-1"><Clock3 size={9} /> {fmtDateTime(request.createdAt)}</span>
      </div>
      {request.skillsRequired?.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1">
          {request.skillsRequired.map((s) => (
            <span key={s} className="rounded border border-white/[0.07] bg-white/[0.03] px-1.5 py-0.5 text-[8px] text-atlas-muted">{s}</span>
          ))}
        </div>
      )}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.05] pt-2">
        <button onClick={() => onOpen(request)} className="text-[9.5px] font-medium text-atlas-cyan hover:underline">
          View details & timeline
        </button>
        {footer}
      </div>
    </div>
  )
}

export default function Volunteers() {
  const { user, isVolunteer } = useAuth()
  const { myRequests, volunteerQueue, completedByMe, createRequest, acceptRequest, declineRequest, updateStatus, cancelRequest, source, loading, reload } = useRequests()
  const { inbox, openCount: inboxOpen, loading: inboxLoading, lastPolledAt, refresh: refreshInbox, accept: acceptSos, decline: declineSos, acknowledge: acknowledgeSos, updateStatus: updateSosStatus } = useInbox()
  const { location } = useLocation()
  const { push } = useToast()
  const [searchParams] = useSearchParams()

  const isVolunteerDesk = Boolean(isVolunteer)
  const requestedTab = searchParams.get('tab')
  const [tab, setTab] = useState(isVolunteerDesk ? (requestedTab === 'inbox' ? 'inbox' : 'desk') : 'network')

  useEffect(() => {
    if (isVolunteerDesk && requestedTab) setTab(requestedTab)
  }, [requestedTab, isVolunteerDesk])

  const [query, setQuery] = useState('')
  const [skill, setSkill] = useState('All')
  const [availability, setAvailability] = useState('All')
  const [selected, setSelected] = useState(null)
  const [createOpen, setCreateOpen] = useState(false)
  const [busyId, setBusyId] = useState(null)
  const [form, setForm] = useState({
    type: 'Flood',
    severity: 'high',
    people: 1,
    need: '',
    contactPhone: '',
    contactConsent: false,
    skills: [],
  })

  const me = useMemo(
    () => DEMO_VOLUNTEERS.find((v) => v.id === user?.volunteerId) || DEMO_VOLUNTEERS.find((v) => v.userId === 'u-volunteer'),
    [user?.volunteerId],
  )

  const nearby = useMemo(
    () => matchVolunteers({ lat: location.lat, lon: location.lon, skills: form.skills, limit: 8 }),
    [location.lat, location.lon, form.skills],
  )

  const filteredVolunteers = useMemo(() => {
    const q = query.trim().toLowerCase()
    return DEMO_VOLUNTEERS.filter((v) => {
      const matchesQuery =
        !q ||
        [v.name, v.city, v.state, ...(v.skills || [])].some((value) => String(value).toLowerCase().includes(q))
      const matchesSkill = skill === 'All' || v.skills.includes(skill)
      const matchesAvailability =
        availability === 'All' ||
        (availability === 'Available' ? v.availability === 'available' : v.availability !== 'available')
      return matchesQuery && matchesSkill && matchesAvailability
    })
  }, [query, skill, availability])

  const mapVolunteers = filteredVolunteers.length ? filteredVolunteers : DEMO_VOLUNTEERS
  const openNearby = DEMO_VOLUNTEERS.filter((v) => v.verification === 'verified' && v.availability === 'available').length
  const verifiedCount = DEMO_VOLUNTEERS.filter((v) => v.verification === 'verified').length
  const myOpen = myRequests.filter((r) => !['completed', 'cancelled', 'declined'].includes(r.status)).length
  const queueOpen = volunteerQueue.filter((r) => r.status === 'open').length

  const set = (key, value) => setForm((prev) => ({ ...prev, [key]: value }))
  const toggleSkill = (value) =>
    setForm((prev) => ({
      ...prev,
      skills: prev.skills.includes(value) ? prev.skills.filter((s) => s !== value) : [...prev.skills, value],
    }))

  const withBusy = async (id, fn, successTitle) => {
    setBusyId(id)
    try {
      await fn()
      if (successTitle) push({ title: successTitle, message: 'Demonstration workspace only — no real notification was sent.', type: 'success' })
    } catch (error) {
      push({ title: 'Action could not be completed', message: error.message, type: 'error' })
    } finally {
      setBusyId(null)
    }
  }

  const withSosBusy = async (id, fn, successTitle) => {
    setBusyId(id)
    try {
      await fn()
      push({
        title: successTitle,
        message: 'This is an in-app demonstration update. No SMS, push, email or telephone call was sent.',
        type: 'success',
      })
    } catch (error) {
      push({ title: 'SOS action could not be completed', message: error.message, type: 'error' })
    } finally {
      setBusyId(null)
    }
  }

  const submitRequest = async (e) => {
    e.preventDefault()
    if (!form.need.trim()) {
      push({ title: 'Describe the assistance needed', message: 'A short description helps volunteers understand the request.', type: 'error' })
      return
    }
    try {
      const created = await createRequest({
        type: form.type,
        severity: form.severity,
        people: Number(form.people) || 1,
        need: form.need,
        skillsRequired: form.skills,
        lat: location.lat,
        lon: location.lon,
        locationName: `${location.name}, ${location.district || ''}`.replace(/, $/, ''),
        district: location.district,
        state: location.state,
        contactConsent: form.contactConsent,
        contactPhone: form.contactPhone,
      })
      setSelected(created)
      setCreateOpen(false)
      setForm({ type: 'Flood', severity: 'high', people: 1, need: '', contactPhone: '', contactConsent: false, skills: [] })
      push({
        title: 'Assistance request created (demo)',
        message: source === 'server' ? 'The backend accepted the request.' : 'Stored in the local demonstration workspace. No volunteer has been notified.',
        type: source === 'server' ? 'success' : 'warning',
        duration: 6000,
      })
    } catch (error) {
      push({ title: 'Could not create the request', message: error.message, type: 'error' })
    }
  }

  const tabs = isVolunteerDesk
    ? [
        { value: 'inbox', label: 'SOS inbox', icon: Siren, count: inboxOpen },
        { value: 'desk', label: 'Volunteer desk', icon: HandHeart, count: queueOpen },
        { value: 'network', label: 'Network map', icon: Users },
        { value: 'requests', label: 'My assignments', icon: ClipboardList, count: completedByMe.length },
      ]
    : [
        { value: 'network', label: 'Find volunteers', icon: Users },
        { value: 'requests', label: 'My requests', icon: ClipboardList, count: myOpen },
        { value: 'matching', label: 'How matching works', icon: Sparkles },
      ]

  return (
    <div>
      <PageHeader
        eyebrow="Volunteer network · demonstration"
        title={isVolunteerDesk ? 'Volunteer desk' : 'Volunteer network'}
        description={
          isVolunteerDesk
            ? `Welcome ${user?.name?.split(' ')[0] || 'volunteer'}. Review matched SOS and assistance requests, accept or decline them, and post status updates. The inbox refreshes in-app every 20 seconds. No push, SMS or email is sent.`
            : 'Explore verified community volunteers near the selected location and track your own assistance requests. All profiles and matches are fictional demonstration data.'
        }
        tags={
          <>
            <DataTag kind="demo" />
            <Badge tone={isVolunteerDesk ? 'green' : 'cyan'} dot>{isVolunteerDesk ? 'Volunteer portal' : 'Community portal'}</Badge>
            {isVolunteerDesk && <Badge tone="cyan" dot>In-app polling</Badge>}
            {source === 'server' ? <Badge tone="green">Backend connected</Badge> : <Badge tone="amber">Local workspace</Badge>}
          </>
        }
        actions={
          <>
            {!isVolunteerDesk && (
              <Button size="sm" variant="primary" icon={Send} onClick={() => setCreateOpen(true)}>
                Request assistance
              </Button>
            )}
            <Button size="sm" variant="secondary" icon={RefreshCw} loading={loading || inboxLoading} onClick={() => { reload(); refreshInbox() }}>
              Refresh
            </Button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiTile
          label={isVolunteerDesk ? 'Inbox + queue' : 'Verified volunteers'}
          value={isVolunteerDesk ? inboxOpen + queueOpen : verifiedCount}
          unit={isVolunteerDesk ? 'actionable requests' : `of ${DEMO_VOLUNTEERS.length} samples`}
          icon={isVolunteerDesk ? ClipboardList : BadgeCheck}
          tone="cyan"
          sub="Demonstration records only"
          tag={<DataTag kind="demo" />}
        />
        <KpiTile
          label="Available now"
          value={openNearby}
          icon={UserCheck}
          tone="green"
          sub="Sample availability flags"
          tag={<DataTag kind="demo" />}
        />
        <KpiTile
          label={isVolunteerDesk ? 'Completed by me' : 'My open requests'}
          value={isVolunteerDesk ? completedByMe.length : myOpen}
          icon={isVolunteerDesk ? CheckCircle2 : ClipboardList}
          tone={isVolunteerDesk ? 'violet' : 'amber'}
          sub={isVolunteerDesk ? 'Local demonstration history' : 'No responder is guaranteed'}
          tag={<DataTag kind="demo" />}
        />
        <KpiTile
          label="Selected area"
          value={location.name}
          icon={MapPin}
          tone="blue"
          sub={`${location.state} · third-party maps`}
          tag={<DataTag kind="demo" />}
        />
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <Tabs tabs={tabs} value={tab} onChange={setTab} />
        <p className="flex items-center gap-1.5 text-[9px] text-atlas-faint">
          <Radio size={10} /> No SMS, push or email delivery is connected
        </p>
      </div>

      {tab === 'network' && (
        <div className="mt-3 grid gap-3 xl:grid-cols-12">
          <Panel className="xl:col-span-7">
            <PanelHeader
              title="Volunteer map"
              eyebrow="Approximate sample locations"
              icon={MapPin}
              tag={<DataTag kind="demo" />}
              description="Markers show fictional volunteer home cities, not live positions or real-time tracking."
              dense
            />
            <div className="p-2">
              <AtlasMap
                className="h-[350px] rounded-lg sm:h-[420px]"
                volunteers={mapVolunteers}
                overlays={{ volunteers: true }}
                selectedLocation={location}
                showLayerControl={false}
                showLegend={false}
                scrollWheelZoom={false}
                zoom={5}
              />
            </div>
            <p className="border-t border-white/[0.055] px-3 py-2 text-[8.5px] leading-relaxed text-atlas-faint">
              No volunteer is tracked. Locations are city centroids from the demonstration directory. Base map © OpenStreetMap contributors.
            </p>
          </Panel>

          <div className="space-y-3 xl:col-span-5">
            <Panel>
              <PanelHeader title="Closest matches" eyebrow="Ranked by distance & skills" icon={Sparkles} tag={<DataTag kind="demo" />} dense />
              <div className="space-y-1.5 p-2">
                {nearby.map((v) => (
                  <div key={v.id} className="flex items-start gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] p-2">
                    <Avatar name={v.name} size={30} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-[10.5px] font-medium text-slate-200">{v.name}</p>
                        <span className="mono shrink-0 text-[8.5px] text-atlas-cyan">{v.distanceKm} km</span>
                      </div>
                      <p className="truncate text-[8.5px] text-atlas-faint">{v.city} · {v.skills.slice(0, 2).join(' · ')}</p>
                      <p className={cn('mt-0.5 text-[8px]', v.withinRadius ? 'text-atlas-green/80' : 'text-atlas-amber/80')}>
                        {v.withinRadius ? 'Within stated response radius' : 'Outside stated response radius'}
                      </p>
                    </div>
                  </div>
                ))}
                {nearby.length === 0 && <p className="p-2 text-[10px] text-atlas-muted">No verified, available volunteer matched this selection.</p>}
              </div>
              <div className="border-t border-white/[0.055] px-3 py-2">
                <p className="text-[8.5px] leading-relaxed text-atlas-faint">
                  Ranking is a simple demonstration heuristic: distance plus overlapping skills. It is not a validated dispatch model and does not account for real routes, hazards or capacity.
                </p>
              </div>
            </Panel>

            <InfoNote variant="warning" title="Matching is illustrative">
              The demonstration does not contact these people. An accepted request only changes a local status. For real help, use official emergency channels.
            </InfoNote>
          </div>

          <Panel className="xl:col-span-12">
            <PanelHeader
              title="Volunteer directory"
              eyebrow="Fictional sample profiles"
              icon={Users}
              tag={<DataTag kind="demo" />}
              actions={<span className="text-[9px] text-atlas-faint">{filteredVolunteers.length} of {DEMO_VOLUNTEERS.length}</span>}
            />
            <div className="flex flex-col gap-2 border-b border-white/[0.055] p-3 lg:flex-row lg:items-center">
              <div className="relative min-w-0 flex-1">
                <Search size={13} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-atlas-faint" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search by name, city or skill…"
                  className="input h-8 py-0 pl-8 pr-8 text-[11px]"
                  aria-label="Search volunteers"
                />
                {query && (
                  <button onClick={() => setQuery('')} className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-atlas-faint hover:text-white" aria-label="Clear search">
                    <X size={12} />
                  </button>
                )}
              </div>
              <select
                value={skill}
                onChange={(e) => setSkill(e.target.value)}
                className="select h-8 py-0 text-[10.5px] lg:w-[180px]"
                aria-label="Filter by skill"
              >
                <option value="All">All skills</option>
                {SKILLS.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
              <select
                value={availability}
                onChange={(e) => setAvailability(e.target.value)}
                className="select h-8 py-0 text-[10.5px] lg:w-[160px]"
                aria-label="Filter by availability"
              >
                <option value="All">Any availability</option>
                <option value="Available">Available only</option>
                <option value="Unavailable">Not available</option>
              </select>
            </div>

            {filteredVolunteers.length === 0 ? (
              <EmptyState
                icon={Filter}
                title="No volunteers match these filters"
                description="The demonstration directory is small. Try a different skill or clear the search."
                action={<Button size="sm" variant="secondary" onClick={() => { setQuery(''); setSkill('All'); setAvailability('All') }}>Reset filters</Button>}
              />
            ) : (
              <div className="grid gap-2 p-3 sm:grid-cols-2 xl:grid-cols-3">
                {filteredVolunteers.map((v) => {
                  const verification = VERIFICATION_META[v.verification] || VERIFICATION_META.pending
                  return (
                    <div key={v.id} className="rounded-xl border border-white/[0.07] bg-[#07111f]/70 p-3">
                      <div className="flex items-start gap-2.5">
                        <Avatar name={v.name} size={38} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[11.5px] font-semibold text-slate-100">{v.name}</p>
                          <p className="truncate text-[9px] text-atlas-faint">{v.city}, {v.state}</p>
                          <div className="mt-1 flex flex-wrap items-center gap-1">
                            <Badge tone={verification.tone}>{verification.label}</Badge>
                            <AvailabilityPill value={v.availability} />
                          </div>
                        </div>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1">
                        {v.skills.map((s) => (
                          <span key={s} className="rounded border border-white/[0.07] bg-white/[0.03] px-1.5 py-0.5 text-[8px] text-atlas-muted">{s}</span>
                        ))}
                      </div>
                      <div className="mt-2 flex items-center justify-between border-t border-white/[0.05] pt-2 text-[8.5px] text-atlas-faint">
                        <span className="flex items-center gap-1"><Star size={9} className="text-atlas-amber" /> {v.rating ?? '—'} · {v.completedMissions} missions</span>
                        <span className="mono">{v.responseRadiusKm} km radius</span>
                      </div>
                      <p className="mt-1.5 line-clamp-1 text-[8px] text-atlas-faint">{v.verificationNote}</p>
                    </div>
                  )
                })}
              </div>
            )}
          </Panel>
        </div>
      )}

      {tab === 'inbox' && (
        <div className="mt-3 grid gap-3 xl:grid-cols-12">
          <div className="space-y-3 xl:col-span-8">
            <Panel>
              <PanelHeader
                title="Matched SOS inbox"
                eyebrow="Verified volunteers only"
                icon={Siren}
                tag={<DataTag kind="demo" />}
                description="Only verified, available volunteers whose training and area match a request see it here. Approximate area only until you are assigned and the requester consents to location sharing."
                actions={<Badge tone={inboxOpen ? 'amber' : 'green'} dot>{inboxOpen} actionable</Badge>}
              />
              {inbox.length === 0 ? (
                <EmptyState
                  icon={ShieldCheck}
                  title="No matched SOS right now"
                  description="New requests appear through in-app polling every 20 seconds. Nothing is delivered by SMS, browser push, email or telephone."
                  compact
                />
              ) : (
                <div className="space-y-2 p-3">
                  {inbox.map((item) => {
                    const meta = SOS_INBOX_STATUS[item.status] || SOS_INBOX_STATUS.received
                    return (
                      <div key={item.id} className={cn('rounded-xl border bg-[#07111f]/70 p-3', item.assignedToMe ? 'border-atlas-cyan/30' : 'border-white/[0.07]')}>
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="flex min-w-0 items-start gap-2.5">
                            <span className={cn('mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg border', item.assignedToMe ? 'border-atlas-cyan/25 bg-atlas-cyan/[0.07] text-atlas-cyan' : 'border-atlas-red/25 bg-atlas-red/[0.07] text-atlas-red')}>
                              <Siren size={15} />
                            </span>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <h3 className="text-[12px] font-semibold text-slate-100">
                                  {item.hazardType} · {item.people} {item.people === 1 ? 'person' : 'people'}
                                </h3>
                                <Badge tone={meta.tone} dot>{meta.label}</Badge>
                                <Badge tone={item.severity === 'critical' ? 'red' : 'muted'}>{item.severity}</Badge>
                                {item.assignedToMe && <Badge tone="cyan">Assigned to you</Badge>}
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[8.5px] text-atlas-faint">
                                <span className="flex items-center gap-1"><Clock3 size={9} /> Requested {relativeTime(item.requestTime)}</span>
                                <span className="flex items-center gap-1"><MapPin size={9} /> {item.area}</span>
                                {item.distanceKm != null && <span>{item.distanceKm} km approx.</span>}
                              </div>
                            </div>
                          </div>
                          <span className="mono text-[8.5px] text-atlas-faint">{fmtDateTime(item.requestTime)}</span>
                        </div>

                        <p className="mt-2 text-[10.5px] leading-relaxed text-atlas-muted">{item.need || 'No written description provided.'}</p>

                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          <span className="text-[8.5px] text-atlas-faint">Match:</span>
                          <span className="rounded border border-atlas-cyan/15 bg-atlas-cyan/[0.05] px-1.5 py-0.5 text-[8px] text-atlas-cyan/90">{item.matchReason}</span>
                          {(item.skillsRelevant || []).map((skill) => (
                            <span key={skill} className="rounded border border-white/[0.07] bg-white/[0.03] px-1.5 py-0.5 text-[8px] text-atlas-muted">{skill}</span>
                          ))}
                        </div>

                        {item.approximate ? (
                          <p className="mt-2 rounded-md border border-atlas-amber/20 bg-atlas-amber/[0.04] px-2 py-1 text-[8.5px] leading-relaxed text-[#e0b370]">
                            Privacy: precise coordinates and contact details stay hidden until you are assigned and the requester consents to location sharing. Use the approximate area to decide whether to accept.
                          </p>
                        ) : (
                          <div className="mt-2 grid gap-1.5 rounded-md border border-atlas-cyan/15 bg-atlas-cyan/[0.035] px-2 py-1.5 text-[8.5px] text-atlas-cyan/90 sm:grid-cols-2">
                            <span>Location: {item.locationName}</span>
                            <span>Consent: location sharing given</span>
                            <span>Contact: {item.contactName || 'Requester'}</span>
                            <span>Phone: {item.contactPhone || 'Not provided'}</span>
                            {item.lat != null && <span className="mono sm:col-span-2">Coordinates: {Number(item.lat).toFixed(4)}, {Number(item.lon).toFixed(4)}</span>}
                          </div>
                        )}

                        <div className="mt-2.5 flex flex-wrap items-center justify-end gap-1.5 border-t border-white/[0.05] pt-2">
                          {item.canAccept && (
                            <>
                              <Button
                                size="xs"
                                variant="primary"
                                icon={CheckCircle2}
                                loading={busyId === item.id}
                                onClick={() => withSosBusy(item.id, () => acceptSos(item.id), 'SOS accepted — details unlocked')}
                              >
                                Accept
                              </Button>
                              <Button
                                size="xs"
                                variant="ghost"
                                icon={XCircle}
                                loading={busyId === item.id}
                                onClick={() => withSosBusy(item.id, () => declineSos(item.id), 'SOS removed from your inbox')}
                              >
                                Decline
                              </Button>
                            </>
                          )}
                          {item.assignedToMe && (
                            <>
                              {item.status !== 'acknowledged' && (
                                <Button
                                  size="xs"
                                  variant="secondary"
                                  icon={ShieldCheck}
                                  loading={busyId === item.id}
                                  onClick={() => withSosBusy(item.id, () => acknowledgeSos(item.id), 'SOS acknowledged')}
                                >
                                  Acknowledge
                                </Button>
                              )}
                              {['accepted', 'acknowledged'].includes(item.status) && (
                                <Button
                                  size="xs"
                                  variant="secondary"
                                  icon={Navigation}
                                  loading={busyId === item.id}
                                  onClick={() => withSosBusy(item.id, () => updateSosStatus(item.id, 'en_route', 'Volunteer reports they are en route.'), 'Status set to en route')}
                                >
                                  En route
                                </Button>
                              )}
                              {item.status === 'en_route' && (
                                <Button
                                  size="xs"
                                  variant="secondary"
                                  icon={MapPin}
                                  loading={busyId === item.id}
                                  onClick={() => withSosBusy(item.id, () => updateSosStatus(item.id, 'on_scene', 'Volunteer reports they are on scene.'), 'Status set to on scene')}
                                >
                                  On scene
                                </Button>
                              )}
                              {['en_route', 'on_scene'].includes(item.status) && (
                                <Button
                                  size="xs"
                                  variant="success"
                                  icon={CheckCircle2}
                                  loading={busyId === item.id}
                                  onClick={() => withSosBusy(item.id, () => updateSosStatus(item.id, 'completed', 'Volunteer marked the assistance complete.'), 'SOS marked complete')}
                                >
                                  Complete
                                </Button>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
              <div className="border-t border-white/[0.055] px-3 py-2">
                <p className="text-[8.5px] leading-relaxed text-atlas-faint">
                  Accepting changes a demonstration record and unlocks consent-based details. It does not dispatch a team,
                  contact an emergency service or guarantee that help reaches the requester.
                </p>
              </div>
            </Panel>
          </div>

          <div className="space-y-3 xl:col-span-4">
            <Panel>
              <PanelHeader title="Inbox behaviour" eyebrow="Polling & privacy" icon={Radio} dense />
              <div className="space-y-2 p-3 text-[9.5px] leading-relaxed text-atlas-muted">
                <p>Only volunteers with a verified profile and available status are matched. Pending, suspended, offline and busy profiles are excluded.</p>
                <p>Requests are matched by response area plus relevant training for the disaster category. Declining a request removes it from your inbox and prevents automatic re-matching.</p>
                <p>Before assignment you see the approximate area only. Precise coordinates and contact details require assignment and the requester&apos;s separate consent.</p>
                <p className="text-atlas-faint">Last in-app poll: {lastPolledAt ? relativeTime(lastPolledAt) : 'not yet'} · refresh interval 20s</p>
              </div>
            </Panel>
            <InfoNote variant="danger" title="Not an emergency service">
              In-app polling is not a paging system. No SMS, browser push, email or telephone call is sent. In immediate
              danger, call <a href="tel:112" className="text-atlas-cyan underline">112</a>.
            </InfoNote>
            <Panel className="p-3">
              <p className="label-xs mb-1.5">Your eligibility</p>
              <div className="flex flex-wrap gap-1.5">
                <Badge tone={me?.verification === 'verified' ? 'green' : 'amber'} dot>{me?.verification || 'Unknown'} profile</Badge>
                <Badge tone={me?.availability === 'available' ? 'green' : 'amber'} dot>{me?.availability || 'Unknown'} availability</Badge>
                <Badge tone="cyan">{me?.responseRadiusKm ?? 30} km radius</Badge>
              </div>
            </Panel>
          </div>
        </div>
      )}

      {tab === 'desk' && (
        <div className="mt-3 grid gap-3 xl:grid-cols-12">
          <div className="space-y-3 xl:col-span-8">
            <Panel>
              <PanelHeader
                title="Assistance queue"
                eyebrow="Explicit requests only"
                icon={HandHeart}
                tag={<DataTag kind="demo" />}
                description="These records come from SOS submissions and the assistance form. A public warning never creates a person-level request."
                actions={<Badge tone="amber">{queueOpen} open</Badge>}
              />
              {volunteerQueue.length === 0 ? (
                <EmptyState
                  icon={CheckCircle2}
                  title="No requests are waiting"
                  description="The demonstration queue is clear. New requests appear here when someone submits one in this workspace."
                  compact
                />
              ) : (
                <div className="space-y-2 p-3">
                  {volunteerQueue.map((request) => (
                    <RequestCard
                      key={request.id}
                      request={request}
                      onOpen={setSelected}
                      footer={
                        <div className="flex flex-wrap items-center gap-1.5">
                          {request.status === 'open' && (
                            <>
                              <Button
                                size="xs"
                                variant="primary"
                                icon={CheckCircle2}
                                loading={busyId === request.id}
                                onClick={() => withBusy(request.id, () => acceptRequest(request.id), 'Request accepted (demo)')}
                              >
                                Accept
                              </Button>
                              <Button
                                size="xs"
                                variant="ghost"
                                icon={XCircle}
                                onClick={() => withBusy(request.id, () => declineRequest(request.id), 'Request declined (demo)')}
                              >
                                Decline
                              </Button>
                            </>
                          )}
                          {request.assignedVolunteerId === (me?.id || 'vol-priya') && request.status !== 'open' && (
                            <div className="flex flex-wrap gap-1">
                              {STATUS_FLOW.filter((s) => (REQUEST_STATUS[request.status]?.step ?? 0) < (REQUEST_STATUS[s.value]?.step ?? 9)).map((s) => (
                                <Button
                                  key={s.value}
                                  size="xs"
                                  variant={s.value === 'completed' ? 'success' : 'secondary'}
                                  icon={s.icon}
                                  loading={busyId === request.id}
                                  onClick={() => withBusy(request.id, () => updateStatus(request.id, s.value), `Status set to ${s.label.toLowerCase()} (demo)`)}
                                >
                                  {s.label}
                                </Button>
                              ))}
                            </div>
                          )}
                        </div>
                      }
                    />
                  ))}
                </div>
              )}
              <div className="border-t border-white/[0.055] px-3 py-2">
                <p className="text-[8.5px] leading-relaxed text-atlas-faint">
                  Accept/decline and status updates are demonstration actions recorded in this browser. They do not notify the requester, dispatch a team or contact emergency services.
                </p>
              </div>
            </Panel>

            <Panel>
              <PanelHeader title="My assignments" eyebrow="Accepted & completed samples" icon={ClipboardList} tag={<DataTag kind="demo" />} dense />
              {completedByMe.length === 0 ? (
                <EmptyState
                  icon={ClipboardList}
                  title="No completed assignments yet"
                  description="Accepted requests you mark as completed will be listed here for the demonstration record."
                  compact
                />
              ) : (
                <div className="divide-y divide-white/[0.05]">
                  {completedByMe.map((request) => (
                    <div key={request.id} className="flex flex-wrap items-center justify-between gap-2 p-3">
                      <div className="min-w-0">
                        <p className="truncate text-[10.5px] font-medium text-slate-200">{request.code} · {request.type}</p>
                        <p className="truncate text-[8.5px] text-atlas-faint">{request.locationName} · completed {relativeTime(request.updatedAt)}</p>
                      </div>
                      <StatusBadge status={request.status} meta={REQUEST_STATUS[request.status]} />
                    </div>
                  ))}
                </div>
              )}
            </Panel>
          </div>

          <div className="space-y-3 xl:col-span-4">
            <Panel>
              <PanelHeader title="My volunteer profile" eyebrow="Demonstration identity" icon={ShieldCheck} dense />
              <div className="p-3">
                <div className="flex items-center gap-2.5">
                  <Avatar name={user?.name || 'Volunteer'} size={44} />
                  <div className="min-w-0">
                    <p className="truncate text-[12px] font-semibold text-slate-100">{user?.name || 'Volunteer'}</p>
                    <p className="truncate text-[9px] text-atlas-faint">{user?.email}</p>
                    <div className="mt-1 flex flex-wrap gap-1">
                      <Badge tone={VERIFICATION_META[me?.verification]?.tone || 'amber'}>{VERIFICATION_META[me?.verification]?.label || 'Sample'}</Badge>
                      <AvailabilityPill value={me?.availability || 'offline'} />
                    </div>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {[
                    ['Missions', me?.completedMissions ?? 0],
                    ['Rating', me?.rating ?? '—'],
                    ['Radius', `${me?.responseRadiusKm ?? 30} km`],
                  ].map(([label, value]) => (
                    <div key={label} className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-2">
                      <p className="text-[8px] uppercase tracking-[0.1em] text-atlas-faint">{label}</p>
                      <p className="num mt-0.5 text-[11.5px] font-semibold text-slate-200">{value}</p>
                    </div>
                  ))}
                </div>
                <p className="label-xs mb-1.5 mt-3">Skills</p>
                <div className="flex flex-wrap gap-1">
                  {(me?.skills || []).map((s) => (
                    <span key={s} className="rounded border border-atlas-cyan/15 bg-atlas-cyan/[0.05] px-1.5 py-0.5 text-[8px] text-atlas-cyan/90">{s}</span>
                  ))}
                </div>
                <p className="mt-3 border-t border-white/[0.055] pt-2 text-[8.5px] leading-relaxed text-atlas-faint">
                  {me?.verificationNote || 'Sample volunteer profile.'} Contact details are masked in the demonstration.
                </p>
              </div>
            </Panel>

            <Panel>
              <PanelHeader title="Response status flow" eyebrow="What each state means" icon={Route} dense />
              <div className="space-y-1.5 p-3">
                {STATUS_FLOW.map((s, i) => (
                  <div key={s.value} className="flex items-center gap-2">
                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md border border-white/[0.08] bg-white/[0.03] text-atlas-cyan"><s.icon size={11} /></span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] font-medium text-slate-200">{s.label}</p>
                      <p className="text-[8px] text-atlas-faint">{i === 0 ? 'Volunteer is travelling (demonstration).' : i === 1 ? 'Volunteer reports arrival (demonstration).' : 'Assistance marked complete — not verified.'}</p>
                    </div>
                  </div>
                ))}
              </div>
            </Panel>

            <InfoNote variant="danger" title="Not an emergency service">
              A volunteer accepting a request does not mean official rescue is coming. In immediate danger, call <a href="tel:112" className="text-atlas-cyan underline">112</a> or use <Link to="/app/sos" className="text-atlas-cyan underline">Emergency SOS</Link>.
            </InfoNote>
          </div>
        </div>
      )}

      {tab === 'requests' && (
        <div className="mt-3 grid gap-3 xl:grid-cols-12">
          <Panel className="xl:col-span-8">
            <PanelHeader
              title={isVolunteerDesk ? 'My assignment history' : 'My assistance requests'}
              eyebrow="Created in this workspace"
              icon={ClipboardList}
              tag={<DataTag kind="demo" />}
              description="Every request was explicitly submitted. Cancelling is local demonstration state and does not stop any official response."
              actions={!isVolunteerDesk ? <Button size="xs" variant="primary" icon={Send} onClick={() => setCreateOpen(true)}>New request</Button> : null}
            />
            {myRequests.length === 0 ? (
              <EmptyState
                icon={ClipboardList}
                title="No requests yet"
                description={isVolunteerDesk ? 'Requests you create or accept in the demonstration will appear here.' : 'Create a demonstration assistance request to explore how the volunteer workflow responds.'}
                action={!isVolunteerDesk ? <Button size="sm" variant="primary" icon={Send} onClick={() => setCreateOpen(true)}>Request assistance</Button> : null}
              />
            ) : (
              <div className="space-y-2 p-3">
                {myRequests.map((request) => (
                  <RequestCard
                    key={request.id}
                    request={request}
                    onOpen={setSelected}
                    footer={
                      !['completed', 'cancelled', 'declined'].includes(request.status) && (
                        <div className="flex gap-1.5">
                          <Button size="xs" variant="ghost" onClick={() => setSelected(request)}>Details</Button>
                          <Button
                            size="xs"
                            variant="ghost"
                            icon={XCircle}
                            onClick={() => withBusy(request.id, () => cancelRequest(request.id), 'Request cancelled')}
                          >
                            Cancel
                          </Button>
                        </div>
                      )
                    }
                  />
                ))}
              </div>
            )}
          </Panel>

          <div className="space-y-3 xl:col-span-4">
            <Panel>
              <PanelHeader title="What happens next" eyebrow="Demonstration behaviour" icon={Sparkles} dense />
              <div className="space-y-2 p-3 text-[10px] leading-relaxed text-atlas-muted">
                <p>A request is stored with its original timestamp and a status. It does not contact anyone automatically.</p>
                <p>When the backend is configured, the API is called. Otherwise the record stays in this browser&apos;s local workspace.</p>
                <p>Volunteer actions are only visible in this demonstration — they are not a real dispatch or acknowledgement.</p>
                <p>Public warnings in the Alert Centre stay separate from your person-level request.</p>
              </div>
            </Panel>
            <InfoNote variant="info" title="Privacy">
              Share only what a responder needs. Location sharing with volunteers is a separate consent, can be withheld, and can be stopped at any time in Settings.
            </InfoNote>
            <Panel className="p-3">
              <p className="label-xs mb-1.5">Related modules</p>
              <div className="space-y-1">
                <Link to="/app/sos" className="flex items-center justify-between rounded-md px-1.5 py-1 text-[9.5px] text-atlas-muted hover:bg-white/[0.035] hover:text-atlas-cyan">
                  Emergency SOS <Siren size={10} />
                </Link>
                <Link to="/app/alerts" className="flex items-center justify-between rounded-md px-1.5 py-1 text-[9.5px] text-atlas-muted hover:bg-white/[0.035] hover:text-atlas-cyan">
                  Public bulletins <TriangleAlert size={10} />
                </Link>
                <Link to="/app/settings" className="flex items-center justify-between rounded-md px-1.5 py-1 text-[9.5px] text-atlas-muted hover:bg-white/[0.035] hover:text-atlas-cyan">
                  Privacy settings <ShieldCheck size={10} />
                </Link>
              </div>
            </Panel>
          </div>
        </div>
      )}

      {tab === 'matching' && (
        <div className="mt-3 grid gap-3 xl:grid-cols-12">
          <Panel className="xl:col-span-7">
            <PanelHeader title="How the demonstration matching works" eyebrow="Transparent heuristic" icon={Sparkles} tag={<DataTag kind="demo" />} />
            <div className="space-y-3 p-4">
              {[
                {
                  step: '01',
                  title: 'Eligibility filter',
                  body: 'Only profiles marked verified and available are considered. Pending, suspended and busy volunteers are excluded from the closest-match list.',
                },
                {
                  step: '02',
                  title: 'Distance',
                  body: 'Straight-line haversine distance from the selected location to the volunteer city centroid. This ignores roads, bridges, floodwater and travel time.',
                },
                {
                  step: '03',
                  title: 'Skill overlap',
                  body: 'Overlapping skills add a small score bonus. The weighting is arbitrary and has not been validated against response outcomes.',
                },
                {
                  step: '04',
                  title: 'No automatic dispatch',
                  body: 'The list is informational. Nothing is sent to a volunteer without an explicit action in the volunteer portal — and even then this build does not deliver a real notification.',
                },
              ].map((s) => (
                <div key={s.step} className="flex items-start gap-3">
                  <span className="mono mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-md border border-atlas-cyan/20 bg-atlas-cyan/[0.06] text-[9px] text-atlas-cyan">{s.step}</span>
                  <div>
                    <h3 className="text-[11.5px] font-semibold text-slate-100">{s.title}</h3>
                    <p className="mt-0.5 text-[10px] leading-relaxed text-atlas-muted">{s.body}</p>
                  </div>
                </div>
              ))}
            </div>
          </Panel>
          <div className="space-y-3 xl:col-span-5">
            <Panel>
              <PanelHeader title="Your current match inputs" eyebrow="From the selected location" icon={Navigation} dense />
              <div className="space-y-2 p-3 text-[10px] text-atlas-muted">
                <div className="flex justify-between gap-2"><span>Location</span><span className="text-right text-slate-200">{location.name}, {location.state}</span></div>
                <div className="flex justify-between gap-2"><span>Coordinates</span><span className="mono text-slate-200">{location.lat.toFixed(3)}, {location.lon.toFixed(3)}</span></div>
                <div className="flex justify-between gap-2"><span>Candidate volunteers</span><span className="text-slate-200">{DEMO_VOLUNTEERS.length}</span></div>
                <div className="flex justify-between gap-2"><span>Eligible after filter</span><span className="text-slate-200">{openNearby}</span></div>
                <div className="flex justify-between gap-2"><span>Selected skills</span><span className="text-right text-slate-200">{form.skills.length ? form.skills.join(', ') : 'None'}</span></div>
              </div>
            </Panel>
            <InfoNote variant="warning" title="Limitations">
              Straight-line distance can be dangerously misleading during a disaster. A volunteer 3 km away may be unreachable across a flooded road. Real coordination requires local knowledge and official tasking.
            </InfoNote>
            <Panel className="p-3">
              <p className="label-xs mb-1">Data class</p>
              <div className="flex flex-wrap gap-1.5">
                <DataTag kind="demo" />
                <DataTag kind="estimate" />
                <Badge tone="violet">Heuristic</Badge>
                <Badge tone="muted">Not calibrated</Badge>
              </div>
            </Panel>
          </div>
        </div>
      )}

      <div className="mt-3">
        <InfoNote variant="warning" title="Volunteer network limitations">
          Every volunteer, request and status in this module is fictional demonstration data. Nothing here contacts a real person or dispatches a responder. Do not use it to coordinate a real emergency. Call 112 or your district control room.
        </InfoNote>
      </div>

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `${selected.code} · ${selected.type}` : 'Request detail'}
        description="Demonstration request record with its full local timeline."
        icon={ClipboardList}
        width="max-w-2xl"
        footer={
          <>
            <Button variant="ghost" onClick={() => setSelected(null)}>Close</Button>
            {selected && !['completed', 'cancelled', 'declined'].includes(selected.status) && !isVolunteerDesk && (
              <Button
                variant="secondary"
                icon={XCircle}
                onClick={() => {
                  const id = selected.id
                  withBusy(id, () => cancelRequest(id), 'Request cancelled')
                  setSelected(null)
                }}
              >
                Cancel request
              </Button>
            )}
            {selected?.status === 'open' && isVolunteerDesk && (
              <Button
                variant="primary"
                icon={CheckCircle2}
                loading={busyId === selected.id}
                onClick={async () => {
                  const id = selected.id
                  await withBusy(id, () => acceptRequest(id), 'Request accepted (demo)')
                  setSelected(null)
                }}
              >
                Accept request
              </Button>
            )}
          </>
        }
      >
        {selected && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge status={selected.status} meta={REQUEST_STATUS[selected.status]} />
              <Badge tone="muted">{selected.severity}</Badge>
              <DataTag kind="demo" />
              <span className="mono ml-auto text-[9px] text-atlas-faint">{fmtDateTime(selected.createdAt)}</span>
            </div>
            <SubPanel>
              <p className="label-xs mb-1">Need</p>
              <p className="text-[11px] leading-relaxed text-slate-200">{selected.need}</p>
              {selected.notes && <p className="mt-1.5 text-[10px] leading-relaxed text-atlas-muted">{selected.notes}</p>}
            </SubPanel>
            <div className="grid gap-2 sm:grid-cols-2">
              {[
                ['Requester', selected.requesterName || '—'],
                ['People', String(selected.people ?? '—')],
                ['Location', selected.locationName || selected.district || '—'],
                ['Coordinates', selected.lat != null ? `${Number(selected.lat).toFixed(3)}, ${Number(selected.lon).toFixed(3)}` : 'Not shared'],
                ['Assigned volunteer', selected.assignedVolunteerName || 'Unassigned'],
                ['Contact consent', selected.contactConsent ? 'Consent given for demo contact' : 'Not given'],
              ].map(([label, value]) => (
                <div key={label} className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-2">
                  <p className="text-[8px] uppercase tracking-[0.1em] text-atlas-faint">{label}</p>
                  <p className="mt-0.5 text-[10px] text-slate-200">{value}</p>
                </div>
              ))}
            </div>
            <div>
              <p className="label-xs mb-1.5">Timeline</p>
              <ol className="space-y-2 border-l border-white/[0.08] pl-3">
                {(selected.timeline || []).map((t, i) => (
                  <li key={`${t.at}-${i}`} className="relative">
                    <span className="absolute -left-[17px] top-1 h-1.5 w-1.5 rounded-full bg-atlas-cyan/70" />
                    <p className="text-[10px] font-medium text-slate-200">{t.label}</p>
                    <p className="text-[8.5px] text-atlas-faint">{fmtDateTime(t.at)} · {t.note}</p>
                  </li>
                ))}
                {!selected.timeline?.length && <li className="text-[10px] text-atlas-muted">No timeline entries recorded.</li>}
              </ol>
            </div>
            <p className="rounded-md border border-atlas-amber/20 bg-atlas-amber/[0.04] p-2 text-[9px] leading-relaxed text-[#e0b370]">
              <TriangleAlert size={10} className="mr-1 inline" />
              This request is a demonstration record. Its status does not indicate that any responder is aware of or responding to it.
            </p>
          </div>
        )}
      </Modal>

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Request assistance"
        description="Creates a demonstration request for the volunteer workflow. It does not contact anyone."
        icon={HandHeart}
        width="max-w-2xl"
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button variant="primary" icon={Send} onClick={submitRequest}>Create request</Button>
          </>
        }
      >
        <form onSubmit={submitRequest} className="space-y-3" id="assistance-form">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Situation" required htmlFor="req-type">
              <Select id="req-type" value={form.type} onChange={(e) => set('type', e.target.value)}>
                {Object.keys(TYPE_ICON).map((t) => <option key={t} value={t}>{t}</option>)}
              </Select>
            </Field>
            <Field label="Urgency" htmlFor="req-severity">
              <Select id="req-severity" value={form.severity} onChange={(e) => set('severity', e.target.value)}>
                <option value="low">Low — non-urgent</option>
                <option value="medium">Medium — needs help soon</option>
                <option value="high">High — danger to life soon</option>
                <option value="critical">Critical — immediate danger</option>
              </Select>
            </Field>
            <Field label="People needing help" required htmlFor="req-people">
              <TextInput id="req-people" type="number" min="1" max="100" value={form.people} onChange={(e) => set('people', e.target.value)} />
            </Field>
            <Field label="Contact phone (optional)" htmlFor="req-phone" hint="Demo field">
              <TextInput id="req-phone" value={form.contactPhone} onChange={(e) => set('contactPhone', e.target.value)} placeholder="+91…" inputMode="tel" />
            </Field>
          </div>
          <Field label="What do you need?" required hint={`${form.need.length}/400`} htmlFor="req-need">
            <TextArea
              id="req-need"
              rows={3}
              maxLength={400}
              value={form.need}
              onChange={(e) => set('need', e.target.value)}
              placeholder="For example: drinking water and baby food for a family on the second floor, road below is flooded."
            />
          </Field>
          <div>
            <p className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.1em] text-atlas-muted">Skills that would help</p>
            <div className="flex flex-wrap gap-1.5">
              {SKILLS.map((s) => (
                <FilterPill key={s} active={form.skills.includes(s)} onClick={() => toggleSkill(s)}>
                  {s}
                </FilterPill>
              ))}
            </div>
          </div>
          <div className="rounded-lg border border-white/[0.07] bg-white/[0.02] p-3">
            <div className="flex items-center gap-2 text-[10px] text-atlas-muted">
              <MapPin size={12} className="shrink-0 text-atlas-cyan" />
              <span>Location: <span className="text-slate-200">{location.name}, {location.state}</span></span>
            </div>
            <Checkbox
              className="mt-2"
              checked={form.contactConsent}
              onChange={(v) => set('contactConsent', v)}
              label="I consent to a demo volunteer seeing my approximate area and contact note"
              description="Separate from device-location sharing. You can withhold this and still create the request."
            />
          </div>
          <div className="rounded-lg border border-atlas-amber/20 bg-atlas-amber/[0.04] p-2.5">
            <p className="flex items-start gap-2 text-[9.5px] leading-relaxed text-[#e7bc7a]">
              <TriangleAlert size={11} className="mt-0.5 shrink-0" />
              This request is a demonstration record. No volunteer, agency or responder is notified. In immediate danger, call 112.
            </p>
          </div>
        </form>
      </Modal>
    </div>
  )
}
