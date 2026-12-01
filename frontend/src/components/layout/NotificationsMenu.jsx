import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Bell, BellRing, CheckCheck, Clock3, LifeBuoy } from 'lucide-react'
import { useData } from '../../context/DataContext'
import { useSos } from '../../context/SosContext'
import { useRequests } from '../../context/RequestsContext'
import { useUI } from '../../context/UIContext'
import { useClickOutside } from '../../hooks/useClickOutside'
import { cn, relativeTime, safeJsonParse } from '../../lib/utils'
import { SeverityBadge, DataTag } from '../ui/Badge'
import { EmptyState } from '../ui/EmptyState'

const READ_KEY = 'atlas.notifications.read.v1'

export function NotificationsMenu() {
  const { alerts } = useData()
  const { queue } = useSos()
  const { myRequests } = useRequests()
  const { notificationsOpen, setNotificationsOpen } = useUI()
  const navigate = useNavigate()
  const ref = useClickOutside(() => setNotificationsOpen(false), notificationsOpen)
  const [read, setRead] = useState(() => safeJsonParse(localStorage.getItem(READ_KEY), []) || [])

  const items = useMemo(() => {
    const alertItems = alerts.slice(0, 4).map((a) => ({
      id: `alert-${a.id}`,
      kind: 'alert',
      title: a.title,
      subtitle: `${a.region} · valid to ${new Date(a.validUntil).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}`,
      at: a.issuedAt,
      severity: a.severity,
      to: '/app/alerts',
      isDemo: true,
    }))
    const sosItems = queue.slice(0, 3).map((s) => ({
      id: `sos-${s.id}`,
      kind: 'sos',
      title: `SOS ${s.status === 'sent' ? 'sent to server' : s.status === 'acknowledged' ? 'acknowledged' : s.status === 'pending_offline' ? 'pending offline' : s.status}`,
      subtitle: `${s.hazardType || 'Emergency'} · ${s.location?.label || 'Location not recorded'}`,
      at: s.updatedAt || s.createdAt,
      to: '/app/sos',
      isDemo: true,
    }))
    const reqItems = myRequests
      .filter((r) => ['accepted', 'en_route', 'on_scene'].includes(r.status))
      .slice(0, 2)
      .map((r) => ({
        id: `req-${r.id}-${r.status}`,
        kind: 'request',
        title: `Request ${r.code}: ${r.status.replace('_', ' ')}`,
        subtitle: r.assignedVolunteerName ? `${r.assignedVolunteerName} · demo update` : 'Demo update',
        at: r.updatedAt,
        to: '/app/volunteers',
        isDemo: true,
      }))
    return [...alertItems, ...sosItems, ...reqItems].sort((a, b) => new Date(b.at) - new Date(a.at)).slice(0, 8)
  }, [alerts, queue, myRequests])

  const unread = items.filter((i) => !read.includes(i.id)).length

  const markAll = () => {
    const next = [...new Set([...read, ...items.map((i) => i.id)])]
    setRead(next)
    localStorage.setItem(READ_KEY, JSON.stringify(next))
  }

  const openItem = (item) => {
    const next = [...new Set([...read, item.id])]
    setRead(next)
    localStorage.setItem(READ_KEY, JSON.stringify(next))
    setNotificationsOpen(false)
    navigate(item.to)
  }

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setNotificationsOpen(!notificationsOpen)}
        className={cn(
          'relative grid h-8 w-8 place-items-center rounded-lg border transition-colors',
          notificationsOpen ? 'border-white/15 bg-white/[0.07] text-white' : 'border-transparent text-atlas-muted hover:bg-white/[0.05] hover:text-white',
        )}
        aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
        aria-expanded={notificationsOpen}
      >
        {unread ? <BellRing size={15} /> : <Bell size={15} />}
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid h-3.5 min-w-3.5 place-items-center rounded-full border border-[#050d19] bg-atlas-red px-0.5 text-[8px] font-bold leading-none text-white">
            {unread}
          </span>
        )}
      </button>

      {notificationsOpen && (
        <div className="absolute right-0 top-full z-50 mt-2 w-[330px] max-w-[calc(100vw-24px)] animate-fade-in overflow-hidden rounded-xl border border-white/10 bg-[#0a1626]/98 shadow-[0_24px_70px_-20px_rgba(0,0,0,0.9)] backdrop-blur-xl">
          <div className="flex items-center justify-between border-b border-white/[0.07] px-3 py-2.5">
            <div>
              <p className="text-[11px] font-semibold text-slate-100">Notification centre</p>
              <p className="text-[8.5px] uppercase tracking-[0.09em] text-atlas-faint">{unread} unread · sample events</p>
            </div>
            <button onClick={markAll} className="flex items-center gap-1 rounded px-1.5 py-1 text-[9px] text-atlas-muted hover:bg-white/5 hover:text-atlas-cyan">
              <CheckCheck size={11} /> Mark read
            </button>
          </div>
          <div className="max-h-[340px] overflow-y-auto">
            {items.length === 0 ? (
              <EmptyState compact icon={Bell} title="No notifications" description="Demonstration alerts and request updates will appear here." />
            ) : (
              items.map((item) => (
                <button
                  key={item.id}
                  onClick={() => openItem(item)}
                  className={cn(
                    'flex w-full items-start gap-2.5 border-b border-white/[0.045] px-3 py-2.5 text-left transition-colors last:border-0 hover:bg-white/[0.035]',
                    !read.includes(item.id) && 'bg-atlas-cyan/[0.025]',
                  )}
                >
                  <span className={cn('mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md border', item.kind === 'sos' ? 'border-atlas-red/25 bg-atlas-red/10 text-atlas-red' : item.kind === 'request' ? 'border-atlas-cyan/20 bg-atlas-cyan/10 text-atlas-cyan' : 'border-atlas-amber/20 bg-atlas-amber/10 text-atlas-amber')}>
                    {item.kind === 'sos' ? <LifeBuoy size={12} /> : item.kind === 'request' ? <Clock3 size={12} /> : <BellRing size={12} />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-start justify-between gap-2">
                      <span className="line-clamp-2 text-[10.5px] font-medium leading-snug text-slate-200">{item.title}</span>
                      {!read.includes(item.id) && <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-atlas-cyan" />}
                    </span>
                    <span className="mt-0.5 block truncate text-[9px] text-atlas-faint">{item.subtitle}</span>
                    <span className="mt-1 flex items-center gap-1.5">
                      {item.severity && <SeverityBadge severity={item.severity} />}
                      <span className="text-[8.5px] text-atlas-faint">{relativeTime(item.at)}</span>
                      {item.isDemo && <DataTag kind="demo" />}
                    </span>
                  </span>
                </button>
              ))
            )}
          </div>
          <div className="border-t border-white/[0.07] bg-[#07111f] px-3 py-2">
            <Link to="/app/alerts" onClick={() => setNotificationsOpen(false)} className="flex items-center justify-between text-[9.5px] text-atlas-muted hover:text-atlas-cyan">
              <span>All sample bulletins</span><span>→</span>
            </Link>
          </div>
        </div>
      )}
    </div>
  )
}
