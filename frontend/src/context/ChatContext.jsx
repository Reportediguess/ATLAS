import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../lib/api'
import { localAssistantReply } from '../lib/assistant'
import { safeJsonParse } from '../lib/utils'
import { useAuth } from './AuthContext'

const ChatContext = createContext(null)
const STORAGE_KEY = 'atlas.chat.v2'
const MAX_CONVERSATIONS = 8

function loadState() {
  const saved = safeJsonParse(localStorage.getItem(STORAGE_KEY), null)
  return {
    conversations: saved?.conversations || [],
    activeId: saved?.activeId || null,
  }
}

function newConversation() {
  const now = new Date().toISOString()
  return { id: `conv-${Date.now()}`, title: 'New conversation', createdAt: now, updatedAt: now, messages: [] }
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
        // Keep both shapes: `level.label` for the assistant and a plain
        // `levelLabel` string for display. Backend and local engine both handle either.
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
  const [state, setState] = useState(loadState)
  const [panelOpen, setPanelOpen] = useState(() => (typeof window !== 'undefined' ? window.innerWidth >= 1280 : true))
  const [pending, setPending] = useState(false)
  const [error, setError] = useState(null)
  const [seed, setSeed] = useState(null)
  const [lastEngine, setLastEngine] = useState(null)
  const pendingRef = useRef(false)

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  }, [state])

  const active = useMemo(
    () => state.conversations.find((c) => c.id === state.activeId) || null,
    [state.conversations, state.activeId],
  )
  const messages = active?.messages || []

  const startNew = useCallback(() => {
    const conv = newConversation()
    setState((prev) => ({
      conversations: [conv, ...prev.conversations].slice(0, MAX_CONVERSATIONS),
      activeId: conv.id,
    }))
    setSeed(null)
    setError(null)
    return conv
  }, [])

  const selectConversation = useCallback((id) => {
    setState((prev) => ({ ...prev, activeId: id }))
    setError(null)
  }, [])

  const deleteConversation = useCallback((id) => {
    setState((prev) => {
      const conversations = prev.conversations.filter((c) => c.id !== id)
      return { conversations, activeId: prev.activeId === id ? conversations[0]?.id || null : prev.activeId }
    })
  }, [])

  const clearAll = useCallback(() => {
    setState({ conversations: [], activeId: null })
    setError(null)
  }, [])

  const openPanel = useCallback((question = null) => {
    setPanelOpen(true)
    if (question) setSeed({ id: Date.now(), question })
  }, [])

  const closePanel = useCallback(() => setPanelOpen(false), [])
  const togglePanel = useCallback(() => setPanelOpen((v) => !v), [])

  const send = useCallback(
    async ({ message, language = 'en', context = {} }) => {
      const text = String(message || '').trim()
      if (!text || pendingRef.current) return
      pendingRef.current = true
      setPending(true)
      setError(null)

      let conversationId = state.activeId
      const userMessage = { id: `m-${Date.now()}-u`, role: 'user', content: text, at: new Date().toISOString(), language }

      setState((prev) => {
        let conversations = [...prev.conversations]
        let id = prev.activeId
        if (!id || !conversations.some((c) => c.id === id)) {
          const conv = newConversation()
          conversations = [conv, ...conversations]
          id = conv.id
          conversationId = id
        }
        conversations = conversations.map((c) =>
          c.id === id
            ? {
                ...c,
                title: c.messages.length === 0 ? text.slice(0, 46) : c.title,
                updatedAt: userMessage.at,
                messages: [...c.messages, userMessage],
              }
            : c,
        )
        return { conversations, activeId: id }
      })

      let result
      try {
        const data = await api.chat(
          {
            message: text,
            language,
            context: {
              location: {
                name: context.location?.name,
                district: context.location?.district,
                state: context.location?.state,
                // Deliberately no precise coordinates are sent to the AI service.
              },
              weather: context.weather,
              risks: context.risks,
              alerts: (context.alerts || []).map((a) => ({
                title: a.title,
                hazard: a.hazard,
                severity: a.severity,
                region: a.region,
                issuedAt: a.issuedAt,
                isDemo: a.isDemo,
              })),
              dataMode: context.dataMode,
            },
          },
          token,
        )
        result = {
          reply: data.reply,
          engine: data.engine || 'rule-based',
          engineLabel: data.engineLabel || 'Rule-based assistant',
          isGenerative: Boolean(data.isGenerative),
          suggestions: data.suggestions || [],
          disclaimer: data.disclaimer,
        }
      } catch {
        const local = localAssistantReply({ message: text, language, context })
        result = { ...local, usedFallback: true }
      }

      const assistantMessage = {
        id: `m-${Date.now()}-a`,
        role: 'assistant',
        content: result.reply,
        at: new Date().toISOString(),
        engine: result.engine,
        engineLabel: result.engineLabel,
        isGenerative: result.isGenerative,
        suggestions: result.suggestions,
        disclaimer: result.disclaimer,
        usedFallback: result.usedFallback || false,
      }

      setLastEngine({ engine: result.engine, engineLabel: result.engineLabel, isGenerative: result.isGenerative })
      setState((prev) => {
        const id = conversationId || prev.activeId
        const conversations = prev.conversations.map((c) =>
          c.id === id
            ? { ...c, updatedAt: assistantMessage.at, messages: [...c.messages, assistantMessage].slice(-40) }
            : c,
        )
        return { conversations, activeId: id }
      })
      pendingRef.current = false
      setPending(false)
    },
    [state.activeId, token],
  )

  const value = useMemo(
    () => ({
      conversations: state.conversations,
      active,
      activeId: state.activeId,
      messages,
      panelOpen,
      pending,
      error,
      seed,
      lastEngine,
      openPanel,
      closePanel,
      togglePanel,
      startNew,
      selectConversation,
      deleteConversation,
      clearAll,
      send,
      setSeed,
      buildContext: (location, weather, risks, alerts) => ({
        location,
        weather: summarizeWeather(weather),
        risks: summarizeRisks(risks),
        alerts,
        dataMode: weather?.meta?.dataMode || 'demo',
      }),
    }),
    [state, active, messages, panelOpen, pending, error, seed, lastEngine, openPanel, closePanel, togglePanel, startNew, selectConversation, deleteConversation, clearAll, send],
  )

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>
}

export function useChat() {
  const ctx = useContext(ChatContext)
  if (!ctx) throw new Error('useChat must be used inside ChatProvider')
  return ctx
}
