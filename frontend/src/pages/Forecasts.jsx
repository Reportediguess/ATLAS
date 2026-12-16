import { useMemo, useState } from 'react'
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  ArrowDownToLine,
  CalendarDays,
  CloudRain,
  CloudSun,
  Droplets,
  Gauge,
  Info,
  Thermometer,
  TriangleAlert,
  Wind,
} from 'lucide-react'
import { PageHeader } from '../components/ui/PageHeader'
import { Panel, PanelHeader } from '../components/ui/Panel'
import { Badge, DataTag } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Tabs } from '../components/ui/Tabs'
import { KpiTile } from '../components/ui/MetricCard'
import { WeatherTrendChart, ForecastWeekChart } from '../components/charts/WeatherTrendChart'
import { axisProps, CHART, gridProps } from '../components/charts/theme'
import { ChartTooltip } from '../components/charts/ChartTooltip'
import { InfoNote, EmptyState } from '../components/ui/EmptyState'
import { useData } from '../context/DataContext'
import { useLocation } from '../context/LocationContext'
import { useToast } from '../context/ToastContext'
import { downloadBlob, fmtDate, fmtHour, fmtShortDay, toCsv } from '../lib/utils'

const MODES = [
  { value: 'combined', label: 'Temperature & rain' },
  { value: 'rain', label: 'Rain' },
  { value: 'wind', label: 'Wind' },
  { value: 'humidity', label: 'Humidity' },
]

const TAB_LIST = [
  { value: 'hourly', label: '48-hour', icon: CloudSun },
  { value: 'daily', label: '7-day', icon: CalendarDays },
  { value: 'climate', label: 'Climate normals', icon: Thermometer },
]

