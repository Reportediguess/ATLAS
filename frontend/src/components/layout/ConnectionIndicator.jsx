import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Database, RadioTower, RefreshCw, ShieldCheck, WifiOff } from 'lucide-react'
import { useData } from '../../context/DataContext'
import { useLocation } from '../../context/LocationContext'
import { useClickOutside } from '../../hooks/useClickOutside'
import { cn, fmtDateTime, relativeTime } from '../../lib/utils'
import { DataTag, StatusDot } from '../ui/Badge'

export function ConnectionIndicator() {
  const { connection, dataMode, weather, serverMode, fetching, refresh, error } = useData()
  const { location } = useLocation()
  const [open, setOpen] = useState(false)
  const ref = useClickOutside(() => setOpen(false), open)

  const state =
    connection === 'checking'
      ? { label: 'Checking', tone: 'muted', dot: 'muted' }
      : connection === 'offline'
        ? { label: 'Offline · demo', tone: 'red', dot: 'red' }
        : dataMode === 'live'
          ? { label: 'Live data', tone: 'green', dot: 'green' }
          : { label: 'Demo data', tone: 'amber', dot: 'amber' }

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((v) => !v)}
        className={cn(
          'flex h-8 items-center gap-2 rounded-lg border px-2.5 text-[10px] font-medium transition-colors',
          connection === 'offline'
            ? 'border-atlas-red/20 bg-atlas-red/[0.055] text-[#f2a0a7] hover:border-atlas-red/35'
            : dataMode === 'live'
              ? 'border-atlas-green/20 bg-atlas-green/[0.055] text-[#8bd9ab] hover:border-atlas-green/35'
              : 'border-atlas-amber/20 bg-atlas-amber/[0.05] text-[#e5bc78] hover:border-atlas-amber/35',
        )}
        aria-expanded={open}
        aria-label="Data connection and provenance"
      >
        <StatusDot tone={state.dot} pulse={connection !== 'offline'} />
        <span className="hidden sm:inline">{state.label}</span>
        <span className="sm:hidden">{connection === 'offline' ? 'Offline' : dataMode === 'live' ? 'Live' : 'Demo'}</span>
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-[300px] animate-fade-in rounded-xl border border-white/10 bg-[#0a1626]/98 p-3 shadow-[0_24px_70px_-20px_rgba(0,0,0,0.9)] backdrop-blur-xl">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-atlas-muted">Data provenance</p>
            <button onClick={refresh} className="rounded p-1 text-atlas-faint hover:bg-white/5 hover:text-white" aria-label="Refresh data">
              <RefreshCw size={12} className={fetching ? 'animate-spin' : ''} />
            </button>
          </div>
          <div className="mt-2 space-y-2">
            <div className="flex items-start gap-2">
              <Database size={13} className={dataMode === 'live' ? 'mt-0.5 text-atlas-green' : 'mt-0.5 text-atlas-amber'} />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="text-[11px] font-medium text-slate-200">{dataMode === 'live' ? 'Live provider connected' : 'Synthetic demonstration weather'}</p>
                  <DataTag kind={dataMode} />
                </div>
                <p className="mt-0.5 text-[9.5px] leading-relaxed text-atlas-faint">
                  {weather?.meta?.source?.name || 'ATLAS local generator'} 
                  {weather?.meta?.source?.licence ? ` · ${weather.meta.source.licence}` : ''}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2">
              <RadioTower size={13} className={connection === 'offline' ? 'mt-0.5 text-atlas-red' : 'mt-0.5 text-atlas-cyan'} />
              <div>
                <p className="text-[11px] font-medium text-slate-200">Backend {connection === 'offline' ? 'unreachable' : 'reachable'}</p>
                <p className="mt-0.5 text-[9.5px] leading-relaxed text-atlas-faint">
                  {connection === 'offline'
                    ? 'Local demo data is being used. No server request succeeded.'
                    : `Server mode: ${serverMode || 'unknown'}. ${error?.soft ? error.message : 'API requests are being proxied to FastAPI.'}`}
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
            <p className="mt-0.5">Last fetch: {weather?.meta?.observedAt ? `${relativeTime(weather.meta.observedAt)} · ${fmtDateTime(weather.meta.observedAt)}` : '—'}</p>
          </div>
          <Link to="/app/settings#data-sources" onClick={() => setOpen(false)} className="mt-2 flex items-center justify-between rounded-md border border-white/[0.07] bg-white/[0.03] px-2 py-1.5 text-[9.5px] text-atlas-muted hover:text-atlas-cyan">
            <span>Sources & data policy</span>
            <span>→</span>
          </Link>
          {connection === 'offline' && (
            <p className="mt-2 flex items-start gap-1.5 text-[9px] leading-relaxed text-atlas-amber/85">
              <WifiOff size={11} className="mt-0.5 shrink-0" /> Offline mode: SOS requests stay on this device until connectivity returns.
            </p>
          )}
        </div>
      )}
    </div>
  )
}
