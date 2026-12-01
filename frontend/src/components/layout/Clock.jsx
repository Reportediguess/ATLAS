import { useClock, istParts } from '../../hooks/useClock'

export function Clock({ compact = false, className = '' }) {
  const now = useClock()
  const p = istParts(now)
  if (compact) {
    return (
      <div className={`text-right ${className}`}>
        <p className="mono text-[10.5px] font-medium leading-none text-slate-200">
          {p.hour}:{p.minute}
          <span className="ml-1 text-[8px] text-atlas-faint">IST</span>
        </p>
        <p className="mt-1 text-[8.5px] uppercase tracking-[0.12em] text-atlas-faint">
          {p.weekday} {p.day} {p.month}
        </p>
      </div>
    )
  }
  return (
    <div className={`text-right ${className}`}>
      <p className="mono text-[11px] font-medium leading-none text-slate-200">
        {p.hour}:{p.minute}
        <span className="ml-1 text-atlas-faint">:{p.second}</span>
        <span className="ml-1.5 text-[8.5px] font-semibold uppercase tracking-wider text-atlas-faint">IST</span>
      </p>
      <p className="mt-1 text-[9px] uppercase tracking-[0.12em] text-atlas-faint">
        {p.weekday}, {p.day} {p.month} {p.year}
      </p>
    </div>
  )
}
