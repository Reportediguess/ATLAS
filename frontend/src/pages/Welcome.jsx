import { Link } from 'react-router-dom'
import {
  ArrowRight,
  BellRing,
  BrainCircuit,
  CheckCircle2,
  CloudSun,
  Crosshair,
  Database,
  FileText,
  Gauge,
  History,
  Layers,
  Lock,
  Map,
  Radio,
  ShieldAlert,
  Siren,
  Sparkles,
  TriangleAlert,
  Users,
  WifiOff,
} from 'lucide-react'
import { AtlasLogo, AtlasMark } from '../components/ui/AtlasLogo'
import { Badge, DataTag, StatusDot } from '../components/ui/Badge'
import { RiskGauge } from '../components/ui/Progress'
import { Sparkline } from '../components/ui/Sparkline'

const FEATURES = [
  {
    icon: CloudSun,
    title: 'Weather intelligence',
    body: 'Current conditions, 48-hour hourly guidance and a 7-day outlook with observed, forecast and estimated values kept visually distinct.',
    tag: 'demo data',
  },
  {
    icon: ShieldAlert,
    title: 'Transparent hazard index',
    body: 'Six weather-driven hazards scored 0–100 from weighted factors. Missing inputs are shown, not invented. It is never presented as a probability.',
    tag: 'uncalibrated',
  },
  {
    icon: Map,
    title: 'Geospatial command map',
    body: 'Switch between synthetic weather fields, risk zones, sample warning regions and curated historical events on an OpenStreetMap base.',
    tag: 'synthetic field',
  },
  {
    icon: History,
    title: 'Historical replay',
    body: 'Explore documented Indian disasters with timelines, reconstructed conditions, source attribution and lessons — with clear caveats.',
    tag: 'curated sources',
  },
  {
    icon: Users,
    title: 'Volunteer coordination',
    body: 'A separate volunteer portal for accepting, declining and progressing assistance requests. Role checks are enforced server-side in production.',
    tag: 'workflow',
  },
  {
    icon: Siren,
    title: 'Offline-first SOS',
    body: 'SOS records are saved in IndexedDB with their original timestamps. Status only advances after backend confirmation; nothing claims delivery while offline.',
    tag: 'IndexedDB',
  },
]

const HONESTY = [
  { icon: CheckCircle2, tone: 'text-atlas-green', text: 'Every synthetic, demo or curated value is labelled in the interface.' },
  { icon: CheckCircle2, tone: 'text-atlas-green', text: 'Risk indices expose inputs, coverage and missing data.' },
  { icon: CheckCircle2, tone: 'text-atlas-green', text: 'SOS status reflects real backend responses only.' },
  { icon: TriangleAlert, tone: 'text-atlas-amber', text: 'ATLAS is not an official warning service or an emergency dispatcher.' },
  { icon: TriangleAlert, tone: 'text-atlas-amber', text: 'Earthquakes are excluded from weather-based risk. They cannot be predicted from weather.' },
  { icon: TriangleAlert, tone: 'text-atlas-amber', text: 'Remote notification delivery cannot be guaranteed — especially offline.' },
]

