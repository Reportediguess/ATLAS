import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Clock3,
  FileDown,
  HeartPulse,
  Info,
  LifeBuoy,
  Lock,
  MapPin,
  Navigation,
  Phone,
  Printer,
  RefreshCw,
  ShieldAlert,
  Siren,
  Trash2,
  User,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react'
import { PageHeader } from '../components/ui/PageHeader'
import { Panel, PanelHeader, SubPanel } from '../components/ui/Panel'
import { Badge, DataTag } from '../components/ui/Badge'
import { Button, IconButton } from '../components/ui/Button'
import { KpiTile } from '../components/ui/MetricCard'
import { Checkbox, Field, Select, TextArea, TextInput } from '../components/ui/Form'
import { ConfirmDialog, Modal } from '../components/ui/Modal'
import { EmptyState, InfoNote } from '../components/ui/EmptyState'
import { HazardIcon } from '../components/ui/HazardIcon'
import { useSos } from '../context/SosContext'
import { useAuth } from '../context/AuthContext'
import { useLocation } from '../context/LocationContext'
import { useToast } from '../context/ToastContext'
import { EMERGENCY_GUIDES, EMERGENCY_LIMITS, LOCAL_EMERGENCY_CONTACTS, SOS_STATUS } from '../data/guides'
import { cn, fmtDateTime, formatCoords, relativeTime } from '../lib/utils'

const STATUS_TONE = {
  pending_offline: 'amber',
  queued: 'cyan',
  sending: 'cyan',
  sent: 'green',
  acknowledged: 'cyan',
  accepted: 'cyan',
  en_route: 'blue',
  on_scene: 'blue',
  completed: 'green',
  failed: 'red',
  cancelled: 'muted',
  draft: 'muted',
}

const HAZARD_OPTIONS = [
  { value: 'General', label: 'General emergency', icon: 'LifeBuoy' },
  { value: 'Flood', label: 'Flood / water rising', icon: 'Waves' },
  { value: 'Earthquake', label: 'Earthquake / structural collapse', icon: 'Activity' },
  { value: 'Fire', label: 'Fire', icon: 'Flame' },
  { value: 'Cyclone', label: 'Cyclone / severe wind', icon: 'Tornado' },
  { value: 'Landslide', label: 'Landslide / debris flow', icon: 'Mountain' },
  { value: 'Heatwave', label: 'Heatwave / extreme heat', icon: 'ThermometerSun' },
  { value: 'Medical', label: 'Medical emergency', icon: 'HeartPulse' },
  { value: 'Other', label: 'Other / not sure', icon: 'LifeBuoy' },
]

const EMPTY_PROFILE = {
  bloodGroup: '',
  allergies: '',
  conditions: '',
  medications: '',
  emergencyContactName: '',
  emergencyContactPhone: '',
}

function GuideIcon({ name, ...props }) {
  return <HazardIcon name={name} {...props} />
}

