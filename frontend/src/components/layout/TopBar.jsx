import { useEffect } from 'react'
import { useLocation as useRouterLocation } from 'react-router-dom'
import { ChevronDown, Command, MapPin, Menu, Search, Sparkles } from 'lucide-react'
import { AtlasMark } from '../ui/AtlasLogo'
import { Clock } from './Clock'
import { ConnectionIndicator } from './ConnectionIndicator'
import { NotificationsMenu } from './NotificationsMenu'
import { ProfileMenu } from './ProfileMenu'
import { useLocation } from '../../context/LocationContext'
import { useUI } from '../../context/UIContext'
import { useChat } from '../../context/ChatContext'
import { cn } from '../../lib/utils'

const TITLES = {
  '/app/dashboard': 'Weather Intelligence',
  '/app/map': 'Weather Map',
  '/app/forecasts': 'Forecasts',
  '/app/risk': 'Disaster Risk',
  '/app/historical': 'Historical Events',
  '/app/alerts': 'Alert Centre',
  '/app/sos': 'Emergency SOS',
  '/app/volunteers': 'Volunteer Network',
  '/app/reports': 'Reports',
  '/app/settings': 'Settings',
  '/app/assistant': 'ATLAS AI',
}

export function TopBar() {
  const { location } = useLocation()
  const { setNavOpen, setCommandOpen } = useUI()
  const { panelOpen, togglePanel } = useChat()
  const route = useRouterLocation()
  const title = TITLES[route.pathname] || 'Command Centre'

  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setCommandOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setCommandOpen])

  return (
    <header className="sticky top-0 z-40 flex h-[57px] shrink-0 items-center gap-2 border-b border-white/[0.06] bg-[#050d19]/88 px-3 backdrop-blur-xl sm:px-4">
      <button onClick={() => setNavOpen(true)} className="grid h-8 w-8 place-items-center rounded-lg text-atlas-muted hover:bg-white/5 hover:text-white lg:hidden" aria-label="Open navigation">
        <Menu size={18} />
      </button>

      <div className="flex items-center gap-2 lg:hidden">
        <AtlasMark size={26} />
        <span className="text-[12px] font-semibold tracking-[0.18em] text-white">ATLAS</span>
      </div>

      <div className="hidden min-w-0 flex-col lg:flex">
        <p className="text-[8.5px] font-semibold uppercase tracking-[0.16em] text-atlas-faint">Command Centre</p>
        <h1 className="truncate text-[12px] font-semibold leading-tight text-slate-100">{title}</h1>
      </div>

      <button
        onClick={() => setCommandOpen(true)}
        className="ml-1 flex min-w-0 items-center gap-2 rounded-lg border border-white/[0.08] bg-white/[0.03] py-1.5 pl-2.5 pr-2 text-left transition-colors hover:border-white/15 hover:bg-white/[0.055] sm:min-w-[190px]"
        aria-label="Search location"
      >
        <MapPin size={13} className="shrink-0 text-atlas-cyan" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[10.5px] font-medium leading-tight text-slate-200">{location?.name || 'Select location'}</span>
          <span className="hidden truncate text-[8.5px] leading-tight text-atlas-faint sm:block">
            {location?.district}{location?.state ? `, ${location.state}` : ''}
          </span>
        </span>
        <span className="hidden items-center gap-0.5 rounded border border-white/[0.07] bg-white/[0.03] px-1 py-0.5 text-[8px] text-atlas-faint md:flex">
          <Command size={7} />K
        </span>
        <ChevronDown size={11} className="hidden shrink-0 text-atlas-faint sm:block" />
      </button>

      <button
        onClick={() => setCommandOpen(true)}
        className="grid h-8 w-8 place-items-center rounded-lg text-atlas-muted hover:bg-white/5 hover:text-white sm:hidden"
        aria-label="Search location"
      >
        <Search size={16} />
      </button>

      <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-1.5">
        <ConnectionIndicator />
        <div className="mx-0.5 hidden h-5 w-px bg-white/[0.07] xl:block" />
        <Clock className="hidden xl:block" />
        <div className="mx-0.5 hidden h-5 w-px bg-white/[0.07] sm:block" />
        <button
          onClick={togglePanel}
          className={cn(
            'flex h-8 items-center gap-1.5 rounded-lg border px-2 text-[10px] font-medium transition-colors',
            panelOpen
              ? 'border-atlas-cyan/25 bg-atlas-cyan/[0.08] text-atlas-cyan'
              : 'border-transparent text-atlas-muted hover:bg-white/[0.05] hover:text-white',
          )}
          aria-label="Toggle ATLAS AI assistant"
          aria-pressed={panelOpen}
        >
          <Sparkles size={14} />
          <span className="hidden xl:inline">ATLAS AI</span>
        </button>
        <NotificationsMenu />
        <ProfileMenu />
      </div>
    </header>
  )
}
