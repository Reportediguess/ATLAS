import { useId } from 'react'
import { cn } from '../../lib/utils'

export function Field({ label, hint, error, required, children, className, htmlFor }) {
  return (
    <div className={cn('min-w-0', className)}>
      {label && (
        <label htmlFor={htmlFor} className="mb-1 flex items-baseline justify-between gap-2">
          <span className="text-[10.5px] font-semibold uppercase tracking-[0.1em] text-atlas-muted">
            {label} {required && <span className="text-atlas-red">*</span>}
          </span>
          {hint && <span className="text-right text-[9px] leading-tight text-atlas-faint">{hint}</span>}
        </label>
      )}
      {children}
      {error && <p className="mt-1 text-[10px] leading-relaxed text-atlas-red">{error}</p>}
    </div>
  )
}

export function TextInput({ className, ...props }) {
  return <input className={cn('input', className)} {...props} />
}

export function TextArea({ className, rows = 3, ...props }) {
  return <textarea rows={rows} className={cn('input resize-y leading-relaxed', className)} {...props} />
}

export function Select({ className, children, ...props }) {
  return (
    <select className={cn('select', className)} {...props}>
      {children}
    </select>
  )
}

export function Checkbox({ checked, onChange, label, description, tone = 'cyan', className, id }) {
  const autoId = useId()
  const inputId = id || autoId
  return (
    <label htmlFor={inputId} className={cn('group flex cursor-pointer items-start gap-2.5', className)}>
      <span className="relative mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center">
        <input
          id={inputId}
          type="checkbox"
          checked={Boolean(checked)}
          onChange={(e) => onChange?.(e.target.checked)}
          className="peer sr-only"
        />
        <span
          className={cn(
            'grid h-4 w-4 place-items-center rounded border transition-colors',
            checked
              ? tone === 'red'
                ? 'border-atlas-red bg-atlas-red text-white'
                : 'border-atlas-cyan bg-atlas-cyan text-[#041416]'
              : 'border-white/15 bg-white/[0.03] text-transparent group-hover:border-white/30',
          )}
        >
          <svg viewBox="0 0 10 10" width="9" height="9" fill="none" aria-hidden="true">
            <path d="M1.5 5.2 3.8 7.5 8.5 2.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </span>
      {(label || description) && (
        <span className="min-w-0">
          {label && <span className="block text-[11.5px] font-medium leading-snug text-slate-200">{label}</span>}
          {description && <span className="mt-0.5 block text-[10px] leading-relaxed text-atlas-muted">{description}</span>}
        </span>
      )}
    </label>
  )
}

export function SegmentedField({ options = [], value, onChange, className, size = 'md' }) {
  return (
    <div className={cn('inline-flex w-full items-center gap-1 rounded-lg border border-white/[0.08] bg-[#06101d]/70 p-0.5', className)} role="radiogroup">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'flex-1 rounded-md font-medium transition-colors',
            size === 'sm' ? 'px-2 py-1 text-[10px]' : 'px-2.5 py-1.5 text-[11px]',
            value === o.value ? 'bg-white/[0.09] text-white' : 'text-atlas-muted hover:bg-white/[0.04] hover:text-slate-200',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
