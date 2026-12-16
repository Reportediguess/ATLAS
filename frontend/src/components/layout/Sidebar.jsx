import { useEffect } from 'react'
import { NavLink, useLocation as useRouterLocation, useNavigate } from 'react-router-dom'
import {
  BellRing,
  ChevronRight,
  FileText,
  History,
  LayoutDashboard,
  LogOut,
  Map,
  Settings,
  ShieldAlert,
  Siren,
  Sparkles,
  Sun,
  Users,
  X,
  CloudSun,
  WifiOff,
} from 'lucide-react'
import { AtlasMark } from '../ui/AtlasLogo'
import { Avatar } from '../ui/Avatar'
import { CountBadge, DataTag, StatusDot } from '../ui/Badge'
import { cn } from '../../lib/utils'
import { useAuth } from '../../context/AuthContext'
import { useData } from '../../context/DataContext'
import { useSos } from '../../context/SosContext'
import { useRequests } from '../../context/RequestsContext'
import { useInbox } from '../../context/InboxContext'
import { useChat } from '../../context/ChatContext'
import { useUI } from '../../context/UIContext'

function NavItem({ to, icon: Icon, label, badge, tone = 'red', end, danger = false, onClick }) {
  return (
    <NavLink
      to={to}
      end={end}
      onClick={onClick}
      className={({ isActive }) =>
        cn(
          'group relative flex items-center gap-2.5 rounded-lg px-2.5 py-[7px] text-[12px] font-medium transition-colors duration-150',
          isActive ? 'bg-white/[0.065] text-white' : 'text-atlas-muted hover:bg-white/[0.035] hover:text-slate-200',
        )
      }
    >
      {({ isActive }) => (
        <>
          <span className={cn('absolute left-0 top-1/2 h-4 w-[2px] -translate-y-1/2 rounded-r-full bg-atlas-cyan opacity-0 transition-opacity', isActive && 'opacity-100')} />
          <Icon
            size={15}
            strokeWidth={1.85}
            className={cn(
              'shrink-0 transition-colors',
              danger ? 'text-atlas-red/80 group-hover:text-atlas-red' : isActive ? 'text-atlas-cyan' : 'text-atlas-faint group-hover:text-slate-300',
            )}
          />
          <span className="truncate">{label}</span>
          {badge ? <span className="ml-auto">{badge}</span> : null}
          {isActive && !badge && <span className="ml-auto h-1 w-1 rounded-full bg-atlas-cyan/70" />}
        </>
      )}
    </NavLink>
  )
}

function Group({ label, children }) {
  return (
    <div className="mb-3">
      <p className="mb-1 px-2.5 text-[8.5px] font-semibold uppercase tracking-[0.16em] text-atlas-faint/80">{label}</p>
      <div className="space-y-[1px]">{children}</div>
    </div>
  )
}

