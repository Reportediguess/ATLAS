import { AlertCircle, Inbox, Info, RefreshCw, ShieldAlert, Sparkles, TriangleAlert } from 'lucide-react'
import { cn } from '../../lib/utils'
import { Button } from './Button'

export function EmptyState({ icon: Icon = Inbox, title, description, action, className, compact = false }) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 text-center', compact ? 'py-8' : 'py-14', className)}>
      <div className="grid h-11 w-11 place-items-center rounded-xl border border-white/[0.08] bg-white/[0.03] text-atlas-faint">
        <Icon size={20} strokeWidth={1.6} />
      </div>
      <h3 className="mt-3 text-sm font-medium text-slate-200">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-xs leading-relaxed text-atlas-muted">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function ErrorState({ title = 'Something went wrong', description, onRetry, className }) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-12 text-center', className)}>
      <div className="grid h-11 w-11 place-items-center rounded-xl border border-atlas-red/20 bg-atlas-red/[0.07] text-atlas-red">
        <AlertCircle size={20} />
      </div>
      <h3 className="mt-3 text-sm font-medium text-slate-200">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-xs leading-relaxed text-atlas-muted">{description}</p>}
      {onRetry && (
        <Button size="sm" variant="secondary" icon={RefreshCw} className="mt-4" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  )
}

export function Skeleton({ className }) {
  return <div className={cn('relative overflow-hidden rounded-md bg-white/[0.05]', className)} aria-hidden="true"><span className="absolute inset-0 -translate-x-full animate-shimmer bg-gradient-to-r from-transparent via-white/[0.06] to-transparent" /></div>
}

export function SkeletonCard({ lines = 3, className }) {
  return (
    <div className={cn('panel p-4', className)}>
      <Skeleton className="h-3 w-24" />
      <Skeleton className="mt-3 h-8 w-32" />
      <div className="mt-4 space-y-2">
        {Array.from({ length: lines }).map((_, i) => (
          <Skeleton key={i} className={cn('h-2.5', i === lines - 1 ? 'w-2/3' : 'w-full')} />
        ))}
      </div>
    </div>
  )
}

export function InfoNote({ children, variant = 'info', title, icon: Icon, className, action }) {
  const meta = {
    info: { icon: Info, cls: 'border-atlas-blue/20 bg-atlas-blue/[0.055] text-[#8fbcf8]', iconCls: 'text-atlas-blue' },
    warning: { icon: TriangleAlert, cls: 'border-atlas-amber/20 bg-atlas-amber/[0.055] text-[#e7bc76]', iconCls: 'text-atlas-amber' },
    danger: { icon: ShieldAlert, cls: 'border-atlas-red/20 bg-atlas-red/[0.055] text-[#f0a0a7]', iconCls: 'text-atlas-red' },
    demo: { icon: Sparkles, cls: 'border-atlas-violet/20 bg-atlas-violet/[0.055] text-[#bcb2f7]', iconCls: 'text-atlas-violet' },
    success: { icon: Info, cls: 'border-atlas-green/20 bg-atlas-green/[0.055] text-[#8fd9ad]', iconCls: 'text-atlas-green' },
  }
  const m = meta[variant] || meta.info
  const IconComp = Icon || m.icon
  return (
    <div className={cn('flex items-start gap-2.5 rounded-lg border px-3 py-2.5', m.cls, className)} role="note">
      <IconComp size={14} className={cn('mt-0.5 shrink-0', m.iconCls)} strokeWidth={1.9} />
      <div className="min-w-0 flex-1 text-[11px] leading-relaxed">
        {title && <p className="mb-0.5 font-semibold">{title}</p>}
        <div className="text-atlas-muted">{children}</div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}

export function InlineLoader({ label = 'Loading…', className }) {
  return (
    <div className={cn('flex items-center justify-center gap-2 py-8 text-xs text-atlas-muted', className)} role="status">
      <span className="h-3.5 w-3.5 animate-spin rounded-full border-[1.5px] border-atlas-cyan/30 border-t-atlas-cyan" />
      {label}
    </div>
  )
}
