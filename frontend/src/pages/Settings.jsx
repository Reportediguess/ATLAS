import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Accessibility,
  BellRing,
  CheckCircle2,
  Database,
  Globe,
  HeartPulse,
  Languages,
  Lock,
  LogOut,
  MapPin,
  MonitorSmartphone,
  Navigation,
  RefreshCw,
  RotateCcw,
  Ruler,
  ShieldCheck,
  Trash2,
  TriangleAlert,
  User,
  UserCog,
  Wifi,
  WifiOff,
} from 'lucide-react'
import { PageHeader } from '../components/ui/PageHeader'
import { Panel, PanelHeader } from '../components/ui/Panel'
import { Badge, DataTag } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { ConfirmDialog } from '../components/ui/Modal'
import { Toggle } from '../components/ui/Toggle'
import { SegmentedField } from '../components/ui/Form'
import { InfoNote } from '../components/ui/EmptyState'
import { Avatar } from '../components/ui/Avatar'
import { useAuth } from '../context/AuthContext'
import { useSettings } from '../context/SettingsContext'
import { useLocation } from '../context/LocationContext'
import { useSos } from '../context/SosContext'
import { useData } from '../context/DataContext'
import { useToast } from '../context/ToastContext'
import { clearOfflineData, offlineDiagnostics } from '../lib/offlineDb'
import { getApiBase } from '../lib/api'
import { ROLE_LABELS } from '../data/demo'
import { fmtDateTime, fmtNumber, formatCoords } from '../lib/utils'
import { resolveAssistantStatus } from '../lib/assistantStatus'
import { useChat } from '../context/ChatContext'

