import { useMemo, useState } from 'react'
import {
  Activity,
  ArrowDownToLine,
  BookOpen,
  CircleHelp,
  Gauge,
  Info,
  Layers,
  ShieldAlert,
  Sparkles,
  TriangleAlert,
} from 'lucide-react'
import { PageHeader } from '../components/ui/PageHeader'
import { Panel, PanelHeader } from '../components/ui/Panel'
import { Badge, DataTag, SeverityBadge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { RiskGauge, ProgressBar, FactorBar } from '../components/ui/Progress'
import { RiskRadarChart } from '../components/charts/RiskRadar'
import { HazardIcon } from '../components/ui/HazardIcon'
import { InfoNote } from '../components/ui/EmptyState'
import { useData } from '../context/DataContext'
import { useLocation } from '../context/LocationContext'
import { useChat } from '../context/ChatContext'
import { useToast } from '../context/ToastContext'
import { HAZARDS, RISK_DISCLAIMER, EARTHQUAKE_NOTE, RISK_LEVELS } from '../data/hazards'
import { downloadBlob, fmtDateTime, toCsv } from '../lib/utils'
import { cn } from '../lib/utils'

const KIND_BY_FACTOR = {
  'synthetic-observation': 'synthetic-observation',
  synthetic: 'synthetic-observation',
  forecast: 'forecast',
  estimate: 'estimate',
  static: 'static',
  unavailable: 'unavailable',
}

function kindForFactor(kind, dataMode) {
  if (kind === 'synthetic' || kind === 'observation') {
    return dataMode === 'live' ? 'live-current' : 'synthetic-observation'
  }
  if (kind === 'forecast') {
    return dataMode === 'live' ? 'forecast' : 'synthetic-forecast'
  }
  return KIND_BY_FACTOR[kind] || 'demo'
}

export default function Risk() {
  const { risks, topRisk, weather, loading, dataMode } = useData()
  const { location } = useLocation()
  const { openPanel } = useChat()
  const { push } = useToast()
  const [hazardId, setHazardId] = useState('flood')

  const selected = useMemo(() => risks.find((r) => r.hazard === hazardId) || risks[0] || null, [risks, hazardId])
  const annualEvents = useMemo(() => {
    if (!risks.length) return 0
    return risks.filter((r) => r.index >= 45).length
  }, [risks])

  const exportAssessment = () => {
    if (!selected) return
    const rows = selected.factors.map((f) => ({
      hazard: selected.hazardLabel,
      factor: f.label,
      value: f.display,
      score: f.available ? f.score : '',
      weight: f.weight,
      contribution: f.contribution,
      dataClass: f.kind,
      source: f.source,
      available: f.available ? 'yes' : 'no',
    }))
    const csv = toCsv(rows, [
      { key: 'hazard', label: 'Hazard' },
      { key: 'factor', label: 'Factor' },
      { key: 'value', label: 'Raw value' },
      { key: 'score', label: 'Factor score (/100)' },
      { key: 'weight', label: 'Weight' },
      { key: 'contribution', label: 'Contribution' },
      { key: 'dataClass', label: 'Data class' },
      { key: 'source', label: 'Source' },
      { key: 'available', label: 'Available' },
    ])
    const header = [
      `ATLAS AI — composite hazard index (NOT a probability)`,
      `Location: ${location?.name}, ${location?.state}`,
      `Generated: ${selected.generatedAt}`,
      `Index: ${selected.index}/100 (${selected.level.label})`,
      `Coverage: ${selected.coveragePct}%`,
      `Methodology: ${selected.methodology}`,
      `Disclaimer: ${selected.disclaimer}`,
      '',
    ].join('\n')
    downloadBlob(`atlas-risk-${hazardId}-${new Date().toISOString().slice(0, 10)}.csv`, `${header}${csv}`, 'text/csv;charset=utf-8')
    push({ title: 'Risk assessment exported', message: 'The CSV states that the index is not a probability.', type: 'success' })
  }

  if (loading && !risks.length) {
    return (
      <div>
        <PageHeader eyebrow="Risk workspace" title="Disaster risk" description="Computing transparent hazard indices from the demonstration weather bundle…" />
        <Panel className="p-6"><p className="animate-pulse text-xs text-atlas-muted">Computing rule-based factors…</p></Panel>
      </div>
    )
  }

  if (!selected) {
    return (
      <div>
        <PageHeader eyebrow="Risk workspace" title="Disaster risk" />
        <InfoNote variant="danger" title="No assessment available">A weather bundle is required to compute hazard factors.</InfoNote>
      </div>
    )
  }

  return (
    <div>
      <PageHeader
        eyebrow="Risk workspace · transparent composite"
        title="Disaster risk"
        description={`Rule-based, uncalibrated hazard indices for ${location?.name}. Each score exposes its factors, weights, coverage and missing inputs. It is not a probability and never an official warning.`}
        tags={<><DataTag kind="estimate" /><Badge tone="violet">Not probability</Badge><Badge tone="amber">Uncalibrated</Badge></>}
        actions={
          <>
            <Button size="sm" variant="secondary" icon={Sparkles} onClick={() => openPanel(`Explain the ${selected.hazardLabel.toLowerCase()} risk assessment for ${location?.name}, including missing inputs and limitations.`)}>
              Explain
            </Button>
            <Button size="sm" variant="secondary" icon={ArrowDownToLine} onClick={exportAssessment}>Export CSV</Button>
          </>
        }
      />

      {/* Hazard selector */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
        {risks.map((r) => {
          const active = r.hazard === selected.hazard
          return (
            <button
              key={r.hazard}
              onClick={() => setHazardId(r.hazard)}
              className={cn(
                'relative overflow-hidden rounded-xl border p-2.5 text-left transition-colors',
                active ? 'border-atlas-cyan/35 bg-atlas-cyan/[0.07]' : 'border-white/[0.07] bg-[#081322]/70 hover:border-white/15 hover:bg-[#0a1829]',
              )}
              aria-pressed={active}
            >
              <div className="flex items-center justify-between gap-2">
                <HazardIcon name={r.hazard} size={14} className={active ? 'text-atlas-cyan' : 'text-atlas-faint'} />
                <span className="num text-[13px] font-semibold text-white">{r.index}<span className="text-[8px] text-atlas-faint">/100</span></span>
              </div>
              <p className="mt-1.5 text-[10.5px] font-medium text-slate-200">{r.hazardLabel}</p>
              <div className="mt-1"><ProgressBar value={r.index} tone={r.level.tone === 'cyan' ? 'cyan' : r.level.tone} height="h-1" /></div>
              <p className="mt-1 text-[8px] uppercase tracking-[0.08em] text-atlas-faint">{r.level.label} · {r.coveragePct}% coverage</p>
            </button>
          )
        })}
      </div>

      <div className="mt-3 grid gap-3 xl:grid-cols-12">
        {/* Main assessment */}
        <Panel className="xl:col-span-7">
          <PanelHeader
            title={`${selected.hazardLabel} index`}
            eyebrow="ATLAS composite · 0–100"
            icon={ShieldAlert}
            tag={<DataTag kind="estimate" />}
            description="Weighted rule-based composite renormalised over available inputs. No probability is implied."
            actions={<Badge tone="violet">v0.9</Badge>}
          />
          <div className="p-4">
            <div className="flex flex-wrap items-center gap-5">
              <RiskGauge value={selected.index} tone={selected.level.tone} level={selected.level.label} size={196} caption="Index / 100, not a percentage chance" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-[16px] font-semibold text-white">{selected.headline}</h3>
                  <SeverityBadge severity={selected.level.label === 'Low' ? 'green' : selected.level.label === 'Moderate' ? 'yellow' : selected.level.label === 'High' ? 'orange' : 'red'} />
                </div>
                <p className="mt-2 text-[11px] leading-relaxed text-atlas-muted">{selected.summary}</p>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-2">
                    <p className="text-[8px] uppercase tracking-[0.1em] text-atlas-faint">Input coverage</p>
                    <p className="num mt-0.5 text-[15px] font-semibold text-white">{selected.coveragePct}%</p>
                    <p className="text-[8px] text-atlas-faint">Missing factors excluded, not imputed</p>
                  </div>
                  <div className="rounded-lg border border-white/[0.06] bg-white/[0.02] p-2">
                    <p className="text-[8px] uppercase tracking-[0.1em] text-atlas-faint">Confidence</p>
                    <p className="mt-0.5 text-[13px] font-semibold text-atlas-amber">{selected.confidence.level}</p>
                    <p className="text-[8px] leading-tight text-atlas-faint">Provisional, from coverage and proxy reliance</p>
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <Badge tone="cyan">{selected.assessmentPeriod.hours}h assessment window</Badge>
                  <Badge tone="muted">Calibrated: no</Badge>
                  <Badge tone="muted">Operational: no</Badge>
                </div>
              </div>
            </div>

            <div className="mt-4 border-t border-white/[0.06] pt-3">
              <p className="label-xs mb-1">Why this score</p>
              <div className="space-y-0.5">
                {selected.reasons.map((reason, i) => (
                  <p key={i} className="flex items-start gap-2 text-[10px] leading-relaxed text-atlas-muted">
                    <span className="mt-[6px] h-1 w-1 shrink-0 rounded-full bg-atlas-cyan/60" />
                    {reason}
                  </p>
                ))}
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-[#06101d] px-2.5 py-2">
              <p className="text-[8.5px] text-atlas-faint">
                Generated {fmtDateTime(selected.generatedAt)} · {selected.dataFreshness ? `input ${fmtDateTime(selected.dataFreshness)}` : 'input time unknown'}
              </p>
              <button onClick={() => openPanel(`Why is the ${selected.hazardLabel.toLowerCase()} index ${selected.index}/100 here, and what data is missing?`)} className="flex items-center gap-1 text-[9px] text-atlas-cyan hover:underline">
                <Sparkles size={10} /> Ask about this score
              </button>
            </div>
          </div>
        </Panel>

        {/* Radar */}
        <Panel className="xl:col-span-5">
          <PanelHeader title="Factor profile" eyebrow="Available inputs only" icon={Gauge} tag={<DataTag kind="estimate" />} dense />
          <div className="p-2">
            <RiskRadarChart factors={selected.factors} height={242} hex={selected.level.tone === 'green' ? '#2FBF71' : selected.level.tone === 'cyan' ? '#2DD4E8' : selected.level.tone === 'amber' ? '#F5A524' : selected.level.tone === 'red' ? '#F04452' : '#8B7CF6'} />
          </div>
          <div className="grid grid-cols-2 gap-1.5 border-t border-white/[0.055] p-3">
            {RISK_LEVELS.map((l) => (
              <div key={l.label} className="flex items-center gap-1.5 text-[8.5px] text-atlas-faint">
                <span className={cn('h-1.5 w-1.5 rounded-full', l.label === 'Low' ? 'bg-atlas-green' : l.label === 'Moderate' ? 'bg-atlas-cyan' : l.label === 'High' ? 'bg-atlas-amber' : l.label === 'Severe' ? 'bg-atlas-red' : 'bg-atlas-violet')} />
                {l.label} ≤ {l.max}
              </div>
            ))}
          </div>
        </Panel>

        {/* Factor table */}
        <Panel className="xl:col-span-8">
          <PanelHeader title="Factor transparency" eyebrow="Weight, score, source and availability" icon={Layers} tag={<DataTag kind="mixed" />} description="The index is the weighted average of available factor scores, renormalised over the available weight. Unavailable factors are shown rather than filled in." />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-left">
              <thead>
                <tr className="border-b border-white/[0.06] text-[8.5px] uppercase tracking-[0.08em] text-atlas-faint">
                  <th className="px-3 py-2 font-semibold">Factor</th>
                  <th className="px-2 py-2 font-semibold">Raw value</th>
                  <th className="px-2 py-2 text-right font-semibold">Score</th>
                  <th className="px-2 py-2 text-right font-semibold">Weight</th>
                  <th className="px-2 py-2 text-right font-semibold">Contribution</th>
                  <th className="px-3 py-2 font-semibold">Class / source</th>
                </tr>
              </thead>
              <tbody>
                {selected.factors.map((f) => (
                  <tr key={f.key} className={cn('border-b border-white/[0.04] text-[10px]', !f.available && 'bg-atlas-red/[0.02]')}>
                    <td className="px-3 py-2">
                      <p className="font-medium text-slate-200">{f.label}</p>
                      <p className="text-[8.5px] leading-tight text-atlas-faint">{f.group}</p>
                    </td>
                    <td className="px-2 py-2 text-atlas-muted">{f.available ? f.display : <span className="text-atlas-amber/80">Unavailable</span>}</td>
                    <td className="num px-2 py-2 text-right text-slate-200">{f.available ? `${f.score}/100` : '—'}</td>
                    <td className="num px-2 py-2 text-right text-atlas-muted">{Math.round(f.weight * 100)}%</td>
                    <td className="num px-2 py-2 text-right text-atlas-muted">{f.available ? `${f.contribution}%` : '—'}</td>
                    <td className="px-3 py-2">
                      <div className="flex flex-wrap items-center gap-1">
                        <DataTag kind={kindForFactor(f.kind, dataMode)} />
                        <span className="text-[8px] text-atlas-faint">{f.source}</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="border-t border-white/[0.055] px-3 py-2">
            <p className="text-[8.5px] leading-relaxed text-atlas-faint">
              Contribution is the share of the available-weight total; it does not sum to 100% when factors are missing. Weights are fixed for the demonstration and have not been learned or calibrated.
            </p>
          </div>
        </Panel>

        {/* Drivers + missing */}
        <div className="space-y-3 xl:col-span-4">
          <Panel>
            <PanelHeader title="Top available drivers" eyebrow="Ordered by weighted score" icon={Activity} dense />
            <div className="px-3 py-2">
              {selected.drivers.map((f) => (
                <FactorBar key={f.key} label={f.label} value={f.display} score={f.score} weight={f.weight} tone={f.score > 66 ? 'amber' : 'cyan'} note={f.note} />
              ))}
            </div>
          </Panel>
          <Panel>
            <PanelHeader title="Missing inputs" eyebrow="Not imputed" icon={CircleHelp} tag={<DataTag kind="unavailable" />} dense />
            <div className="p-3">
              {selected.missingInputs.length === 0 ? (
                <p className="text-[10px] text-atlas-muted">All defined inputs were available for this hazard. This does not make the index calibrated or official.</p>
              ) : (
                <div className="space-y-2">
                  {selected.missingInputs.map((m) => (
                    <div key={m.label} className="rounded-lg border border-atlas-amber/15 bg-atlas-amber/[0.03] p-2">
                      <p className="text-[10px] font-medium text-[#e5bc78]">{m.label}</p>
                      <p className="mt-0.5 text-[8.5px] leading-relaxed text-atlas-faint">{m.note}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </Panel>
          <Panel>
            <PanelHeader title="What this does not mean" eyebrow="Interpretation guardrails" icon={TriangleAlert} dense />
            <div className="space-y-1.5 p-3 text-[9.5px] leading-relaxed text-atlas-muted">
              <p>• It is not the probability of a disaster.</p>
              <p>• It is not an official warning or evacuation instruction.</p>
              <p>• It does not model exposure, vulnerability, buildings or population.</p>
              <p>• A low score does not guarantee safety.</p>
              <p>• It is not validated against observed outcomes.</p>
            </div>
          </Panel>
        </div>

        {/* Comparison + methodology */}
        <Panel className="xl:col-span-7">
          <PanelHeader title="All hazards at a glance" eyebrow="Same location · same available inputs" icon={ShieldAlert} tag={<DataTag kind="estimate" />} dense />
          <div className="space-y-2 p-3">
            {[...risks].sort((a, b) => b.index - a.index).map((r) => (
              <button key={r.hazard} onClick={() => setHazardId(r.hazard)} className="flex w-full items-center gap-2 rounded-md px-1 py-1 text-left hover:bg-white/[0.025]">
                <HazardIcon name={r.hazard} size={13} className="w-4 shrink-0 text-atlas-faint" />
                <span className="w-[76px] shrink-0 text-[10px] text-slate-300">{r.hazardLabel}</span>
                <div className="flex-1"><ProgressBar value={r.index} tone={r.level.tone} height="h-1.5" /></div>
                <span className="num w-12 shrink-0 text-right text-[10px] text-slate-200">{r.index}/100</span>
                <span className="w-12 shrink-0 text-right text-[8px] uppercase text-atlas-faint">{r.level.label}</span>
                <span className="hidden w-16 shrink-0 text-right text-[8px] text-atlas-faint sm:block">{r.coveragePct}% data</span>
              </button>
            ))}
          </div>
          <div className="border-t border-white/[0.055] px-3 py-2 text-[8.5px] text-atlas-faint">
            {annualEvents} of {risks.length} hazards currently score ≥ 45 on the uncalibrated index. This count is a demonstration metric, not an event forecast.
          </div>
        </Panel>

        <Panel className="xl:col-span-5">
          <PanelHeader title="Methodology" eyebrow="How the index is built" icon={BookOpen} dense />
          <div className="p-3 text-[10px] leading-relaxed text-atlas-muted">
            <ol className="list-decimal space-y-1.5 pl-4">
              <li>Each hazard defines a fixed set of factors and weights.</li>
              <li>Each available factor is mapped to a 0–100 score by a transparent linear ramp.</li>
              <li>The index is the weighted mean of available scores, divided by the available weight.</li>
              <li>Missing factors reduce coverage; they are never replaced with invented data.</li>
              <li>Confidence is a provisional label from coverage and proxy reliance — not statistical confidence.</li>
            </ol>
            <div className="mt-2 rounded-lg border border-atlas-amber/15 bg-atlas-amber/[0.035] p-2 text-[9px] text-[#e0b370]">
              {RISK_DISCLAIMER}
            </div>
          </div>
        </Panel>

        {/* Earthquake */}
        <Panel className="xl:col-span-12">
          <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-atlas-amber/25 bg-atlas-amber/[0.06] text-atlas-amber">
              <Activity size={18} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-[13px] font-semibold text-white">Earthquakes are deliberately excluded</h3>
                <Badge tone="amber">Not weather-driven</Badge>
              </div>
              <p className="mt-1 text-[10.5px] leading-relaxed text-atlas-muted">{EARTHQUAKE_NOTE}</p>
            </div>
            <a href="https://seismo.gov.in/" target="_blank" rel="noreferrer" className="shrink-0 text-[9.5px] text-atlas-cyan hover:underline">
              National Center for Seismology ↗
            </a>
          </div>
        </Panel>
      </div>

      <div className="mt-3">
        <InfoNote variant="warning" title="Limitations and official guidance">
          {selected.limitations.join(' ')} The ATLAS index has no operational standing. For warnings, follow the India Meteorological Department, NDMA, Central Water Commission, INCOIS and your district administration. For a life-threatening emergency, call 112.
        </InfoNote>
      </div>
    </div>
  )
}
