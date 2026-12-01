import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowUp,
  Bot,
  Check,
  ChevronRight,
  Copy,
  History,
  Languages,
  MessageSquarePlus,
  Plus,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Trash2,
  TriangleAlert,
  User,
  Waves,
  X,
} from 'lucide-react'
import { PageHeader } from '../components/ui/PageHeader'
import { Panel, PanelHeader } from '../components/ui/Panel'
import { Badge, DataTag } from '../components/ui/Badge'
import { Button, IconButton } from '../components/ui/Button'
import { ConfirmDialog } from '../components/ui/Modal'
import { SegmentedField } from '../components/ui/Form'
import { InfoNote } from '../components/ui/EmptyState'
import { AtlasMark } from '../components/ui/AtlasLogo'
import { useChat } from '../context/ChatContext'
import { useData } from '../context/DataContext'
import { useLocation } from '../context/LocationContext'
import { useSettings } from '../context/SettingsContext'
import { useToast } from '../context/ToastContext'
import { cn, copyText, relativeTime } from '../lib/utils'

const PROMPTS_EN = [
  'Why is flood risk elevated here?',
  'Explain this risk assessment',
  'Compare rainfall with historical events',
  'What precautions should I take during a cyclone?',
  'What does this wind speed indicate?',
  'How does the SOS module behave offline?',
]

const PROMPTS_HI = [
  'यहाँ बाढ़ का जोखिम क्यों बढ़ा है?',
  'इस जोखिम आकलन को समझाएं',
  'बारिश की ऐतिहासिक घटनाओं से तुलना करें',
  'चक्रवात में क्या सावधानियाँ रखें?',
  'हवा की गति का क्या अर्थ है?',
  'ऑफ़लाइन SOS कैसे काम करता है?',
]

function Message({ message, onSuggestion, onCopy, copiedId }) {
  const isUser = message.role === 'user'
  return (
    <div className={cn('flex gap-2.5', isUser ? 'justify-end' : 'justify-start')}>
      {!isUser && (
        <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-atlas-cyan/20 bg-atlas-cyan/[0.07]">
          <AtlasMark size={16} />
        </span>
      )}
      <div className={cn('max-w-[86%] min-w-0', isUser && 'flex flex-col items-end')}>
        <div
          className={cn(
            'rounded-xl border px-3 py-2.5',
            isUser ? 'border-atlas-blue/25 bg-atlas-blue/[0.12]' : 'border-white/[0.07] bg-[#07111f]/85',
          )}
        >
          <p className="whitespace-pre-line text-[11.5px] leading-relaxed text-slate-200">{message.content}</p>
        </div>
        {!isUser && (
          <div className="mt-1 flex flex-wrap items-center gap-1.5">
            <span className="flex items-center gap-1 text-[8px] text-atlas-faint">
              <Bot size={9} /> {message.engineLabel || (message.isGenerative ? 'Generative model' : 'Rule-based assistant')}
            </span>
            {message.usedFallback && <Badge tone="amber">Local fallback</Badge>}
            {message.isGenerative ? <Badge tone="violet">Generative</Badge> : <Badge tone="muted">Not generative AI</Badge>}
            <button
              onClick={() => onCopy(message)}
              className="rounded p-0.5 text-atlas-faint transition-colors hover:text-atlas-cyan"
              aria-label="Copy assistant response"
            >
              {copiedId === message.id ? <Check size={10} /> : <Copy size={10} />}
            </button>
          </div>
        )}
        {!isUser && message.suggestions?.length > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-1">
            {message.suggestions.slice(0, 4).map((s) => (
              <button
                key={s}
                onClick={() => onSuggestion(s)}
                className="rounded-full border border-white/[0.08] bg-white/[0.025] px-2 py-1 text-left text-[9px] text-atlas-muted transition-colors hover:border-atlas-cyan/25 hover:text-atlas-cyan"
              >
                {s}
              </button>
            ))}
          </div>
        )}
        {!isUser && message.disclaimer && (
          <p className="mt-1 max-w-md text-[8px] leading-relaxed text-atlas-faint">{message.disclaimer}</p>
        )}
        <span className="mt-0.5 text-[8px] text-atlas-faint">{relativeTime(message.at)}</span>
      </div>
      {isUser && (
        <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-white/[0.09] bg-white/[0.04] text-atlas-muted">
          <User size={13} />
        </span>
      )}
    </div>
  )
}

