import { cn } from '../../lib/utils'

export function Panel({ children, className, as: As = 'section', ...props }) {
  return (
    <As className={cn('panel relative', className)} {...props}>
      {children}
    </As>
  )
}

export function PanelHeader({ title, eyebrow, description, icon: Icon, actions, tag, className, dense = false }) {
  return (
    <div className={cn('flex items-start justify-between gap-3 border-b border-white/[0.055]', dense ? 'px-3.5 py-2.5' : 'px-4 py-3.5', className)}>
      <div className="flex min-w-0 items-start gap-2.5">
        {Icon && (
          <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-md border border-white/[0.07] bg-white/[0.03] text-atlas-cyan">
            <Icon size={14} strokeWidth={1.9} />
          </span>
        )}
        <div className="min-w-0">
          {eyebrow && <p className="label-xs mb-1">{eyebrow}</p>}
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="truncate text-md font-semibold text-slate-100">{title}</h2>
            {tag}
          </div>
          {description && <p className="mt-1 text-xs leading-relaxed text-atlas-muted">{description}</p>}
        </div>
      </div>
      {actions && <div className="flex shrink-0 items-center gap-1.5">{actions}</div>}
    </div>
  )
}

export function SectionTitle({ children, eyebrow, description, actions, className }) {
  return (
    <div className={cn('flex flex-wrap items-end justify-between gap-3', className)}>
      <div>
        {eyebrow && <p className="label mb-1.5">{eyebrow}</p>}
        <h2 className="text-lg font-semibold text-white">{children}</h2>
        {description && <p className="mt-1 max-w-2xl text-xs leading-relaxed text-atlas-muted">{description}</p>}
      </div>
      {actions}
    </div>
  )
}

export function SubPanel({ children, className, ...props }) {
  return (
    <div className={cn('rounded-lg border border-white/[0.06] bg-[#07111f]/70 p-3', className)} {...props}>
      {children}
    </div>
  )
}

export function StatRow({ label, value, hint, className, mono = false }) {
  return (
    <div className={cn('flex items-baseline justify-between gap-3 py-1.5', className)}>
      <span className="text-xs text-atlas-muted">{label}</span>
      <span className={cn('text-right text-xs font-medium text-slate-200', mono && 'mono')}>
        {value}
        {hint && <span className="ml-1 text-[10px] font-normal text-atlas-faint">{hint}</span>}
      </span>
    </div>
  )
}