function Row({ icon: Icon, title, description, children, className }) {
  return (
    <div className={`flex flex-wrap items-start justify-between gap-3 py-3 ${className || ''}`}>
      <div className="flex min-w-0 items-start gap-2.5">
        {Icon && (
          <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-md border border-white/[0.07] bg-white/[0.03] text-atlas-cyan">
            <Icon size={13} />
          </span>
        )}
        <div className="min-w-0">
          <p className="text-[11.5px] font-medium text-slate-200">{title}</p>
          {description && <p className="mt-0.5 max-w-xl text-[10px] leading-relaxed text-atlas-muted">{description}</p>}
        </div>
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}

export default function Settings() {
  const { user, logout, isVolunteer, isAdmin } = useAuth()
  const { settings, updateSettings, setLanguage, resetSettings, isHindi } = useSettings()
  const {
    location,
    privacy,
    device,
    lastKnown,
    requestDeviceLocation,
    stopSharingLocation,
    removeLastKnown,
    setShareWeatherLocation,
    setShareWithVolunteers,
    lastLocationAt,
  } = useLocation()
  const { profile, refresh: refreshSos, queue } = useSos()
  const { connection, weatherStatus, engineStatus, serverMode, error } = useData()
  const { browserModel } = useChat()
  const assistantStatus = resolveAssistantStatus({ connection, engineStatus, browserModel })
  const aiLabel = assistantStatus.label + (assistantStatus.state === 'backend-model-ready' && engineStatus?.model ? ` (${engineStatus.model})` : assistantStatus.state === 'model-ready' ? ' (browser WebGPU)' : '')
  const { push } = useToast()
  const navigate = useNavigate()

  const [diagnostics, setDiagnostics] = useState(null)
  const [loadingDiag, setLoadingDiag] = useState(true)
  const [confirmClear, setConfirmClear] = useState(false)
  const [confirmStop, setConfirmStop] = useState(false)
  const [confirmLogout, setConfirmLogout] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const [locating, setLocating] = useState(false)

  const loadDiagnostics = async () => {
    setLoadingDiag(true)
    const result = await offlineDiagnostics()
    setDiagnostics(result)
    setLoadingDiag(false)
  }

  useEffect(() => {
    loadDiagnostics()
  }, [])

  const requestLocation = async () => {
    setLocating(true)
    try {
      await requestDeviceLocation()
      push({ title: 'Device location captured', message: 'Stored on this device only. You can stop sharing at any time.', type: 'success' })
      loadDiagnostics()
    } catch (err) {
      push({ title: 'Location unavailable', message: err.message, type: 'error' })
    } finally {
      setLocating(false)
    }
  }

  const clearData = async () => {
    setConfirmClear(false)
    try {
      await clearOfflineData()
      await refreshSos()
      await loadDiagnostics()
      push({ title: 'Offline data cleared', message: 'SOS records, the emergency profile and the last-known location were removed from this browser.', type: 'success' })
    } catch (err) {
      push({ title: 'Could not clear offline data', message: err.message, type: 'error' })
    }
  }

  const stopAllSharing = async () => {
    setConfirmStop(false)
    await stopSharingLocation()
    loadDiagnostics()
    push({
      title: 'Location sharing stopped',
      message: 'Device location and volunteer sharing are switched off. The stored last-known fix was deleted. Your selected map location stays available for weather.',
      type: 'success',
      duration: 6500,
    })
  }

  const resetAll = () => {
    setConfirmReset(false)
    resetSettings()
    push({ title: 'Preferences reset', message: 'Language, notification and accessibility preferences returned to their defaults.', type: 'success' })
  }

  const fullLogout = () => {
    setConfirmLogout(false)
    logout()
    navigate('/login', { replace: true })
  }

  const deviceTone = device.status === 'granted' ? 'green' : device.status === 'denied' || device.status === 'error' ? 'red' : 'muted'

  return (
    <div>
      <PageHeader
        eyebrow="Settings · local preferences"
        title="Settings"
        description="Preferences are saved in this browser. Nothing here changes a server configuration, and no notification delivery channel is connected."
        tags={
          <>
            <DataTag kind="static" />
            <Badge tone={user?.localOnly ? 'amber' : 'green'} dot>{user?.localOnly ? 'Local-only session' : 'Backend session'}</Badge>
            {isHindi && <Badge tone="violet">हिन्दी सहायक</Badge>}
          </>
        }
        actions={
          <Button size="sm" variant="secondary" icon={RotateCcw} onClick={() => setConfirmReset(true)}>
            Reset preferences
          </Button>
        }
      />

      <div className="grid gap-3 xl:grid-cols-12">
        <div className="space-y-3 xl:col-span-7">
          <Panel>
            <PanelHeader title="General" eyebrow="Language, units and display" icon={Globe} tag={<DataTag kind="static" />} />
            <div className="divide-y divide-white/[0.05] px-4">
              <Row
                icon={Languages}
                title="Assistant language"
                description="Hindi applies to the ATLAS assistant and its suggested prompts. Most interface labels remain in English in this build — partial translation is labelled honestly rather than machine-translated silently."
              >
                <SegmentedField
                  value={settings.language}
                  onChange={(v) => {
                    setLanguage(v)
                    push({ title: v === 'hi' ? 'सहायक भाषा: हिन्दी' : 'Assistant language: English', message: 'The AI assistant will reply in the selected language. Interface translation remains partial.', type: 'info' })
                  }}
                  options={[
                    { value: 'en', label: 'English' },
                    { value: 'hi', label: 'हिन्दी' },
                  ]}
                  className="w-[168px]"
                />
              </Row>

              <Row
                icon={Ruler}
                title="Measurement units"
                description="All weather values use metric units: temperature °C, wind km/h, pressure hPa and rainfall mm. Imperial conversion is not implemented in this demonstration, so no unit switch is offered."
              >
                <Badge tone="muted">°C · km/h · hPa · mm</Badge>
              </Row>

              <Row
                icon={MonitorSmartphone}
                title="Show data timestamps"
                description="Display observation, generation and fetch times next to data values. Recommended — it helps separate observations, forecasts and synthetic samples."
              >
                <Toggle
                  checked={settings.showDataTimestamps}
                  onChange={(v) => updateSettings({ showDataTimestamps: v })}
                  label="Show data timestamps"
                />
              </Row>
            </div>
          </Panel>

          <Panel>
            <PanelHeader title="Notifications" eyebrow="In-app demonstration notices" icon={BellRing} tag={<DataTag kind="demo" />} />
            <div className="divide-y divide-white/[0.05] px-4">
              <Toggle
                className="py-3"
                checked={settings.notifications.demoBulletins}
                onChange={(v) => updateSettings({ notifications: { demoBulletins: v } })}
                label="Sample bulletin notices"
                description="Show in-app notices when demonstration bulletins are added to the alert centre."
              />
              <Toggle
                className="py-3"
                checked={settings.notifications.requestUpdates}
                onChange={(v) => updateSettings({ notifications: { requestUpdates: v } })}
                label="Assistance request updates"
                description="Show in-app notices when a demonstration request changes status in this workspace."
              />
              <Toggle
                className="py-3"
                checked={settings.notifications.volunteerStandby}
                onChange={(v) => updateSettings({ notifications: { volunteerStandby: v } })}
                label="Volunteer standby reminders"
                description="Show in-app reminders about demonstration standby interest."
              />
            </div>
            <div className="border-t border-white/[0.055] px-4 py-2.5">
              <p className="flex items-start gap-1.5 text-[9px] leading-relaxed text-atlas-amber/80">
                <TriangleAlert size={10} className="mt-0.5 shrink-0" />
                No push, SMS, email or phone notification is sent by ATLAS. Critical warnings must never depend on app notifications alone.
              </p>
            </div>
          </Panel>

          <Panel>
            <PanelHeader title="Privacy & location" eyebrow="Separate consents, revocable" icon={Lock} tag={<DataTag kind="static" />} />
            <div className="divide-y divide-white/[0.05] px-4">
              <Row
                icon={MapPin}
                title="Selected map location"
                description="Used for weather, risk and map centring. This is a manual catalogue choice unless you explicitly capture a device fix."
              >
                <div className="text-right">
                  <p className="text-[10.5px] font-medium text-slate-200">{location.name}</p>
                  <p className="mono text-[8.5px] text-atlas-faint">{formatCoords(location.lat, location.lon, 3)}</p>
                  <p className="text-[8px] text-atlas-faint">{location.state}</p>
                </div>
              </Row>

              <Row
                icon={Navigation}
                title="Device location"
                description="Off by default. Enabling it asks your browser for a one-time fix. The last-known point is stored in IndexedDB for offline SOS use and is never tracked in the background."
              >
                <div className="flex flex-col items-end gap-1.5">
                  <Toggle
                    checked={privacy.deviceLocationEnabled}
                    onChange={(v) => {
                      if (v) requestLocation()
                      else {
                        setShareWeatherLocation(false)
                        push({ title: 'Device location disabled', message: 'A stored last-known fix remains until you remove it below.', type: 'info' })
                      }
                    }}
                    label="Enable device location"
                    disabled={locating}
                  />
                  <Badge tone={deviceTone}>
                    {locating ? 'Requesting…' : device.status === 'granted' ? 'Fix captured' : device.status === 'denied' ? 'Permission denied' : 'Not captured'}
                  </Badge>
                </div>
              </Row>

              {lastKnown && (
                <Row
                  icon={MapPin}
                  title="Last-known fix"
                  description={`Captured ${fmtDateTime(lastLocationAt)}${lastKnown.accuracyM ? ` · ±${fmtNumber(lastKnown.accuracyM)} m accuracy` : ''}. Stored only in this browser.`}
                >
                  <Button size="xs" variant="ghost" icon={Trash2} onClick={async () => { await removeLastKnown(); loadDiagnostics(); push({ title: 'Last-known fix removed', type: 'success' }) }}>
                    Remove
                  </Button>
                </Row>
              )}

              <Row
                icon={UserCog}
                title="Share location with matched volunteers"
                description="A separate consent from weather location. When off, volunteers see only the area text you type into a request. You can switch it off at any time."
              >
                <Toggle
                  checked={privacy.shareWithVolunteers}
                  onChange={(v) => {
                    setShareWithVolunteers(v)
                    push({
                      title: v ? 'Volunteer sharing enabled' : 'Volunteer sharing disabled',
                      message: v ? 'Only an approximate area is intended for the demonstration workflow. No volunteer is contacted.' : 'Matched volunteers will no longer be shown your approximate area in demonstration requests.',
                      type: v ? 'warning' : 'success',
                    })
                  }}
                  label="Share approximate area with volunteers"
                  tone="red"
                />
              </Row>

              <Row
                icon={ShieldCheck}
                title="Stop all location sharing"
                description="One action switches off device location and volunteer sharing, and deletes the stored last-known fix. Your manually selected city remains for weather."
              >
                <Button size="sm" variant="danger" icon={WifiOff} onClick={() => setConfirmStop(true)}>
                  Stop sharing
                </Button>
              </Row>
            </div>
            {device.error && <p className="border-t border-white/[0.055] px-4 py-2 text-[9px] leading-relaxed text-atlas-red/80">{device.error}</p>}
          </Panel>

          <Panel>
            <PanelHeader title="Offline data" eyebrow="IndexedDB on this device" icon={Database} tag={<DataTag kind="demo" />} />
            <div className="grid grid-cols-2 gap-px border-b border-white/[0.055] bg-white/[0.05] sm:grid-cols-4">
              {[
                ['SOS records', diagnostics?.sosCount ?? queue.length],
                ['Pending', diagnostics?.pendingCount ?? '—'],
                ['Profile', diagnostics?.hasProfile ? 'Saved' : 'None'],
                ['Last fix', diagnostics?.hasLocation ? 'Stored' : 'None'],
              ].map(([label, value]) => (
                <div key={label} className="bg-[#0a1626] px-3 py-2.5">
                  <p className="text-[8px] uppercase tracking-[0.1em] text-atlas-faint">{label}</p>
                  <p className="num mt-1 text-[12px] font-semibold text-slate-200">{value}</p>
                </div>
              ))}
            </div>
            <div className="divide-y divide-white/[0.05] px-4">
              <Row
                icon={RefreshCw}
                title="Offline database status"
                description={
                  diagnostics == null && loadingDiag
                    ? 'Checking IndexedDB availability…'
                    : diagnostics?.available
                      ? 'IndexedDB is available. SOS records are written here before any delivery attempt.'
                      : `Offline storage is unavailable: ${diagnostics?.error || 'unknown error'}`
                }
              >
                <Badge tone={diagnostics?.available ? 'green' : 'red'} dot>{diagnostics?.available ? 'Available' : 'Unavailable'}</Badge>
              </Row>
              <Row
                icon={HeartPulse}
                title="Emergency profile"
                description="Blood group, allergies and emergency contact, stored in IndexedDB and attached to new SOS records as a local snapshot."
              >
                <Link to="/app/sos" className="text-[10px] font-medium text-atlas-cyan hover:underline">
                  {profile ? 'Manage profile' : 'Create profile'}
                </Link>
              </Row>
              <Row
                icon={Trash2}
                title="Clear offline data"
                description="Deletes SOS records, the emergency profile and the stored last-known location from this browser. It does not delete anything already accepted by a configured backend."
              >
                <Button size="sm" variant="secondary" icon={Trash2} onClick={() => setConfirmClear(true)} disabled={!diagnostics?.available}>
                  Clear data
                </Button>
              </Row>
            </div>
          </Panel>
        </div>

        <div className="space-y-3 xl:col-span-5">
          <Panel>
            <PanelHeader title="Account" eyebrow="Current session" icon={User} tag={<DataTag kind="static" />} dense />
            <div className="p-4">
              <div className="flex items-center gap-3">
                <Avatar name={user?.name || 'Guest'} size={44} />
                <div className="min-w-0">
                  <p className="truncate text-[12.5px] font-semibold text-slate-100">{user?.name}</p>
                  <p className="truncate text-[9.5px] text-atlas-faint">{user?.email}</p>
                  <div className="mt-1 flex flex-wrap gap-1">
                    <Badge tone={isAdmin ? 'violet' : isVolunteer ? 'green' : 'cyan'}>{ROLE_LABELS[user?.role] || user?.roleLabel || 'User'}</Badge>
                    {user?.localOnly && <Badge tone="amber">Local demo</Badge>}
                  </div>
                </div>
              </div>
              <div className="mt-3 space-y-1.5 border-t border-white/[0.055] pt-2.5 text-[9.5px]">
                {[
                  ['Home location', user?.homeLocationId ? user.homeLocationId : 'Not set'],
                  ['Phone', user?.phone || 'Not set'],
                  ['Session', user?.localOnly ? 'Browser-only demonstration' : 'Authenticated with backend'],
                  ['Volunteer ID', user?.volunteerId || 'Not a volunteer'],
                ].map(([label, value]) => (
                  <div key={label} className="flex items-center justify-between gap-2">
                    <span className="text-atlas-faint">{label}</span>
                    <span className="truncate text-right text-slate-200">{value}</span>
                  </div>
                ))}
              </div>
              {user?.localOnly && (
                <p className="mt-2 rounded-md border border-atlas-amber/20 bg-atlas-amber/[0.04] p-2 text-[8.5px] leading-relaxed text-[#e0b370]">
                  This session exists only in this browser. Server-backed SOS delivery, volunteer actions and AI responses require the API and a real login.
                </p>
              )}
              <Button className="mt-3 w-full" size="sm" variant="secondary" icon={LogOut} onClick={() => setConfirmLogout(true)}>
                Sign out
              </Button>
            </div>
          </Panel>

          <Panel>
            <PanelHeader title="Accessibility" eyebrow="Readability and motion" icon={Accessibility} dense />
            <div className="divide-y divide-white/[0.05] px-4">
              <Toggle
                className="py-3"
                checked={settings.reducedMotion}
                onChange={(v) => updateSettings({ reducedMotion: v })}
                label="Reduce motion"
                description="Disables most animations and transitions, including the SOS pulse."
              />
              <Toggle
                className="py-3"
                checked={settings.highContrast}
                onChange={(v) => updateSettings({ highContrast: v })}
                label="High contrast"
                description="Strengthens borders and text contrast. Text remains selectable and controls keep visible focus rings."
              />
            </div>
            <p className="border-t border-white/[0.055] px-4 py-2 text-[8.5px] leading-relaxed text-atlas-faint">
              Body text is designed to meet WCAG AA contrast on the dark background. Status is never conveyed by colour alone — labels accompany every coloured badge.
            </p>
          </Panel>

          <Panel>
            <PanelHeader title="Connection & data mode" eyebrow="What is actually connected" icon={connection === 'online' ? Wifi : WifiOff} dense />
            <div className="space-y-1.5 p-3 text-[9.5px]">
              {[
                [
                  'Backend',
                  connection === 'online'
                    ? 'Online (/api/health status ok)'
                    : connection === 'reconnecting'
                      ? 'Reconnecting'
                      : connection === 'checking'
                        ? 'Checking…'
                        : 'Offline (/api/health unreachable)',
                ],
                [
                  'Weather provider',
                  weatherStatus === 'live'
                    ? 'Live provider'
                    : weatherStatus === 'demo'
                      ? 'Synthetic demo'
                      : weatherStatus === 'checking'
                        ? 'Checking…'
                        : 'Unavailable',
                ],
                [
                  'AI provider',
                  aiLabel,
                ],
                ['Data provider', serverMode || 'unknown'],
                ['API base', getApiBase()],
                ['Emergency delivery', user?.localOnly ? 'Disabled' : 'Backend record only — no dispatch'],
              ].map(([label, value]) => (
                <div key={label} className="flex items-center justify-between gap-2">
                  <span className="text-atlas-faint">{label}</span>
                  <span className="max-w-[60%] break-all text-right text-slate-200">{value}</span>
                </div>
              ))}
            </div>
            {error?.message && (
              <p className="border-t border-white/[0.055] px-3 py-2 text-[8.5px] leading-relaxed text-atlas-amber/80">{error.message}</p>
            )}
            <div className="border-t border-white/[0.055] px-3 py-2">
              <p className="text-[8.5px] leading-relaxed text-atlas-faint">
                Backend status comes only from <span className="text-slate-300">/api/health</span> (HTTP 200 with{' '}
                <span className="text-slate-300">status: ok</span>). Live weather and a generative model are separate
                capabilities: either can be unavailable while the backend remains online.
              </p>
            </div>
          </Panel>

          <InfoNote variant="warning" title="Demonstration build">
            ATLAS AI is not an official warning service and does not replace IMD, NDMA, CWC, INCOIS, NCS or local emergency responders. Demonstration data is synthetic or curated and is labelled accordingly.
          </InfoNote>
        </div>
      </div>

      <ConfirmDialog
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        onConfirm={clearData}
        title="Clear all offline data?"
        description="This permanently removes SOS records, the emergency profile and the last-known location from this browser."
        confirmLabel="Clear offline data"
        tone="danger"
      >
        <p className="text-[11px] leading-relaxed text-atlas-muted">
          Create a printed offline emergency card first if you want to keep the profile details. Records already acknowledged by a backend are not deleted there.
        </p>
      </ConfirmDialog>

      <ConfirmDialog
        open={confirmStop}
        onClose={() => setConfirmStop(false)}
        onConfirm={stopAllSharing}
        title="Stop all location sharing?"
        description="Device location and volunteer location sharing are switched off, and the last-known fix is deleted from this browser."
        confirmLabel="Stop sharing"
        tone="danger"
      >
        <p className="text-[11px] leading-relaxed text-atlas-muted">
          Weather will continue to use your manually selected city. You can re-enable device location later with a new permission prompt.
        </p>
      </ConfirmDialog>

      <ConfirmDialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        onConfirm={resetAll}
        title="Reset preferences to defaults?"
        description="Language, units, notification and accessibility preferences will return to their default values."
        confirmLabel="Reset preferences"
      >
        <p className="text-[11px] leading-relaxed text-atlas-muted">
          This does not delete SOS records, assistance requests, chat history or your account.
        </p>
      </ConfirmDialog>

      <ConfirmDialog
        open={confirmLogout}
        onClose={() => setConfirmLogout(false)}
        onConfirm={fullLogout}
        title="Sign out of ATLAS?"
        description="You will return to the sign-in screen. Offline SOS records stay on this device."
        confirmLabel="Sign out"
        tone="danger"
      >
        <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-atlas-muted">
          <CheckCircle2 size={12} className="mt-0.5 shrink-0 text-atlas-cyan" />
          Pending SOS records are not deleted. They remain queued in IndexedDB and are visible after signing back in on this browser.
        </p>
      </ConfirmDialog>
    </div>
  )
}
