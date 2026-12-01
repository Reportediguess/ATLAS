import { cn } from '../../lib/utils'

/**
 * ATLAS mark — a stylised warning triangle inside an orbital ring.
 * Pure SVG so it scales cleanly and needs no network request.
 */
export function AtlasMark({ size = 36, className = '', glow = false }) {
  return (
    <div
      className={cn(
        'relative grid place-items-center rounded-[10px] border border-white/10 bg-[#081324]',
        glow && 'shadow-[0_0_24px_-4px_rgba(45,212,232,0.45)]',
        className,
      )}
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      <svg viewBox="0 0 64 64" width={size - 8} height={size - 8} fill="none">
        <defs>
          <linearGradient id="atlas-mark-grad" x1="10" y1="10" x2="54" y2="54" gradientUnits="userSpaceOnUse">
            <stop stopColor="#2DD4E8" />
            <stop offset="1" stopColor="#2F81F7" />
          </linearGradient>
        </defs>
        <circle cx="32" cy="32" r="24" stroke="rgba(130,152,183,0.22)" strokeWidth="1.2" strokeDasharray="3 5" />
        <path d="M32 11.5 L51.5 45.5 H12.5 Z" stroke="url(#atlas-mark-grad)" strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M32 25.5 L40.5 40.5 H23.5 Z" fill="url(#atlas-mark-grad)" fillOpacity="0.85" />
        <circle cx="32" cy="32" r="2.1" fill="#04080F" />
        <circle cx="32" cy="8.5" r="1.6" fill="#2DD4E8" />
      </svg>
    </div>
  )
}

export function AtlasLogo({ compact = false, className = '', markSize = 38 }) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <AtlasMark size={markSize} glow />
      {!compact && (
        <div className="min-w-0">
          <div className="flex items-baseline gap-1 leading-none">
            <span className="text-[15px] font-semibold tracking-[0.22em] text-white">ATLAS</span>
            <span className="text-[11px] font-semibold tracking-[0.16em] text-atlas-cyan">AI</span>
          </div>
          <p className="mt-1 whitespace-nowrap text-[8px] font-medium uppercase tracking-[0.18em] text-atlas-faint">
            Disaster Intelligence
          </p>
        </div>
      )}
    </div>
  )
}
