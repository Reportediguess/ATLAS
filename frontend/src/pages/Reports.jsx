import { useMemo, useState } from 'react'
import {
  BookOpen,
  CheckSquare,
  ClipboardList,
  CloudSun,
  Download,
  FileSpreadsheet,
  FileText,
  Gauge,
  History,
  Info,
  MapPin,
  Printer,
  ShieldAlert,
  Siren,
  TriangleAlert,
} from 'lucide-react'
import { jsPDF } from 'jspdf'
import autoTable from 'jspdf-autotable'
import { PageHeader } from '../components/ui/PageHeader'
import { Panel, PanelHeader } from '../components/ui/Panel'
import { Badge, DataTag } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { KpiTile } from '../components/ui/MetricCard'
import { Checkbox, Field, TextInput } from '../components/ui/Form'
import { InfoNote } from '../components/ui/EmptyState'
import { useData } from '../context/DataContext'
import { useLocation } from '../context/LocationContext'
import { useAuth } from '../context/AuthContext'
import { useRequests } from '../context/RequestsContext'
import { useSos } from '../context/SosContext'
import { useToast } from '../context/ToastContext'
import { HISTORICAL_EVENTS, HISTORICAL_SOURCES, TYPE_META } from '../data/disasters'
import { ALERT_DISCLAIMER, ALERT_SEVERITY } from '../data/alerts'
import { RISK_DISCLAIMER } from '../data/hazards'
import { downloadBlob, fmtDate, fmtDateTime, toCsv } from '../lib/utils'

const SECTIONS = [
  { id: 'weather', label: 'Weather snapshot', description: 'Current conditions, 24-hour rainfall and 7-day outlook', icon: CloudSun },
  { id: 'risk', label: 'Hazard risk indices', description: 'Transparent 0–100 indices with input coverage', icon: ShieldAlert },
  { id: 'alerts', label: 'Sample bulletins', description: 'Demonstration warnings and status', icon: Siren },
  { id: 'historical', label: 'Historical context', description: 'Curated events, preferably in the same state', icon: History },
  { id: 'assistance', label: 'My assistance records', description: 'Requests and SOS records on this device', icon: ClipboardList },
  { id: 'provenance', label: 'Provenance & limitations', description: 'Sources, data classes and what the report cannot claim', icon: BookOpen },
]

const toTitle = (s) => s.charAt(0).toUpperCase() + s.slice(1)

