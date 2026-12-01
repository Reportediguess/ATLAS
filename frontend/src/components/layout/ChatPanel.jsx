import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowUp,
  Bot,
  Check,
  ChevronLeft,
  Clock3,
  Copy,
  Expand,
  History,
  Languages,
  MessageSquarePlus,
  Plus,
  Sparkles,
  Trash2,
  TriangleAlert,
  X,
} from 'lucide-react'
import { AtlasMark } from '../ui/AtlasLogo'
import { Badge, DataTag, StatusDot } from '../ui/Badge'
import { IconButton } from '../ui/Button'
import { useChat } from '../../context/ChatContext'
import { useData } from '../../context/DataContext'
import { useLocation } from '../../context/LocationContext'
import { useSettings } from '../../context/SettingsContext'
import { useToast } from '../../context/ToastContext'
import { cn, copyText, relativeTime } from '../../lib/utils'

const PROMPTS_EN = [
  'Why is flood risk elevated here?',
  'Compare rainfall with historical events',
  'What precautions should I take during a cyclone?',
  'Explain this risk assessment',
]
const PROMPTS_HI = ['यहाँ बाढ़ का जोखिम क्यों बढ़ा है?', 'बारिश की ऐतिहासिक तुलना करें', 'चक्रवात में क्या सावधानी रखें?', 'इस जोखिम आकलन को समझाएं']

function RichText({ text }) {
  const blocks = String(text || '').split(/\n\n+/)
  return (
    <div className="space-y-2">
      {blocks.map((block, bi) => {
        const lines = block.split('\n')
        return (
          <div key={bi} className="space-y-1">
            {lines.map((line, li) => {
              const trimmed = line.trim()
              if (!trimmed) return null
              const isBullet = trimmed.startsWith('•') || /^\d+\.\s/.test(trimmed)
              const content = isBullet ? trimmed.replace(/^•\s?/, '').replace(/^(\d+)\.\s/, '$1. ') : trimmed
              const parts = content.split(/(\*\*[^*]+\*\*)/g)
              return (
                <p key={li} className={cn('text-[11px] leading-[1.65] text-slate-300', isBullet && 'flex gap-1.5 pl-0.5')}>
                  {isBullet && <span className="mt-[5px] h-1 w-1 shrink-0 rounded-full bg-atlas-cyan/60" />}
                  <span>
                    {parts.map((part, pi) =>
                      part.startsWith('**') && part.endsWith('**') ? (
                        <strong key={pi} className="font-semibold text-slate-100">
                          {part.slice(2, -2)}
                        </strong>
                      ) : (
                        <span key={pi}>{part}</span>
                      ),
                    )}
                  </span>
                </p>
              )
            })}
          </div>
        )
      })}
    </div>
  )
}

function TypingDots() {
  return (
    <div className="flex items-center gap-1 rounded-lg border border-white/[0.06] bg-white/[0.03] px-3 py-2.5" aria-label="ATLAS AI is composing a response">
      {[0, 1, 2].map((i) => (
        <span key={i} className="h-1.5 w-1.5 animate-bounce rounded-full bg-atlas-cyan/70" style={{ animationDelay: `${i * 140}ms` }} />
      ))}
      <span className="ml-1.5 text-[9px] text-atlas-faint">grounding response…</span>
    </div>
  )
}

