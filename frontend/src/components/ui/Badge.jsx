import { cn } from '../../lib/utils'

export const TONES = {
  blue: 'border-atlas-blue/25 bg-atlas-blue/10 text-[#7eb4ff]',
  cyan: 'border-atlas-cyan/25 bg-atlas-cyan/10 text-[#72e3f2]',
  amber: 'border-atlas-amber/25 bg-atlas-amber/10 text-[#ffc86b]',
  red: 'border-atlas-red/25 bg-atlas-red/10 text-[#ff8c96]',
  green: 'border-atlas-green/25 bg-atlas-green/10 text-[#6fe0a0]',
  violet: 'border-atlas-violet/25 bg-atlas-violet/10 text-[#b3a8ff]',
  muted: 'border-white/10 bg-white/[0.04] text-atlas-muted',
  slate: 'border-white/[0.07] bg-white/[0.03] text-slate-300',
}

export const DOT_TONES = {
  blue: 'bg-atlas-blue',
  cyan: 'bg-atlas-cyan',
  amber: 'bg-atlas-amber',
  red: 'bg-atlas-red',
  green: 'bg-atlas-green',
  violet: 'bg-atlas-violet',
  muted: 'bg-atlas-faint',
  slate: 'bg-slate-400',
}

export function Badge({ children, tone = 'muted', className, dot = false, icon: Icon, size = 'sm' }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-md border font-semibold uppercase tracking-[0.08em]',
        size === 'sm' ? 'px-1.5 py-0.5 text-[9.5px]' : 'px-2 py-1 text-[10px]',
        TONES[tone] || TONES.muted,
        className,
      )}
    >
      {dot && <span className={cn('h-1.5 w-1.5 rounded-full', DOT_TONES[tone] || DOT_TONES.muted)} />}
      {Icon && <Icon size={size === 'sm' ? 10 : 12} strokeWidth={2.2} />}
      {children}
    </span>
  )
}

export function StatusDot({ tone = 'green', pulse = false, className, label }) {
  return (
    <span className={cn('relative inline-flex h-1.5 w-1.5', className)} title={label} aria-label={label}>
      {pulse && <span className={cn('absolute inline-flex h-full w-full animate-ping rounded-full opacity-60', DOT_TONES[tone])} />}
      <span className={cn('relative inline-flex h-1.5 w-1.5 rounded-full', DOT_TONES[tone])} />
    </span>
  )
}

const KIND_META = {
  'synthetic-observation': { label: 'Synthetic demo', tone: 'amber', title: 'Demonstration observation generated locally. Not a real measurement.' },
  'synthetic-forecast': { label: 'Synthetic forecast', tone: 'amber', title: 'Demonstration forecast generated locally. Not a real forecast.' },
  'synthetic-climatology': { label: 'Synthetic normals', tone: 'amber', title: 'Synthetic climatology for demonstration only.' },
  observation: { label: 'Observed', tone: 'cyan', title: 'Station observation supplied by a configured provider.' },
  'live-current': { label: 'Model current', tone: 'green', title: 'Provider model current conditions. Not a station observation.' },
  forecast: { label: 'Forecast', tone: 'blue', title: 'Model or provider forecast. Not an observation.' },
  estimate: { label: 'Estimated', tone: 'violet', title: 'Derived or estimated value, not a direct measurement.' },
  derived: { label: 'Derived', tone: 'violet', title: 'Calculated from other variables.' },
  static: { label: 'Reference', tone: 'muted', title: 'Static reference classification.' },
  unavailable: { label: 'Unavailable', tone: 'muted', title: 'This input is not available in the current response.' },
  demo: { label: 'Synthetic demo', tone: 'amber', title: 'Sample demonstration data. Not live.' },
  live: { label: 'Live provider', tone: 'green', title: 'Served from a connected live data provider.' },
  real: { label: 'Real', tone: 'green', title: 'Real external data.' },
  official: { label: 'Official', tone: 'green', title: 'Official source.' },
  mixed: { label: 'Mixed', tone: 'violet', title: 'Contains more than one data class.' },
}

/** A deliberate data-provenance tag used throughout the interface. */
export function DataTag({ kind = 'demo', className, showIcon = false, ...rest }) {
  const meta = KIND_META[kind] || KIND_META.demo
  return (
    <span
      title={meta.title}
      className={cn(
        'inline-flex items-center gap-1 rounded border px-1.5 py-[1px] text-[8.5px] font-semibold uppercase tracking-[0.1em]',
        TONES[meta.tone],
        className,
      )}
      {...rest}
    >
      {showIcon && <span className={cn('h-1 w-1 rounded-full', DOT_TONES[meta.tone])} />}
      {meta.label}
    </span>
  )
}

export function CountBadge({ children, tone = 'red', className }) {
  return (
    <span
      className={cn(
        'inline-flex h-[17px] min-w-[17px] items-center justify-center rounded-full px-1 text-[9px] font-bold leading-none',
        tone === 'red' && 'bg-atlas-red text-white',
        tone === 'amber' && 'bg-atlas-amber text-[#1a1305]',
        tone === 'cyan' && 'bg-atlas-cyan text-[#041416]',
        tone === 'muted' && 'bg-white/10 text-atlas-muted',
        className,
      )}
    >
      {children}
    </span>
  )
}

export function SeverityBadge({ severity = 'yellow', className }) {
  const map = {
    red: { label: 'Red · act', tone: 'red' },
    orange: { label: 'Orange · prepare', tone: 'amber' },
    yellow: { label: 'Yellow · watch', tone: 'amber' },
    green: { label: 'Green · calm', tone: 'green' },
  }
  const meta = map[severity] || map.yellow
  return (
    <Badge tone={meta.tone} dot className={className}>
      {meta.label}
    </Badge>
  )
}

export function StatusBadge({ status, meta, className }) {
  const defaultMap = {
    open: { label: 'Open', tone: 'amber' },
    accepted: { label: 'Accepted', tone: 'cyan' },
    en_route: { label: 'En route', tone: 'blue' },
    on_scene: { label: 'On scene', tone: 'blue' },
    completed: { label: 'Completed', tone: 'green' },
    declined: { label: 'Declined', tone: 'muted' },
    cancelled: { label: 'Cancelled', tone: 'muted' },
  }
  const entry = meta || defaultMap[status] || { label: status, tone: 'muted' }
  return (
    <Badge tone={entry.tone} dot className={className}>
      {entry.label}
    </Badge>
  )
}
