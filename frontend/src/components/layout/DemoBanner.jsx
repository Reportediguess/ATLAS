import { useState } from 'react'
import { Link } from 'react-router-dom'
import { FlaskConical, X } from 'lucide-react'
import { useData } from '../../context/DataContext'
import { cn } from '../../lib/utils'

/** Persistent, dismissible data-mode notice. Prevents demo data being read as live. */
export function DemoBanner() {
  const { dataMode, connection } = useData()
  const [dismissed, setDismissed] = useState(() => sessionStorage.getItem('atlas.demoBannerDismissed') === '1')

  if (dismissed) return null

  const isLive = dataMode === 'live' && connection === 'online'
  return (
    <div className={cn('mb-3 flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[10px]', isLive ? 'border-atlas-green/20 bg-atlas-green/[0.045] text-[#8bd9ab]' : 'border-atlas-amber/20 bg-atlas-amber/[0.045] text-[#e7bc7a]')}>
      <FlaskConical size={12} className={isLive ? 'text-atlas-green' : 'text-atlas-amber'} />
      <p className="min-w-0 flex-1 leading-relaxed">
        {isLive ? (
          <>
            <span className="font-semibold">Live weather provider connected.</span> Risk indices remain uncalibrated and demonstration-only. Not an official warning service.
          </>
        ) : (
          <>
            <span className="font-semibold">Demonstration mode.</span> Weather, alerts, volunteers and requests are sample data — not live conditions and not official warnings.
          </>
        )}{' '}
        <Link to="/app/settings#data-sources" className="underline underline-offset-2 hover:text-white">
          Data policy
        </Link>
      </p>
      <button
        onClick={() => {
          setDismissed(true)
          sessionStorage.setItem('atlas.demoBannerDismissed', '1')
        }}
        className="rounded p-0.5 opacity-70 hover:opacity-100"
        aria-label="Dismiss data-mode notice"
      >
        <X size={12} />
      </button>
    </div>
  )
}
