import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../lib/api'
import { safeJsonParse } from '../lib/utils'
import { useAuth } from './AuthContext'
import { useBrowserModel } from '../lib/useBrowserModel'
import {
  BROWSER_MODEL_LABEL,
  BROWSER_MODEL_PROVIDER,
  generateBrowserReply,
  getBrowserModelSnapshot,
  loadBrowserModel,
} from '../lib/webllm'
import { browserSuggestions, buildBrowserMessages, resolveSystemPrompt } from '../lib/webllmPrompt'
import {
  backendProviderConfigured,
  browserModelEligible,
} from '../lib/assistantStatus'

const ASSISTANT_DISCLAIMER =
  'ATLAS assistant answers are generated for a demonstration interface and may be incomplete or wrong. ' +
  'They are not official warnings or emergency advice. Follow IMD, NDMA, CWC and district authorities; ' +
  'call 112 in immediate danger.'

function browserResponseLabel(precision) {
  return `Browser model (${BROWSER_MODEL_LABEL}${precision ? ` · ${precision}` : ''} · WebGPU browser)`
}

const ChatContext = createContext(null)
const STORAGE_KEY = 'atlas.chat.v3'
const MAX_CONVERSATIONS = 8
const MAX_MESSAGES = 60
const MAX_HISTORY = 12

function loadState() {
  const saved = safeJsonParse(localStorage.getItem(STORAGE_KEY), null)
  const conversations = Array.isArray(saved?.conversations)
    ? saved.conversations
        .filter((c) => c && typeof c.id === 'string' && Array.isArray(c.messages))
        .map((c) => ({ ...c, messages: c.messages.filter((m) => m && m.role && m.content !== undefined) }))
    : []
  return {
    conversations,
    activeId: saved?.activeId && conversations.some((c) => c.id === saved.activeId) ? saved.activeId : null,
  }
}