export default function Forecasts() {
  const { weather, dataMode, connection, weatherStatus, loading } = useData()
  const { location } = useLocation()
  const { push } = useToast()
  const [tab, setTab] = useState('hourly')
  const [mode, setMode] = useState('combined')
  const [showAll, setShowAll] = useState(false)

  const hourly = weather?.hourly || []
  const daily = weather?.daily || []
  const climatology = weather?.climatology || []
  const meta = weather?.meta || {}
  const isLive = meta.dataMode === 'live' && !meta.isSynthetic
  const forecastTag = isLive ? 'forecast' : 'synthetic-forecast'
  const fmtTemp = (value) => (value == null ? '—' : Math.round(value))
  const fmtRain = (value) => (value == null ? '—' : Number(value).toFixed(1))
  const sumRain = (rows) => {
    const values = (rows || [])
      .map((row) => row.rainfallMm)
      .filter((value) => value != null && Number.isFinite(Number(value)))
    return values.length ? values.reduce((total, value) => total + Number(value), 0) : null
  }
  const maxOf = (values) => {
    const nums = (values || []).filter((value) => value != null && Number.isFinite(Number(value))).map(Number)
    return nums.length ? Math.max(...nums) : null
  }

  const stats = useMemo(() => {
    if (!weather) return null
    const first24 = hourly.slice(0, 24)
    const rain48 = sumRain(hourly.slice(0, 48))
    const rain72 = rain48 == null ? null : rain48 + (daily[2]?.rainfallMm || 0)
    const wettest = daily.filter((d) => d.rainfallMm != null).slice().sort((a, b) => b.rainfallMm - a.rainfallMm)[0]
    const hottest = daily.filter((d) => d.maxC != null).slice().sort((a, b) => b.maxC - a.maxC)[0]
    return {
      maxToday: daily[0]?.maxC,
      minToday: daily[0]?.minC,
      rain24: sumRain(first24),
      rain72,
      maxWind: maxOf(hourly.slice(0, 48).map((h) => h.windKph)),
      maxGust: maxOf(hourly.slice(0, 48).map((h) => h.gustKph)),
      wettest,
      hottest,
    }
  }, [weather, hourly, daily])

  const exportHourly = () => {
    if (!hourly.length) return
    const csv = toCsv(hourly, [
      { key: 'time', label: 'Timestamp (ISO)', value: (r) => r.time },
      { key: 'timeIst', label: 'Time (IST)', value: (r) => fmtHour(r.time) },
      { key: 'tempC', label: 'Temperature (C)' },
      { key: 'feelsLikeC', label: 'Feels like (C)' },
      { key: 'rainfallMm', label: 'Rainfall (mm)' },
      { key: 'precipProbPct', label: 'Precip probability (%)' },
      { key: 'windKph', label: 'Wind (km/h)' },
      { key: 'humidityPct', label: 'Humidity (%)' },
      { key: 'pressureHpa', label: 'Pressure (hPa)' },
      { key: 'kind', label: 'Data class' },
    ])
    downloadBlob(`atlas-forecast-${location.id}-${new Date().toISOString().slice(0, 10)}.csv`, csv, 'text/csv;charset=utf-8')
    push({ title: 'Hourly forecast exported', message: 'CSV includes the data class for every row.', type: 'success' })
  }

  const exportDaily = () => {
    if (!daily.length) return
    const csv = toCsv(daily, [
      { key: 'date', label: 'Date (ISO)' },
      { key: 'dateIst', label: 'Date (IST)', value: (r) => fmtDate(r.date) },
      { key: 'maxC', label: 'Max (C)' },
      { key: 'minC', label: 'Min (C)' },
      { key: 'rainfallMm', label: 'Rainfall (mm)' },
      { key: 'precipProbPct', label: 'Precip probability (%)' },
      { key: 'windMaxKph', label: 'Max wind (km/h)' },
      { key: 'humidityPct', label: 'Humidity (%)' },
      { key: 'kind', label: 'Data class' },
    ])
    downloadBlob(`atlas-7day-${location.id}-${new Date().toISOString().slice(0, 10)}.csv`, csv, 'text/csv;charset=utf-8')
    push({ title: '7-day forecast exported', type: 'success' })
  }

  if (loading && !weather) {
    return (
      <div>
        <PageHeader eyebrow="Forecast workspace" title="Forecasts" description="Preparing demonstration forecast tables…" />
        <Panel className="p-6"><EmptyState title="Loading forecast" description="The synthetic forecast bundle is being generated." /></Panel>
      </div>
    )
  }

  if (!weather || !stats) {
    return (
      <div>
        <PageHeader eyebrow="Forecast workspace" title="Forecasts" />
        <InfoNote variant="danger" title="Forecast unavailable">No weather bundle is currently loaded. Try refreshing from the dashboard.</InfoNote>
      </div>
    )
  }

  const rows = showAll ? hourly : hourly.slice(0, 16)

  return (
    <div>
      <PageHeader
        eyebrow="Forecast workspace"
        title="Forecasts"
        description={`Hourly and daily guidance for ${location?.name}, ${location?.state}. ${isLive ? 'Values are Open-Meteo model output; current conditions are model-based, not station observations.' : 'All values are synthetic demonstration data.'}`}
        tags={
          <>
            <DataTag kind={dataMode} />
            <Badge
              tone={connection === 'offline' ? 'red' : connection === 'reconnecting' ? 'amber' : connection === 'online' ? 'green' : 'muted'}
              dot
            >
              {connection === 'online'
                ? 'Backend online'
                : connection === 'reconnecting'
                  ? 'Backend reconnecting'
                  : connection === 'checking'
                    ? 'Checking backend'
                    : 'Backend offline'}
            </Badge>
            <Badge tone={weatherStatus === 'live' ? 'green' : weatherStatus === 'demo' ? 'amber' : 'red'} dot>
              {weatherStatus === 'live'
                ? 'Live provider'
                : weatherStatus === 'demo'
                  ? 'Synthetic forecast'
                  : weatherStatus === 'checking'
                    ? 'Weather checking'
                    : 'Weather unavailable'}
            </Badge>
          </>
        }
        actions={
          <Button size="sm" variant="secondary" icon={ArrowDownToLine} onClick={tab === 'daily' ? exportDaily : exportHourly}>
            Export CSV
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiTile label="Today's range" value={stats.minToday == null || stats.maxToday == null ? '—' : `${Math.round(stats.minToday)}–${Math.round(stats.maxToday)}`} unit="°C" icon={Thermometer} tone="amber" sub={`${daily[0]?.condition || '—'} in ${location?.name}`} tag={<DataTag kind={forecastTag} />} />
        <KpiTile label="Rain next 24h" value={fmtRain(stats.rain24)} unit="mm" icon={Droplets} tone="blue" sub={`72h total ${fmtRain(stats.rain72)} mm`} tag={<DataTag kind={forecastTag} />} />
        <KpiTile label="Strongest wind" value={stats.maxWind == null ? '—' : Math.round(stats.maxWind)} unit="km/h" icon={Wind} tone="cyan" sub={`Gusts may reach ${stats.maxGust == null ? '—' : Math.round(stats.maxGust)} km/h`} tag={<DataTag kind={isLive ? 'forecast' : 'estimate'} />} />
        <KpiTile label="Wettest day" value={stats.wettest ? fmtShortDay(stats.wettest.date).split(',')[0] : '—'} icon={CloudRain} tone="violet" sub={stats.wettest ? `${fmtRain(stats.wettest.rainfallMm)} mm ${isLive ? 'forecast' : 'synthetic'}` : '—'} tag={<DataTag kind={forecastTag} />} />
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <Tabs tabs={TAB_LIST} value={tab} onChange={setTab} />
        <div className="flex items-center gap-1.5 text-[9px] text-atlas-faint">
          <Info size={10} /> Forecast horizon: 48 hours / 7 days
        </div>
      </div>

      {tab === 'hourly' && (
        <div className="mt-3 grid gap-3 xl:grid-cols-[minmax(0,1fr)_360px]">
          <Panel>
            <PanelHeader
              title="Hourly conditions"
              eyebrow="Next 48 hours · IST"
              icon={CloudSun}
              tag={<DataTag kind={forecastTag} />}
              actions={
                <select value={mode} onChange={(e) => setMode(e.target.value)} className="rounded-md border border-white/10 bg-[#060f1c] px-2 py-1 text-[10px] text-slate-200 focus:border-atlas-cyan/40 focus:outline-none" aria-label="Chart variable">
                  {MODES.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                </select>
              }
            />
            <div className="p-3">
              <WeatherTrendChart hourly={hourly} mode={mode} height={250} />
              <div className="mt-1 flex items-center justify-between text-[9px] text-atlas-faint">
                <span>Times shown in IST</span>
                <span>{hourly.length} hourly steps</span>
              </div>
            </div>
          </Panel>

          <Panel>
            <PanelHeader title="Hour by hour" eyebrow="First 16 hours" icon={CalendarDays} tag={<DataTag kind={forecastTag} />} dense actions={<button onClick={() => setShowAll((v) => !v)} className="text-[9px] text-atlas-cyan hover:underline">{showAll ? 'Show less' : 'Show all 48'}</button>} />
            <div className="max-h-[302px] overflow-y-auto">
              <table className="w-full text-left">
                <thead className="sticky top-0 bg-[#081322]">
                  <tr className="text-[8px] uppercase tracking-[0.08em] text-atlas-faint">
                    <th className="px-3 py-1.5 font-semibold">Time</th>
                    <th className="px-2 py-1.5 text-right font-semibold">Temp</th>
                    <th className="px-2 py-1.5 text-right font-semibold">Rain</th>
                    <th className="px-3 py-1.5 text-right font-semibold">Wind</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((h, i) => (
                    <tr key={h.time} className={`border-t border-white/[0.04] text-[10px] ${i === 0 ? 'bg-atlas-cyan/[0.03]' : ''}`}>
                      <td className="px-3 py-1.5">
                        <span className="mono text-slate-200">{fmtHour(h.time)}</span>
                        {!isLive && i < 2 && <span className="ml-1 text-[7.5px] uppercase text-atlas-amber">obs</span>}
                      </td>
                      <td className="num px-2 py-1.5 text-right text-slate-300">{fmtTemp(h.tempC)}°</td>
                      <td className="num px-2 py-1.5 text-right text-atlas-blue">{fmtRain(h.rainfallMm)}</td>
                      <td className="num px-3 py-1.5 text-right text-atlas-muted">{h.windKph == null ? '—' : Math.round(h.windKph)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="border-t border-white/[0.06] px-3 py-1.5 text-[8px] text-atlas-faint">
              Rain in mm/h · wind in km/h · {isLive ? 'Open-Meteo model forecast steps' : 'first two rows are synthetic observations'}
            </div>
          </Panel>
        </div>
      )}

      {tab === 'daily' && (
        <div className="mt-3 grid gap-3 xl:grid-cols-[minmax(0,1fr)_360px]">
          <Panel>
            <PanelHeader title="Seven-day outlook" eyebrow="Daily range and rainfall" icon={CalendarDays} tag={<DataTag kind={forecastTag} />} />
            <div className="p-3">
              <ForecastWeekChart daily={daily} height={260} />
            </div>
            <div className="grid gap-1.5 border-t border-white/[0.055] p-3 sm:grid-cols-2">
              {daily.map((d, i) => (
                <div key={d.date} className={`rounded-lg border px-2.5 py-2 ${i === 0 ? 'border-atlas-cyan/25 bg-atlas-cyan/[0.04]' : 'border-white/[0.06] bg-white/[0.02]'}`}>
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-[10px] font-medium text-slate-200">{i === 0 ? 'Today' : fmtDate(d.date, { weekday: 'short', day: 'numeric', month: 'short' })}</p>
                      <p className="text-[8.5px] text-atlas-faint">{d.condition}</p>
                    </div>
                    <div className="text-right">
                      <p className="num text-[12px] text-slate-100">{fmtTemp(d.maxC)}° <span className="text-[10px] text-atlas-faint">/ {fmtTemp(d.minC)}°</span></p>
                      <p className="mono text-[8.5px] text-atlas-blue">{fmtRain(d.rainfallMm)} mm · {d.precipProbPct == null ? '—' : d.precipProbPct}%</p>
                    </div>
                  </div>
                  <div className="mt-1.5 flex items-center gap-2 text-[8px] text-atlas-faint">
                    <Wind size={9} /> {d.windMaxKph == null ? '—' : Math.round(d.windMaxKph)} km/h
                    <Droplets size={9} /> {d.humidityPct == null ? '—' : d.humidityPct}%
                  </div>
                </div>
              ))}
            </div>
          </Panel>

          <div className="space-y-3">
            <Panel>
              <PanelHeader title="Forecast discussion" eyebrow="Rule-based summary" icon={Info} tag={<DataTag kind="derived" />} dense />
              <div className="space-y-2 p-3 text-[10.5px] leading-relaxed text-atlas-muted">
                <p>
                  For <span className="text-slate-200">{location?.name}</span>, the {isLive ? 'Open-Meteo' : 'synthetic'} outlook shows a maximum near{' '}
                  <span className="text-slate-200">{stats.hottest?.maxC == null ? '—' : Math.round(stats.hottest.maxC)}°C</span> and a 24-hour rainfall total of{' '}
                  <span className="text-slate-200">{fmtRain(stats.rain24)} mm</span>.
                </p>
                <p>
                  The wettest day in this {isLive ? 'forecast' : 'synthetic run'} is <span className="text-slate-200">{stats.wettest ? fmtDate(stats.wettest.date) : '—'}</span> with{' '}
                  <span className="text-slate-200">{fmtRain(stats.wettest?.rainfallMm)} mm</span>. Strongest forecast wind is{' '}
                  <span className="text-slate-200">{stats.maxWind == null ? '—' : Math.round(stats.maxWind)} km/h</span>.
                </p>
                <p className="rounded-md border border-atlas-amber/15 bg-atlas-amber/[0.035] p-2 text-[9.5px] text-[#e0b370]">
                  This paragraph is generated by simple rules from the displayed numbers. It is not a meteorological forecast discussion and has no predictive skill.
                </p>
              </div>
            </Panel>
            <Panel>
              <PanelHeader title="Data classes" eyebrow="Provenance" icon={Gauge} dense />
              <div className="space-y-2 p-3 text-[9.5px] leading-relaxed text-atlas-muted">
                {isLive ? (
                  <>
                    <div className="flex items-start gap-2"><DataTag kind="live-current" /><span>Current conditions are Open-Meteo model values, not station observations.</span></div>
                    <div className="flex items-start gap-2"><DataTag kind="forecast" /><span>Hourly and daily values are Open-Meteo model forecasts.</span></div>
                    <div className="flex items-start gap-2"><DataTag kind="estimate" /><span>Derived quantities such as the risk index and some proxies are estimates.</span></div>
                    <div className="flex items-start gap-2"><DataTag kind="unavailable" /><span>No official IMD warning, radar nowcast or model ensemble is connected.</span></div>
                  </>
                ) : (
                  <>
                    <div className="flex items-start gap-2"><DataTag kind="synthetic-observation" /><span>First two hourly steps are labelled as synthetic observations for interface demonstration.</span></div>
                    <div className="flex items-start gap-2"><DataTag kind="synthetic-forecast" /><span>Every other hourly and daily value is a deterministic synthetic forecast.</span></div>
                    <div className="flex items-start gap-2"><DataTag kind="estimate" /><span>Derived quantities such as gusts and apparent temperature are estimates.</span></div>
                    <div className="flex items-start gap-2"><DataTag kind="unavailable" /><span>No official IMD forecast, radar nowcast or model ensemble is connected in demo mode.</span></div>
                  </>
                )}
              </div>
            </Panel>
          </div>
        </div>
      )}

      {tab === 'climate' && (
        <div className="mt-3 grid gap-3 xl:grid-cols-[minmax(0,1fr)_380px]">
          <Panel>
            <PanelHeader title="Monthly climatology" eyebrow="Synthetic normals" icon={Thermometer} tag={<DataTag kind="synthetic-climatology" />} description="Coarse seasonal pattern generated from the location catalogue. Not an observed climate normal." />
            <div className="p-3">
              <div className="h-[280px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={climatology} margin={{ top: 8, right: 4, bottom: 0, left: -18 }}>
                    <CartesianGrid {...gridProps} />
                    <XAxis dataKey="month" {...axisProps} />
                    <YAxis yAxisId="rain" {...axisProps} width={34} />
                    <YAxis yAxisId="temp" orientation="right" {...axisProps} width={34} tickFormatter={(v) => `${v}°`} />
                    <Tooltip content={<ChartTooltip unitMap={{ rainfallMm: 'mm', tempC: '°C', humidityPct: '%' }} />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
                    <Bar yAxisId="rain" dataKey="rainfallMm" name="Rainfall" fill={CHART.blue} opacity={0.5} radius={[3, 3, 0, 0]} barSize={18} />
                    <Line yAxisId="temp" type="monotone" dataKey="tempC" name="Temperature" stroke={CHART.amber} strokeWidth={2} dot={{ r: 2.4, fill: CHART.amber, strokeWidth: 0 }} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
              <p className="mt-1 text-[9px] text-atlas-faint">Blue bars: synthetic monthly rainfall (mm). Amber line: synthetic mean temperature (°C).</p>
            </div>
          </Panel>

          <Panel>
            <PanelHeader title="How to use normals" eyebrow="Context, not prediction" icon={Info} dense />
            <div className="space-y-2 p-3 text-[10.5px] leading-relaxed text-atlas-muted">
              <p>Climatology provides seasonal context only. It cannot tell you what will happen on a given day, and it is not a substitute for an official forecast.</p>
              <div className="rounded-md border border-white/[0.06] bg-white/[0.02] p-2">
                <p className="label-xs mb-1">Interpretation</p>
                <p className="text-[9.5px]">A wet month in this chart means the synthetic generator produces more rain on average in that month. It says nothing about a specific event, its intensity or its timing.</p>
              </div>
              <div className="flex items-start gap-1.5 text-[9px] text-atlas-amber/80">
                <TriangleAlert size={11} className="mt-0.5 shrink-0" />
                For observed climate records and official forecasts, use IMD climate services and the India Water Portal.
              </div>
            </div>
          </Panel>
        </div>
      )}

      <div className="mt-3">
        <InfoNote variant="warning" title="Forecast limitations">
          {weather.meta?.limitations?.join(' ') || 'Synthetic forecast values are generated for interface demonstration.'}{' '}
          {isLive
            ? 'Open-Meteo model output is not an official IMD or NDMA warning. There is no ensemble or bias correction in this interface.'
            : 'There is no ensemble, bias correction or official model guidance behind these numbers.'}{' '}
          Always check IMD and district administration forecasts before travel or safety decisions.
          {meta.attribution && (
            <>
              {' '}
              <a href={meta.attributionUrl || 'https://open-meteo.com/'} target="_blank" rel="noreferrer" className="text-atlas-cyan hover:underline">
                {meta.attribution}
              </a>
              .
            </>
          )}
        </InfoNote>
      </div>
    </div>
  )
}
