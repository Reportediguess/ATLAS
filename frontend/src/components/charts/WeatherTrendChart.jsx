import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { axisProps, CHART, gridProps } from './theme'
import { ChartTooltip } from './ChartTooltip'
import { fmtDate, fmtHour } from '../../lib/utils'

const UNITS = { temp: '°C', feels: '°C', rain: 'mm', precip: '%', wind: 'km/h', gust: 'km/h', humidity: '%', pressure: 'hPa', cloud: '%' }

export function WeatherTrendChart({ hourly = [], mode = 'combined', height = 200, hours = 48 }) {
  const data = hourly.slice(0, hours).map((h) => ({
    time: fmtHour(h.time),
    temp: h.tempC,
    feels: h.feelsLikeC,
    rain: h.rainfallMm,
    precip: h.precipProbPct,
    wind: h.windKph,
    gust: h.gustKph,
    humidity: h.humidityPct,
    pressure: h.pressureHpa,
    cloud: h.cloudCoverPct,
  }))

  if (!data.length) return <div className="py-12 text-center text-xs text-atlas-faint">No hourly data available.</div>

  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 6, right: mode === 'combined' || mode === 'rain' ? 2 : 8, bottom: 0, left: -18 }}>
          <defs>
            <linearGradient id="tempFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={CHART.cyan} stopOpacity={0.22} />
              <stop offset="100%" stopColor={CHART.cyan} stopOpacity={0} />
            </linearGradient>
            <linearGradient id="windFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={CHART.blue} stopOpacity={0.24} />
              <stop offset="100%" stopColor={CHART.blue} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid {...gridProps} />
          <XAxis dataKey="time" interval={Math.max(2, Math.floor(data.length / 8))} {...axisProps} />
          {mode === 'combined' && (
            <YAxis yAxisId="temp" domain={['dataMin - 2', 'dataMax + 3']} {...axisProps} width={34} tickFormatter={(v) => `${v}°`} />
          )}
          {mode === 'rain' && <YAxis yAxisId="rain" domain={[0, 'auto']} {...axisProps} width={30} />}
          {mode === 'wind' && <YAxis yAxisId="wind" domain={[0, 'auto']} {...axisProps} width={30} />}
          {mode === 'humidity' && <YAxis yAxisId="hum" domain={[20, 100]} {...axisProps} width={30} tickFormatter={(v) => `${v}%`} />}

          {mode === 'combined' && (
            <>
              <Bar yAxisId="temp" dataKey="rain" name="Rainfall" fill={CHART.blue} opacity={0.5} radius={[2, 2, 0, 0]} barSize={6} />
              <Area yAxisId="temp" type="monotone" dataKey="temp" name="Temperature" stroke={CHART.cyan} strokeWidth={2} fill="url(#tempFill)" dot={false} />
              <Line yAxisId="temp" type="monotone" dataKey="feels" name="Feels like" stroke={CHART.violet} strokeWidth={1.2} strokeDasharray="3 3" dot={false} />
            </>
          )}

          {mode === 'rain' && (
            <>
              <Bar yAxisId="rain" dataKey="rain" name="Rainfall" fill={CHART.blue} radius={[2, 2, 0, 0]} barSize={10} />
              <Line yAxisId="rain" type="monotone" dataKey="precip" name="Probability" stroke={CHART.cyan} strokeWidth={1.6} dot={false} />
            </>
          )}

          {mode === 'wind' && (
            <>
              <Area yAxisId="wind" type="monotone" dataKey="wind" name="Wind" stroke={CHART.blue} strokeWidth={2} fill="url(#windFill)" dot={false} />
              <Line yAxisId="wind" type="monotone" dataKey="gust" name="Gusts" stroke={CHART.amber} strokeWidth={1.3} strokeDasharray="3 3" dot={false} />
            </>
          )}

          {mode === 'humidity' && (
            <>
              <Line yAxisId="hum" type="monotone" dataKey="humidity" name="Humidity" stroke={CHART.cyan} strokeWidth={2} dot={false} />
              <Line yAxisId="hum" type="monotone" dataKey="cloud" name="Cloud cover" stroke={CHART.violet} strokeWidth={1.2} strokeDasharray="3 3" dot={false} />
            </>
          )}

          <Tooltip content={<ChartTooltip unitMap={UNITS} />} cursor={{ stroke: 'rgba(255,255,255,0.12)' }} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}

export function ForecastWeekChart({ daily = [], height = 210 }) {
  const data = daily.map((d) => ({
    day: fmtDate(d.date, { weekday: 'short' }),
    min: d.minC,
    max: d.maxC,
    rain: d.rainfallMm,
    precip: d.precipProbPct,
  }))
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 10, right: 4, bottom: 0, left: -16 }}>
          <defs>
            <linearGradient id="rangeFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={CHART.amber} stopOpacity={0.24} />
              <stop offset="100%" stopColor={CHART.blue} stopOpacity={0.04} />
            </linearGradient>
          </defs>
          <CartesianGrid {...gridProps} />
          <XAxis dataKey="day" {...axisProps} />
          <YAxis yAxisId="temp" domain={['dataMin - 3', 'dataMax + 3']} {...axisProps} width={30} tickFormatter={(v) => `${v}°`} />
          <Tooltip content={<ChartTooltip unitMap={UNITS} />} cursor={{ stroke: 'rgba(255,255,255,0.12)' }} />
          <Bar yAxisId="temp" dataKey="rain" name="Rainfall" fill={CHART.blue} opacity={0.38} barSize={12} radius={[2, 2, 0, 0]} />
          <Area yAxisId="temp" dataKey="max" name="Max" stroke={CHART.red} strokeWidth={1.8} fill="url(#rangeFill)" dot={{ r: 2.5, fill: CHART.red, strokeWidth: 0 }} />
          <Line yAxisId="temp" dataKey="min" name="Min" stroke={CHART.cyan} strokeWidth={1.5} dot={{ r: 2.2, fill: CHART.cyan, strokeWidth: 0 }} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}