export function Sidebar() {
  const { user, logout } = useAuth()
  const { alertCount, dataMode, connection, weatherStatus } = useData()
  const { pendingCount } = useSos()
  const { volunteerQueue } = useRequests()
  const { openCount: inboxOpen } = useInbox()
  const { openPanel, panelOpen } = useChat()
  const { navOpen, setNavOpen } = useUI()
  const routerLocation = useRouterLocation()
  const navigate = useNavigate()

  useEffect(() => {
    setNavOpen(false)
  }, [routerLocation.pathname, setNavOpen])

  const close = () => setNavOpen(false)
  const isVolunteer = user?.role === 'volunteer'

  return (
    <>
      {navOpen && <div className="fixed inset-0 z-[75] bg-[#02060d]/70 backdrop-blur-sm lg:hidden" onClick={close} aria-hidden="true" />}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-[80] flex w-[248px] flex-col border-r border-white/[0.06] bg-[#050d19] transition-transform duration-300 ease-out lg:z-30 lg:translate-x-0',
          navOpen ? 'translate-x-0' : '-translate-x-full',
        )}
        aria-label="Primary navigation"
      >
        <div className="flex h-[57px] shrink-0 items-center justify-between border-b border-white/[0.055] px-3.5">
          <div className="flex items-center gap-2.5">
            <AtlasMark size={30} glow />
            <div>
              <div className="flex items-baseline gap-1 leading-none">
                <span className="text-[13px] font-semibold tracking-[0.2em] text-white">ATLAS</span>
                <span className="text-[9px] font-semibold tracking-[0.12em] text-atlas-cyan">AI</span>
              </div>
              <p className="mt-1 text-[7px] uppercase tracking-[0.18em] text-atlas-faint">Disaster Intelligence</p>
            </div>
          </div>
          <button onClick={close} className="rounded-md p-1 text-atlas-faint hover:bg-white/5 hover:text-white lg:hidden" aria-label="Close navigation">
            <X size={16} />
          </button>
        </div>

        <div className="mx-3 mt-3 flex items-center justify-between rounded-lg border border-white/[0.06] bg-white/[0.025] px-2.5 py-2">
          <div className="flex items-center gap-2">
            <span className="grid h-6 w-6 place-items-center rounded-md border border-atlas-cyan/20 bg-atlas-cyan/[0.06] text-atlas-cyan">
              <Sun size={12} />
            </span>
            <div>
              <p className="text-[10px] font-medium leading-none text-slate-200">India</p>
              <p className="mt-1 text-[8px] uppercase tracking-[0.1em] text-atlas-faint">National workspace</p>
            </div>
          </div>
          <DataTag kind={dataMode} />
        </div>

        <button
          onClick={() => {
            navigate('/app/sos')
            close()
          }}
          className="mx-3 mt-2 flex items-center justify-center gap-2 rounded-lg border border-atlas-red/40 bg-atlas-red/[0.12] px-3 py-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-atlas-red transition-colors hover:border-atlas-red/65 hover:bg-atlas-red/[0.18]"
          aria-label="Open Emergency SOS"
        >
          <Siren size={14} />
          Emergency SOS
          {pendingCount ? <CountBadge tone="amber">{pendingCount}</CountBadge> : null}
        </button>

        <nav className="mt-3 min-h-0 flex-1 overflow-y-auto px-2 pb-2">
          <Group label="Overview">
            <NavItem to="/app/dashboard" end icon={LayoutDashboard} label="Dashboard" />
            <NavItem to="/app/map" icon={Map} label="Weather Map" />
            <NavItem to="/app/forecasts" icon={CloudSun} label="Forecasts" />
          </Group>
          <Group label="Intelligence">
            <NavItem to="/app/risk" icon={ShieldAlert} label="Disaster Risk" />
            <NavItem to="/app/historical" icon={History} label="Historical Events" />
            <NavItem
              to="/app/alerts"
              icon={BellRing}
              label="Alert Centre"
              badge={alertCount ? <CountBadge tone="red">{alertCount}</CountBadge> : null}
            />
          </Group>
          <Group label="Response">
            <NavItem
              to="/app/sos"
              icon={Siren}
              label="Emergency SOS"
              danger
              badge={pendingCount ? <CountBadge tone="amber">{pendingCount}</CountBadge> : null}
            />
            <NavItem
              to="/app/volunteers"
              icon={Users}
              label={isVolunteer ? 'Volunteer Desk' : 'Volunteer Network'}
              badge={isVolunteer && (inboxOpen + volunteerQueue.length) ? <CountBadge tone="cyan">{inboxOpen + volunteerQueue.length}</CountBadge> : null}
            />
            <NavItem to="/app/reports" icon={FileText} label="Reports" />
          </Group>
          <Group label="System">
            <NavItem to="/app/settings" icon={Settings} label="Settings" />
          </Group>
        </nav>

        <div className="shrink-0 px-2 pb-2">
          <button
            onClick={() => {
              openPanel()
              close()
            }}
            className={cn(
              'group relative w-full overflow-hidden rounded-lg border p-2.5 text-left transition-colors',
              panelOpen ? 'border-atlas-cyan/25 bg-atlas-cyan/[0.065]' : 'border-white/[0.08] bg-gradient-to-br from-atlas-violet/[0.07] to-atlas-cyan/[0.04] hover:border-atlas-cyan/25',
            )}
          >
            <div className="flex items-center gap-2">
              <span className="grid h-7 w-7 place-items-center rounded-md border border-atlas-cyan/25 bg-atlas-cyan/10 text-atlas-cyan shadow-[0_0_18px_-4px_rgba(45,212,232,0.5)]">
                <Sparkles size={13} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1 text-[11px] font-semibold text-slate-100">
                  ATLAS AI <span className="rounded bg-atlas-violet/15 px-1 py-[1px] text-[7px] uppercase tracking-wider text-atlas-violet">assistant</span>
                </p>
                <p className="truncate text-[9px] text-atlas-faint">Ask about conditions & risk</p>
              </div>
              <ChevronRight size={12} className="text-atlas-faint transition-transform group-hover:translate-x-0.5" />
            </div>
          </button>
        </div>

        <div className="shrink-0 border-t border-white/[0.06] px-2 py-2">
          <button
            onClick={() => {
              navigate('/app/settings')
              close()
            }}
            className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors hover:bg-white/[0.04]"
          >
            <Avatar name={user?.name || 'ATLAS user'} size={28} status={isVolunteer ? 'verified' : undefined} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[10.5px] font-medium text-slate-200">{user?.name || 'Guest'}</p>
              <p className="truncate text-[8.5px] uppercase tracking-[0.08em] text-atlas-faint">
                {user?.role === 'volunteer' ? 'Verified volunteer' : user?.role === 'admin' ? 'Operations' : 'Community member'}
                {user?.localOnly ? ' · local demo' : ''}
              </p>
            </div>
            <Settings size={12} className="text-atlas-faint" />
          </button>
          <div className="mt-1 flex items-center justify-between px-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                {connection === 'offline' ? (
                  <WifiOff size={10} className="text-atlas-red" />
                ) : (
                  <StatusDot
                    tone={connection === 'reconnecting' ? 'amber' : connection === 'online' ? 'green' : 'muted'}
                    pulse={connection === 'online' || connection === 'reconnecting'}
                  />
                )}
                <span className="text-[8px] uppercase tracking-[0.1em] text-atlas-faint">
                  {connection === 'online'
                    ? 'Backend online'
                    : connection === 'reconnecting'
                      ? 'Backend reconnecting'
                      : connection === 'checking'
                        ? 'Checking backend'
                        : 'Backend offline'}
                </span>
              </div>
              <span className="mt-0.5 block pl-4 text-[8px] uppercase tracking-[0.1em] text-atlas-faint/80">
                {weatherStatus === 'live'
                  ? 'Live weather'
                  : weatherStatus === 'demo'
                    ? 'Synthetic weather'
                    : weatherStatus === 'checking'
                      ? 'Weather checking'
                      : 'Weather unavailable'}
              </span>
            </div>
            <button onClick={logout} className="rounded p-1 text-atlas-faint hover:bg-white/5 hover:text-atlas-red" aria-label="Sign out" title="Sign out">
              <LogOut size={11} />
            </button>
          </div>
        </div>
      </aside>
    </>
  )
}
