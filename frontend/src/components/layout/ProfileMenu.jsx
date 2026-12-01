import { Link } from 'react-router-dom'
import { ChevronDown, FileText, LogOut, Settings, ShieldCheck, User, Users } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { useUI } from '../../context/UIContext'
import { useClickOutside } from '../../hooks/useClickOutside'
import { Avatar } from '../ui/Avatar'
import { Badge } from '../ui/Badge'
import { cn } from '../../lib/utils'

export function ProfileMenu() {
  const { user, logout } = useAuth()
  const { profileOpen, setProfileOpen } = useUI()
  const ref = useClickOutside(() => setProfileOpen(false), profileOpen)

  if (!user) return null

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setProfileOpen(!profileOpen)}
        className={cn(
          'flex items-center gap-2 rounded-lg border py-1 pl-1 pr-1.5 transition-colors',
          profileOpen ? 'border-white/15 bg-white/[0.06]' : 'border-transparent hover:bg-white/[0.05]',
        )}
        aria-label="Open user menu"
        aria-expanded={profileOpen}
      >
        <Avatar name={user.name} size={25} status={user.role === 'volunteer' ? 'verified' : undefined} />
        <div className="hidden text-left md:block">
          <p className="max-w-[110px] truncate text-[10px] font-medium leading-none text-slate-200">{user.name}</p>
          <p className="mt-1 text-[8px] uppercase tracking-[0.08em] text-atlas-faint">
            {user.role === 'volunteer' ? 'Volunteer' : user.role === 'admin' ? 'Operations' : 'Member'}
          </p>
        </div>
        <ChevronDown size={11} className={cn('text-atlas-faint transition-transform', profileOpen && 'rotate-180')} />
      </button>

      {profileOpen && (
        <div className="absolute right-0 top-full z-50 mt-2 w-[250px] animate-fade-in overflow-hidden rounded-xl border border-white/10 bg-[#0a1626]/98 shadow-[0_24px_70px_-20px_rgba(0,0,0,0.9)] backdrop-blur-xl">
          <div className="border-b border-white/[0.07] px-3 py-3">
            <div className="flex items-center gap-2.5">
              <Avatar name={user.name} size={34} />
              <div className="min-w-0">
                <p className="truncate text-[11px] font-semibold text-slate-100">{user.name}</p>
                <p className="truncate text-[9px] text-atlas-faint">{user.email}</p>
              </div>
            </div>
            <div className="mt-2 flex flex-wrap gap-1">
              <Badge tone={user.role === 'volunteer' ? 'cyan' : 'blue'}>{user.role === 'volunteer' ? 'Verified volunteer' : user.role === 'admin' ? 'Admin' : 'Community member'}</Badge>
              {user.localOnly && <Badge tone="amber">Local demo session</Badge>}
            </div>
          </div>
          <div className="p-1.5">
            <Link to="/app/settings" onClick={() => setProfileOpen(false)} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-[10.5px] text-atlas-muted hover:bg-white/[0.05] hover:text-slate-200">
              <User size={13} /> Profile & privacy
            </Link>
            <Link to="/app/settings" onClick={() => setProfileOpen(false)} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-[10.5px] text-atlas-muted hover:bg-white/[0.05] hover:text-slate-200">
              <Settings size={13} /> Settings
            </Link>
            <Link to="/app/reports" onClick={() => setProfileOpen(false)} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-[10.5px] text-atlas-muted hover:bg-white/[0.05] hover:text-slate-200">
              <FileText size={13} /> Reports
            </Link>
            {user.role === 'volunteer' && (
              <Link to="/app/volunteers" onClick={() => setProfileOpen(false)} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-[10.5px] text-atlas-muted hover:bg-white/[0.05] hover:text-slate-200">
                <Users size={13} /> Volunteer desk
              </Link>
            )}
          </div>
          <div className="border-t border-white/[0.07] p-1.5">
            <div className="flex items-start gap-1.5 px-2 py-1.5 text-[8.5px] leading-relaxed text-atlas-faint">
              <ShieldCheck size={11} className="mt-0.5 shrink-0 text-atlas-cyan/70" />
              Role and route protection is enforced by the backend in production. Demo sessions are local only.
            </div>
            <button
              onClick={() => {
                setProfileOpen(false)
                logout()
              }}
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-[10.5px] text-atlas-red/90 hover:bg-atlas-red/[0.07]"
            >
              <LogOut size={13} /> Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
