export function ChartTooltip({ active, payload, label, title, unitMap = {}, rows }) {
  if (!active || !payload?.length) return null
  const visible = payload.filter((p) => p.value != null)
  return (
    <div className="min-w-[130px] rounded-lg border border-white/[0.12] bg-[#071322]/97 px-2.5 py-2 shadow-[0_18px_45px_-12px_rgba(0,0,0,0.9)] backdrop-blur-xl">
      <p className="mb-1.5 text-[9px] font-semibold uppercase tracking-[0.12em] text-atlas-faint">{title || label}</p>
      <div className="space-y-1">
        {(rows ? rows(visible) : visible).map((p, i) => {
          const key = p.dataKey || p.name
          return (
            <div key={`${key}-${i}`} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-[10px] text-atlas-muted">
                <span className="h-1.5 w-1.5 rounded-sm" style={{ backgroundColor: p.color || p.stroke || p.fill }} />
                {p.name}
              </span>
              <span className="mono text-[10px] font-medium text-slate-100">
                {typeof p.value === 'number' ? p.value.toLocaleString('en-IN', { maximumFractionDigits: 1 }) : p.value}
                {unitMap[key] ? ` ${unitMap[key]}` : p.unit ? ` ${p.unit}` : ''}
              </span>
            </div>
          )
        })}
      </div>
    </div>
  )
}
