import { NavLink } from 'react-router-dom'
import { LayoutDashboard, Map, Menu, ShieldAlert, Siren } from 'lucide-react'
import { cn } from '../../lib/utils'
import { useSos } from '../../context/SosContext'
import { useUI } from '../../context/UIContext'

const ITEMS = [
  { to: '/app/dashboard', icon: LayoutDashboard, label: 'Home' },
  { to: '/app/map', icon: Map, label: 'Map' },
  { to: '/app/risk', icon: ShieldAlert, label: 'Risk' },
  { to: '/app/sos', icon: Siren, label: 'SOS', danger: true },
]

export function MobileNav() {
  const { pendingCount } = useSos()
  const { setNavOpen } = useUI()
  return (
    <nav className="fixed inset-x-0 bottom-0 z-[60] border-t border-white/[0.07] bg-[#050d19]/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden" aria-label="Mobile navigation">
      <div className="grid grid-cols-5">
        {ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            className={({ isActive }) =>
              cn('relative flex flex-col items-center gap-0.5 py-2 text-[8.5px] font-medium transition-colors', isActive ? 'text-atlas-cyan' : item.danger ? 'text-atlas-red/80' : 'text-atlas-faint')
            }
          >
            {({ isActive }) => (
              <>
                <span className={cn('relative grid h-6 w-6 place-items-center rounded-md', isActive && 'bg-atlas-cyan/10')}>
                  <item.icon size={16} strokeWidth={1.9} />
                  {item.danger && pendingCount > 0 && <span className="absolute -right-1 -top-1 h-1.5 w-1.5 rounded-full bg-atlas-amber" />}
                </span>
                {item.label}
              </>
            )}
          </NavLink>
        ))}
        <button onClick={() => setNavOpen(true)} className="flex flex-col items-center gap-0.5 py-2 text-[8.5px] font-medium text-atlas-faint">
          <span className="grid h-6 w-6 place-items-center rounded-md">
            <Menu size={16} strokeWidth={1.9} />
          </span>
          Menu
        </button>
      </div>
    </nav>
  )
}

export function SosFab() {
  return (
    <NavLink
      to="/app/sos"
      className="group fixed bottom-20 right-4 z-[55] flex h-11 w-11 items-center justify-center rounded-full border border-atlas-red/50 bg-atlas-red text-white shadow-[0_10px_35px_-6px_rgba(240,68,82,0.75)] animate-sos-pulse transition-transform hover:scale-105 lg:bottom-6 lg:right-5"
      aria-label="Open Emergency SOS"
      title="Emergency SOS"
    >
      <Siren size={18} />
    </NavLink>
  )
}