export default function Assistant() {
  const { messages, send, pending, startNew, conversations, activeId, selectConversation, deleteConversation, clearAll, lastEngine, buildContext } = useChat()
  const { weather, risks, alerts, topRisk, dataMode, connection } = useData()
  const { location } = useLocation()
  const { isHindi, setLanguage } = useSettings()
  const { push } = useToast()

  const [input, setInput] = useState('')
  const [copiedId, setCopiedId] = useState(null)
  const [confirmClear, setConfirmClear] = useState(false)
  const scroller = useRef(null)
  const prompts = isHindi ? PROMPTS_HI : PROMPTS_EN

  useEffect(() => {
    const el = scroller.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages.length, pending])

  const canSend = input.trim().length > 0 && !pending

  const submit = async (text) => {
    const value = String(text ?? input).trim()
    if (!value || pending) return
    setInput('')
    await send({
      message: value,
      language: isHindi ? 'hi' : 'en',
      context: buildContext(location, weather, risks, alerts),
    })
  }

  const onKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      submit()
    }
  }

  const copy = async (message) => {
    const ok = await copyText(message.content)
    if (ok) {
      setCopiedId(message.id)
      setTimeout(() => setCopiedId(null), 1600)
    } else {
      push({ title: 'Copy failed', message: 'Select the text manually instead.', type: 'error' })
    }
  }

  const engine = lastEngine || null
  const activeConversation = conversations.find((c) => c.id === activeId) || null

  const contextItems = useMemo(
    () => [
      { label: 'Location', value: `${location.name}, ${location.state}`, icon: Waves },
      { label: 'Weather', value: weather?.current ? `${weather.current.tempC} °C · ${weather.current.rainfallMm} mm · ${weather.current.condition}` : 'Loading…', icon: Sparkles },
      { label: 'Top index', value: topRisk ? `${topRisk.hazardLabel} ${topRisk.index}/100` : 'Computing…', icon: ShieldAlert },
      { label: 'Bulletins', value: `${alerts.length} sample`, icon: TriangleAlert },
    ],
    [location, weather, topRisk, alerts.length],
  )

  return (
    <div>
      <PageHeader
        eyebrow="ATLAS assistant · contextual"
        title="Ask ATLAS"
        description="A context-grounded demonstration assistant. It explains the data on screen and offline safety guidance; it does not predict earthquakes, issue official warnings or contact responders."
        tags={
          <>
            <Badge tone={engine?.isGenerative ? 'violet' : 'cyan'} dot>
              {engine ? engine.engineLabel : 'Rule-based demo engine'}
            </Badge>
            <DataTag kind="demo" />
            <Badge tone="amber">Not official advice</Badge>
          </>
        }
        actions={
          <>
            <SegmentedField
              size="sm"
              value={isHindi ? 'hi' : 'en'}
              onChange={(v) => setLanguage(v)}
              options={[
                { value: 'en', label: 'EN' },
                { value: 'hi', label: 'हिं' },
              ]}
              className="w-[104px]"
            />
            <Button size="sm" variant="secondary" icon={MessageSquarePlus} onClick={() => { startNew(); push({ title: 'New conversation', message: 'Previous conversations remain in local history.', type: 'info' }) }}>
              New chat
            </Button>
          </>
        }
      />

      <div className="grid gap-3 xl:grid-cols-12">
        <Panel className="flex min-h-[560px] flex-col xl:col-span-8 xl:min-h-[640px]">
          <PanelHeader
            title={activeConversation?.title && activeConversation.title !== 'New conversation' ? activeConversation.title : 'New conversation'}
            eyebrow="Grounded on the selected location & current session"
            icon={Sparkles}
            tag={<DataTag kind="demo" />}
            actions={
              messages.length > 0 ? (
                <span className="text-[9px] text-atlas-faint">{messages.length} messages</span>
              ) : null
            }
            dense
          />

          <div ref={scroller} className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3 sm:p-4" aria-live="polite">
            {messages.length === 0 && (
              <div className="flex h-full flex-col items-center justify-center py-6 text-center">
                <span className="grid h-14 w-14 place-items-center rounded-2xl border border-atlas-cyan/20 bg-atlas-cyan/[0.06]">
                  <AtlasMark size={30} glow />
                </span>
                <h2 className="mt-3 text-[15px] font-semibold text-white">What would you like to understand?</h2>
                <p className="mt-1 max-w-md text-[10.5px] leading-relaxed text-atlas-muted">
                  Ask about the weather on screen, a hazard index, historical context or offline safety steps. Answers are generated from a deterministic rule set over the current demonstration data — not a live generative model unless the backend reports one.
                </p>
                <div className="mt-4 grid w-full max-w-lg gap-1.5 sm:grid-cols-2">
                  {prompts.map((p) => (
                    <button
                      key={p}
                      onClick={() => submit(p)}
                      className="flex items-start gap-2 rounded-lg border border-white/[0.07] bg-white/[0.025] px-2.5 py-2 text-left text-[10px] leading-relaxed text-atlas-muted transition-colors hover:border-atlas-cyan/25 hover:bg-atlas-cyan/[0.04] hover:text-slate-200"
                    >
                      <ChevronRight size={11} className="mt-0.5 shrink-0 text-atlas-cyan/70" />
                      {p}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((m) => (
              <Message key={m.id} message={m} onSuggestion={submit} onCopy={copy} copiedId={copiedId} />
            ))}

            {pending && (
              <div className="flex gap-2.5">
                <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-lg border border-atlas-cyan/20 bg-atlas-cyan/[0.07]">
                  <AtlasMark size={16} />
                </span>
                <div className="flex items-center gap-2 rounded-xl border border-white/[0.07] bg-[#07111f]/85 px-3 py-2.5">
                  <span className="flex gap-1">
                    <span className="h-1 w-1 animate-bounce rounded-full bg-atlas-cyan [animation-delay:0ms]" />
                    <span className="h-1 w-1 animate-bounce rounded-full bg-atlas-cyan [animation-delay:120ms]" />
                    <span className="h-1 w-1 animate-bounce rounded-full bg-atlas-cyan [animation-delay:240ms]" />
                  </span>
                  <span className="text-[10px] text-atlas-muted">Consulting the demonstration context…</span>
                </div>
              </div>
            )}
          </div>

          <div className="border-t border-white/[0.055] p-2.5 sm:p-3">
            <div className="flex items-end gap-2 rounded-xl border border-white/[0.09] bg-[#050f1c] p-1.5 focus-within:border-atlas-cyan/35">
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={onKeyDown}
                rows={2}
                maxLength={1200}
                placeholder={isHindi ? 'मौसम, जोखिम या सुरक्षा के बारे में पूछें…' : 'Ask about weather, risk, history or safety…'}
                className="max-h-32 min-h-[44px] flex-1 resize-none bg-transparent px-2 py-1.5 text-[12px] leading-relaxed text-slate-100 placeholder:text-atlas-faint focus:outline-none"
                aria-label="Message the ATLAS assistant"
              />
              <Button
                size="sm"
                variant="primary"
                icon={ArrowUp}
                onClick={() => submit()}
                disabled={!canSend}
                loading={pending}
                className="mb-0.5"
              >
                Send
              </Button>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center justify-between gap-1.5 px-1">
              <p className="text-[8.5px] leading-relaxed text-atlas-faint">
                Enter to send · Shift + Enter for a new line. Answers may be incomplete or wrong.
              </p>
              <button
                onClick={() => startNew()}
                className="flex items-center gap-1 text-[8.5px] text-atlas-faint hover:text-atlas-cyan"
              >
                <Plus size={9} /> Clear composer
              </button>
            </div>
          </div>
        </Panel>

        <div className="space-y-3 xl:col-span-4">
          <Panel>
            <PanelHeader title="What the answer uses" eyebrow="Context sent with each question" icon={Sparkles} dense />
            <div className="space-y-1.5 p-3">
              {contextItems.map((c) => (
                <div key={c.label} className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-1.5">
                  <span className="flex items-center gap-1.5 text-[8.5px] uppercase tracking-[0.08em] text-atlas-faint"><c.icon size={9} /> {c.label}</span>
                  <span className="truncate text-right text-[9.5px] text-slate-200">{c.value}</span>
                </div>
              ))}
              <p className="pt-1 text-[8.5px] leading-relaxed text-atlas-faint">
                Precise coordinates are deliberately not sent to the assistant. Only the place name, summarised weather and risk values are included.
              </p>
            </div>
          </Panel>

          <Panel>
            <PanelHeader title="Engine disclosure" eyebrow="Be clear about what this is" icon={Bot} dense />
            <div className="space-y-2 p-3 text-[9.5px] leading-relaxed text-atlas-muted">
              <p>
                <span className="font-semibold text-slate-200">Default:</span> a deterministic rule-based responder over the local demonstration data. It is not a generative AI model.
              </p>
              <p>
                <span className="font-semibold text-slate-200">If a backend is configured:</span> the API may connect a generative model. The interface switches the engine label only when the backend reports it, and never hides a rule-based fallback.
              </p>
              <p>
                The assistant does not have live IMD warnings, river gauges or emergency dispatch access. It cannot send an SOS, contact a volunteer or guarantee that anyone will respond.
              </p>
              <div className="flex flex-wrap gap-1 pt-1">
                <Badge tone="muted">No real embeddings</Badge>
                <Badge tone="muted">No live warnings</Badge>
                <Badge tone="muted">No dispatch</Badge>
              </div>
            </div>
            <div className="border-t border-white/[0.055] px-3 py-2">
              <p className="flex items-start gap-1.5 text-[8.5px] leading-relaxed text-atlas-amber/80">
                <TriangleAlert size={10} className="mt-0.5 shrink-0" />
                For real decisions use IMD, NDMA, CWC and your district administration. In immediate danger call 112.
              </p>
            </div>
          </Panel>

          <Panel>
            <PanelHeader
              title="Conversation history"
              eyebrow="Stored in this browser"
              icon={History}
              dense
              actions={conversations.length > 0 ? <IconButton label="Clear all conversations" size="sm" variant="danger" onClick={() => setConfirmClear(true)}><Trash2 size={12} /></IconButton> : null}
            />
            {conversations.length === 0 ? (
              <p className="p-3 text-[9.5px] text-atlas-muted">No saved conversations yet. Your chats stay in this browser and are not synced.</p>
            ) : (
              <div className="max-h-[230px] divide-y divide-white/[0.045] overflow-y-auto">
                {conversations.map((c) => (
                  <div key={c.id} className={cn('group flex items-center gap-1 px-2 py-1.5', c.id === activeId ? 'bg-atlas-cyan/[0.05]' : 'hover:bg-white/[0.025]')}>
                    <button onClick={() => selectConversation(c.id)} className="min-w-0 flex-1 text-left">
                      <p className={cn('truncate text-[9.5px]', c.id === activeId ? 'font-medium text-slate-100' : 'text-atlas-muted')}>{c.title}</p>
                      <p className="text-[8px] text-atlas-faint">{c.messages.length} messages · {relativeTime(c.updatedAt)}</p>
                    </button>
                    <button onClick={() => deleteConversation(c.id)} className="rounded p-1 text-atlas-faint opacity-0 transition-opacity hover:text-atlas-red group-hover:opacity-100" aria-label="Delete conversation">
                      <X size={10} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </Panel>

          <InfoNote variant="info" title="Sample questions">
            <div className="mt-1 flex flex-wrap gap-1">
              {prompts.slice(0, 4).map((p) => (
                <button key={p} onClick={() => submit(p)} className="rounded border border-white/[0.08] bg-white/[0.03] px-1.5 py-0.5 text-left text-[8.5px] text-atlas-muted hover:border-atlas-cyan/25 hover:text-atlas-cyan">
                  {p}
                </button>
              ))}
            </div>
          </InfoNote>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-[9px] text-atlas-faint">
          <Languages size={10} /> Assistant language: {isHindi ? 'हिन्दी' : 'English'} · interface translation is partial
        </p>
        <p className="flex items-center gap-1.5 text-[9px] text-atlas-faint">
          <RotateCcw size={9} /> Session: {dataMode === 'live' && connection === 'online' ? 'live weather provider' : 'demonstration data'}
        </p>
      </div>

      <ConfirmDialog
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        onConfirm={() => { clearAll(); setConfirmClear(false); push({ title: 'Conversations cleared', message: 'Chat history was removed from this browser.', type: 'success' }) }}
        title="Clear all conversations?"
        description="Every saved ATLAS assistant conversation will be deleted from this browser."
        confirmLabel="Clear history"
        tone="danger"
      >
        <p className="text-[11px] leading-relaxed text-atlas-muted">This cannot be undone. Export anything you need first.</p>
      </ConfirmDialog>
    </div>
  )
}
