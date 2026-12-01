import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts'
import { CHART } from './theme'
import { ChartTooltip } from './ChartTooltip'

const SHORT = {
  '24-hour rainfall': 'Rain 24h',
  '72-hour rainfall': 'Rain 72h',
  'Soil moisture': 'Soil',
  'Relative humidity': 'Humidity',
  'Terrain / drainage proxy': 'Terrain',
  'River gauge level': 'River',
  'Sustained wind': 'Wind',
  'Wind gusts': 'Gusts',
  'Sea-level pressure': 'Pressure',
  'Coastal exposure': 'Coast',
  'Sea-surface temperature': 'SST',
  'CAPE (instability)': 'CAPE',
  'Rainfall intensity': 'Intensity',
  'Cloud cover': 'Cloud',
  'Vertical wind shear': 'Shear',
  'Maximum temperature': 'Max temp',
  'Apparent temperature': 'Feels like',
  'Hot-day duration': 'Duration',
  'Night-time relief': 'Night min',
  'Surface dryness': 'Dryness',
  'Terrain / slope proxy': 'Slope',
  'Geology / land use': 'Geology',
  Temperature: 'Temp',
  'Wind speed': 'Wind',
  '7-day rainfall deficit': 'Dry week',
  'Soil dryness proxy': 'Dry soil',
  'Fuel moisture / load': 'Fuel',
  '24-hour rainfall': 'Rain 24h',
}

export function RiskRadarChart({ factors = [], height = 220, hex = CHART.cyan }) {
  const data = factors.map((f) => ({
    factor: SHORT[f.label] || f.label,
    score: f.available ? f.score : 0,
    available: f.available,
    fullMark: 100,
  }))
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <RadarChart data={data} outerRadius="70%">
          <PolarGrid stroke="#1b2d49" />
          <PolarAngleAxis dataKey="factor" tick={{ fill: '#8298b7', fontSize: 8.5 }} />
          <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
          <Radar name="Factor score" dataKey="score" stroke={hex} fill={hex} fillOpacity={0.16} strokeWidth={1.6} dot={{ r: 2, fill: hex }} />
          <Tooltip
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null
              const p = payload[0]?.payload
              return (
                <div className="rounded-lg border border-white/[0.12] bg-[#071322]/97 px-2.5 py-2 shadow-xl">
                  <p className="text-[10px] font-medium text-slate-200">{p.factor}</p>
                  <p className="mono mt-0.5 text-[10px] text-atlas-muted">{p.available ? `${p.score}/100` : 'Input unavailable'}</p>
                </div>
              )
            }}
          />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  )
}

export function ScoreBars({ factors = [], hex = CHART.cyan }) {
  return (
    <div className="space-y-2">
      {factors.map((f) => (
        <div key={f.key} className="flex items-center gap-2">
          <span className="w-24 shrink-0 truncate text-[10px] text-atlas-muted">{SHORT[f.label] || f.label}</span>
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.05]">
            {f.available && <div className="h-full rounded-full" style={{ width: `${Math.max(2, f.score)}%`, backgroundColor: hex }} />}
          </div>
          <span className="mono w-9 shrink-0 text-right text-[9.5px] text-slate-300">{f.available ? f.score : '—'}</span>
        </div>
      ))}
    </div>
  )
}
