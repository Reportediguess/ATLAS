import { useEffect, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  MapPin,
  ShieldCheck,
  Sparkles,
  TriangleAlert,
  User,
  UserPlus,
  Users,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { AtlasLogo, AtlasMark } from '../components/ui/AtlasLogo'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { Field, Select, TextInput } from '../components/ui/Form'
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from '../data/demo'
import { LOCATION_CATALOGUE } from '../data/locations'
import { cn } from '../lib/utils'

const DEMO_ROLES = [
  { role: 'user', label: 'Community member', icon: User, note: 'Weather, risk, alerts, SOS and assistance requests.' },
  { role: 'volunteer', label: 'Verified volunteer', icon: Users, note: 'Volunteer desk with accept, decline and status controls.' },
  { role: 'admin', label: 'Operations admin', icon: ShieldCheck, note: 'Wider coordination view for demonstration.' },
]

function Tab({ active, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex-1 rounded-md px-3 py-2 text-[11.5px] font-medium transition-colors',
        active ? 'bg-white/[0.09] text-white' : 'text-atlas-muted hover:text-slate-200',
      )}
    >
      {children}
    </button>
  )
}

export default function Login() {
  const { login, register, demoLogin, status, notice } = useAuth()
  const { push } = useToast()
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()
  const [mode, setMode] = useState('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [name, setName] = useState('')
  const [role, setRole] = useState('user')
  const [homeLocationId, setHomeLocationId] = useState('mumbai')
  const [language, setLanguage] = useState('en')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [localNotice, setLocalNotice] = useState(null)
  const autoAttempted = useRef(false)

  const redirectTo = location.state?.from || '/app/dashboard'

  const finish = (result) => {
    if (result?.localOnly) {
      setLocalNotice('You are in a local-only demonstration session. Nothing is sent to a server, and SOS requests remain on this device.')
    }
    push({ title: 'Signed in', message: result?.localOnly ? 'Local demo session started.' : 'Connected to the ATLAS backend.', type: 'success' })
    navigate(redirectTo, { replace: true })
  }

  const submit = async (e) => {
    e.preventDefault()
    setError(null)
    setLoading(true)
    try {
      if (mode === 'signin') {
        const result = await login(email, password)
        finish(result)
      } else {
        if (password.length < 8) throw new Error('Use a password of at least 8 characters.')
        await register({ name, email, password, role, homeLocationId, language })
        push({ title: 'Account created', message: 'Welcome to ATLAS.', type: 'success' })
        navigate('/app/dashboard', { replace: true })
      }
    } catch (err) {
      setError(
        err?.message?.includes('Cannot reach')
          ? `${err.message} Demo accounts work offline — use a demo portal button below.`
          : err?.message || 'Could not sign in.',
      )
    } finally {
      setLoading(false)
    }
  }

  const useDemo = async (demoRole) => {
    setError(null)
    setLoading(true)
    try {
      const result = await demoLogin(demoRole)
      finish(result)
    } catch (err) {
      setError(err?.message || 'Demo sign-in failed.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const requested = params.get('demo')
    if (!requested || autoAttempted.current) return
    autoAttempted.current = true
    if (DEMO_ACCOUNTS[requested]) useDemo(requested)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params])

  useEffect(() => {
    if (status === 'authenticated') navigate('/app/dashboard', { replace: true })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status])

  return (
    <div className="min-h-screen bg-atlas-bg text-slate-200">
      <div className="grid min-h-screen lg:grid-cols-[1.02fr_0.98fr]">
        {/* Brand panel */}
        <div className="relative hidden flex-col justify-between overflow-hidden border-r border-white/[0.06] bg-[#050d19] p-9 lg:flex">
          <div className="pointer-events-none absolute inset-0 grid-bg opacity-70" aria-hidden="true" />
          <div className="pointer-events-none absolute -left-24 top-1/3 h-[420px] w-[420px] rounded-full bg-atlas-cyan/[0.06] blur-3xl" aria-hidden="true" />
          <div className="pointer-events-none absolute -right-20 bottom-0 h-[360px] w-[360px] rounded-full bg-atlas-violet/[0.07] blur-3xl" aria-hidden="true" />

          <div className="relative">
            <Link to="/" className="inline-flex items-center gap-2 text-[10.5px] text-atlas-muted hover:text-white">
              <ArrowLeft size={12} /> Back to overview
            </Link>
            <div className="mt-10">
              <AtlasLogo markSize={46} />
              <h1 className="mt-8 max-w-md text-[32px] font-semibold leading-[1.1] tracking-tight text-white">
                Intelligence Before Disaster.
                <span className="mt-1 block text-atlas-cyan">Preparedness Before Impact.</span>
              </h1>
              <p className="mt-4 max-w-sm text-[12.5px] leading-relaxed text-atlas-muted">
                Sign in to the demonstration command centre to explore weather intelligence, transparent hazard assessment, historical replay and the volunteer workflow.
              </p>
            </div>

            <div className="mt-8 space-y-2.5">
              {[
                ['Weather, risk and alerts in one view', Sparkles],
                ['Offline-first SOS that never fakes delivery', Lock],
                ['Separate user and volunteer portals', Users],
                ['Every data class visibly labelled', CheckCircle2],
              ].map(([text, Icon]) => (
                <div key={text} className="flex items-center gap-2.5 text-[11px] text-atlas-muted">
                  <span className="grid h-6 w-6 place-items-center rounded-md border border-atlas-cyan/15 bg-atlas-cyan/[0.05] text-atlas-cyan">
                    <Icon size={12} />
                  </span>
                  {text}
                </div>
              ))}
            </div>
          </div>

          <div className="relative rounded-lg border border-atlas-amber/15 bg-atlas-amber/[0.035] p-3">
            <p className="flex items-start gap-2 text-[10px] leading-relaxed text-[#e0b370]">
              <TriangleAlert size={12} className="mt-0.5 shrink-0" />
              Demonstration system. Sample weather, sample warnings and uncalibrated risk indices. Not an official warning service. In an emergency call 112.
            </p>
          </div>
        </div>

        {/* Form panel */}
        <div className="flex flex-col">
          <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3 lg:hidden">
            <AtlasLogo markSize={30} />
            <Link to="/" className="text-[10.5px] text-atlas-muted hover:text-white">Overview</Link>
          </div>
          <div className="flex flex-1 items-center justify-center px-4 py-8 sm:px-8">
            <div className="w-full max-w-[390px]">
              <div className="mb-5">
                <p className="label mb-1.5">Secure access</p>
                <h2 className="text-[24px] font-semibold tracking-tight text-white">
                  {mode === 'signin' ? 'Sign in to ATLAS' : 'Create an account'}
                </h2>
                <p className="mt-1 text-[11.5px] leading-relaxed text-atlas-muted">
                  {mode === 'signin'
                    ? 'Use a seeded demo account or your own registered credentials.'
                    : 'Registration requires a running backend. Use a demo portal if the backend is offline.'}
                </p>
              </div>

              <div className="mb-4 flex rounded-lg border border-white/[0.07] bg-[#06101d]/70 p-0.5" role="tablist">
                <Tab active={mode === 'signin'} onClick={() => { setMode('signin'); setError(null) }}>Sign in</Tab>
                <Tab active={mode === 'register'} onClick={() => { setMode('register'); setError(null) }}>Create account</Tab>
              </div>

              {(notice || localNotice) && (
                <div className="mb-3 flex items-start gap-2 rounded-lg border border-atlas-amber/25 bg-atlas-amber/[0.05] px-3 py-2">
                  <TriangleAlert size={13} className="mt-0.5 shrink-0 text-atlas-amber" />
                  <p className="text-[10px] leading-relaxed text-[#e3b97b]">{localNotice || notice}</p>
                </div>
              )}

              {error && (
                <div className="mb-3 flex items-start gap-2 rounded-lg border border-atlas-red/25 bg-atlas-red/[0.055] px-3 py-2" role="alert">
                  <TriangleAlert size={13} className="mt-0.5 shrink-0 text-atlas-red" />
                  <p className="text-[10px] leading-relaxed text-[#f0a0a7]">{error}</p>
                </div>
              )}

              <form onSubmit={submit} className="space-y-3">
                {mode === 'register' && (
                  <Field label="Full name" required htmlFor="name">
                    <div className="relative">
                      <User size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-atlas-faint" />
                      <TextInput id="name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" className="pl-9" autoComplete="name" />
                    </div>
                  </Field>
                )}

                <Field label="Email address" required htmlFor="email">
                  <div className="relative">
                    <Mail size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-atlas-faint" />
                    <TextInput
                      id="email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="pl-9"
                      autoComplete="email"
                    />
                  </div>
                </Field>

                <Field label="Password" required hint={mode === 'register' ? 'Minimum 8 characters' : undefined} htmlFor="password">
                  <div className="relative">
                    <KeyRound size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-atlas-faint" />
                    <TextInput
                      id="password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••••"
                      className="pl-9 pr-9"
                      autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-atlas-faint hover:text-slate-200"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff size={13} /> : <Eye size={13} />}
                    </button>
                  </div>
                </Field>

                {mode === 'register' && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label="Portal role" htmlFor="role">
                      <Select id="role" value={role} onChange={(e) => setRole(e.target.value)}>
                        <option value="user">Community member</option>
                        <option value="volunteer">Volunteer</option>
                      </Select>
                    </Field>
                    <Field label="Home location" htmlFor="home">
                      <Select id="home" value={homeLocationId} onChange={(e) => setHomeLocationId(e.target.value)}>
                        {LOCATION_CATALOGUE.map((l) => (
                          <option key={l.id} value={l.id}>{l.name}, {l.state}</option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="Response language" htmlFor="language" className="sm:col-span-2">
                      <Select id="language" value={language} onChange={(e) => setLanguage(e.target.value)}>
                        <option value="en">English</option>
                        <option value="hi">हिंदी (Hindi)</option>
                      </Select>
                    </Field>
                  </div>
                )}

                <Button type="submit" variant="primary" size="lg" className="w-full" loading={loading} iconRight={ArrowRight}>
                  {mode === 'signin' ? 'Sign in' : 'Create account'}
                </Button>
              </form>

              <div className="my-5 flex items-center gap-3">
                <span className="h-px flex-1 bg-white/[0.07]" />
                <span className="text-[9px] uppercase tracking-[0.14em] text-atlas-faint">demo portals</span>
                <span className="h-px flex-1 bg-white/[0.07]" />
              </div>

              <div className="space-y-1.5">
                {DEMO_ROLES.map((d) => (
                  <button
                    key={d.role}
                    type="button"
                    onClick={() => useDemo(d.role)}
                    disabled={loading}
                    className="group flex w-full items-center gap-3 rounded-lg border border-white/[0.07] bg-white/[0.025] px-3 py-2.5 text-left transition-colors hover:border-atlas-cyan/25 hover:bg-atlas-cyan/[0.045] disabled:opacity-50"
                  >
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-atlas-cyan/20 bg-atlas-cyan/[0.06] text-atlas-cyan">
                      <d.icon size={14} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[11px] font-medium text-slate-100">{d.label}</span>
                      <span className="block truncate text-[9px] text-atlas-faint">{d.note}</span>
                    </span>
                    {loading ? <Loader2 size={13} className="animate-spin text-atlas-faint" /> : <ArrowRight size={13} className="text-atlas-faint transition-transform group-hover:translate-x-0.5 group-hover:text-atlas-cyan" />}
                  </button>
                ))}
              </div>

              <div className="mt-4 rounded-lg border border-white/[0.07] bg-[#06101d] p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-[9px] uppercase tracking-[0.1em] text-atlas-faint">
                    <Lock size={10} /> Demo password
                  </span>
                  <Badge tone="amber">public</Badge>
                </div>
                <p className="mono mt-1 text-[11px] text-slate-200">{DEMO_PASSWORD}</p>
                <p className="mt-1 text-[9px] leading-relaxed text-atlas-faint">
                  Seeded accounts only. Demo sessions are local-only when the backend is unreachable and are clearly marked.
                </p>
              </div>

              <p className="mt-4 flex items-start gap-1.5 text-[9px] leading-relaxed text-atlas-faint">
                <ShieldCheck size={11} className="mt-0.5 shrink-0 text-atlas-cyan/70" />
                Passwords are hashed with scrypt by the FastAPI backend. Local demo sessions do not create server records. Route and role authorization is enforced server-side in production.
              </p>
            </div>
          </div>

          <div className="border-t border-white/[0.05] px-4 py-3 text-center text-[9px] text-atlas-faint">
            ATLAS AI demonstration · Not affiliated with IMD, NDMA or emergency services · Emergency: <a href="tel:112" className="text-atlas-cyan">112</a>
          </div>
        </div>
      </div>
    </div>
  )
}
