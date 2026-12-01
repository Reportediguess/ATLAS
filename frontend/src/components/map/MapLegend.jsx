import { MAP_LAYER_MAP } from './field'
import { DataTag } from '../ui/Badge'

export function MapLegend({ layerId, className, extra }) {
  const layer = MAP_LAYER_MAP[layerId] || MAP_LAYER_MAP.temperature
  const gradient = `linear-gradient(90deg, ${layer.stops.map((s) => `${s.color} ${s.at}%`).join(', ')})`
  return (
    <div className={`pointer-events-none absolute bottom-3 left-3 z-[450] w-[190px] rounded-lg border border-white/[0.1] bg-[#050e19]/88 px-2.5 py-2 shadow-lg backdrop-blur-xl ${className || ''}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[9px] font-semibold uppercase tracking-[0.1em] text-slate-200">{layer.label}</span>
        <span className="mono text-[8px] text-atlas-faint">{layer.unit}</span>
      </div>
      <div className="mt-1.5 h-1.5 rounded-full" style={{ background: gradient }} />
      <div className="mt-1 flex justify-between">
        <span className="mono text-[8px] text-atlas-faint">{layer.stops[0].label}</span>
        <span className="mono text-[8px] text-atlas-faint">{layer.stops[layer.stops.length - 1].label}</span>
      </div>
      <div className="mt-1.5 flex items-center gap-1.5 border-t border-white/[0.06] pt-1.5">
        <DataTag kind="synthetic-forecast" />
        <span className="text-[8px] text-atlas-faint">{extra || 'Illustrative field'}</span>
      </div>
    </div>
  )
}

export function RiskLegend({ className }) {
  const rows = [
    { label: 'Low', color: '#2FBF71' },
    { label: 'Moderate', color: '#2DD4E8' },
    { label: 'High', color: '#F5A524' },
    { label: 'Severe', color: '#F04452' },
    { label: 'Extreme', color: '#8B7CF6' },
  ]
  return (
    <div className={`pointer-events-none absolute bottom-3 left-3 z-[450] rounded-lg border border-white/[0.1] bg-[#050e19]/88 px-2.5 py-2 shadow-lg backdrop-blur-xl ${className || ''}`}>
      <p className="text-[9px] font-semibold uppercase tracking-[0.1em] text-slate-200">Risk index zones</p>
      <div className="mt-1.5 flex items-center gap-2.5">
        {rows.map((r) => (
          <span key={r.label} className="flex items-center gap-1 text-[8px] text-atlas-muted">
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: r.color }} />
            {r.label}
          </span>
        ))}
      </div>
      <p className="mt-1 text-[8px] text-atlas-faint">Composite index · not probability</p>
    </div>
  )
}
