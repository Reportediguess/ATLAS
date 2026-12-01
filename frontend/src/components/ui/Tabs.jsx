import { cn } from '../../lib/utils'

export function Tabs({ tabs, value, onChange, className, size = 'md', variant = 'segmented' }) {
  return (
    <div
      role="tablist"
      aria-label="Section tabs"
      className={cn(
        'inline-flex max-w-full items-center gap-1 overflow-x-auto no-scrollbar',
        variant === 'segmented' && 'rounded-lg border border-white/[0.07] bg-[#06101d]/60 p-0.5',
        className,
      )}
    >
      {tabs.map((tab) => {
        const active = tab.value === value
        return (
          <button
            key={tab.value}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.value)}
            className={cn(
              'inline-flex shrink-0 items-center gap-1.5 rounded-md font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atlas-cyan/60',
              size === 'sm' ? 'px-2 py-1 text-[10px]' : 'px-2.5 py-1.5 text-[11px]',
              active
                ? 'bg-white/[0.09] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]'
                : 'text-atlas-muted hover:bg-white/[0.04] hover:text-slate-200',
            )}
          >
            {tab.icon && <tab.icon size={12} strokeWidth={2} />}
            {tab.label}
            {tab.count != null && (
              <span className={cn('ml-0.5 rounded px-1 text-[9px]', active ? 'bg-atlas-cyan/15 text-atlas-cyan' : 'bg-white/[0.06] text-atlas-faint')}>
                {tab.count}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

export function FilterPill({ active, children, onClick, count }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10.5px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atlas-cyan/60',
        active
          ? 'border-atlas-cyan/30 bg-atlas-cyan/[0.1] text-atlas-cyan'
          : 'border-white/[0.08] bg-white/[0.025] text-atlas-muted hover:border-white/15 hover:text-slate-200',
      )}
    >
      {children}
      {count != null && <span className={cn('text-[9px]', active ? 'text-atlas-cyan/80' : 'text-atlas-faint')}>{count}</span>}
    </button>
  )
}