export default function Sos() {
  const { user, token } = useAuth()
  const { queue, pendingCount, acknowledgedCount, profile, online, syncing, storageError, nextRetryAt, lastSyncAt, createSos, retry, cancel, remove, saveProfile, updateConsent, flush } = useSos()
  const { location, lastKnown, requestDeviceLocation } = useLocation()
  const { push } = useToast()

  const [form, setForm] = useState({
    hazardType: 'General',
    severity: 'high',
    people: 1,
    need: '',
    notes: '',
    contactName: user?.name || '',
    contactPhone: '',
    consentVolunteerLocation: false,
    consentContact: false,
    consentMedical: false,
    useDevice: false,
  })
  const [acknowledged, setAcknowledged] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [confirm112, setConfirm112] = useState(false)
  const [removeId, setRemoveId] = useState(null)
  const [profileOpen, setProfileOpen] = useState(false)
  const [profileDraft, setProfileDraft] = useState(profile || EMPTY_PROFILE)
  const [guideId, setGuideId] = useState('general')
  const [locating, setLocating] = useState(false)
  const [reviewOpen, setReviewOpen] = useState(false)
  const [reviewPayload, setReviewPayload] = useState(null)

  const selectedGuide = useMemo(() => EMERGENCY_GUIDES.find((g) => g.id === guideId) || EMERGENCY_GUIDES[0], [guideId])
  const isLocalOnly = Boolean(user?.localOnly) || !token
  const effectiveLocation = form.useDevice && lastKnown ? { ...lastKnown, name: 'Device location', state: 'Last known fix' } : location

  const set = (key, value) => setForm((prev) => ({ ...prev, [key]: value }))

  const focusSosForm = () => {
    document.getElementById('sos-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    window.setTimeout(() => document.getElementById('need')?.focus(), 320)
  }

  const useDeviceLocation = async () => {
    setLocating(true)
    try {
      await requestDeviceLocation()
      set('useDevice', true)
      push({ title: 'Device location captured', message: 'The last-known point is stored only on this device.', type: 'success' })
    } catch (error) {
      push({ title: 'Could not use device location', message: error.message, type: 'error' })
    } finally {
      setLocating(false)
    }
  }

  const openReview = (e) => {
    e?.preventDefault()
    if (!form.need.trim()) {
      push({ title: 'Describe what you need', message: 'A short description helps a volunteer understand the request.', type: 'error' })
      return
    }
    if (!acknowledged) {
      push({ title: 'Please acknowledge the demonstration notice', message: 'This build does not contact emergency services.', type: 'error' })
      return
    }
    const payload = {
      ...form,
      people: Number(form.people) || 1,
      location: effectiveLocation
        ? {
            id: effectiveLocation.id || 'device',
            name: effectiveLocation.name,
            state: effectiveLocation.state,
            district: effectiveLocation.district,
            lat: effectiveLocation.lat,
            lon: effectiveLocation.lon,
            precision: form.useDevice ? 'device' : 'approximate',
          }
        : null,
      locationSource: form.useDevice ? 'device' : 'selected',
    }
    setReviewPayload(payload)
    setReviewOpen(true)
  }

  const confirmSos = async () => {
    if (!reviewPayload) return
    setSubmitting(true)
    try {
      const record = await createSos(reviewPayload)
      setReviewOpen(false)
      setReviewPayload(null)
      if (record.status === 'pending_offline' || isLocalOnly) {
        push({
          title: 'SOS saved — PENDING / OFFLINE',
          message: 'The record is stored on this device with its original timestamp. Nothing has been delivered to a responder.',
          type: 'warning',
          duration: 7000,
        })
      } else {
        push({
          title: 'SOS queued — not yet delivered',
          message: 'Saved to this device first. Status will only become SENT after a backend confirms receipt.',
          type: 'info',
          duration: 6000,
        })
      }
      setForm((prev) => ({ ...prev, need: '', notes: '' }))
      setAcknowledged(false)
    } catch (error) {
      push({ title: 'Could not save the SOS', message: error.message, type: 'error', duration: 7000 })
    } finally {
      setSubmitting(false)
    }
  }

  const toggleConsent = async (record, key) => {
    if (!record.serverId) return
    const current =
      key === 'location'
        ? record.consentVolunteerLocation
        : key === 'contact'
          ? record.consentContact
          : record.consentMedical
    try {
      await updateConsent(record.serverId, { [key]: !current })
      push({
        title: 'Consent updated on the server',
        message: `${key === 'location' ? 'Location' : key === 'contact' ? 'Contact' : 'Medical'} sharing is now ${!current ? 'granted' : 'revoked'} for this request.`,
        type: 'success',
      })
    } catch (error) {
      push({ title: 'Could not update consent', message: error.message, type: 'error' })
    }
  }

  const attemptSync = async () => {    if (isLocalOnly) {
      push({
        title: 'Local demonstration session',
        message: 'Remote delivery is disabled. Sign in through the backend to attempt delivery; records remain stored on this device.',
        type: 'warning',
        duration: 7000,
      })
      return
    }
    const result = await flush({ force: true })
    if (result.attempted === 0) {
      push({ title: 'Nothing to send', message: 'No queued records were eligible for delivery.', type: 'info' })
    } else if (result.sent > 0) {
      push({ title: `${result.sent} record${result.sent === 1 ? '' : 's'} confirmed by the server`, message: 'Only server-confirmed records are marked SENT or higher.', type: 'success' })
    } else {
      push({ title: 'Delivery not confirmed', message: 'The server did not confirm receipt. Records remain on this device with a retry schedule.', type: 'warning', duration: 6500 })
    }
  }

  const openProfile = () => {
    setProfileDraft({ ...EMPTY_PROFILE, ...(profile || {}) })
    setProfileOpen(true)
  }

  const saveProfileDraft = async () => {
    try {
      await saveProfile({ ...EMPTY_PROFILE, ...profileDraft })
      setProfileOpen(false)
      push({ title: 'Emergency profile saved', message: 'Stored in this browser only. It is attached to future SOS records as a local snapshot.', type: 'success' })
    } catch (error) {
      push({ title: 'Could not save profile', message: error.message, type: 'error' })
    }
  }

  const dial112 = () => {
    setConfirm112(false)
    window.location.href = 'tel:112'
  }

  return (
    <div>
      <div className="no-print">
        <PageHeader
          eyebrow="Emergency SOS · offline-first"
          title="Emergency SOS"
          description="Create a request that is saved to this device before any delivery attempt. Status only advances after a backend confirms receipt. ATLAS cannot dispatch responders."
          tags={
            <>
              <DataTag kind="demo" />
              <Badge tone={isLocalOnly ? 'amber' : online ? 'green' : 'red'} dot>
                {isLocalOnly ? 'Local demo — no delivery' : online ? 'Device online' : 'Device offline'}
              </Badge>
            </>
          }
          actions={
            <Button size="sm" variant="danger" icon={Siren} onClick={() => setConfirm112(true)}>
              Dial 112
            </Button>
          }
        />

        <div className="mt-3 overflow-hidden rounded-xl border border-atlas-red/35 bg-gradient-to-r from-atlas-red/[0.17] via-atlas-red/[0.07] to-transparent p-4 shadow-[0_20px_60px_-35px_rgba(240,68,82,0.75)]">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-atlas-red/40 bg-atlas-red/15 text-atlas-red">
                <Siren size={22} />
              </span>
              <div className="min-w-0">
                <p className="text-[14px] font-semibold text-white">Emergency? Create an SOS record now</p>
                <p className="mt-0.5 max-w-xl text-[10px] leading-relaxed text-[#f0c0c4]">
                  Saved on this device first with its original timestamp. A request is only marked SENT after the
                  backend confirms receipt — never rely on ATLAS instead of calling 112.
                </p>
              </div>
            </div>
            <Button variant="danger" size="lg" icon={Siren} onClick={focusSosForm} className="w-full shrink-0 sm:w-auto">
              Create SOS
            </Button>
          </div>
        </div>

        <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <KpiTile label="Pending records" value={pendingCount} icon={Clock3} tone="amber" sub="Stored on this device" tag={<DataTag kind="demo" />} />
          <KpiTile label="Responder updates" value={acknowledgedCount} icon={CheckCircle2} tone="green" sub="Server-confirmed only" tag={<DataTag kind="demo" />} />
          <KpiTile label="Connection" value={online ? 'Online' : 'Offline'} icon={online ? Wifi : WifiOff} tone={online ? 'cyan' : 'red'} sub={isLocalOnly ? 'Delivery disabled in local demo' : nextRetryAt ? `Next auto-retry ${relativeTime(nextRetryAt)}` : 'Delivery requires the backend'} />
          <KpiTile label="Offline guides" value={EMERGENCY_GUIDES.length} icon={LifeBuoy} tone="violet" sub={lastSyncAt ? `Last sync ${relativeTime(lastSyncAt)}` : 'Bundled with the app'} tag={<DataTag kind="static" />} />
        </div>

        {isLocalOnly && (
          <InfoNote variant="danger" title="Local demonstration session" className="mt-3">
            No backend session is active, so remote SOS delivery is disabled. Records stay in this browser&apos;s IndexedDB and never leave the device. Do not rely on this demonstration build in a real emergency — call <a href="tel:112" className="text-atlas-cyan underline">112</a>.
          </InfoNote>
        )}

        {!online && (
          <InfoNote variant="warning" title="You are offline" className="mt-3">
            An SOS submitted now will be stored with its original timestamp and marked <span className="font-semibold text-atlas-amber">PENDING — OFFLINE</span>. It will only be sent if connectivity returns and the backend confirms receipt.
          </InfoNote>
        )}

        {storageError && (
          <InfoNote variant="danger" title="Offline storage unavailable" className="mt-3">
            {storageError} Without IndexedDB, an SOS cannot be preserved on this device. Use the phone dialler and follow local emergency instructions.
          </InfoNote>
        )}

        <div className="mt-3 grid gap-3 xl:grid-cols-12">
          <Panel className="xl:col-span-7" id="sos-form">
            <PanelHeader
              title="Create an SOS record"
              eyebrow="Review before saving"
              icon={Siren}
              tag={<DataTag kind="demo" />}
              description="Choose a category, write a short message and optionally attach a location. You will review everything before it is saved."
            />
            <form onSubmit={openReview} className="space-y-3 p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Hazard / situation" required htmlFor="hazard">
                  <Select id="hazard" value={form.hazardType} onChange={(e) => set('hazardType', e.target.value)}>
                    {HAZARD_OPTIONS.map((h) => (
                      <option key={h.value} value={h.value}>{h.label}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Immediate severity" hint="Your own assessment" htmlFor="severity">
                  <Select id="severity" value={form.severity} onChange={(e) => set('severity', e.target.value)}>
                    <option value="low">Low — assistance needed</option>
                    <option value="medium">Medium — urgent</option>
                    <option value="high">High — danger to life soon</option>
                    <option value="critical">Critical — immediate danger</option>
                  </Select>
                </Field>
                <Field label="People needing help" required htmlFor="people">
                  <TextInput id="people" type="number" min="1" max="100" value={form.people} onChange={(e) => set('people', e.target.value)} />
                </Field>
                <Field label="Contact name" htmlFor="contactName">
                  <TextInput id="contactName" value={form.contactName} onChange={(e) => set('contactName', e.target.value)} placeholder="Name for volunteers" autoComplete="name" />
                </Field>
                <Field label="Contact phone" hint="Optional — shown only in the demo queue" htmlFor="contactPhone" className="sm:col-span-2">
                  <TextInput id="contactPhone" value={form.contactPhone} onChange={(e) => set('contactPhone', e.target.value)} placeholder="+91…" inputMode="tel" autoComplete="tel" />
                </Field>
              </div>

              <Field label="What do you need?" required hint={`${form.need.length}/400`} htmlFor="need">
                <TextArea
                  id="need"
                  rows={3}
                  maxLength={400}
                  value={form.need}
                  onChange={(e) => set('need', e.target.value)}
                  placeholder="For example: ground floor is flooding, two adults and a child need evacuation to higher ground."
                />
              </Field>
              <Field label="Anything else volunteers should know?" hint="Optional" htmlFor="notes">
                <TextArea
                  id="notes"
                  rows={2}
                  maxLength={300}
                  value={form.notes}
                  onChange={(e) => set('notes', e.target.value)}
                  placeholder="Access constraints, medical needs, landmarks — avoid sensitive details you do not need to share."
                />
              </Field>

              <div className="rounded-lg border border-white/[0.07] bg-white/[0.02] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md border border-atlas-cyan/20 bg-atlas-cyan/[0.06] text-atlas-cyan">
                      <MapPin size={13} />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[10.5px] font-medium text-slate-200">{effectiveLocation?.name || 'No location selected'}</p>
                      <p className="mono truncate text-[8.5px] text-atlas-faint">
                        {effectiveLocation ? `${formatCoords(effectiveLocation.lat, effectiveLocation.lon, 3)} · ${form.useDevice ? 'device / last known' : 'approximate'}` : 'Select a location from the top bar'}
                      </p>
                    </div>
                  </div>
                  <div className="flex gap-1.5">
                    <Button size="xs" variant="secondary" icon={Navigation} onClick={useDeviceLocation} loading={locating} type="button">
                      Use device
                    </Button>
                    <Link to="/app/map" className="inline-flex h-7 items-center rounded-md border border-white/10 bg-white/[0.04] px-2 text-[10.5px] text-slate-200 hover:border-white/20">
                      Map
                    </Link>
                  </div>
                </div>
                <div className="mt-2 border-t border-white/[0.05] pt-2">
                  <Checkbox
                    checked={form.consentVolunteerLocation}
                    onChange={(v) => set('consentVolunteerLocation', v)}
                    label="Share my precise location with my assigned volunteer"
                    description="Precise coordinates stay hidden from every volunteer until one is assigned and this consent is on. If off, the assigned volunteer sees only the area you typed. You can change this later on this page."
                    tone="cyan"
                  />
                  <Checkbox
                    checked={form.consentContact}
                    onChange={(v) => set('consentContact', v)}
                    label="Share my contact details with the assigned volunteer"
                    description="Name and phone number are withheld from every volunteer until one is assigned and this consent is on. Separate from location and medical consent."
                    tone="cyan"
                  />
                  <Checkbox
                    checked={form.consentMedical}
                    onChange={(v) => set('consentMedical', v)}
                    label="Share my emergency medical profile with the assigned volunteer"
                    description={
                      profile
                        ? 'Blood group, allergies, conditions and medicines. Emergency-contact fields are still governed by the contact consent above.'
                        : 'No emergency profile is saved yet, so there is nothing to share. Create one from the profile panel below.'
                    }
                    tone="amber"
                  />
                </div>
              </div>

              <div className="rounded-lg border border-atlas-amber/20 bg-atlas-amber/[0.04] p-3">
                <Checkbox
                  checked={acknowledged}
                  onChange={setAcknowledged}
                  label="I understand this is a demonstration, not an emergency dispatch"
                  description="ATLAS cannot guarantee that any person or responder receives this record. In immediate danger, call 112."
                  tone="red"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="max-w-sm text-[9px] leading-relaxed text-atlas-faint">
                  The record is written to IndexedDB before a delivery attempt. Status remains <span className="text-atlas-amber">PENDING</span> until a backend confirms receipt.
                </p>
                <Button type="submit" variant="danger" size="md" icon={Siren} loading={submitting}>
                  Review SOS
                </Button>
              </div>
            </form>
          </Panel>

          <div className="space-y-3 xl:col-span-5">
            <div className="rounded-xl border border-atlas-red/30 bg-gradient-to-br from-atlas-red/[0.13] to-atlas-red/[0.03] p-4 shadow-[0_20px_60px_-30px_rgba(240,68,82,0.6)]">
              <div className="flex items-center gap-2">
                <span className="grid h-9 w-9 place-items-center rounded-lg border border-atlas-red/35 bg-atlas-red/15 text-atlas-red">
                  <Siren size={18} />
                </span>
                <div>
                  <p className="text-[12.5px] font-semibold text-white">In immediate danger, call 112</p>
                  <p className="text-[9px] uppercase tracking-[0.1em] text-atlas-red/80">National emergency number</p>
                </div>
              </div>
              <p className="mt-2 text-[10px] leading-relaxed text-[#f0c0c4]">
                This opens your phone dialler. ATLAS does not place the call and cannot confirm that anyone answers.
              </p>
              <Button className="mt-2.5 w-full" variant="danger" icon={Phone} onClick={() => setConfirm112(true)}>
                Dial 112
              </Button>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                {LOCAL_EMERGENCY_CONTACTS.filter((c) => c.number !== '112').slice(0, 4).map((c) => (
                  <a key={c.id} href={`tel:${c.number}`} className="flex items-center justify-between gap-1 rounded-md border border-white/[0.09] bg-white/[0.04] px-2 py-1.5 text-[9px] text-slate-200 hover:border-white/20">
                    <span className="truncate">{c.label}</span>
                    <span className="mono text-atlas-cyan">{c.number}</span>
                  </a>
                ))}
              </div>
            </div>

            <Panel>
              <PanelHeader title="Delivery truth" eyebrow="What the status means" icon={ShieldAlert} dense />
              <div className="space-y-2 p-3">
                {[
                  ['pending_offline', 'Saved on this device. No message has left it.'],
                  ['queued', 'Waiting for a delivery attempt. Still not delivered.'],
                  ['sending', 'Attempting delivery to the backend. Not yet confirmed.'],
                  ['sent', 'Backend confirmed receipt and made it AVAILABLE_TO_VOLUNTEERS. This is not rescue confirmation.'],
                  ['accepted', 'A verified volunteer accepted the request in the app. Help is not guaranteed.'],
                  ['acknowledged', 'The assigned volunteer acknowledged the request in the app. Not official dispatch.'],
                  ['en_route', 'The assigned volunteer reports they are travelling. Not independently verified.'],
                  ['completed', 'The volunteer marked the assistance complete. Not verified by ATLAS.'],
                  ['failed', 'DELIVERY_FAILED. Read the message and retry, or call 112.'],
                ].map(([status, text]) => (
                  <div key={status} className="flex items-start gap-2">
                    <Badge tone={STATUS_TONE[status]} className="mt-0.5 shrink-0">{SOS_STATUS[status].label}</Badge>
                    <p className="text-[9px] leading-relaxed text-atlas-muted">{text}</p>
                  </div>
                ))}
                <p className="rounded-md border border-atlas-amber/15 bg-atlas-amber/[0.035] p-2 text-[8.5px] leading-relaxed text-[#e0b370]">
                  {EMERGENCY_LIMITS}
                </p>
              </div>
            </Panel>

            <Panel>
              <PanelHeader
                title="Emergency profile"
                eyebrow="Stored on this device"
                icon={HeartPulse}
                tag={profile ? <DataTag kind="demo" /> : null}
                dense
                actions={<Button size="xs" variant="ghost" onClick={openProfile}>{profile ? 'Edit' : 'Add'}</Button>}
              />
              <div className="p-3">
                {profile ? (
                  <div className="grid grid-cols-2 gap-2">
                    {[
                      ['Blood group', profile.bloodGroup || '—'],
                      ['Emergency contact', profile.emergencyContactName || '—'],
                      ['Allergies', profile.allergies || '—'],
                      ['Medications', profile.medications || '—'],
                    ].map(([l, v]) => (
                      <div key={l}>
                        <p className="text-[8px] uppercase tracking-[0.1em] text-atlas-faint">{l}</p>
                        <p className="mt-0.5 line-clamp-2 text-[10px] text-slate-200">{v}</p>
                      </div>
                    ))}
                    <p className="col-span-2 mt-1 text-[8.5px] leading-relaxed text-atlas-faint">
                      A local snapshot is attached to new SOS records. It is not uploaded unless the SOS is delivered to a backend.
                    </p>
                  </div>
                ) : (
                  <div className="text-center">
                    <p className="text-[10px] leading-relaxed text-atlas-muted">Add blood group, allergies and an emergency contact so they are available offline.</p>
                    <Button size="xs" variant="outline" className="mt-2" icon={HeartPulse} onClick={openProfile}>Create profile</Button>
                  </div>
                )}
              </div>
            </Panel>

            <Panel className="p-3">
              <div className="flex items-start gap-2">
                <Lock size={12} className="mt-0.5 shrink-0 text-atlas-cyan/80" />
                <p className="text-[8.5px] leading-relaxed text-atlas-faint">
                  SOS records are stored in your browser&apos;s IndexedDB. There is no background location tracking. Location sharing with volunteers requires separate consent and can be stopped at any time. <Link to="/app/settings" className="text-atlas-cyan hover:underline">Manage privacy</Link>.
                </p>
              </div>
            </Panel>
          </div>
        </div>

        {/* Outbox */}
        <Panel className="mt-3">
          <PanelHeader
            title="SOS outbox"
            eyebrow="Records on this device"
            icon={FileDown}
            tag={<DataTag kind="demo" />}
            description="Newest first. Original timestamps are preserved. Only a backend response can advance a record beyond PENDING."
            actions={
              <div className="flex items-center gap-1.5">
                <Button size="xs" variant="secondary" icon={RefreshCw} onClick={attemptSync} loading={syncing}>
                  Attempt sync
                </Button>
                <Button size="xs" variant="ghost" icon={Printer} onClick={() => window.print()}>
                  Print card
                </Button>
              </div>
            }
          />
          {queue.length === 0 ? (
            <EmptyState
              icon={Siren}
              title="No SOS records on this device"
              description="When you save an SOS, it appears here with its exact local timestamp and delivery status. Nothing is claimed as sent without server confirmation."
              compact
            />
          ) : (
            <div className="divide-y divide-white/[0.05]">
              {queue.map((record) => {
                const statusMeta = SOS_STATUS[record.status] || { label: record.status, tone: 'muted' }
                const meta = HAZARD_OPTIONS.find((h) => h.value === record.hazardType)
                return (
                  <div key={record.id} className="p-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex min-w-0 items-start gap-2.5">
                        <span className={cn('mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg border', record.status === 'acknowledged' ? 'border-atlas-cyan/25 bg-atlas-cyan/[0.07] text-atlas-cyan' : record.status === 'failed' ? 'border-atlas-red/25 bg-atlas-red/[0.07] text-atlas-red' : 'border-atlas-amber/25 bg-atlas-amber/[0.07] text-atlas-amber')}>
                          <HazardIcon name={meta?.icon || 'LifeBuoy'} size={15} />
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-[12px] font-semibold text-slate-100">{record.hazardType} · {record.people} {record.people === 1 ? 'person' : 'people'}</h3>
                            <Badge tone={statusMeta.tone} dot>{statusMeta.label}</Badge>
                            <Badge tone="muted">{record.severity}</Badge>
                          </div>
                          <p className="mt-1 max-w-2xl text-[10.5px] leading-relaxed text-atlas-muted">{record.need || 'No description provided.'}</p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[8.5px] text-atlas-faint">
                            <span className="flex items-center gap-1"><Clock3 size={9} /> Created {fmtDateTime(record.createdAt)}</span>
                            <span className="flex items-center gap-1"><MapPin size={9} /> {record.location?.name || 'Location not attached'}</span>
                            <span>Attempts: {record.attempts || 0}</span>
                            {record.lastAttemptAt && <span>Last attempt {relativeTime(record.lastAttemptAt)}</span>}
                            {record.nextAttemptAt && !record.permanent && <span className="text-atlas-amber">Auto-retry {relativeTime(record.nextAttemptAt)}</span>}
                          </div>
                          {record.assignedVolunteerName && (
                            <p className="mt-1 flex items-center gap-1 text-[9px] text-atlas-cyan">
                              <User size={10} /> Assigned responder: {record.assignedVolunteerName}
                            </p>
                          )}
                          {record.lastError && (
                            <p className={cn('mt-1.5 rounded-md border px-2 py-1 text-[8.5px] leading-relaxed', record.status === 'failed' ? 'border-atlas-red/20 bg-atlas-red/[0.04] text-[#f0a0a7]' : 'border-atlas-amber/20 bg-atlas-amber/[0.04] text-[#e0b370]')}>
                              {record.lastError}
                            </p>
                          )}
                          {record.serverId && (
                            <p className="mono mt-1 text-[8px] text-atlas-faint">
                              Server record: {record.serverId} · status {record.serverStatus || 'received'}
                              {record.deliveryStage ? ` · ${record.deliveryStage}` : record.deliveryStatus ? ` · ${record.deliveryStatus}` : ''}
                            </p>
                          )}
                          {record.serverId && (
                            <div className="mt-1.5 flex flex-wrap items-center gap-1">
                              <span className="text-[8px] uppercase tracking-[0.08em] text-atlas-faint">Sharing</span>
                              {[
                                ['location', 'Location', record.consentVolunteerLocation],
                                ['contact', 'Contact', record.consentContact],
                                ['medical', 'Medical', record.consentMedical],
                              ].map(([key, label, active]) => (
                                <button
                                  key={key}
                                  type="button"
                                  onClick={() => toggleConsent(record, key)}
                                  title={active ? `Revoke ${label.toLowerCase()} sharing on the server` : `Grant ${label.toLowerCase()} sharing on the server`}
                                  className={cn(
                                    'rounded border px-1.5 py-0.5 text-[8px] transition-colors',
                                    active
                                      ? 'border-atlas-cyan/30 bg-atlas-cyan/[0.08] text-atlas-cyan hover:border-atlas-cyan/50'
                                      : 'border-white/[0.08] bg-white/[0.02] text-atlas-faint hover:border-white/20 hover:text-slate-200',
                                  )}
                                >
                                  {label}: {active ? 'shared' : 'withheld'}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        {['pending_offline', 'queued', 'failed'].includes(record.status) && (
                          <Button size="xs" variant="secondary" icon={RefreshCw} onClick={() => retry(record.id)}>
                            Retry
                          </Button>
                        )}
                        {!['cancelled', 'acknowledged', 'completed'].includes(record.status) && (
                          <Button size="xs" variant="ghost" onClick={() => cancel(record.id)}>
                            Cancel
                          </Button>
                        )}
                        <IconButton label="Remove record from this device" size="sm" variant="danger" onClick={() => setRemoveId(record.id)}>
                          <Trash2 size={12} />
                        </IconButton>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
          <div className="border-t border-white/[0.055] px-3 py-2">
            <p className="text-[8.5px] leading-relaxed text-atlas-faint">
              Removing a record deletes it from this browser only. It does not cancel anything on a server if a server record already exists.
            </p>
          </div>
        </Panel>

        {/* Guides + contacts */}
        <div className="mt-3 grid gap-3 xl:grid-cols-12">
          <Panel className="xl:col-span-8">
            <PanelHeader title="Offline emergency guidance" eyebrow="Bundled with the app · available without a network" icon={LifeBuoy} tag={<DataTag kind="static" />} dense />
            <div className="grid gap-0 sm:grid-cols-[190px_minmax(0,1fr)]">
              <div className="border-b border-white/[0.055] p-2 sm:border-b-0 sm:border-r">
                <div className="flex gap-1.5 overflow-x-auto no-scrollbar sm:flex-col">
                  {EMERGENCY_GUIDES.map((g) => (
                    <button
                      key={g.id}
                      onClick={() => setGuideId(g.id)}
                      className={cn(
                        'flex shrink-0 items-center gap-2 rounded-md px-2 py-1.5 text-left text-[10px] transition-colors sm:w-full',
                        guideId === g.id ? 'bg-atlas-cyan/[0.08] text-atlas-cyan' : 'text-atlas-muted hover:bg-white/[0.035] hover:text-slate-200',
                      )}
                    >
                      <GuideIcon name={g.icon} size={12} />
                      <span className="truncate">{g.title}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div className="p-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-[13px] font-semibold text-white">{selectedGuide.title}</h3>
                    <p className="mt-0.5 text-[10px] leading-relaxed text-atlas-muted">{selectedGuide.summary}</p>
                  </div>
                  <Badge tone={selectedGuide.tone}>{selectedGuide.title === 'General emergency' ? 'Start here' : 'Guide'}</Badge>
                </div>
                <div className="mt-3 grid gap-3 md:grid-cols-2">
                  <div>
                    <p className="label-xs mb-1.5 text-atlas-green/80">Do now</p>
                    <ul className="space-y-1.5">
                      {selectedGuide.immediate.map((line) => (
                        <li key={line} className="flex items-start gap-1.5 text-[9.5px] leading-relaxed text-atlas-muted">
                          <CheckCircle2 size={9} className="mt-0.5 shrink-0 text-atlas-green/70" />
                          {line}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <p className="label-xs mb-1.5 text-atlas-red/80">Avoid</p>
                    <ul className="space-y-1.5">
                      {selectedGuide.avoid.map((line) => (
                        <li key={line} className="flex items-start gap-1.5 text-[9.5px] leading-relaxed text-atlas-muted">
                          <X size={9} className="mt-0.5 shrink-0 text-atlas-red/70" />
                          {line}
                        </li>
                      ))}
                    </ul>
                    <p className="label-xs mb-1.5 mt-3 text-atlas-amber/80">Afterwards</p>
                    <ul className="space-y-1">
                      {selectedGuide.after.map((line) => (
                        <li key={line} className="flex items-start gap-1.5 text-[9.5px] leading-relaxed text-atlas-muted">
                          <ArrowRight size={9} className="mt-0.5 shrink-0 text-atlas-amber/70" />
                          {line}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
                <p className="mt-3 border-t border-white/[0.055] pt-2 text-[8.5px] leading-relaxed text-atlas-faint">
                  Summarised from widely published NDMA, NDRF and Red Cross guidance. It is not a substitute for official instructions or trained responders.
                </p>
              </div>
            </div>
          </Panel>

          <div className="space-y-3 xl:col-span-4">
            <Panel>
              <PanelHeader title="Emergency contacts" eyebrow="Tap to open the dialler" icon={Phone} dense />
              <div className="space-y-1 p-2">
                {profile?.emergencyContactPhone && (
                  <a
                    href={`tel:${profile.emergencyContactPhone}`}
                    className="flex items-center justify-between gap-2 rounded-lg border border-atlas-cyan/25 bg-atlas-cyan/[0.05] px-2.5 py-2 transition-colors hover:border-atlas-cyan/45"
                  >
                    <span className="min-w-0">
                      <span className="block text-[10px] font-medium text-atlas-cyan">
                        {profile.emergencyContactName || 'My emergency contact'}
                      </span>
                      <span className="block truncate text-[8px] text-atlas-faint">Saved on this device · tap to call</span>
                    </span>
                    <Phone size={13} className="shrink-0 text-atlas-cyan" />
                  </a>
                )}
                {LOCAL_EMERGENCY_CONTACTS.map((c) => (
                  <a
                    key={c.id}
                    href={`tel:${c.number}`}
                    className={cn('flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 transition-colors', c.primary ? 'border-atlas-red/25 bg-atlas-red/[0.05] hover:border-atlas-red/40' : 'border-white/[0.06] bg-white/[0.02] hover:border-white/15')}
                  >
                    <span className="min-w-0">
                      <span className={cn('block text-[10px] font-medium', c.primary ? 'text-[#f3aeb4]' : 'text-slate-200')}>{c.label}</span>
                      <span className="block truncate text-[8px] text-atlas-faint">{c.note}</span>
                    </span>
                    <span className={cn('mono shrink-0 text-[13px] font-semibold', c.primary ? 'text-atlas-red' : 'text-atlas-cyan')}>{c.number}</span>
                  </a>
                ))}
              </div>
            </Panel>
            <InfoNote variant="info" title="No guaranteed delivery">
              Remote notifications can fail silently. A record marked SENT only means a backend received it; it does not mean a volunteer is coming. Keep trying official channels and call 112.
            </InfoNote>
          </div>
        </div>

        <div className="mt-3">
          <InfoNote variant="warning" title="SOS module limitations">
            {EMERGENCY_LIMITS} The volunteer workflow shown in this build is a demonstration and is not connected to any emergency service, NDRF, police or district control room.
          </InfoNote>
        </div>
      </div>

      {/* Print-only offline card */}
      <div className="print-card hidden print:block">
        <h1 style={{ fontSize: 20, fontWeight: 700 }}>ATLAS AI — offline emergency card</h1>
        <p style={{ fontSize: 11 }}>Generated {fmtDateTime(new Date().toISOString())} · Demonstration build</p>
        <hr style={{ margin: '10px 0' }} />
        <h2 style={{ fontSize: 14, fontWeight: 600 }}>Emergency numbers</h2>
        <ul style={{ fontSize: 12, lineHeight: 1.7 }}>
          <li>National emergency: 112</li>
          <li>Ambulance: 108</li>
          <li>Fire: 101</li>
          <li>Police: 100</li>
          <li>Disaster helpline: 1078</li>
        </ul>
        <h2 style={{ fontSize: 14, fontWeight: 600, marginTop: 10 }}>My profile</h2>
        {profile ? (
          <ul style={{ fontSize: 12, lineHeight: 1.7 }}>
            <li>Blood group: {profile.bloodGroup || '—'}</li>
            <li>Allergies: {profile.allergies || '—'}</li>
            <li>Conditions: {profile.conditions || '—'}</li>
            <li>Medications: {profile.medications || '—'}</li>
            <li>Emergency contact: {profile.emergencyContactName || '—'} {profile.emergencyContactPhone || ''}</li>
          </ul>
        ) : (
          <p style={{ fontSize: 12 }}>No profile saved.</p>
        )}
        <h2 style={{ fontSize: 14, fontWeight: 600, marginTop: 10 }}>Selected location</h2>
        <p style={{ fontSize: 12 }}>{location?.name}, {location?.district}, {location?.state} ({formatCoords(location?.lat, location?.lon, 3)})</p>
        <h2 style={{ fontSize: 14, fontWeight: 600, marginTop: 10 }}>Safety reminder</h2>
        <p style={{ fontSize: 11, lineHeight: 1.6 }}>
          This card is for offline reference. ATLAS cannot dispatch help or guarantee delivery. Follow official instructions and call 112 in immediate danger.
        </p>
      </div>

      <Modal
        open={reviewOpen}
        onClose={() => setReviewOpen(false)}
        title="Review your SOS before saving"
        description="Check the category, message and location. Nothing is sent until you confirm; the record is then written to this device first."
        icon={Siren}
        width="max-w-xl"
        footer={
          <>
            <Button variant="ghost" onClick={() => setReviewOpen(false)}>Cancel</Button>
            <Button variant="danger" icon={Siren} loading={submitting} onClick={confirmSos}>
              Confirm &amp; save SOS
            </Button>
          </>
        }
      >
        {reviewPayload && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="red" dot>{reviewPayload.hazardType}</Badge>
              <Badge tone="muted">{reviewPayload.severity}</Badge>
              <Badge tone="muted">{reviewPayload.people} {reviewPayload.people === 1 ? 'person' : 'people'}</Badge>
              <DataTag kind="demo" />
            </div>
            <div className="rounded-lg border border-white/[0.07] bg-white/[0.02] p-3">
              <p className="label-xs mb-1">Message</p>
              <p className="text-[11px] leading-relaxed text-slate-200">{reviewPayload.need}</p>
              {reviewPayload.notes && <p className="mt-1.5 text-[10px] leading-relaxed text-atlas-muted">{reviewPayload.notes}</p>}
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-2">
                <p className="text-[8px] uppercase tracking-[0.1em] text-atlas-faint">Location</p>
                <p className="mt-0.5 text-[10px] text-slate-200">
                  {reviewPayload.location ? `${reviewPayload.location.name}, ${reviewPayload.location.state || ''}` : 'No location attached'}
                </p>
                <p className="text-[8px] text-atlas-faint">
                  {reviewPayload.location?.precision === 'device' ? 'Device / last-known point' : 'Approximate selected area'}
                </p>
              </div>
              <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-2">
                <p className="text-[8px] uppercase tracking-[0.1em] text-atlas-faint">Volunteer location sharing</p>
                <p className="mt-0.5 text-[10px] text-slate-200">
                  {reviewPayload.consentVolunteerLocation ? 'Consent given — precise point shared after assignment' : 'Not shared — approximate area only'}
                </p>
              </div>
              <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-2">
                <p className="text-[8px] uppercase tracking-[0.1em] text-atlas-faint">Contact sharing</p>
                <p className="mt-0.5 text-[10px] text-slate-200">
                  {reviewPayload.consentContact ? 'Consent given — contact details after assignment' : 'Withheld from volunteers'}
                </p>
              </div>
              <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-2">
                <p className="text-[8px] uppercase tracking-[0.1em] text-atlas-faint">Medical profile sharing</p>
                <p className="mt-0.5 text-[10px] text-slate-200">
                  {reviewPayload.consentMedical && profile ? 'Consent given — medical profile after assignment' : 'Withheld from volunteers'}
                </p>
              </div>
            </div>
            <div className="rounded-lg border border-atlas-amber/20 bg-atlas-amber/[0.04] p-2.5">
              <p className="flex items-start gap-2 text-[9.5px] leading-relaxed text-[#e7bc7a]">
                <AlertTriangle size={11} className="mt-0.5 shrink-0" />
                This saves a demonstration record. It is not a call to emergency services. You can cancel this review
                now, or cancel the saved record from the outbox later.
              </p>
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={confirm112}
        onClose={() => setConfirm112(false)}
        onConfirm={dial112}
        title="Open the phone dialler for 112?"
        description="This is a deliberate action. ATLAS does not place the call and cannot confirm that anyone answers."
        confirmLabel="Open dialler"
        tone="danger"
      >
        <div className="space-y-2 text-[11px] leading-relaxed text-atlas-muted">
          <p>112 is India&apos;s national emergency number. State your exact location, the nature of the emergency and how many people need help.</p>
          <p className="rounded-md border border-atlas-amber/20 bg-atlas-amber/[0.04] p-2 text-[10px] text-[#e0b370]">
            If this is a demonstration and there is no real emergency, close this dialog.
          </p>
        </div>
      </ConfirmDialog>

      <ConfirmDialog
        open={Boolean(removeId)}
        onClose={() => setRemoveId(null)}
        onConfirm={() => {
          if (removeId) remove(removeId)
          setRemoveId(null)
        }}
        title="Remove this record from the device?"
        description="This deletes the local IndexedDB record. It cannot cancel a server-side record if one already exists."
        confirmLabel="Remove"
        tone="danger"
      >
        <p className="text-[11px] leading-relaxed text-atlas-muted">
          Export or note the timestamp first if you may need it later. This action is local to this browser.
        </p>
      </ConfirmDialog>

      <Modal
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        title="Emergency profile"
        description="Stored only in this browser's IndexedDB. A snapshot is attached to new SOS records."
        icon={HeartPulse}
        footer={
          <>
            <Button variant="ghost" onClick={() => setProfileOpen(false)}>Cancel</Button>
            <Button variant="primary" icon={CheckCircle2} onClick={saveProfileDraft}>Save profile</Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Blood group" htmlFor="blood">
            <Select id="blood" value={profileDraft.bloodGroup || ''} onChange={(e) => setProfileDraft((p) => ({ ...p, bloodGroup: e.target.value }))}>
              <option value="">Prefer not to say</option>
              {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((b) => <option key={b} value={b}>{b}</option>)}
            </Select>
          </Field>
          <Field label="Emergency contact name" htmlFor="ecName">
            <TextInput id="ecName" value={profileDraft.emergencyContactName || ''} onChange={(e) => setProfileDraft((p) => ({ ...p, emergencyContactName: e.target.value }))} placeholder="Name" />
          </Field>
          <Field label="Emergency contact phone" htmlFor="ecPhone" className="sm:col-span-2">
            <TextInput id="ecPhone" value={profileDraft.emergencyContactPhone || ''} onChange={(e) => setProfileDraft((p) => ({ ...p, emergencyContactPhone: e.target.value }))} placeholder="+91…" inputMode="tel" />
          </Field>
          <Field label="Allergies" htmlFor="allergies">
            <TextArea id="allergies" rows={2} value={profileDraft.allergies || ''} onChange={(e) => setProfileDraft((p) => ({ ...p, allergies: e.target.value }))} placeholder="e.g. penicillin" />
          </Field>
          <Field label="Medical conditions" htmlFor="conditions">
            <TextArea id="conditions" rows={2} value={profileDraft.conditions || ''} onChange={(e) => setProfileDraft((p) => ({ ...p, conditions: e.target.value }))} placeholder="e.g. asthma" />
          </Field>
          <Field label="Medications" htmlFor="medications" className="sm:col-span-2">
            <TextArea id="medications" rows={2} value={profileDraft.medications || ''} onChange={(e) => setProfileDraft((p) => ({ ...p, medications: e.target.value }))} placeholder="Current medicines, if relevant" />
          </Field>
        </div>
        <p className="mt-3 flex items-start gap-1.5 text-[9px] leading-relaxed text-atlas-faint">
          <Info size={10} className="mt-0.5 shrink-0" />
          This information is sensitive. It remains on this device unless an SOS containing the snapshot is delivered to a configured backend. You can delete it by clearing offline data in Settings.
        </p>
      </Modal>
    </div>
  )
}