export function ChatPanel() {
  const {
    panelOpen,
    closePanel,
    active,
    messages,
    pending,
    send,
    startNew,
    conversations,
    selectConversation,
    deleteConversation,
    seed,
    setSeed,
    buildContext,
    togglePanel,
  } = useChat()
  const { location } = useLocation()
  const { weather, risks, topRisk, alerts, dataMode, loading } = useData()
  const { settings, setLanguage } = useSettings()
  const { push } = useToast()
  const hindi = settings.language === 'hi'
  const [input, setInput] = useState('')
  const [historyOpen, setHistoryOpen] = useState(false)
  const [copiedId, setCopiedId] = useState(null)
  const [isMobile, setIsMobile] = useState(() => (typeof window !== 'undefined' ? window.innerWidth < 1280 : false))
  const scrollRef = useRef(null)
  const inputRef = useRef(null)
  const lastSeed = useRef(null)

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 1280)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  useEffect(() => {
    if (!panelOpen) return
    const timer = setTimeout(() => {
      scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
    }, 60)
    return () => clearTimeout(timer)
  }, [messages, pending, panelOpen])

  useEffect(() => {
    if (panelOpen && !isMobile) setTimeout(() => inputRef.current?.focus(), 200)
  }, [panelOpen, isMobile])

  useEffect(() => {
    if (panelOpen && isMobile) {
      document.body.style.overflow = 'hidden'
      return () => {
        document.body.style.overflow = ''
      }
    }
    return undefined
  }, [panelOpen, isMobile])

  useEffect(() => {
    if (!seed || !panelOpen || seed.id === lastSeed.current) return
    if (loading || !weather) return
    lastSeed.current = seed.id
    const question = seed.question
    setSeed(null)
    send({ message: question, language: settings.language, context: buildContext(location, weather, risks, alerts) })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seed, panelOpen, loading, weather])

  const context = useMemo(() => ({ location, weather, risks, topRisk, alerts, dataMode }), [location, weather, risks, topRisk, alerts, dataMode])

  const submit = (text) => {
    const message = String(text || input).trim()
    if (!message || pending) return
    setInput('')
    send({ message, language: settings.language, context: buildContext(location, weather, risks, alerts) })
    setHistoryOpen(false)
  }

  const onKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      submit()
    }
  }

  const copyMessage = async (m) => {
    const ok = await copyText(m.content)
    if (ok) {
      setCopiedId(m.id)
      setTimeout(() => setCopiedId(null), 1600)
    } else {
      push({ title: 'Could not copy', type: 'error' })
    }
  }

  if (!panelOpen) return null

  const lastAssistant = [...messages].reverse().find((m) => m.role === 'assistant')
  const prompts = hindi ? PROMPTS_HI : PROMPTS_EN

  const panel = (
    <aside
      className={cn(
        'z-[90] flex flex-col overflow-hidden border-white/[0.07] bg-[#050d19] shadow-[-20px_0_60px_-30px_rgba(0,0,0,0.9)]',
        isMobile ? 'fixed inset-0 animate-slide-in' : 'fixed bottom-0 right-0 top-[57px] w-[370px] border-l animate-slide-in',
      )}
      aria-label="ATLAS AI assistant"
    >
      {/* Header */}
      <div className="flex h-[52px] shrink-0 items-center gap-2.5 border-b border-white/[0.06] px-3">
        <span className="grid h-7 w-7 place-items-center rounded-lg border border-atlas-cyan/25 bg-atlas-cyan/[0.08] text-atlas-cyan shadow-[0_0_18px_-4px_rgba(45,212,232,0.45)]">
          <Sparkles size={14} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <p className="text-[11.5px] font-semibold text-white">ATLAS AI</p>
            {lastAssistant ? (
              <Badge tone={lastAssistant.engine === 'llm' ? 'green' : 'violet'}>{lastAssistant.engine === 'llm' ? 'LLM connected' : 'Rule-based demo'}</Badge>
            ) : (
              <Badge tone="violet">Demo engine</Badge>
            )}
          </div>
          <p className="text-[8.5px] uppercase tracking-[0.1em] text-atlas-faint">Context-aware assistant</p>
        </div>
        <IconButton label="Conversation history" size="sm" onClick={() => setHistoryOpen((v) => !v)}>
          <History size={14} />
        </IconButton>
        <IconButton label="New conversation" size="sm" onClick={startNew}>
          <MessageSquarePlus size={14} />
        </IconButton>
        {isMobile ? (
          <IconButton label="Close assistant" size="sm" onClick={closePanel}>
            <X size={15} />
          </IconButton>
        ) : (
          <IconButton label="Collapse assistant" size="sm" onClick={closePanel}>
            <ChevronLeft size={15} />
          </IconButton>
        )}
      </div>

      {/* Context strip */}
      <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto border-b border-white/[0.05] bg-white/[0.015] px-3 py-1.5 no-scrollbar">
        <span className="chip shrink-0 !text-[8px]">
          <span className="h-1 w-1 rounded-full bg-atlas-cyan" /> {location?.name}
        </span>
        <DataTag kind={dataMode} />
        {topRisk && (
          <span className="chip shrink-0 !text-[8px]">
            {topRisk.hazardLabel} {topRisk.index}/100
          </span>
        )}
        <button onClick={() => setLanguage(hindi ? 'en' : 'hi')} className="chip ml-auto shrink-0 !text-[8px] hover:text-atlas-cyan" title="Switch response language">
          <Languages size={9} /> {hindi ? 'हिंदी' : 'EN'}
        </button>
      </div>

      {historyOpen && (
        <div className="absolute inset-x-0 top-[104px] z-20 max-h-[55%] overflow-y-auto border-b border-white/[0.08] bg-[#091423]/98 p-2 shadow-2xl backdrop-blur-xl">
          <div className="flex items-center justify-between px-1 pb-1.5">
            <p className="label-xs">Conversation history</p>
            <button onClick={startNew} className="flex items-center gap-1 text-[9px] text-atlas-cyan hover:underline">
              <Plus size={10} /> New
            </button>
          </div>
          {conversations.length === 0 ? (
            <p className="px-1 py-3 text-[10px] text-atlas-faint">No saved conversations yet.</p>
          ) : (
            conversations.map((c) => (
              <div key={c.id} className={cn('group flex items-center gap-1 rounded-md px-1.5 py-1.5', active?.id === c.id ? 'bg-atlas-cyan/[0.08]' : 'hover:bg-white/[0.04]')}>
                <button onClick={() => { selectConversation(c.id); setHistoryOpen(false) }} className="min-w-0 flex-1 text-left">
                  <p className="truncate text-[10px] text-slate-200">{c.title}</p>
                  <p className="text-[8px] text-atlas-faint">{c.messages.length} messages · {relativeTime(c.updatedAt)}</p>
                </button>
                <button onClick={() => deleteConversation(c.id)} className="rounded p-1 text-atlas-faint opacity-0 hover:text-atlas-red group-hover:opacity-100" aria-label="Delete conversation">
                  <Trash2 size={11} />
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {/* Messages */}
      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
        {messages.length === 0 ? (
          <div className="animate-fade-in">
            <div className="relative overflow-hidden rounded-xl border border-atlas-cyan/15 bg-gradient-to-br from-atlas-cyan/[0.06] to-atlas-violet/[0.04] p-3.5">
              <div className="flex items-center gap-2">
                <AtlasMark size={30} />
                <div>
                  <p className="text-[12px] font-semibold text-white">Good to have you here.</p>
                  <p className="text-[9px] text-atlas-faint">I can explain the dashboard, not replace official warnings.</p>
                </div>
              </div>
              <p className="mt-2.5 text-[10.5px] leading-relaxed text-atlas-muted">
                I&apos;m grounded in the selected location&apos;s <span className="text-slate-200">demonstration weather</span>, hazard indices and sample bulletins. Ask me to explain values, compare with historical events, or walk through preparedness guidance.
              </p>
              <div className="mt-2 flex items-center gap-1.5">
                <DataTag kind={dataMode} />
                <span className="flex items-center gap-1 text-[8px] text-atlas-faint"><StatusDot tone="violet" /> No precise coordinates sent</span>
              </div>
            </div>
            <p className="label-xs mt-4">Suggested questions</p>
            <div className="mt-1.5 space-y-1.5">
              {prompts.map((p) => (
                <button
                  key={p}
                  onClick={() => submit(p)}
                  className="group flex w-full items-center gap-2 rounded-lg border border-white/[0.07] bg-white/[0.025] px-2.5 py-2 text-left text-[10.5px] text-atlas-muted transition-colors hover:border-atlas-cyan/25 hover:bg-atlas-cyan/[0.04] hover:text-slate-200"
                >
                  <Sparkles size={11} className="shrink-0 text-atlas-faint group-hover:text-atlas-cyan" />
                  <span className="flex-1">{p}</span>
                  <ArrowUp size={10} className="rotate-45 text-atlas-faint opacity-0 transition-opacity group-hover:opacity-100" />
                </button>
              ))}
            </div>
            <p className="mt-3 flex items-start gap-1.5 text-[8.5px] leading-relaxed text-atlas-faint">
              <TriangleAlert size={10} className="mt-0.5 shrink-0 text-atlas-amber/70" />
              Rule-based demonstration assistant unless a backend LLM is configured. Responses can be wrong and are not official warnings.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {messages.map((m) =>
              m.role === 'user' ? (
                <div key={m.id} className="flex justify-end">
                  <div className="max-w-[88%] rounded-lg rounded-br-sm border border-atlas-blue/20 bg-atlas-blue/[0.1] px-2.5 py-2">
                    <p className="whitespace-pre-wrap text-[11px] leading-relaxed text-slate-200">{m.content}</p>
                  </div>
                </div>
              ) : (
                <div key={m.id} className="flex items-start gap-2">
                  <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md border border-atlas-cyan/20 bg-atlas-cyan/[0.07] text-atlas-cyan">
                    <Bot size={12} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="rounded-lg rounded-tl-sm border border-white/[0.07] bg-[#081524]/80 px-2.5 py-2">
                      <RichText text={m.content} />
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <span className={cn('text-[8px] uppercase tracking-[0.08em]', m.engine === 'llm' ? 'text-atlas-green' : 'text-atlas-violet')}>
                        {m.engine === 'llm' ? 'LLM · grounded' : 'Demo reasoning engine'}
                      </span>
                      <span className="text-[8px] text-atlas-faint">·</span>
                      <button onClick={() => copyMessage(m)} className="flex items-center gap-0.5 text-[8px] text-atlas-faint hover:text-atlas-cyan">
                        {copiedId === m.id ? <Check size={9} /> : <Copy size={9} />} {copiedId === m.id ? 'Copied' : 'Copy'}
                      </button>
                      {m.usedFallback && <span className="text-[8px] text-atlas-amber/80">· local fallback</span>}
                    </div>
                  </div>
                </div>
              ),
            )}
            {pending && (
              <div className="flex items-start gap-2">
                <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md border border-atlas-cyan/20 bg-atlas-cyan/[0.07] text-atlas-cyan">
                  <Bot size={12} />
                </span>
                <TypingDots />
              </div>
            )}
            {!pending && lastAssistant?.suggestions?.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pl-8">
                {lastAssistant.suggestions.slice(0, 3).map((s) => (
                  <button key={s} onClick={() => submit(s)} className="rounded-full border border-white/[0.08] bg-white/[0.025] px-2 py-1 text-[8.5px] text-atlas-muted hover:border-atlas-cyan/25 hover:text-atlas-cyan">
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Composer */}
      <div className="shrink-0 border-t border-white/[0.06] bg-[#060f1c] p-2.5">
        <div className="rounded-lg border border-white/[0.1] bg-[#081322] transition-colors focus-within:border-atlas-cyan/30">
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKeyDown}
            rows={2}
            placeholder={hindi ? 'मौसम, जोखिम या तैयारी के बारे में पूछें…' : 'Ask about weather, risk or preparedness…'}
            className="max-h-28 min-h-[46px] w-full resize-none bg-transparent px-2.5 pt-2 text-[11px] leading-relaxed text-slate-100 placeholder:text-atlas-faint focus:outline-none"
            aria-label="Message ATLAS AI"
          />
          <div className="flex items-center justify-between px-2 pb-1.5">
            <div className="flex items-center gap-1.5">
              <button onClick={() => setLanguage(hindi ? 'en' : 'hi')} className="rounded px-1 py-0.5 text-[8.5px] font-medium text-atlas-faint hover:bg-white/5 hover:text-atlas-cyan">
                {hindi ? 'हिंदी → EN' : 'EN → हिंदी'}
              </button>
              <span className="text-[8px] text-atlas-faint">· demo context</span>
            </div>
            <button
              onClick={() => submit()}
              disabled={!input.trim() || pending}
              className="grid h-6 w-6 place-items-center rounded-md bg-atlas-cyan text-[#041416] transition-opacity disabled:opacity-30"
              aria-label="Send message"
            >
              <ArrowUp size={13} strokeWidth={2.4} />
            </button>
          </div>
        </div>
        <p className="mt-1.5 px-0.5 text-[8px] leading-relaxed text-atlas-faint">
          Not a substitute for IMD/NDMA warnings or emergency services. In immediate danger call <a href="tel:112" className="text-atlas-cyan">112</a>.
        </p>
      </div>
    </aside>
  )

  if (!isMobile) return panel

  return (
    <>
      <div className="fixed inset-0 z-[85] bg-[#02060d]/70 backdrop-blur-sm" onClick={closePanel} aria-hidden="true" />
      {panel}
    </>
  )
}