export default function Reports() {
  const { weather, risks, alerts, dataMode, connection, refreshedAt } = useData()
  const { location } = useLocation()
  const { user, isVolunteer } = useAuth()
  const { myRequests, volunteerQueue } = useRequests()
  const { queue } = useSos()
  const { push } = useToast()

  const [title, setTitle] = useState('ATLAS situational briefing')
  const [preparedFor, setPreparedFor] = useState(user?.name || '')
  const [enabled, setEnabled] = useState({
    weather: true,
    risk: true,
    alerts: true,
    historical: true,
    assistance: true,
    provenance: true,
  })
  const [generating, setGenerating] = useState(false)

  const generatedAt = new Date()
  const isLive = dataMode === 'live' && connection === 'online'

  const relevantEvents = useMemo(() => {
    const sameState = HISTORICAL_EVENTS.filter((e) => location?.state && e.state.includes(location.state))
    const pool = sameState.length ? sameState : HISTORICAL_EVENTS
    return [...pool].sort((a, b) => b.dateStart.localeCompare(a.dateStart)).slice(0, 5)
  }, [location?.state])

  const assistance = useMemo(() => {
    const list = isVolunteer ? [...volunteerQueue] : [...myRequests]
    return list.slice(0, 8)
  }, [isVolunteer, myRequests, volunteerQueue])

  const weatherRows = useMemo(() => (weather?.hourly || []).slice(0, 48), [weather])
  const current = weather?.current

  const toggle = (id) => setEnabled((prev) => ({ ...prev, [id]: !prev[id] }))

  const sessionClass = isLive ? 'Live provider data' : 'Simulated / demo data'
  const recordCount =
    (enabled.weather ? 1 : 0) +
    (enabled.risk ? risks.length : 0) +
    (enabled.alerts ? alerts.length : 0) +
    (enabled.historical ? relevantEvents.length : 0) +
    (enabled.assistance ? assistance.length + queue.length : 0)

  /* ------------------------------- CSV helpers ------------------------------ */

  const weatherCsv = () => {
    if (!weatherRows.length) return push({ title: 'No hourly weather available', message: 'Wait for the weather bundle to load, then try again.', type: 'warning' })
    const rows = weatherRows.map((h) => [
      h.time,
      h.tempC,
      h.feelsLikeC,
      h.rainfallMm,
      h.precipProbPct,
      h.humidityPct,
      h.windKph,
      h.gustKph,
      h.pressureHpa,
      h.cloudCoverPct,
    ])
    const csv = toCsv(
      rows.map((r) => ({ time: r[0], temp: r[1], feels: r[2], rain: r[3], precip: r[4], humidity: r[5], wind: r[6], gust: r[7], pressure: r[8], cloud: r[9] })),
      [
        { key: 'time', label: 'timestamp_utc' },
        { key: 'temp', label: 'temperature_C' },
        { key: 'feels', label: 'feels_like_C' },
        { key: 'rain', label: 'rainfall_mm' },
        { key: 'precip', label: 'precipitation_probability_pct' },
        { key: 'humidity', label: 'humidity_pct' },
        { key: 'wind', label: 'wind_kmh' },
        { key: 'gust', label: 'gust_kmh' },
        { key: 'pressure', label: 'pressure_hpa' },
        { key: 'cloud', label: 'cloud_cover_pct' },
      ],
    )
    downloadBlob(`atlas-weather-${location.id}-${Date.now()}.csv`, csv, 'text/csv;charset=utf-8')
    push({ title: 'Weather CSV downloaded', message: `48 hourly rows · ${sessionClass}.`, type: 'success' })
  }

  const riskCsv = () => {
    if (!risks.length) return push({ title: 'No risk indices available', message: 'Risk indices are still being computed.', type: 'warning' })
    const csv = toCsv(risks, [
      { key: 'hazardLabel', label: 'hazard' },
      { key: 'index', label: 'index_0_100' },
      { key: 'level.label', label: 'index_band', value: (r) => r.level?.label },
      { key: 'coveragePct', label: 'input_coverage_pct' },
      { key: 'confidence.level', label: 'data_confidence', value: (r) => r.confidence?.level },
      { key: 'drivers', label: 'top_drivers', value: (r) => (r.drivers || []).slice(0, 3).map((d) => `${d.label}=${d.display}`).join('; ') },
      { key: 'isProbability', label: 'is_probability', value: () => 'false' },
    ])
    downloadBlob(`atlas-risk-${location.id}-${Date.now()}.csv`, csv, 'text/csv;charset=utf-8')
    push({ title: 'Risk CSV downloaded', message: 'Indices are uncalibrated 0–100 scores, not probabilities.', type: 'success', duration: 5500 })
  }

  const alertsCsv = () => {
    if (!alerts.length) return push({ title: 'No bulletins available', message: 'The demonstration alert set is empty.', type: 'warning' })
    const csv = toCsv(alerts, [
      { key: 'bulletinId', label: 'bulletin_id' },
      { key: 'title', label: 'title' },
      { key: 'hazard', label: 'hazard' },
      { key: 'severity', label: 'severity' },
      { key: 'region', label: 'region' },
      { key: 'areas', label: 'areas', value: (a) => (a.areas || []).join('; ') },
      { key: 'issuedAt', label: 'issued_at' },
      { key: 'validUntil', label: 'valid_until' },
      { key: 'sourceName', label: 'source_name' },
      { key: 'isDemo', label: 'is_demo' },
    ])
    downloadBlob(`atlas-alert-centre-${Date.now()}.csv`, csv, 'text/csv;charset=utf-8')
    push({ title: 'Bulletins CSV downloaded', message: 'These are sample bulletins, not official warnings.', type: 'success', duration: 5500 })
  }

  const historicalCsv = () => {
    const csv = toCsv(relevantEvents, [
      { key: 'name', label: 'event' },
      { key: 'type', label: 'type' },
      { key: 'dateStart', label: 'start' },
      { key: 'dateEnd', label: 'end' },
      { key: 'state', label: 'state' },
      { key: 'district', label: 'district' },
      { key: 'deaths', label: 'reported_deaths' },
      { key: 'affected', label: 'reported_affected' },
      { key: 'verification', label: 'verification' },
      { key: 'sources', label: 'sources', value: (e) => (e.sources || []).map((s) => s.name).join('; ') },
    ])
    downloadBlob(`atlas-historical-context-${Date.now()}.csv`, csv, 'text/csv;charset=utf-8')
    push({ title: 'Historical context CSV downloaded', message: 'Curated sample; figures may be revised.', type: 'success' })
  }

  const assistanceCsv = () => {
    const rows = [
      ...assistance.map((r) => ({
        kind: 'assistance_request',
        reference: r.code || r.id,
        type: r.type,
        status: r.status,
        created: r.createdAt,
        location: r.locationName || r.district,
        detail: r.need,
      })),
      ...queue.map((s) => ({
        kind: 'sos_local_record',
        reference: s.id,
        type: s.hazardType,
        status: s.status,
        created: s.createdAt,
        location: s.location?.name || '',
        detail: s.need,
      })),
    ]
    if (!rows.length) return push({ title: 'No local records to export', message: 'Create a demonstration request or SOS first.', type: 'warning' })
    const csv = toCsv(rows, [
      { key: 'kind', label: 'record_kind' },
      { key: 'reference', label: 'reference' },
      { key: 'type', label: 'type' },
      { key: 'status', label: 'status' },
      { key: 'created', label: 'created_at' },
      { key: 'location', label: 'location' },
      { key: 'detail', label: 'detail' },
      { key: 'classification', label: 'classification', value: () => 'demonstration / local device' },
    ])
    downloadBlob(`atlas-assistance-${Date.now()}.csv`, csv, 'text/csv;charset=utf-8')
    push({ title: 'Assistance records CSV downloaded', message: 'Local demonstration records only.', type: 'success' })
  }

  /* --------------------------------- PDF ----------------------------------- */

  const exportPdf = () => {
    if (!weather) {
      push({ title: 'Weather data is not ready', message: 'Wait for the demonstration bundle to finish loading.', type: 'warning' })
      return
    }
    setGenerating(true)
    try {
      const doc = new jsPDF({ unit: 'mm', format: 'a4' })
      const pageWidth = doc.internal.pageSize.getWidth()
      const margin = 14
      const contentWidth = pageWidth - margin * 2
      let y = 18

      doc.setFont('helvetica', 'bold')
      doc.setFontSize(18)
      doc.setTextColor(12, 22, 38)
      doc.text(title || 'ATLAS situational briefing', margin, y)
      y += 6

      doc.setFont('helvetica', 'normal')
      doc.setFontSize(9)
      doc.setTextColor(90, 104, 124)
      doc.text('ATLAS AI — Intelligence Before Disaster. Preparedness Before Impact.', margin, y)
      y += 4.5
      doc.text('Demonstration report · not an official warning or emergency dispatch tool', margin, y)
      y += 7

      autoTable(doc, {
        startY: y,
        theme: 'plain',
        styles: { fontSize: 8.5, cellPadding: 1.4, textColor: [30, 42, 58] },
        columnStyles: { 0: { fontStyle: 'bold', cellWidth: 34 }, 1: { cellWidth: contentWidth - 34 } },
        body: [
          ['Generated', fmtDateTime(generatedAt)],
          ['Location', `${location.name}, ${location.district || ''}, ${location.state} (${Number(location.lat).toFixed(3)}, ${Number(location.lon).toFixed(3)})`],
          ['Prepared for', preparedFor || 'Not specified'],
          ['Data session', `${sessionClass}${isLive ? '' : ' — values are generated or curated for demonstration'}`],
          ['Sources updated', refreshedAt ? fmtDateTime(refreshedAt) : 'Not recorded'],
        ],
        margin: { left: margin, right: margin },
      })
      y = doc.lastAutoTable.finalY + 4

      doc.setFillColor(255, 244, 226)
      doc.setDrawColor(232, 196, 138)
      doc.roundedRect(margin, y, contentWidth, 13, 2, 2, 'FD')
      doc.setFontSize(7.8)
      doc.setTextColor(115, 78, 18)
      doc.text(
        doc.splitTextToSize(
          'This document is generated by a demonstration interface. It is not an official IMD, NDMA, CWC or district administration product. Risk values are an uncalibrated 0–100 composite index, not probabilities. Do not use this report as the sole basis for a safety decision.',
          contentWidth - 6,
        ),
        margin + 3,
        y + 4.6,
      )
      y += 18

      const sectionHeading = (label) => {
        if (y > 258) {
          doc.addPage()
          y = 18
        }
        doc.setFont('helvetica', 'bold')
        doc.setFontSize(11.5)
        doc.setTextColor(12, 22, 38)
        doc.text(label, margin, y)
        y += 2.5
        doc.setDrawColor(206, 216, 230)
        doc.line(margin, y, pageWidth - margin, y)
        y += 4
        doc.setFont('helvetica', 'normal')
        doc.setFontSize(8.5)
        doc.setTextColor(50, 62, 78)
      }

      if (enabled.weather && current) {
        sectionHeading('1. Weather snapshot')
        const rain24 = (weather.hourly || []).slice(0, 24).reduce((a, h) => a + (h.rainfallMm || 0), 0)
        autoTable(doc, {
          startY: y,
          theme: 'grid',
          styles: { fontSize: 8, cellPadding: 1.6, textColor: [30, 42, 58], lineColor: [220, 228, 238], lineWidth: 0.15 },
          headStyles: { fillColor: [235, 241, 249], textColor: [32, 48, 70], fontStyle: 'bold', fontSize: 8 },
          head: [['Measure', 'Value', 'Classification']],
          body: [
            ['Condition', current.condition, sessionClass],
            ['Temperature', `${current.tempC} °C (feels ${current.feelsLikeC} °C)`, sessionClass],
            ['Humidity', `${current.humidityPct} %`, sessionClass],
            ['Wind / gusts', `${current.windKph} / ${current.gustKph} km/h ${current.windDirCompass}`, sessionClass],
            ['Pressure', `${current.pressureHpa} hPa`, sessionClass],
            ['Rainfall (next 24h)', `${rain24.toFixed(1)} mm — sum of hourly values`, 'Derived from demo hourly data'],
            ['Source', weather.meta?.source || 'Local synthetic demonstration generator', sessionClass],
          ],
          margin: { left: margin, right: margin },
        })
        y = doc.lastAutoTable.finalY + 3
        doc.setFontSize(7.6)
        doc.setTextColor(90, 104, 124)
        doc.text(`Limitations: ${weather.meta?.limitations || 'Synthetic demonstration values; not observed weather.'}`, margin, y, { maxWidth: contentWidth })
        y += Math.max(6, doc.splitTextToSize(`Limitations: ${weather.meta?.limitations || 'Synthetic demonstration values.'}`, contentWidth).length * 3.2 + 2)
      }

      if (enabled.risk && risks.length) {
        sectionHeading('2. Hazard risk indices (0–100, not probability)')
        autoTable(doc, {
          startY: y,
          theme: 'grid',
          styles: { fontSize: 7.8, cellPadding: 1.5, textColor: [30, 42, 58], lineColor: [220, 228, 238], lineWidth: 0.15 },
          headStyles: { fillColor: [235, 241, 249], textColor: [32, 48, 70], fontStyle: 'bold', fontSize: 7.8 },
          head: [['Hazard', 'Index', 'Band', 'Coverage', 'Largest available driver']],
          body: risks.map((r) => [
            r.hazardLabel,
            String(r.index),
            r.level?.label || '—',
            `${r.coveragePct}%`,
            r.drivers?.[0] ? `${r.drivers[0].label} (${r.drivers[0].display})` : 'Insufficient data',
          ]),
          margin: { left: margin, right: margin },
        })
        y = doc.lastAutoTable.finalY + 3
        doc.setFontSize(7.6)
        doc.setTextColor(90, 104, 124)
        doc.text(
          'The index is a rule-based weighted composite. Missing inputs reduce coverage and are not imputed. It has not been calibrated against observed outcomes. Earthquakes are excluded because they cannot be predicted from weather.',
          margin,
          y,
          { maxWidth: contentWidth },
        )
        y += 10
      }

      if (enabled.alerts && alerts.length) {
        sectionHeading('3. Sample bulletins (demonstration, not official)')
        autoTable(doc, {
          startY: y,
          theme: 'grid',
          styles: { fontSize: 7.8, cellPadding: 1.5, textColor: [30, 42, 58], lineColor: [220, 228, 238], lineWidth: 0.15 },
          headStyles: { fillColor: [235, 241, 249], textColor: [32, 48, 70], fontStyle: 'bold', fontSize: 7.8 },
          head: [['Bulletin', 'Hazard', 'Severity', 'Region', 'Valid until']],
          body: alerts.slice(0, 8).map((a) => [a.title, a.hazard, ALERT_SEVERITY[a.severity]?.label || a.severity, a.region, fmtDate(a.validUntil)]),
          margin: { left: margin, right: margin },
        })
        y = doc.lastAutoTable.finalY + 4
      }

      if (enabled.historical && relevantEvents.length) {
        sectionHeading('4. Historical context (curated sample)')
        autoTable(doc, {
          startY: y,
          theme: 'grid',
          styles: { fontSize: 7.8, cellPadding: 1.5, textColor: [30, 42, 58], lineColor: [220, 228, 238], lineWidth: 0.15 },
          headStyles: { fillColor: [235, 241, 249], textColor: [32, 48, 70], fontStyle: 'bold', fontSize: 7.8 },
          head: [['Event', 'Type', 'Dates', 'Reported deaths', 'Attribution']],
          body: relevantEvents.map((e) => [
            e.name,
            e.type,
            `${fmtDate(e.dateStart)} – ${fmtDate(e.dateEnd)}`,
            e.deaths != null ? String(e.deaths) : '—',
            (e.sources || []).map((s) => s.name).slice(0, 2).join('; ') || 'See source list',
          ]),
          margin: { left: margin, right: margin },
        })
        y = doc.lastAutoTable.finalY + 3
        doc.setFontSize(7.4)
        doc.setTextColor(90, 104, 124)
        doc.text('Historical figures are compiled from public records and may be incomplete, disputed or revised. Weather values in the replay are reconstructions.', margin, y, { maxWidth: contentWidth })
        y += 9
      }

      if (enabled.assistance && (assistance.length || queue.length)) {
        sectionHeading('5. Assistance records (local device, demonstration)')
        const body = [
          ...assistance.map((r) => ['Request', r.code || r.id, `${r.type || '—'} · ${r.status}`, fmtDateTime(r.createdAt), (r.need || '').slice(0, 70)]),
          ...queue.map((s) => ['SOS record', String(s.id).slice(0, 8), `${s.hazardType} · ${s.status}`, fmtDateTime(s.createdAt), (s.need || '').slice(0, 70)]),
        ]
        autoTable(doc, {
          startY: y,
          theme: 'grid',
          styles: { fontSize: 7.6, cellPadding: 1.5, textColor: [30, 42, 58], lineColor: [220, 228, 238], lineWidth: 0.15 },
          headStyles: { fillColor: [235, 241, 249], textColor: [32, 48, 70], fontStyle: 'bold', fontSize: 7.6 },
          head: [['Kind', 'Reference', 'Type / status', 'Created', 'Detail']],
          body,
          margin: { left: margin, right: margin },
        })
        y = doc.lastAutoTable.finalY + 3
        doc.setFontSize(7.4)
        doc.setTextColor(90, 104, 124)
        doc.text('A status of SENT only means a backend confirmed receipt. It does not confirm that a responder received, accepted or acted on the record.', margin, y, { maxWidth: contentWidth })
        y += 9
      }

      if (enabled.provenance) {
        sectionHeading('6. Provenance & limitations')
        doc.setFontSize(8.2)
        doc.setTextColor(42, 56, 74)
        const lines = [
          `Weather: ${isLive ? `${weather.meta?.source || 'Live provider'} — ${weather.meta?.attribution || 'provider attribution not supplied'}` : 'Local deterministic synthetic generator (demo). Not observed or forecast data.'}`,
          'Risk: rule-based weighted composite produced in the browser (lib/risk.js). Index, not probability. Uncalibrated, no outcome validation.',
          'Alerts: demonstration bulletins (data/alerts.js). No official CAP / IMD / NDMA feed is connected.',
          `Historical: small curated public-record sample (${HISTORICAL_SOURCES.length} source families). Not exhaustive; figures may be revised.`,
          'Assistance & SOS: demonstration records stored in this browser (IndexedDB) or a configured backend. No real dispatch.',
          'Map: © OpenStreetMap contributors. Coordinates are approximate centroids.',
        ]
        lines.forEach((line) => {
          const chunks = doc.splitTextToSize(`• ${line}`, contentWidth)
          if (y + chunks.length * 3.4 > 270) {
            doc.addPage()
            y = 18
          }
          doc.text(chunks, margin, y)
          y += chunks.length * 3.4 + 1.4
        })
      }

      const pages = doc.getNumberOfPages()
      for (let i = 1; i <= pages; i += 1) {
        doc.setPage(i)
        doc.setFontSize(7)
        doc.setTextColor(130, 144, 162)
        doc.text('ATLAS AI demonstration briefing — not an official warning product.', margin, 288)
        doc.text(`Page ${i} of ${pages}`, pageWidth - margin, 288, { align: 'right' })
      }

      const safeName = (title || 'atlas-briefing').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
      doc.save(`${safeName || 'atlas-briefing'}-${fmtDate(generatedAt).replace(/\s/g, '-')}.pdf`)
      push({ title: 'PDF briefing generated', message: 'Review the provenance and limitations section before sharing.', type: 'success', duration: 6000 })
    } catch (error) {
      push({ title: 'Could not generate the PDF', message: error.message || 'An unexpected error occurred in the PDF builder.', type: 'error' })
    } finally {
      setGenerating(false)
    }
  }

  return (
    <div>
      <PageHeader
        eyebrow="Reports · client-side export"
        title="Situation reports"
        description="Assemble a provenance-aware briefing from the data currently on screen and export it as PDF or CSV. The date, selected location, data class and sources are embedded in every export."
        tags={
          <>
            <DataTag kind={isLive ? 'live' : 'demo'} />
            <Badge tone="violet">PDF & CSV</Badge>
            <Badge tone={isLive ? 'green' : 'amber'} dot>{isLive ? 'Live weather provider' : 'Simulation mode'}</Badge>
          </>
        }
        actions={
          <>
            <Button size="sm" variant="secondary" icon={Printer} onClick={() => window.print()}>
              Print view
            </Button>
            <Button size="sm" variant="primary" icon={FileText} loading={generating} onClick={exportPdf}>
              Download PDF
            </Button>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiTile label="Report reference" value={fmtDate(generatedAt)} icon={FileText} tone="cyan" sub="Generated in your browser" tag={<DataTag kind="static" />} />
        <KpiTile label="Location" value={location.name} icon={MapPin} tone="blue" sub={location.state} tag={<DataTag kind="demo" />} />
        <KpiTile label="Records in scope" value={recordCount} icon={ClipboardList} tone="violet" sub="Across selected sections" tag={<DataTag kind={isLive ? 'live' : 'demo'} />} />
        <KpiTile label="Data session" value={isLive ? 'Live' : 'Demo'} icon={CloudSun} tone={isLive ? 'green' : 'amber'} sub={isLive ? 'Weather provider connected' : 'Synthetic / curated content'} tag={<DataTag kind={isLive ? 'live' : 'demo'} />} />
      </div>

      <div className="mt-3 grid gap-3 xl:grid-cols-12">
        <Panel className="xl:col-span-7">
          <PanelHeader title="Build a report" eyebrow="Choose sections and metadata" icon={FileText} tag={<DataTag kind="mixed" />} />
          <div className="space-y-3 p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Report title" htmlFor="report-title">
                <TextInput id="report-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={80} placeholder="ATLAS situational briefing" />
              </Field>
              <Field label="Prepared for" hint="Optional" htmlFor="report-for">
                <TextInput id="report-for" value={preparedFor} onChange={(e) => setPreparedFor(e.target.value)} maxLength={60} placeholder="Name or team" />
              </Field>
            </div>
            <div className="rounded-lg border border-white/[0.07] bg-white/[0.02] px-3 py-2 text-[9.5px] leading-relaxed text-atlas-muted">
              <span className="font-medium text-slate-200">Embedded automatically:</span> generation date and time, selected location and coordinates, data class, source attribution, and the limitations relevant to each section.
            </div>

            <div>
              <p className="label-xs mb-1.5">Sections</p>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {SECTIONS.map((s) => {
                  const count =
                    s.id === 'weather' ? 1 : s.id === 'risk' ? risks.length : s.id === 'alerts' ? alerts.length : s.id === 'historical' ? relevantEvents.length : s.id === 'assistance' ? assistance.length + queue.length : HISTORICAL_SOURCES.length
                  return (
                    <button
                      key={s.id}
                      onClick={() => toggle(s.id)}
                      className={`flex items-start gap-2 rounded-lg border p-2 text-left transition-colors ${enabled[s.id] ? 'border-atlas-cyan/25 bg-atlas-cyan/[0.045]' : 'border-white/[0.06] bg-white/[0.02] hover:border-white/15'}`}
                      aria-pressed={enabled[s.id]}
                    >
                      <span className={`mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded border ${enabled[s.id] ? 'border-atlas-cyan bg-atlas-cyan text-[#041416]' : 'border-white/15 text-transparent'}`}>
                        <CheckSquare size={11} />
                      </span>
                      <span className="min-w-0">
                        <span className="flex items-center gap-1.5 text-[10.5px] font-medium text-slate-200">
                          <s.icon size={10} className="text-atlas-cyan/80" /> {s.label}
                          <span className="mono text-[8px] text-atlas-faint">{count}</span>
                        </span>
                        <span className="mt-0.5 block text-[8.5px] leading-relaxed text-atlas-faint">{s.description}</span>
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="rounded-lg border border-atlas-amber/20 bg-atlas-amber/[0.04] p-2.5">
              <p className="flex items-start gap-2 text-[9.5px] leading-relaxed text-[#e7bc7a]">
                <TriangleAlert size={11} className="mt-0.5 shrink-0" />
                Exported reports inherit the limitations of the underlying demonstration data. They are not official warnings and must not be presented as operational forecasts.
              </p>
            </div>
          </div>
        </Panel>

        <Panel className="xl:col-span-5">
          <PanelHeader title="Preview" eyebrow="What the briefing will contain" icon={ClipboardList} dense />
          <div className="p-3">
            <div className="rounded-lg border border-white/[0.07] bg-[#07111f]/70 p-3">
              <p className="text-[13px] font-semibold text-white">{title || 'ATLAS situational briefing'}</p>
              <p className="mt-0.5 text-[9px] text-atlas-faint">{fmtDateTime(generatedAt)} · {location.name}, {location.state}</p>
              <div className="mt-2 flex flex-wrap gap-1">
                <DataTag kind={isLive ? 'live' : 'demo'} />
                <Badge tone="violet">Uncalibrated risk</Badge>
                <Badge tone="muted">Demo report</Badge>
              </div>
              <div className="mt-3 space-y-1.5 border-t border-white/[0.06] pt-2">
                {SECTIONS.filter((s) => enabled[s.id]).map((s) => (
                  <div key={s.id} className="flex items-center gap-1.5 text-[9.5px] text-atlas-muted">
                    <s.icon size={10} className="text-atlas-cyan/70" /> {s.label}
                  </div>
                ))}
                {SECTIONS.every((s) => !enabled[s.id]) && <p className="text-[9.5px] text-atlas-amber">No sections selected.</p>}
              </div>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-2">
              <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-2">
                <p className="text-[8px] uppercase tracking-[0.1em] text-atlas-faint">Weather rows</p>
                <p className="num mt-0.5 text-[13px] font-semibold text-slate-200">{weatherRows.length}</p>
              </div>
              <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-2">
                <p className="text-[8px] uppercase tracking-[0.1em] text-atlas-faint">Risk indices</p>
                <p className="num mt-0.5 text-[13px] font-semibold text-slate-200">{risks.length}</p>
              </div>
            </div>
          </div>
          <div className="border-t border-white/[0.055] px-3 py-2 text-[8.5px] leading-relaxed text-atlas-faint">
            PDF generation happens entirely in your browser. No report content is uploaded to a server by this page.
          </div>
        </Panel>
      </div>

      <div className="mt-3">
        <Panel>
          <PanelHeader
            title="Dataset exports"
            eyebrow="CSV · one file per dataset"
            icon={FileSpreadsheet}
            tag={<DataTag kind="mixed" />}
            description="Each file includes its own columns and provenance notes. CSV values are not normalised across datasets."
          />
          <div className="divide-y divide-white/[0.05]">
            {[
              {
                id: 'weather',
                title: 'Weather — 48 hourly steps',
                detail: weather ? `${weatherRows.length} rows · ${sessionClass} · ${weather.meta?.source || 'local generator'}` : 'Weather bundle not loaded',
                icon: CloudSun,
                tag: isLive ? <DataTag kind="live" /> : <DataTag kind="demo" />,
                onExport: weatherCsv,
              },
              {
                id: 'risk',
                title: 'Hazard risk indices',
                detail: `${risks.length} hazards · 0–100 composite · input coverage included`,
                icon: ShieldAlert,
                tag: <DataTag kind="derived" />,
                onExport: riskCsv,
              },
              {
                id: 'alerts',
                title: 'Alert centre bulletins',
                detail: `${alerts.length} sample bulletins · severity, region and validity`,
                icon: Siren,
                tag: <DataTag kind="demo" />,
                onExport: alertsCsv,
              },
              {
                id: 'historical',
                title: 'Historical context events',
                detail: `${relevantEvents.length} curated events · source attribution per row`,
                icon: History,
                tag: <DataTag kind="static" />,
                onExport: historicalCsv,
              },
              {
                id: 'assistance',
                title: 'Assistance & SOS records',
                detail: `${assistance.length + queue.length} local records · demonstration statuses`,
                icon: ClipboardList,
                tag: <DataTag kind="demo" />,
                onExport: assistanceCsv,
              },
            ].map((row) => (
              <div key={row.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
                <div className="flex min-w-0 items-start gap-2.5">
                  <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-md border border-white/[0.07] bg-white/[0.03] text-atlas-cyan">
                    <row.icon size={13} />
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-[10.5px] font-medium text-slate-200">{row.title}</p>
                      {row.tag}
                    </div>
                    <p className="mt-0.5 truncate text-[8.5px] text-atlas-faint">{row.detail}</p>
                  </div>
                </div>
                <Button size="xs" variant="secondary" icon={Download} onClick={row.onExport}>
                  CSV
                </Button>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      <div className="mt-3 grid gap-3 xl:grid-cols-12">
        <Panel className="xl:col-span-7">
          <PanelHeader title="Source attribution" eyebrow="Where the report content comes from" icon={BookOpen} tag={<DataTag kind="static" />} dense />
          <div className="grid gap-2 p-3 sm:grid-cols-2">
            {[
              { name: isLive ? weather.meta?.source || 'Live weather provider' : 'Local synthetic weather generator', note: isLive ? `${weather.meta?.attribution || 'Provider response used for current/hourly/daily values.'} Current conditions are model-based, not station observations.` : 'Deterministic demonstration values. Not observations or forecasts.' },
              { name: 'ATLAS risk engine (lib/risk.js)', note: 'Rule-based weighted composite. Index only, not probability, not calibrated.' },
              { name: 'Demonstration alert catalogue', note: 'Fictional bulletins. No IMD/NDMA/CAP feed connected.' },
              ...HISTORICAL_SOURCES.slice(0, 3).map((s) => ({ name: s.name, note: s.description })),
              { name: 'OpenStreetMap', note: 'Base map tiles and attribution for map figures.' },
            ].map((s) => (
              <div key={s.name} className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-2.5">
                <p className="text-[10px] font-medium text-slate-200">{s.name}</p>
                <p className="mt-0.5 text-[8.5px] leading-relaxed text-atlas-faint">{s.note}</p>
              </div>
            ))}
          </div>
        </Panel>

        <div className="space-y-3 xl:col-span-5">
          <InfoNote variant="danger" title="Report limitations">
            {RISK_DISCLAIMER} {ALERT_DISCLAIMER}
          </InfoNote>
          <Panel>
            <PanelHeader title="Data classification key" eyebrow="Used in exports" icon={Info} dense />
            <div className="space-y-1.5 p-3">
              {[
                ['live', 'Fetched from a configured external provider. Only shown when genuinely connected.'],
                ['demo', 'Sample, synthetic or curated for this demonstration.'],
                ['derived', 'Calculated from available inputs (e.g. the risk index). Not a measurement.'],
                ['static', 'Reference material that does not change with the session.'],
              ].map(([kind, note]) => (
                <div key={kind} className="flex items-start gap-2">
                  <DataTag kind={kind} className="mt-0.5 shrink-0" />
                  <p className="text-[9px] leading-relaxed text-atlas-muted">{note}</p>
                </div>
              ))}
            </div>
          </Panel>
        </div>
      </div>

      <div className="mt-3 no-print">
        <InfoNote variant="warning" title="Before sharing a report">
          Confirm the data class on every page, keep the source attribution intact, and never present an uncalibrated index as a probability or an official forecast. Add the issuing agency&apos;s own bulletin when one exists.
        </InfoNote>
      </div>
    </div>
  )
}
