import { cn } from '../../lib/utils'
import { DataTag } from './Badge'

export function MetricCard({ label, value, unit, icon: Icon, sub, kind, tone = 'cyan', className, emphasis = false }) {
  return (
    <div
      className={cn(
        'group relative overflow-hidden rounded-xl border border-white/[0.065] bg-[#081322]/75 p-3.5 transition-colors duration-200 hover:border-white/[0.13] hover:bg-[#0b1829]/80',
        emphasis && 'border-atlas-cyan/20 bg-atlas-cyan/[0.045]',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-atlas-muted">{label}</p>
        {Icon && (
          <Icon
            size={14}
            strokeWidth={1.9}
            className={cn(
              'shrink-0 text-atlas-faint transition-colors group-hover:text-atlas-cyan',
              tone === 'red' && 'group-hover:text-atlas-red',
              tone === 'amber' && 'group-hover:text-atlas-amber',
            )}
          />
        )}
      </div>
      <div className="mt-2 flex items-baseline gap-1">
        <span className="num text-[25px] font-semibold leading-none tracking-tight text-white">{value}</span>
        {unit && <span className="text-[11px] font-medium text-atlas-muted">{unit}</span>}
      </div>
      <div className="mt-2 flex items-end justify-between gap-2">
        <p className="line-clamp-1 text-[10px] text-atlas-faint">{sub || ' '}</p>
        {kind && <DataTag kind={kind} className="shrink-0" />}
      </div>
    </div>
  )
}

export function KpiTile({ label, value, unit, sub, icon: Icon, tone = 'cyan', className, tag }) {
  const tones = {
    cyan: 'from-atlas-cyan/[0.08]',
    blue: 'from-atlas-blue/[0.09]',
    amber: 'from-atlas-amber/[0.08]',
    red: 'from-atlas-red/[0.08]',
    green: 'from-atlas-green/[0.07]',
    violet: 'from-atlas-violet/[0.08]',
  }
  const iconTones = {
    cyan: 'text-atlas-cyan',
    blue: 'text-atlas-blue',
    amber: 'text-atlas-amber',
    red: 'text-atlas-red',
    green: 'text-atlas-green',
    violet: 'text-atlas-violet',
  }
  return (
    <div className={cn('relative overflow-hidden rounded-xl border border-white/[0.07] bg-gradient-to-b to-transparent p-4', tones[tone], className)}>
      <div className="flex items-start justify-between gap-2">
        <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-atlas-muted">{label}</p>
        {Icon && <Icon size={15} className={cn(iconTones[tone], 'shrink-0 opacity-80')} strokeWidth={1.9} />}
      </div>
      <div className="mt-2.5 flex items-baseline gap-1.5">
        <span className="num text-[27px] font-semibold leading-none text-white">{value}</span>
        {unit && <span className="text-[11px] text-atlas-muted">{unit}</span>}
      </div>
      <div className="mt-2 flex items-center justify-between gap-2">
        <p className="truncate text-[10px] text-atlas-faint">{sub}</p>
        {tag}
      </div>
    </div>
  )
}

export function TinyStat({ label, value, unit, className, tone = 'default' }) {
  return (
    <div className={cn('min-w-0', className)}>
      <p className="truncate text-[9.5px] font-semibold uppercase tracking-[0.1em] text-atlas-faint">{label}</p>
      <p className={cn('num mt-0.5 text-sm font-medium text-slate-200', tone === 'amber' && 'text-atlas-amber', tone === 'red' && 'text-atlas-red')}>
        {value}
        {unit && <span className="ml-0.5 text-[10px] font-normal text-atlas-faint">{unit}</span>}
      </p>
    </div>
  )
}
