import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CloudSun, Cpu, RadioTower, RefreshCw, ShieldCheck, WifiOff } from 'lucide-react'
import { useData } from '../../context/DataContext'
import { useChat } from '../../context/ChatContext'
import { resolveAssistantStatus } from '../../lib/assistantStatus'
import { useLocation } from '../../context/LocationContext'
import { useClickOutside } from '../../hooks/useClickOutside'
import { cn, fmtDateTime, relativeTime } from '../../lib/utils'
import { getApiBase } from '../../lib/api'
import { DataTag, StatusDot } from '../ui/Badge'

export function ConnectionIndicator() {
  const {
    connection,
    weatherStatus,
    dataMode,
    weather,
    serverMode,
    health,
    healthError,
    lastHealthAt,
    fetching,
    refresh,
    error,
    engineStatus,
  } = useData()
  const { browserModel } = useChat()
  const assistantStatus = resolveAssistantStatus({ connection, engineStatus, browserModel })
  const { location } = useLocation()
  const [open, setOpen] = useState(false)
  const ref = useClickOutside(() => setOpen(false), open)

  const backendLabel =
    connection === 'checking'
      ? 'Checking'
      : connection === 'reconnecting'
        ? 'Reconnecting'
        : connection === 'online'
          ? 'Online'
          : 'Offline'
  const weatherLabel =
    weatherStatus === 'live'
      ? 'Live provider'
      : weatherStatus === 'demo'
        ? 'Synthetic demo'
        : weatherStatus === 'checking'
          ? 'Checking'
          : 'Unavailable'
  const aiLabel = assistantStatus.label
  const aiDetail = assistantStatus.detail
  const aiTone = assistantStatus.tone === 'green' ? 'text-atlas-green' : assistantStatus.tone === 'violet' ? 'text-atlas-violet' : assistantStatus.tone === 'muted' ? 'text-atlas-muted' : 'text-atlas-amber'

  const tone =
    connection === 'offline'
      ? 'red'
      : connection === 'reconnecting'
        ? 'amber'
        : connection === 'online'
          ? 'green'
          : 'muted'

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'flex h-8 items-center gap-2 rounded-lg border px-2.5 text-[10px] font-medium transition-colors',
          connection === 'offline'
            ? 'border-atlas-red/20 bg-atlas-red/[0.055] text-[#f2a0a7] hover:border-atlas-red/35'
            : connection === 'reconnecting'
              ? 'border-atlas-amber/20 bg-atlas-amber/[0.055] text-[#e5bc78] hover:border-atlas-amber/35'
              : connection === 'online'
                ? 'border-atlas-green/20 bg-atlas-green/[0.055] text-[#8bd9ab] hover:border-atlas-green/35'
                : 'border-white/10 bg-white/[0.03] text-atlas-muted hover:border-white/20',
        )}
        aria-expanded={open}
        aria-label="Backend, weather and AI provider status"
      >
        <StatusDot tone={tone} pulse={connection === 'online' || connection === 'reconnecting'} />
        <span className="hidden sm:inline">Backend {backendLabel.toLowerCase()}</span>
        <span className="sm:hidden">
          {connection === 'offline' ? 'Offline' : connection === 'reconnecting' ? 'Retry…' : connection === 'online' ? 'Online' : '…'}
        </span>
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-[320px] animate-fade-in rounded-xl border border-white/10 bg-[#0a1626]/98 p-3 shadow-[0_24px_70px_-20px_rgba(0,0,0,0.9)] backdrop-blur-xl">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-atlas-muted">Connection status</p>
            <button onClick={refresh} className="rounded p-1 text-atlas-faint hover:bg-white/5 hover:text-white" aria-label="Refresh data">
              <RefreshCw size={12} className={fetching ? 'animate-spin' : ''} />
            </button>
          </div>

          <div className="mt-2 space-y-2.5">
            <div className="flex items-start gap-2">
              <RadioTower
                size={13}
                className={
                  connection === 'offline'
                    ? 'mt-0.5 text-atlas-red'
                    : connection === 'reconnecting'
                      ? 'mt-0.5 text-atlas-amber'
                      : 'mt-0.5 text-atlas-cyan'
                }
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="text-[11px] font-medium text-slate-200">Backend: {backendLabel}</p>
                  <StatusDot tone={tone} />
                </div>
                <p className="mt-0.5 text-[9.5px] leading-relaxed text-atlas-faint">
                  {connection === 'online'
                    ? `Health check passed${health?.service ? ` (${health.service})` : ''}. Server mode: ${serverMode || 'unknown'}.${
                        lastHealthAt ? ` Last checked ${relativeTime(lastHealthAt)}.` : ''
                      }`
                    : connection === 'reconnecting'
                      ? `The last health check failed (${healthError || 'no response'}). Retrying automatically. Local demo data is still available.`
                      : connection === 'checking'
                        ? 'Checking /api/health.'
                        : `No successful /api/health response. ${healthError || 'The backend is unreachable from this browser.'} Local demo data is being used.`}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2">
              <CloudSun
                size={13}
                className={
                  weatherStatus === 'live'
                    ? 'mt-0.5 text-atlas-green'
                    : weatherStatus === 'demo'
                      ? 'mt-0.5 text-atlas-amber'
                      : 'mt-0.5 text-atlas-red'
                }
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="text-[11px] font-medium text-slate-200">Weather: {weatherLabel}</p>
                  <DataTag kind={dataMode} />
                </div>
                <p className="mt-0.5 text-[9.5px] leading-relaxed text-atlas-faint">
                  {weatherStatus === 'live'
                    ? `${weather?.meta?.source?.name || 'Live weather provider'}${
                        weather?.meta?.source?.licence ? ` · ${weather.meta.source.licence}` : ''
                      }`
                    : weatherStatus === 'demo'
                      ? `${weather?.meta?.source?.name || 'ATLAS local generator'} — synthetic demonstration weather, not a live provider.`
                      : weatherStatus === 'checking'
                        ? 'Waiting for the weather response.'
                        : error?.soft
                          ? error.message
                          : 'The backend is reachable but the weather provider did not return usable data.'}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2">
              <Cpu size={13} className={cn('mt-0.5', aiTone)} />
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-slate-200">AI: {aiLabel}</p>
                <p className="mt-0.5 text-[9.5px] leading-relaxed text-atlas-faint">
                  {aiDetail}.
                  {assistantStatus.state === 'backend-model-ready'
                    ? ' Backend answers are generated (not rule-based).'
                    : assistantStatus.state === 'model-ready' || assistantStatus.state === 'generating'
                      ? ' Browser model runs locally with WebGPU (no external API key).'
                      : assistantStatus.state === 'model-downloading'
                        ? ' Files download once and are cached by the browser.'
                        : assistantStatus.state === 'model-idle'
                          ? ' It will load on first question or from the Load button.'
                          : assistantStatus.state === 'offline-knowledge'
                            ? ' Bundled guidance is used; responses are not model-generated.'
                            : ' No fake AI reply will be shown.'}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <ShieldCheck size={13} className="mt-0.5 text-atlas-violet" />
              <div>
                <p className="text-[11px] font-medium text-slate-200">Risk index is not a probability</p>
                <p className="mt-0.5 text-[9.5px] leading-relaxed text-atlas-faint">
                  Rule-based composite, uncalibrated, with missing inputs shown. Not an official warning.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-2.5 border-t border-white/[0.07] pt-2 text-[9px] text-atlas-faint">
            <p>Location: {location?.name}, {location?.state}</p>
            <p className="mt-0.5 break-all">API: {getApiBase()}</p>
            <p className="mt-0.5">
              Last weather fetch:{' '}
              {weather?.meta?.observedAt
                ? `${relativeTime(weather.meta.observedAt)} · ${fmtDateTime(weather.meta.observedAt)}`
                : '—'}
            </p>
          </div>

          <Link to="/app/settings#data-sources" onClick={() => setOpen(false)} className="mt-2 flex items-center justify-between rounded-md border border-white/[0.07] bg-white/[0.03] px-2 py-1.5 text-[9.5px] text-atlas-muted hover:text-atlas-cyan">
            <span>Sources & data policy</span>
            <span>→</span>
          </Link>

          {(connection === 'offline' || connection === 'reconnecting') && (
            <p className="mt-2 flex items-start gap-1.5 text-[9px] leading-relaxed text-atlas-amber/85">
              <WifiOff size={11} className="mt-0.5 shrink-0" /> Offline mode: SOS requests stay on this device until connectivity returns.
            </p>
          )}
        </div>
      )}
    </div>
  )
}
