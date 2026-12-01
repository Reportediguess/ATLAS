import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  ComposedChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { CHART, axisProps, gridProps } from './theme'
import { ChartTooltip } from './ChartTooltip'
import { TYPE_META } from '../../data/disasters'
import { compactNumber, fmtDate } from '../../lib/utils'

export function DisasterFrequencyChart({ data = [], height = 180 }) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: -28 }}>
          <CartesianGrid {...gridProps} />
          <XAxis dataKey="year" {...axisProps} />
          <YAxis allowDecimals={false} {...axisProps} width={30} />
          <Tooltip content={<ChartTooltip unitMap={{ count: 'events' }} />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
          <Bar dataKey="count" name="Events" radius={[3, 3, 0, 0]} maxBarSize={26}>
            {data.map((d, i) => (
              <Cell key={d.year} fill={i === data.length - 1 ? CHART.cyan : CHART.blue} fillOpacity={i === data.length - 1 ? 0.95 : 0.62} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export function StateImpactChart({ data = [], metric = 'deaths', height = 230 }) {
  const rows = [...data]
    .sort((a, b) => (metric === 'deaths' ? b.deaths - a.deaths : b.events - a.events))
    .slice(0, 7)
  const max = Math.max(...rows.map((r) => (metric === 'deaths' ? r.deaths : r.events)), 1)
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 20, bottom: 0, left: 4 }}>
          <CartesianGrid stroke={CHART.grid} strokeDasharray="2 4" horizontal={false} />
          <XAxis type="number" domain={[0, max]} {...axisProps} tickFormatter={(v) => compactNumber(v)} />
          <YAxis type="category" dataKey="state" width={104} {...axisProps} tick={{ fill: '#8fa3bf', fontSize: 9 }} />
          <Tooltip
            content={<ChartTooltip unitMap={{ deaths: 'reported deaths', events: 'events' }} />}
            cursor={{ fill: 'rgba(255,255,255,0.03)' }}
          />
          <Bar dataKey={metric} name={metric === 'deaths' ? 'Reported deaths' : 'Events'} radius={[0, 3, 3, 0]} barSize={12}>
            {rows.map((r, i) => (
              <Cell key={r.state} fill={i === 0 ? CHART.red : CHART.blue} fillOpacity={0.85 - i * 0.08} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

export function TypeDonut({ data = [], height = 190 }) {
  const total = data.reduce((a, d) => a + d.count, 0)
  return (
    <div className="flex flex-col items-center gap-2 sm:flex-row">
      <div style={{ height, width: 190 }} className="relative shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="count" nameKey="type" innerRadius="58%" outerRadius="82%" paddingAngle={2} stroke="none" startAngle={90} endAngle={-270}>
              {data.map((d) => (
                <Cell key={d.type} fill={TYPE_META[d.type]?.hex || CHART.blue} />
              ))}
            </Pie>
            <Tooltip content={<ChartTooltip unitMap={{ count: 'events' }} />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="num text-xl font-semibold text-white">{total}</span>
          <span className="text-[8px] uppercase tracking-[0.14em] text-atlas-faint">events</span>
        </div>
      </div>
      <div className="grid w-full grid-cols-2 gap-x-3 gap-y-1.5">
        {data.map((d) => (
          <div key={d.type} className="flex items-center justify-between gap-2">
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="h-1.5 w-1.5 shrink-0 rounded-sm" style={{ backgroundColor: TYPE_META[d.type]?.hex || CHART.blue }} />
              <span className="truncate text-[9.5px] text-atlas-muted">{d.type}</span>
            </span>
            <span className="mono text-[9.5px] text-slate-300">{d.count}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

const PHASE_LABEL = { before: 'Before', during: 'During', after: 'After' }

export function ReplayConditionsChart({ timeline = [], height = 220 }) {
  const data = timeline.map((t) => ({
    label: fmtDate(t.time, { day: '2-digit', month: 'short' }),
    phase: PHASE_LABEL[t.phase] || t.phase,
    rain: t.metrics?.rainfallMm ?? 0,
    wind: t.metrics?.windKph ?? 0,
    pressure: t.metrics?.pressureHpa ?? null,
  }))
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 10, right: 0, bottom: 0, left: -18 }}>
          <CartesianGrid {...gridProps} />
          <XAxis dataKey="label" {...axisProps} />
          <YAxis yAxisId="wind" domain={[0, 'auto']} {...axisProps} width={32} />
          <YAxis yAxisId="rain" orientation="right" domain={[0, 'auto']} {...axisProps} width={34} />
          <Tooltip content={<ChartTooltip unitMap={{ rain: 'mm', wind: 'km/h', pressure: 'hPa' }} />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
          <Bar yAxisId="rain" dataKey="rain" name="Rainfall" fill={CHART.blue} opacity={0.55} radius={[3, 3, 0, 0]} barSize={22} />
          <Line yAxisId="wind" type="monotone" dataKey="wind" name="Wind" stroke={CHART.amber} strokeWidth={2} dot={{ r: 3, fill: CHART.amber, strokeWidth: 0 }} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}

export function MiniImpactBars({ events = [] }) {
  return (
    <div className="space-y-2.5">
      {events.map((e) => {
        const max = Math.max(...events.map((x) => x.deaths || 0), 1)
        return (
          <div key={e.id}>
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-[10px] text-atlas-muted">{e.name}</span>
              <span className="mono text-[10px] text-slate-300">{compactNumber(e.deaths || 0)}</span>
            </div>
            <div className="mt-1 h-1 overflow-hidden rounded-full bg-white/[0.05]">
              <div className="h-full rounded-full" style={{ width: `${((e.deaths || 0) / max) * 100}%`, backgroundColor: TYPE_META[e.type]?.hex || CHART.blue, opacity: 0.8 }} />
            </div>
          </div>
        )
      })}
    </div>
  )
}