export default function Welcome() {
  return (
    <div className="min-h-screen overflow-x-hidden bg-atlas-bg text-slate-200">
      <div className="pointer-events-none fixed inset-0 radial-top" aria-hidden="true" />
      <header className="relative z-20 border-b border-white/[0.06] bg-[#04080f]/70 backdrop-blur-xl">
        <div className="mx-auto flex h-[62px] max-w-[1180px] items-center justify-between px-4 sm:px-6">
          <AtlasLogo markSize={34} />
          <nav className="hidden items-center gap-6 text-[11.5px] text-atlas-muted md:flex">
            <a href="#capabilities" className="hover:text-white">Capabilities</a>
            <a href="#transparency" className="hover:text-white">Transparency</a>
            <a href="#safety" className="hover:text-white">Safety</a>
          </nav>
          <div className="flex items-center gap-2">
            <Link to="/login" className="rounded-lg px-3 py-1.5 text-[11.5px] font-medium text-atlas-muted hover:bg-white/[0.05] hover:text-white">
              Sign in
            </Link>
            <Link to="/login?demo=user" className="group inline-flex items-center gap-1.5 rounded-lg bg-atlas-blue px-3 py-1.5 text-[11.5px] font-semibold text-white shadow-[0_8px_26px_-10px_rgba(47,129,247,0.9)] hover:bg-[#4a93ff]">
              Open demo
              <ArrowRight size={13} className="transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>
        </div>
      </header>

      <main className="relative z-10">
        {/* Hero */}
        <section className="mx-auto grid max-w-[1180px] items-center gap-8 px-4 pb-12 pt-10 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:pb-20 lg:pt-16">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="cyan" dot>Disaster intelligence</Badge>
              <Badge tone="violet">Demonstration build</Badge>
              <Badge tone="amber">Not official guidance</Badge>
            </div>
            <h1 className="mt-5 text-[38px] font-semibold leading-[1.05] tracking-[-0.03em] text-white sm:text-[52px]">
              Intelligence Before Disaster.
              <span className="mt-1 block bg-gradient-to-r from-atlas-cyan via-[#6ea8ff] to-atlas-violet bg-clip-text text-transparent">
                Preparedness Before Impact.
              </span>
            </h1>
            <p className="mt-4 max-w-xl text-[13.5px] leading-relaxed text-atlas-muted">
              ATLAS AI brings weather context, transparent hazard assessment, historical replay and community response into one command centre — while being explicit about what it knows, what it estimates and what it cannot guarantee.
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-2.5">
              <Link
                to="/login?demo=user"
                className="group inline-flex h-11 items-center gap-2 rounded-lg bg-atlas-blue px-5 text-[12.5px] font-semibold text-white shadow-[0_12px_40px_-14px_rgba(47,129,247,0.95)] hover:bg-[#4a93ff]"
              >
                Enter command centre <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" />
              </Link>
              <Link to="/login?demo=volunteer" className="inline-flex h-11 items-center gap-2 rounded-lg border border-white/10 bg-white/[0.035] px-4 text-[12px] font-medium text-slate-200 hover:border-white/20 hover:bg-white/[0.06]">
                <Users size={15} className="text-atlas-cyan" /> Volunteer portal
              </Link>
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 text-[10px] text-atlas-faint">
              <span className="flex items-center gap-1.5"><WifiOff size={11} /> Works offline-first</span>
              <span className="flex items-center gap-1.5"><Database size={11} /> Demo data labelled</span>
              <span className="flex items-center gap-1.5"><Lock size={11} /> No background tracking</span>
            </div>
          </div>

          {/* Product preview */}
          <div className="relative">
            <div className="absolute -inset-6 rounded-[28px] bg-gradient-to-br from-atlas-cyan/[0.07] via-transparent to-atlas-violet/[0.07] blur-2xl" aria-hidden="true" />
            <div className="relative overflow-hidden rounded-2xl border border-white/[0.1] bg-[#071120]/90 shadow-[0_40px_100px_-40px_rgba(0,0,0,0.95)] backdrop-blur-xl">
              <div className="flex items-center justify-between border-b border-white/[0.07] px-3.5 py-2.5">
                <div className="flex items-center gap-2">
                  <AtlasMark size={24} />
                  <span className="text-[10.5px] font-semibold tracking-[0.18em] text-white">ATLAS</span>
                  <Badge tone="cyan">AI</Badge>
                </div>
                <div className="flex items-center gap-1.5">
                  <StatusDot tone="amber" pulse />
                  <span className="text-[8.5px] uppercase tracking-[0.1em] text-atlas-faint">Demo workspace</span>
                </div>
              </div>
              <div className="grid-bg p-3.5">
                <div className="grid gap-3 sm:grid-cols-[1.3fr_0.7fr]">
                  <div className="rounded-xl border border-white/[0.08] bg-[#081322]/80 p-3">
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="label-xs">Mumbai · Maharashtra</p>
                        <div className="mt-1.5 flex items-end gap-2">
                          <span className="num text-[38px] font-semibold leading-none text-white">29.4</span>
                          <span className="mb-0.5 text-xs text-atlas-muted">°C</span>
                        </div>
                        <p className="mt-1 text-[10px] text-atlas-muted">Partly cloudy · feels 34°C</p>
                      </div>
                      <CloudSun size={30} className="text-atlas-cyan/80" strokeWidth={1.5} />
                    </div>
                    <div className="mt-3 grid grid-cols-3 gap-2 border-t border-white/[0.06] pt-2.5">
                      {[
                        ['Wind', '18', 'km/h'],
                        ['Humidity', '78', '%'],
                        ['Rain 24h', '12.4', 'mm'],
                      ].map(([l, v, u]) => (
                        <div key={l}>
                          <p className="text-[8px] uppercase tracking-[0.1em] text-atlas-faint">{l}</p>
                          <p className="num mt-0.5 text-[11.5px] text-slate-200">{v}<span className="ml-0.5 text-[8px] text-atlas-faint">{u}</span></p>
                        </div>
                      ))}
                    </div>
                    <div className="mt-2 flex items-center justify-between gap-2">
                      <DataTag kind="synthetic-observation" />
                      <Sparkline values={[24, 26, 27, 26, 28, 29, 29.4, 28]} width={92} height={22} color="#2DD4E8" />
                    </div>
                  </div>
                  <div className="rounded-xl border border-atlas-amber/20 bg-atlas-amber/[0.04] p-3">
                    <p className="label-xs text-atlas-amber/90">Flood signal</p>
                    <div className="mt-1 flex justify-center">
                      <RiskGauge value={58} size={112} tone="amber" level="High" />
                    </div>
                    <p className="mt-1 text-center text-[8.5px] leading-relaxed text-atlas-faint">Composite index · not a probability</p>
                  </div>
                </div>
                <div className="mt-3 grid gap-2 sm:grid-cols-3">
                  {[
                    { icon: BellRing, label: 'Sample warning', value: 'Cyclone watch', tone: 'text-atlas-amber' },
                    { icon: Siren, label: 'SOS outbox', value: '1 pending', tone: 'text-atlas-red' },
                    { icon: Users, label: 'Volunteers', value: '8 nearby', tone: 'text-atlas-green' },
                  ].map((x) => (
                    <div key={x.label} className="flex items-center gap-2 rounded-lg border border-white/[0.06] bg-white/[0.025] px-2.5 py-2">
                      <x.icon size={13} className={x.tone} />
                      <div className="min-w-0">
                        <p className="truncate text-[8px] uppercase tracking-[0.09em] text-atlas-faint">{x.label}</p>
                        <p className="truncate text-[10px] font-medium text-slate-200">{x.value}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Capabilities */}
        <section id="capabilities" className="border-t border-white/[0.05] bg-[#050d19]/50 py-14">
          <div className="mx-auto max-w-[1180px] px-4 sm:px-6">
            <div className="max-w-2xl">
              <p className="label mb-2">Capabilities</p>
              <h2 className="text-[26px] font-semibold tracking-tight text-white">One workspace, six linked layers</h2>
              <p className="mt-2 text-[12.5px] leading-relaxed text-atlas-muted">
                Weather feeds context. Risk explains factors. History provides perspective. Alerts and volunteers coordinate response. Every module is explicit about its data class.
              </p>
            </div>
            <div className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {FEATURES.map((f) => (
                <div key={f.title} className="group rounded-xl border border-white/[0.07] bg-[#081322]/70 p-4 transition-colors hover:border-atlas-cyan/20 hover:bg-[#0a1829]/80">
                  <div className="flex items-start justify-between gap-2">
                    <span className="grid h-9 w-9 place-items-center rounded-lg border border-atlas-cyan/20 bg-atlas-cyan/[0.06] text-atlas-cyan">
                      <f.icon size={17} strokeWidth={1.8} />
                    </span>
                    <Badge tone="muted">{f.tag}</Badge>
                  </div>
                  <h3 className="mt-3 text-[13px] font-semibold text-slate-100">{f.title}</h3>
                  <p className="mt-1.5 text-[11px] leading-relaxed text-atlas-muted">{f.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Transparency */}
        <section id="transparency" className="py-14">
          <div className="mx-auto grid max-w-[1180px] gap-8 px-4 sm:px-6 lg:grid-cols-[0.9fr_1.1fr]">
            <div>
              <p className="label mb-2">Transparency by design</p>
              <h2 className="text-[26px] font-semibold tracking-tight text-white">No invented probabilities. No pretend certainty.</h2>
              <p className="mt-2 text-[12.5px] leading-relaxed text-atlas-muted">
                The interface is intentionally conservative. Where an input is missing, the product says so. Where weather is synthetic, it is tagged. Where a message has not been confirmed by a server, the status stays pending.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                <DataTag kind="demo" />
                <DataTag kind="synthetic-forecast" />
                <DataTag kind="estimate" />
                <DataTag kind="unavailable" />
                <DataTag kind="live" />
              </div>
              <div className="mt-5 rounded-lg border border-atlas-amber/20 bg-atlas-amber/[0.045] p-3">
                <p className="flex items-start gap-2 text-[10.5px] leading-relaxed text-[#e7bc7a]">
                  <Gauge size={13} className="mt-0.5 shrink-0" />
                  The ATLAS Risk Index is an uncalibrated 0–100 composite. It is not a probability, return period or official warning, and it has not been validated against observed disaster outcomes.
                </p>
              </div>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {HONESTY.map((h, i) => (
                <div key={i} className="flex items-start gap-2.5 rounded-lg border border-white/[0.07] bg-white/[0.02] p-3">
                  <h.icon size={14} className={`mt-0.5 shrink-0 ${h.tone}`} />
                  <p className="text-[10.5px] leading-relaxed text-atlas-muted">{h.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Safety / demo accounts */}
        <section id="safety" className="border-t border-white/[0.05] bg-[#050d19]/60 py-14">
          <div className="mx-auto max-w-[1180px] px-4 sm:px-6">
            <div className="grid gap-6 lg:grid-cols-[1.15fr_0.85fr]">
              <div className="rounded-2xl border border-atlas-red/20 bg-atlas-red/[0.035] p-5">
                <div className="flex items-center gap-2">
                  <Siren size={17} className="text-atlas-red" />
                  <h2 className="text-[15px] font-semibold text-white">In immediate danger, call 112</h2>
                </div>
                <p className="mt-2 text-[11.5px] leading-relaxed text-atlas-muted">
                  ATLAS cannot dispatch responders. An SOS saved offline stays on the device until connectivity returns and a backend confirms receipt. Keep the emergency number 112 available, and follow official evacuation instructions.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <a href="tel:112" className="inline-flex h-9 items-center gap-2 rounded-lg bg-atlas-red px-3.5 text-[11.5px] font-semibold text-white hover:bg-[#ff5563]">
                    <Siren size={14} /> Dial 112
                  </a>
                  <Link to="/login" className="inline-flex h-9 items-center gap-2 rounded-lg border border-white/10 bg-white/[0.035] px-3.5 text-[11.5px] text-slate-200 hover:border-white/20">
                    Explore the demo
                  </Link>
                </div>
              </div>
              <div className="rounded-2xl border border-white/[0.08] bg-[#081322]/80 p-5">
                <p className="label-xs">Demonstration accounts</p>
                <p className="mt-1 text-[10.5px] leading-relaxed text-atlas-muted">Seeded accounts for the two portals. Password: <span className="mono text-slate-200">AtlasDemo#2026</span></p>
                <div className="mt-3 space-y-1.5">
                  {[
                    ['Community member', 'demo.user@atlas.ai', Crosshair],
                    ['Verified volunteer', 'demo.volunteer@atlas.ai', Users],
                    ['Operations admin', 'demo.admin@atlas.ai', Radio],
                  ].map(([role, email, Icon]) => (
                    <div key={email} className="flex items-center gap-2.5 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-2">
                      <Icon size={13} className="text-atlas-cyan" />
                      <div className="min-w-0 flex-1">
                        <p className="text-[10px] font-medium text-slate-200">{role}</p>
                        <p className="mono truncate text-[9px] text-atlas-faint">{email}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </section>

        <footer className="border-t border-white/[0.06] py-8">
          <div className="mx-auto flex max-w-[1180px] flex-col gap-4 px-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <div className="flex items-center gap-3">
              <AtlasMark size={32} glow />
              <div>
                <p className="text-[11px] font-semibold tracking-[0.2em] text-white">ATLAS AI</p>
                <p className="mt-0.5 text-[8.5px] uppercase tracking-[0.15em] text-atlas-faint">Advanced Technology for Life-saving Assistance & Safety</p>
              </div>
            </div>
            <p className="max-w-lg text-[9.5px] leading-relaxed text-atlas-faint sm:text-right">
              Demonstration build. Weather, warnings and requests shown in the app are sample data. Historical figures are curated from public records and may be revised. Not affiliated with IMD, NDMA, CWC or INCOIS.
            </p>
          </div>
        </footer>
      </main>
    </div>
  )
}
