import { cn } from '../../lib/utils'

export function Toggle({ checked, onChange, label, description, disabled = false, tone = 'cyan', id, className }) {
  return (
    <div className={cn('flex items-start justify-between gap-4', className)}>
      {(label || description) && (
        <div className="min-w-0">
          {label && (
            <label htmlFor={id} className="block text-xs font-medium text-slate-200">
              {label}
            </label>
          )}
          {description && <p className="mt-0.5 text-[10.5px] leading-relaxed text-atlas-muted">{description}</p>}
        </div>
      )}
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          'relative inline-flex h-[21px] w-[38px] shrink-0 items-center rounded-full border transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atlas-cyan/60 focus-visible:ring-offset-2 focus-visible:ring-offset-atlas-bg disabled:opacity-40',
          checked
            ? tone === 'red'
              ? 'border-atlas-red/40 bg-atlas-red/80'
              : 'border-atlas-cyan/40 bg-atlas-cyan/70'
            : 'border-white/10 bg-white/[0.07]',
        )}
      >
        <span
          className={cn(
            'inline-block h-[15px] w-[15px] transform rounded-full bg-white shadow-sm transition-transform duration-200',
            checked ? 'translate-x-[19px]' : 'translate-x-[3px]',
          )}
        />
      </button>
    </div>
  )
}