function newConversation() {
  const now = new Date().toISOString()
  return {
    id: `conv-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    title: 'New conversation',
    createdAt: now,
    updatedAt: now,
    messages: [],
  }
}

function detectLanguage(text, requested) {
  if (/[\u0900-\u097F]/.test(String(text || ''))) return 'hi'
  return requested === 'hi' ? 'hi' : 'en'
}

/**
 * Keep the newest turns that fit the backend's history budget. The backend
 * also trims, but doing it here avoids a pointless 413 on a long conversation.
 */
function boundedHistory(messages, maxChars = 12000) {
  const out = []
  let total = 0
  for (let index = messages.length - 1; index >= 0 && out.length < MAX_HISTORY; index -= 1) {
    const message = messages[index]
    if (!message || (message.role !== 'user' && message.role !== 'assistant')) continue
    const content = String(message.content || '').slice(0, 2000)
    if (!content) continue
    if (total + content.length > maxChars) break
    out.unshift({ role: message.role, content })
    total += content.length
  }
  return out
}

function summarizeRisks(risks = []) {
  return risks
    .slice()
    .sort((a, b) => b.index - a.index)
    .slice(0, 4)
    .map((r) => {
      const factors = (r.drivers || []).map((f) => ({
        label: f.label,
        display: f.display,
        score: f.score,
        weight: f.weight,
        available: f.available,
      }))
      return {
        hazard: r.hazard,
        hazardLabel: r.hazardLabel,
        index: r.index,
        level: { label: r.level?.label || r.levelLabel || '—' },
        levelLabel: r.level?.label || r.levelLabel || '—',
        coveragePct: r.coveragePct,
        confidence: r.confidence?.level,
        isProbability: false,
        drivers: factors.slice(0, 3),
        topFactors: factors.slice(0, 3),
        factors,
        missingInputs: (r.missingInputs || []).map((m) => m.label),
        summary: r.summary,
      }
    })
}

function summarizeWeather(weather) {
  if (!weather) return null
  const c = weather.current
  return {
    dataMode: weather.meta?.dataMode || 'demo',
    isSynthetic: Boolean(weather.meta?.isSynthetic),
    observedAt: weather.meta?.observedAt,
    current: {
      tempC: c.tempC,
      feelsLikeC: c.feelsLikeC,
      condition: c.condition,
      windKph: c.windKph,
      windDirCompass: c.windDirCompass,
      gustKph: c.gustKph,
      humidityPct: c.humidityPct,
      pressureHpa: c.pressureHpa,
      rainfallMm: c.rainfallMm,
      precipProbPct: c.precipProbPct,
      cloudCoverPct: c.cloudCoverPct,
      visibilityKm: c.visibilityKm,
      soilMoisture: c.soilMoisture,
      capeJkg: c.capeJkg,
    },
    next24hRainMm: Math.round((weather.hourly || []).slice(0, 24).reduce((a, h) => a + h.rainfallMm, 0) * 10) / 10,
    forecast: (weather.daily || []).slice(0, 3).map((d) => ({ date: d.date, minC: d.minC, maxC: d.maxC, rainfallMm: d.rainfallMm })),
  }
}

export function ChatProvider({ children }) {
  const { token } = useAuth()
  const browserModel = useBrowserModel()
  const [state, setState] = useState(loadState)
  const [panelOpen, setPanelOpen] = useState(() => (typeof window !== 'undefined' ? window.innerWidth >= 1280 : true))
  const [pending, setPending] = useState(false)
  const [streamingId, setStreamingId] = useState(null)
  const [error, setError] = useState(null)
  const [seed, setSeed] = useState(null)
  const [lastEngine, setLastEngine] = useState(null)
  const [engineStatus, setEngineStatus] = useState(null)
  const [online, setOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true))
  const pendingRef = useRef(false)
  const abortRef = useRef(null)
  const streamBufferRef = useRef('')
  const lastRequestRef = useRef(null)

  useEffect(() => {
    // Streaming updates state on every token; debounce the local write so the
    // main thread is not serialising the whole conversation dozens of times.
    const timer = setTimeout(() => {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    }, 350)
    return () => clearTimeout(timer)
  }, [state])

  useEffect(() => {
    const onOnline = () => setOnline(true)
    const onOffline = () => setOnline(false)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  const refreshStatus = useCallback(async () => {
    try {
      const status = await api.aiStatus()
      setEngineStatus({
        ...status,
        reachable: status.reachable !== false,
        backendReachable: true,
        statusUnavailable: false,
      })
      return status
    } catch {
      // The AI status endpoint can fail while the backend itself is healthy.
      // Probe /api/health so the chat UI never calls a reachable backend
      // "unreachable" just because no model is configured or /api/ai/status is
      // missing on this deployment.
      let backendReachable = false
      try {
        const health = await api.health()
        backendReachable = String(health?.status || '').toLowerCase() === 'ok'
      } catch {
        backendReachable = false
      }
      setEngineStatus((previous) =>
        previous
          ? {
              ...previous,
              isGenerative: false,
              reachable: null,
              backendReachable,
              statusUnavailable: true,
              engineLabel: previous.providerConfigured ? 'Model status unavailable' : 'Offline knowledge mode',
            }
          : {
              engine: 'offline-knowledge',
              engineLabel: backendReachable
                ? 'Offline knowledge mode (AI status unavailable)'
                : 'Offline knowledge mode (backend unreachable)',
              isGenerative: false,
              providerConfigured: false,
              offlineMode: true,
              reachable: null,
              backendReachable,
              statusUnavailable: true,
              streaming: false,
              tools: false,
            },
      )
      return null
    }
  }, [])

  useEffect(() => {
    refreshStatus()
  }, [refreshStatus, token])

  const active = useMemo(
    () => state.conversations.find((c) => c.id === state.activeId) || null,
    [state.conversations, state.activeId],
  )
  const messages = active?.messages || []

  const patchAssistant = useCallback((conversationId, messageId, patch) => {
    setState((prev) => ({
      ...prev,
      conversations: prev.conversations.map((c) =>
        c.id === conversationId
          ? {
              ...c,
              updatedAt: new Date().toISOString(),
              messages: c.messages.map((m) => (m.id === messageId ? { ...m, ...patch } : m)),
            }
          : c,
      ),
    }))
  }, [])

  const finishPending = useCallback(() => {
    pendingRef.current = false
    setPending(false)
    setStreamingId(null)
    abortRef.current = null
    streamBufferRef.current = ''
  }, [])

  const stop = useCallback(() => {
    if (!pendingRef.current) return
    abortRef.current?.abort()
    const request = lastRequestRef.current
    if (request?.assistantId) {
      patchAssistant(request.conversationId, request.assistantId, {
        content: streamBufferRef.current || 'Generation stopped before any text arrived.',
        streaming: false,
        stopped: true,
      })
    }
    finishPending()
  }, [finishPending, patchAssistant])

  const startNew = useCallback(() => {
    if (pendingRef.current) stop()
    const conv = newConversation()
    setState((prev) => ({
      conversations: [conv, ...prev.conversations].slice(0, MAX_CONVERSATIONS),
      activeId: conv.id,
    }))
    setSeed(null)
    setError(null)
    return conv
  }, [stop])

  const selectConversation = useCallback(
    (id) => {
      if (pendingRef.current) stop()
      setState((prev) => ({ ...prev, activeId: id }))
      setError(null)
    },
    [stop],
  )

  const deleteConversation = useCallback(
    (id) => {
      if (pendingRef.current) stop()
      setState((prev) => {
        const conversations = prev.conversations.filter((c) => c.id !== id)
        return { conversations, activeId: prev.activeId === id ? conversations[0]?.id || null : prev.activeId }
      })
    },
    [stop],
  )

  const clearAll = useCallback(() => {
    if (pendingRef.current) stop()
    setState({ conversations: [], activeId: null })
    setError(null)
  }, [stop])

  const openPanel = useCallback((question = null) => {
    setPanelOpen(true)
    if (question) setSeed({ id: Date.now(), question })
  }, [])

  const closePanel = useCallback(() => setPanelOpen(false), [])
  const togglePanel = useCallback(() => setPanelOpen((v) => !v), [])

  const finalise = useCallback(
    (conversationId, assistantId, data, { local = false } = {}) => {
      const engine = data.engine || (local ? 'local-fallback' : 'offline-knowledge')
      const assistantMessage = {
        content: data.reply || data.content || '',
        engine,
        engineLabel: data.engineLabel || (local ? 'Local rule-based fallback' : 'Offline knowledge mode'),
        isGenerative: Boolean(data.isGenerative),
        suggestions: data.suggestions || [],
        disclaimer: data.disclaimer,
        usedFallback: Boolean(data.usedFallback || local),
        sources: data.sources || [],
        toolsUsed: data.toolsUsed || [],
        notice: data.notice || null,
        provider: data.provider || null,
        model: data.model || null,
        offline: data.offline ?? !data.isGenerative,
        streaming: false,
        error: null,
      }
      patchAssistant(conversationId, assistantId, assistantMessage)
      setLastEngine({
        engine,
        engineLabel: assistantMessage.engineLabel,
        isGenerative: assistantMessage.isGenerative,
        provider: assistantMessage.provider,
        model: data.model,
      })
    },
    [patchAssistant],
  )

  const send = useCallback(
    async ({ message, language = 'en', context = {}, skipUser = false, historyOverride = null }) => {
      const text = String(message || '').trim()
      if (!text || pendingRef.current) return

      pendingRef.current = true
      setPending(true)
      setError(null)

      const effectiveLanguage = detectLanguage(text, language)
      const current = state.conversations.find((c) => c.id === state.activeId)
      const conversation = current || newConversation()
      const conversationId = conversation.id
      const now = new Date().toISOString()
      const userMessage = {
        id: `m-${Date.now()}-u`,
        role: 'user',
        content: text,
        at: now,
        language: effectiveLanguage,
        // Keep the sanitised dashboard context with the turn so Regenerate
        // still works after a reload. buildContext already removes precise
        // coordinates and private fields.
        context,
      }
      const assistantId = `m-${Date.now()}-a`

      const history = boundedHistory(
        historyOverride || (conversation.messages || []),
      )

      setState((prev) => {
        let conversations = [...prev.conversations]
        if (!conversations.some((c) => c.id === conversationId)) {
          conversations = [{ ...conversation, messages: [] }, ...conversations].slice(0, MAX_CONVERSATIONS)
        }
        conversations = conversations.map((c) => {
          if (c.id !== conversationId) return c
          const nextMessages = skipUser ? [...c.messages] : [...c.messages, userMessage]
          nextMessages.push({
            id: assistantId,
            role: 'assistant',
            content: '',
            at: new Date().toISOString(),
            engine: engineStatus?.engine,
            engineLabel: engineStatus?.engineLabel,
            isGenerative: Boolean(engineStatus?.isGenerative),
            suggestions: [],
            streaming: true,
          })
          return {
            ...c,
            title: c.messages.length === 0 && !skipUser ? text.slice(0, 46) : c.title,
            updatedAt: now,
            messages: nextMessages.slice(-MAX_MESSAGES),
          }
        })
        return { conversations, activeId: conversationId }
      })

      setStreamingId(assistantId)
      streamBufferRef.current = ''
      lastRequestRef.current = { message: text, language: effectiveLanguage, context, conversationId, assistantId }

      const controller = new AbortController()
      abortRef.current = controller

      const payload = {
        message: text,
        language: effectiveLanguage,
        context,
        history,
        conversationId,
      }

      /** Stream from the ATLAS backend (configured provider or offline knowledge). */
      const runBackend = async ({ browserFailureNotice = null } = {}) => {
        let accumulated = ''
        let meta = {}
        let donePayload = null
        let streamError = null
        const tools = []

        const withBrowserNotice = (data) => {
          if (!browserFailureNotice) return data
          const existing = data.notice ? ` ${data.notice}` : ''
          return {
            ...data,
            notice: `Browser model unavailable: ${browserFailureNotice}${existing}`,
          }
        }

        try {
          await api.chatStream(payload, {
            token,
            signal: controller.signal,
            onEvent: (type, data) => {
              if (type === 'meta') {
                meta = { ...meta, ...data }
                patchAssistant(conversationId, assistantId, {
                  engine: data.engine,
                  engineLabel: data.engineLabel,
                  isGenerative: Boolean(data.isGenerative),
                  provider: data.provider || null,
                  model: data.model || null,
                  sources: data.sources || [],
                  notice: browserFailureNotice || data.notice || null,
                  offline: data.offline ?? !data.isGenerative,
                })
              } else if (type === 'delta') {
                accumulated += data.text || ''
                streamBufferRef.current = accumulated
                patchAssistant(conversationId, assistantId, { content: accumulated, streaming: true })
              } else if (type === 'tool') {
                if (data.status === 'done' && data.summary) {
                  tools.push(data.summary)
                  patchAssistant(conversationId, assistantId, { toolsUsed: [...tools] })
                }
              } else if (type === 'error') {
                streamError = data.message || 'The assistant stream stopped.'
                setError({ message: streamError, canRetry: true })
              } else if (type === 'done') {
                donePayload = data
                if (!accumulated && data.reply) {
                  accumulated = data.reply
                  streamBufferRef.current = accumulated
                }
              }
            },
          })
        } catch (err) {
          if (controller.signal.aborted || err?.name === 'AbortError') return
          // Streaming failed. Try the non-streaming endpoint once, but never
          // replace a configured model with a canned local answer.
          try {
            const data = await api.chat(payload, token)
            donePayload = data
            accumulated = data.reply || accumulated
          } catch (fallbackError) {
            if (controller.signal.aborted) return
            const message =
              fallbackError?.message ||
              'The assistant backend could not reach the configured model. No fallback answer was generated.'
            patchAssistant(conversationId, assistantId, {
              content: message,
              streaming: false,
              error: true,
              usedFallback: false,
              engine: 'unavailable',
              engineLabel: 'No model answer generated',
              isGenerative: false,
              notice: browserFailureNotice || undefined,
            })
            setError({ message, canRetry: true })
            return
          }
        }

        if (controller.signal.aborted) return

        if (streamError) {
          // Keep any tokens the model actually produced; never fabricate a reply.
          patchAssistant(conversationId, assistantId, {
            content: accumulated || streamError,
            streaming: false,
            error: !accumulated,
            notice: [browserFailureNotice, accumulated ? streamError : null].filter(Boolean).join(' ') || undefined,
          })
          return
        }

        if (donePayload) {
          finalise(conversationId, assistantId, withBrowserNotice(donePayload))
        } else if (accumulated) {
          finalise(conversationId, assistantId, withBrowserNotice({ ...meta, reply: accumulated }))
        } else {
          // The stream closed without a usable answer. Be honest rather than blank.
          setError({ message: 'The assistant did not return an answer. Please retry.', canRetry: true })
          patchAssistant(conversationId, assistantId, {
            content: 'The assistant did not return an answer. Please retry.',
            streaming: false,
            error: true,
            notice: browserFailureNotice || undefined,
          })
        }
      }

      /** Run the in-browser WebLLM model with retrieval from the backend. */
      const runBrowser = async () => {
        let retrieval = { sources: [], passages: [] }
        let retrievalError = null
        try {
          const result = await api.aiRetrieve(text, 4, token)
          retrieval = {
            sources: Array.isArray(result?.sources) ? result.sources : [],
            passages: Array.isArray(result?.passages) ? result.passages : [],
          }
        } catch (err) {
          if (controller.signal.aborted) throw new DOMException('Generation stopped.', 'AbortError')
          retrievalError = err?.message || 'Knowledge retrieval failed.'
        }
        if (controller.signal.aborted) throw new DOMException('Generation stopped.', 'AbortError')

        const systemPrompt = await resolveSystemPrompt()
        if (controller.signal.aborted) throw new DOMException('Generation stopped.', 'AbortError')

        const { messages } = buildBrowserMessages({
          systemPrompt,
          context,
          passages: retrieval.passages,
          history,
          message: text,
          language: effectiveLanguage,
        })

        const snapshot = getBrowserModelSnapshot()
        const retrievalNotice = retrievalError
          ? `Knowledge retrieval was unavailable (${retrievalError}); the browser model answered without retrieved references.`
          : null
        patchAssistant(conversationId, assistantId, {
          engine: 'webllm',
          engineLabel: browserResponseLabel(snapshot.precision),
          isGenerative: true,
          provider: BROWSER_MODEL_PROVIDER,
          model: snapshot.modelId || BROWSER_MODEL_LABEL,
          sources: retrieval.sources,
          notice: retrievalNotice,
          offline: false,
        })

        let latestSnapshot = snapshot
        const result = await generateBrowserReply({
          messages,
          signal: controller.signal,
          onDelta: (_delta, full) => {
            streamBufferRef.current = full
            patchAssistant(conversationId, assistantId, { content: full, streaming: true })
          },
        })
        latestSnapshot = getBrowserModelSnapshot()
        if (controller.signal.aborted) throw new DOMException('Generation stopped.', 'AbortError')

        finalise(conversationId, assistantId, {
          reply: result.text,
          engine: 'webllm',
          engineLabel: browserResponseLabel(result.precision || latestSnapshot.precision),
          isGenerative: true,
          provider: BROWSER_MODEL_PROVIDER,
          model: result.modelId || latestSnapshot.modelId || BROWSER_MODEL_LABEL,
          suggestions: browserSuggestions(effectiveLanguage),
          disclaimer: ASSISTANT_DISCLAIMER,
          usedFallback: false,
          language: effectiveLanguage,
          sources: retrieval.sources,
          toolsUsed: [],
          notice: retrievalNotice,
          offline: false,
        })
      }

      try {
        let status = engineStatus
        if (!status) {
          try {
            status = await refreshStatus()
          } catch {
            status = null
          }
        }
        if (controller.signal.aborted) return

        const providerConfigured = backendProviderConfigured(status)
        const browserSnapshot = getBrowserModelSnapshot()
        const canAttemptBrowser = browserSnapshot.supported !== false && browserSnapshot.status !== 'unsupported'
        const route =
          !providerConfigured && browserModelEligible(status) && canAttemptBrowser ? 'browser' : 'backend'

        if (route === 'browser') {
          try {
            await runBrowser()
          } catch (err) {
            if (controller.signal.aborted || err?.name === 'AbortError') return
            const browserFailure = err?.message || 'The browser model could not generate an answer.'
            const partial = streamBufferRef.current
            if (partial.trim()) {
              // Keep real tokens the browser model produced; never overwrite
              // them with an offline answer.
              patchAssistant(conversationId, assistantId, {
                content: partial,
                streaming: false,
                error: true,
                notice: browserFailure,
              })
              setError({ message: browserFailure, canRetry: true })
              return
            }
            // No tokens were produced: show the real failure and retain the
            // clearly-labelled offline knowledge mode.
            setError({ message: browserFailure, canRetry: true })
            streamBufferRef.current = ''
            await runBackend({ browserFailureNotice: browserFailure })
          }
          return
        }

        await runBackend()
      } finally {
        finishPending()
      }
    },
    [state.activeId, state.conversations, token, engineStatus, patchAssistant, finalise, finishPending, refreshStatus],
  )

  const regenerate = useCallback(() => {
    if (pendingRef.current) return
    const conversation = state.conversations.find((c) => c.id === state.activeId)
    if (!conversation) return
    const messages = conversation.messages || []
    let lastAssistant = -1
    for (let index = messages.length - 1; index >= 0; index -= 1) {
      if (messages[index].role === 'assistant') {
        lastAssistant = index
        break
      }
    }
    if (lastAssistant < 0) return
    const userMessage = [...messages.slice(0, lastAssistant)].reverse().find((m) => m.role === 'user')
    if (!userMessage) return

    const remaining = messages.filter((_, index) => index !== lastAssistant)
    // The backend appends the current user message itself, so history must end
    // just before it. Otherwise a regenerated answer sees the question twice.
    const userIndex = remaining.lastIndexOf(userMessage)
    const history = remaining
      .filter((_, index) => index !== userIndex)
      .filter((m) => m.content && (m.role === 'user' || m.role === 'assistant'))
      .slice(-MAX_HISTORY)
      .map((m) => ({ role: m.role, content: String(m.content).slice(0, 2000) }))

    setState((prev) => ({
      ...prev,
      conversations: prev.conversations.map((c) =>
        c.id === conversation.id ? { ...c, messages: remaining, updatedAt: new Date().toISOString() } : c,
      ),
    }))
    setError(null)
    send({
      message: userMessage.content,
      language: userMessage.language || 'en',
      context: userMessage.context || lastRequestRef.current?.context || {},
      skipUser: true,
      historyOverride: history,
    })
  }, [state.activeId, state.conversations, send])

  const retry = useCallback(() => {
    setError(null)
    regenerate()
  }, [regenerate])

  const loadBrowserAI = useCallback(() => {
    loadBrowserModel().catch(() => {
      // The browser model store records the honest error state for the UI.
    })
  }, [])

  const value = useMemo(
    () => ({
      conversations: state.conversations,
      active,
      activeId: state.activeId,
      messages,
      panelOpen,
      pending,
      streamingId,
      error,
      seed,
      lastEngine,
      engineStatus,
      browserModel,
      online,
      openPanel,
      closePanel,
      togglePanel,
      startNew,
      selectConversation,
      deleteConversation,
      clearAll,
      send,
      stop,
      regenerate,
      retry,
      refreshStatus,
      loadBrowserAI,
      setSeed,
      buildContext: (location, weather, risks, alerts) => ({
        location: {
          name: location?.name,
          district: location?.district,
          state: location?.state,
          // Deliberately no precise coordinates.
        },
        weather: summarizeWeather(weather),
        risks: summarizeRisks(risks),
        alerts: (alerts || []).map((a) => ({
          title: a.title,
          hazard: a.hazard,
          severity: a.severity,
          region: a.region,
          issuedAt: a.issuedAt,
          isDemo: a.isDemo,
        })),
        dataMode: weather?.meta?.dataMode || 'demo',
      }),
    }),
    [
      state,
      active,
      messages,
      panelOpen,
      pending,
      streamingId,
      error,
      seed,
      lastEngine,
      engineStatus,
      browserModel,
      online,
      openPanel,
      closePanel,
      togglePanel,
      startNew,
      selectConversation,
      deleteConversation,
      clearAll,
      send,
      stop,
      regenerate,
      retry,
      refreshStatus,
      loadBrowserAI,
    ],
  )

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>
}

export function useChat() {
  const ctx = useContext(ChatContext)
  if (!ctx) throw new Error('useChat must be used inside ChatProvider')
  return ctx
}
