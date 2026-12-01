import { useState } from 'react'
import { ChevronDown, Layers, X } from 'lucide-react'
import { MAP_LAYERS } from './field'
import { cn } from '../../lib/utils'
import { iconFor } from '../ui/HazardIcon'
import { DataTag } from '../ui/Badge'

const OVERLAYS = [
  { id: 'risk', label: 'Risk zones (demo)', tone: 'bg-atlas-amber' },
  { id: 'warnings', label: 'Warning regions (sample)', tone: 'bg-atlas-red' },
  { id: 'historical', label: 'Historical events', tone: 'bg-atlas-violet' },
  { id: 'volunteers', label: 'Volunteers', tone: 'bg-atlas-green' },
]

export function LayerControl({ activeLayer, onChangeLayer, overlays, onToggleOverlay, compact = false, className }) {
  const [open, setOpen] = useState(!compact)
  const active = MAP_LAYERS.find((l) => l.id === activeLayer)

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className={cn(
          'absolute left-3 top-3 z-[500] flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-[#071322]/92 px-2.5 py-2 text-[10px] font-medium text-slate-200 shadow-lg backdrop-blur-xl hover:border-white/20',
          className,
        )}
        aria-label="Open map layers"
      >
        <Layers size={13} className="text-atlas-cyan" />
        {active?.label || 'Layers'}
      </button>
    )
  }

  return (
    <div className={cn('absolute left-3 top-3 z-[500] w-[196px] overflow-hidden rounded-lg border border-white/[0.12] bg-[#071322]/94 shadow-[0_18px_50px_rgba(0,0,0,0.55)] backdrop-blur-xl', className)}>
      <div className="flex items-center justify-between border-b border-white/[0.07] px-2.5 py-2">
        <span className="flex items-center gap-1.5 text-[9.5px] font-semibold uppercase tracking-[0.12em] text-atlas-muted">
          <Layers size={12} className="text-atlas-cyan" /> Map layers
        </span>
        <button onClick={() => setOpen(false)} className="rounded p-0.5 text-atlas-faint hover:text-white" aria-label="Collapse layers">
          <X size={12} />
        </button>
      </div>
      <div className="p-1.5">
        {MAP_LAYERS.map((layer) => {
          const Icon = iconFor(layer.icon)
          const isActive = activeLayer === layer.id
          return (
            <button
              key={layer.id}
              onClick={() => onChangeLayer(layer.id)}
              className={cn(
                'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[10.5px] transition-colors',
                isActive ? 'bg-atlas-cyan/[0.1] text-atlas-cyan' : 'text-atlas-muted hover:bg-white/[0.05] hover:text-slate-200',
              )}
            >
              <Icon size={12.5} strokeWidth={1.9} />
              <span className="flex-1">{layer.label}</span>
              <span className="mono text-[8.5px] text-atlas-faint">{layer.unit}</span>
              {isActive && <span className="h-1 w-1 rounded-full bg-atlas-cyan" />}
            </button>
          )
        })}
      </div>
      <div className="border-t border-white/[0.07] p-1.5">
        <p className="px-1.5 pb-1 text-[8.5px] font-semibold uppercase tracking-[0.12em] text-atlas-faint">Overlays</p>
        {OVERLAYS.map((o) => (
          <button
            key={o.id}
            onClick={() => onToggleOverlay(o.id)}
            className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[10.5px] text-atlas-muted hover:bg-white/[0.05] hover:text-slate-200"
            aria-pressed={Boolean(overlays?.[o.id])}
          >
            <span className={cn('h-1.5 w-1.5 rounded-sm', o.tone, !overlays?.[o.id] && 'opacity-25')} />
            <span className="flex-1">{o.label}</span>
            <span className={cn('h-3 w-5 rounded-full border transition-colors', overlays?.[o.id] ? 'border-atlas-cyan/40 bg-atlas-cyan/50' : 'border-white/10 bg-white/[0.05]')}>
              <span className={cn('block h-[9px] w-[9px] translate-y-[2px] rounded-full bg-white transition-transform', overlays?.[o.id] ? 'translate-x-[9px]' : 'translate-x-[2px]')} />
            </span>
          </button>
        ))}
      </div>
      <div className="flex items-center gap-1.5 border-t border-white/[0.07] bg-[#050e19] px-2.5 py-2">
        <DataTag kind="demo" />
        <span className="text-[8.5px] leading-tight text-atlas-faint">Synthetic field · not observed</span>
      </div>
    </div>
  )
}
