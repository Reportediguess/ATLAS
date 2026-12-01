import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, Compass, LayoutDashboard, Map, Search, Siren, TriangleAlert } from 'lucide-react'
import { AtlasMark } from '../components/ui/AtlasLogo'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { useAuth } from '../context/AuthContext'

const LINKS = [
  { to: '/app/dashboard', label: 'Dashboard', icon: LayoutDashboard, description: 'Weather and current risk snapshot' },
  { to: '/app/map', label: 'Weather map', icon: Map, description: 'Layers, warnings and risk zones' },
  { to: '/app/sos', label: 'Emergency SOS', icon: Siren, description: 'Offline-first request and 112 dialler' },
]

export default function NotFound() {
  const { isAuthenticated } = useAuth()
  const routerLocation = useLocation()
  const navigate = useNavigate()

  return (
    <div className={isAuthenticated ? 'grid min-h-[70vh] place-items-center py-6' : 'grid min-h-screen place-items-center bg-atlas-bg px-4'}>
      <div className="w-full max-w-2xl">
        {!isAuthenticated && (
          <div className="mb-6 flex justify-center">
            <AtlasMark size={44} glow />
          </div>
        )}
        <div className="panel overflow-hidden">
          <div className="relative border-b border-white/[0.055] p-5 sm:p-7">
            <div className="pointer-events-none absolute -right-12 -top-12 h-48 w-48 rounded-full bg-atlas-cyan/[0.07] blur-3xl" aria-hidden="true" />
            <div className="relative flex flex-wrap items-center gap-2">
              <Badge tone="amber" dot>404</Badge>
              <Badge tone="muted">Route not found</Badge>
            </div>
            <h1 className="relative mt-3 text-[26px] font-semibold tracking-tight text-white sm:text-[30px]">This page is off the map</h1>
            <p className="relative mt-1.5 max-w-lg text-[11.5px] leading-relaxed text-atlas-muted">
              The address <span className="mono rounded border border-white/[0.08] bg-white/[0.03] px-1 py-0.5 text-[10px] text-slate-300">{routerLocation.pathname}</span> does not match any ATLAS module. It may be an old link or a typo.
            </p>
            <div className="relative mt-4 flex flex-wrap gap-2">
              <Button size="sm" variant="secondary" icon={ArrowLeft} onClick={() => navigate(-1)}>
                Go back
              </Button>
              <Link
                to={isAuthenticated ? '/app/dashboard' : '/'}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-atlas-blue px-2.5 text-xs font-medium text-white transition-colors hover:bg-[#4a93ff]"
              >
                <Compass size={14} /> {isAuthenticated ? 'Return to dashboard' : 'Return home'}
              </Link>
              <Link
                to={isAuthenticated ? '/app/assistant' : '/login'}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 text-xs text-slate-200 transition-colors hover:border-white/20"
              >
                <Search size={13} /> {isAuthenticated ? 'Ask ATLAS' : 'Sign in'}
              </Link>
            </div>
          </div>

          {isAuthenticated && (
            <div className="grid gap-px bg-white/[0.05] sm:grid-cols-3">
              {LINKS.map((link) => (
                <Link key={link.to} to={link.to} className="group bg-[#0a1626] p-3.5 transition-colors hover:bg-[#0d1c2f]">
                  <span className="grid h-8 w-8 place-items-center rounded-lg border border-white/[0.07] bg-white/[0.03] text-atlas-cyan">
                    <link.icon size={14} />
                  </span>
                  <p className="mt-2 text-[11px] font-medium text-slate-200 group-hover:text-white">{link.label}</p>
                  <p className="mt-0.5 text-[9px] leading-relaxed text-atlas-faint">{link.description}</p>
                </Link>
              ))}
            </div>
          )}

          <div className="flex items-start gap-2 border-t border-white/[0.055] px-5 py-3">
            <TriangleAlert size={12} className="mt-0.5 shrink-0 text-atlas-amber/80" />
            <p className="text-[9px] leading-relaxed text-atlas-faint">
              In an emergency, do not look for a web page. Call <a href="tel:112" className="text-atlas-cyan underline">112</a> or your local emergency number.
            </p>
          </div>
        </div>
        <p className="mt-4 text-center text-[8.5px] uppercase tracking-[0.18em] text-atlas-faint">
          ATLAS AI · Intelligence Before Disaster
        </p>
      </div>
    </div>
  )
}
