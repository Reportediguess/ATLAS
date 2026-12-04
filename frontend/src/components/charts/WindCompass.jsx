import { cn, windBand } from '../../lib/utils'

/** Static compass with a directional needle and textual wind information. */
export function WindCompass({ degrees = 0, speed = 0, gust = 0, size = 128, className }) {
  const hasDirection = degrees != null
  const hasSpeed = speed != null
  const safeDegrees = hasDirection ? Number(degrees) : 0
  const band = windBand(hasSpeed ? speed : null)
  const labels = [
    { label: 'N', x: 50, y: 8 },
    { label: 'E', x: 92, y: 52 },
    { label: 'S', x: 50, y: 96 },
    { label: 'W', x: 8, y: 52 },
  ]
  return (
    <div className={cn('flex items-center gap-4', className)}>
      <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={hasSpeed ? `Wind from ${hasDirection ? `${safeDegrees} degrees` : 'an unknown direction'} at ${speed} km/h` : 'Wind data unavailable'}>
        <defs>
          <radialGradient id="compass-glow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#2DD4E8" stopOpacity="0.13" />
            <stop offset="100%" stopColor="#2DD4E8" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="50" cy="50" r="46" fill="url(#compass-glow)" />
        <circle cx="50" cy="50" r="38" fill="none" stroke="rgba(148,178,220,0.14)" strokeWidth="0.7" />
        <circle cx="50" cy="50" r="28" fill="none" stroke="rgba(148,178,220,0.08)" strokeWidth="0.6" strokeDasharray="1.5 3" />
        {Array.from({ length: 36 }).map((_, i) => {
          const a = (i * 10 * Math.PI) / 180
          const inner = i % 9 === 0 ? 33 : 35.5
          return (
            <line
              key={i}
              x1={50 + Math.sin(a) * 38}
              y1={50 - Math.cos(a) * 38}
              x2={50 + Math.sin(a) * inner}
              y2={50 - Math.cos(a) * inner}
              stroke={i % 9 === 0 ? 'rgba(148,178,220,0.4)' : 'rgba(148,178,220,0.18)'}
              strokeWidth={i % 9 === 0 ? 0.9 : 0.5}
            />
          )
        })}
        {labels.map((l) => (
          <text key={l.label} x={l.x} y={l.y} fill="#6f86a5" fontSize="5" textAnchor="middle" fontFamily="Inter Variable, Inter, sans-serif">
            {l.label}
          </text>
        ))}
        <g transform={`rotate(${safeDegrees} 50 50)`}>
          <path d="M50 19 L54.5 50 L50 46.5 L45.5 50 Z" fill="#2DD4E8" />
          <path d="M50 81 L53 50 L50 52.5 L47 50 Z" fill="rgba(148,178,220,0.3)" />
        </g>
        <circle cx="50" cy="50" r="3.4" fill="#071322" stroke="#2DD4E8" strokeWidth="1" />
      </svg>
      <div className="min-w-0">
        <p className="num text-lg font-semibold text-white">
          {hasSpeed ? speed : '—'}
          <span className="ml-1 text-[10px] font-normal text-atlas-muted">km/h</span>
        </p>
        <p className="mt-0.5 text-[10px] text-atlas-muted">
          {hasDirection ? `From ${safeDegrees}°` : 'Direction unavailable'} · {band.label}
        </p>
        <p className="mt-1 text-[9.5px] leading-relaxed text-atlas-faint">{band.description}</p>
        {gust != null && gust > 0 && <p className="mono mt-1 text-[9.5px] text-atlas-amber">Gusts {gust} km/h</p>}
      </div>
    </div>
  )
}
