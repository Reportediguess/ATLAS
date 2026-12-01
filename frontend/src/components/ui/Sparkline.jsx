import { useId } from 'react'
import { cn } from '../../lib/utils'

/**
 * Lightweight dependency-free sparkline. Values are normalised to the local
 * min/max; an optional label is exposed for screen readers.
 */
export function Sparkline({ values = [], width = 120, height = 34, color = '#2DD4E8', className, fill = true, strokeWidth = 1.5, label }) {
  const gid = useId().replace(/:/g, '')
  if (!values.length) return <div className={cn('h-[34px] w-[120px] rounded bg-white/[0.03]', className)} />
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  const pts = values.map((v, i) => {
    const x = (i / Math.max(1, values.length - 1)) * width
    const y = height - 3 - ((v - min) / span) * (height - 6)
    return [x, y]
  })
  const line = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
  const area = `${line} L${width},${height} L0,${height} Z`
  const last = pts[pts.length - 1]
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className={cn('overflow-visible', className)} role="img" aria-label={label || 'Trend sparkline'}>
      <defs>
        <linearGradient id={`spark-${gid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      {fill && <path d={area} fill={`url(#spark-${gid})`} />}
      <path d={line} fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
      {last && <circle cx={last[0]} cy={last[1]} r="1.8" fill={color} />}
    </svg>
  )
}

export function MiniBars({ values = [], height = 30, color = '#2F81F7', className, max }) {
  const peak = max || Math.max(...values, 0.001)
  return (
    <div className={cn('flex items-end gap-[2px]', className)} style={{ height }} aria-hidden="true">
      {values.map((v, i) => (
        <span
          key={i}
          className="min-w-[2px] flex-1 rounded-t-[1px] transition-opacity hover:opacity-80"
          style={{ height: `${Math.max(4, (v / peak) * 100)}%`, backgroundColor: color, opacity: 0.35 + (v / peak) * 0.65 }}
        />
      ))}
    </div>
  )
}
