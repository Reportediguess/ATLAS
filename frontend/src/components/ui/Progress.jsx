import { cn } from '../../lib/utils'

export function ProgressBar({ value = 0, tone = 'cyan', className, height = 'h-1.5', label, showValue = false, max = 100 }) {
  const pct = Math.max(0, Math.min(100, (Number(value) / max) * 100))
  const colors = {
    cyan: 'bg-gradient-to-r from-[#1a9fb5] to-atlas-cyan',
    blue: 'bg-gradient-to-r from-[#1e5db3] to-atlas-blue',
    amber: 'bg-gradient-to-r from-[#b87810] to-atlas-amber',
    red: 'bg-gradient-to-r from-[#a91f2b] to-atlas-red',
    green: 'bg-gradient-to-r from-[#1b8a52] to-atlas-green',
    violet: 'bg-gradient-to-r from-[#5949c7] to-atlas-violet',
  }
  return (
    <div className={className}>
      {(label || showValue) && (
        <div className="mb-1.5 flex items-center justify-between gap-3">
          {label && <span className="text-[10px] text-atlas-muted">{label}</span>}
          {showValue && <span className="mono text-[10px] text-slate-300">{Math.round(pct)}%</span>}
        </div>
      )}
      <div className={cn('w-full overflow-hidden rounded-full bg-white/[0.055]', height)} role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
        <div className={cn('h-full rounded-full transition-[width] duration-500', colors[tone] || colors.cyan)} style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

export function RiskGauge({ value = 0, size = 190, tone = 'cyan', level, caption, className }) {
  const pct = Math.max(0, Math.min(100, Number(value) || 0))
  const r = 42
  const circumference = 2 * Math.PI * r
  const arc = circumference * 0.75
  const strokeColors = {
    green: '#2FBF71',
    cyan: '#2DD4E8',
    amber: '#F5A524',
    red: '#F04452',
    violet: '#8B7CF6',
    blue: '#2F81F7',
  }
  const color = strokeColors[tone] || strokeColors.cyan
  const gid = `gauge-${tone}`
  return (
    <div className={cn('relative inline-flex flex-col items-center', className)} style={{ width: size }}>
      <svg viewBox="0 0 100 100" width={size} height={size * 0.82} className="-rotate-0">
        <defs>
          <filter id={gid} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="2.2" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <circle cx="50" cy="50" r={r} fill="none" stroke="rgba(148,178,220,0.09)" strokeWidth="7" strokeDasharray={`${arc} ${circumference}`} strokeLinecap="round" transform="rotate(135 50 50)" />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="7"
          strokeDasharray={`${(arc * pct) / 100} ${circumference}`}
          strokeLinecap="round"
          transform="rotate(135 50 50)"
          filter={`url(#${gid})`}
          style={{ transition: 'stroke-dasharray 700ms cubic-bezier(0.16,1,0.3,1)' }}
        />
        <text x="50" y="49" textAnchor="middle" fill="#ffffff" fontSize="19" fontWeight="600" fontFamily="Inter Variable, Inter, sans-serif">
          {Math.round(pct)}
        </text>
        <text x="50" y="58" textAnchor="middle" fill="#7f95b3" fontSize="5.2" letterSpacing="1.4" fontFamily="Inter Variable, Inter, sans-serif">
          INDEX / 100
        </text>
        {level && (
          <text x="50" y="68" textAnchor="middle" fill={color} fontSize="6" fontWeight="600" letterSpacing="0.8" fontFamily="Inter Variable, Inter, sans-serif">
            {String(level).toUpperCase()}
          </text>
        )}
      </svg>
      {caption && <p className="-mt-1 max-w-[190px] text-center text-[10px] leading-relaxed text-atlas-faint">{caption}</p>}
    </div>
  )
}

export function FactorBar({ label, value, score, weight, tone = 'cyan', unavailable = false, note }) {
  return (
    <div className="group py-2">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <span className={cn('h-1.5 w-1.5 shrink-0 rounded-full', unavailable ? 'bg-atlas-faint' : tone === 'amber' ? 'bg-atlas-amber' : tone === 'red' ? 'bg-atlas-red' : 'bg-atlas-cyan')} />
          <span className="truncate text-xs text-slate-300">{label}</span>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {!unavailable && score != null && <span className="mono text-[10px] text-atlas-muted">{score}/100</span>}
          <span className="mono text-[10px] text-slate-300">{unavailable ? '—' : value}</span>
        </div>
      </div>
      <div className="mt-1.5 flex items-center gap-2">
        <div className="h-1 flex-1 overflow-hidden rounded-full bg-white/[0.05]">
          {!unavailable && (
            <div
              className={cn('h-full rounded-full', tone === 'amber' ? 'bg-atlas-amber' : tone === 'red' ? 'bg-atlas-red' : 'bg-atlas-cyan')}
              style={{ width: `${Math.max(2, score || 0)}%` }}
            />
          )}
        </div>
        <span className="w-12 shrink-0 text-right text-[9px] uppercase tracking-wider text-atlas-faint">{unavailable ? 'missing' : `w ${Math.round((weight || 0) * 100)}%`}</span>
      </div>
      {note && <p className="mt-1 text-[9.5px] leading-relaxed text-atlas-faint opacity-0 transition-opacity group-hover:opacity-100">{note}</p>}
    </div>
  )
}
