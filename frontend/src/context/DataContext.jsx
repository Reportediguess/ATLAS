import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { generateWeather } from '../data/weather'
import { DEMO_ALERTS } from '../data/alerts'
import { computeAllRisks } from '../lib/risk'
import { api, ApiError } from '../lib/api'
import { useLocation } from './LocationContext'

const DataContext = createContext(null)

// Connectivity is established from `/api/health`, never inferred from a
// weather request. A backend can be ONLINE while the weather provider is
// unavailable and while no LLM is configured.
const HEALTH_POLL_MS = 30000

export function DataProvider({ children }) {
  const { location } = useLocation()
  const [weather, setWeather] = useState(null)
  const [risks, setRisks] = useState([])
  const [alerts, setAlerts] = useState([])
  const [loading, setLoading] = useState(true)
  const [fetching, setFetching] = useState(false)
  const [error, setError] = useState(null)

  // checking | online | reconnecting | offline
  const [connection, setConnection] = useState('checking')
  const [health, setHealth] = useState(null)
  const [healthError, setHealthError] = useState(null)
  const [lastHealthAt, setLastHealthAt] = useState(null)

  // checking | live | demo | unavailable
  const [weatherStatus, setWeatherStatus] = useState('checking')

  // checking | connected | offline | unavailable
  const [aiProvider, setAiProvider] = useState('checking')
  const [aiStatus, setAiStatus] = useState(null)

  const [refreshedAt, setRefreshedAt] = useState(null)
  const [serverMode, setServerMode] = useState(null)
  const requestId = useRef(0)
  const healthFailures = useRef(0)
  const connectionRef = useRef('checking')
  const wasOnline = useRef(false)
  const needsRefresh = useRef(false)

  const updateConnection = useCallback((next) => {
    connectionRef.current = next
    setConnection(next)
  }, [])

  const checkAi = useCallback(async () => {
    try {
      const status = await api.aiStatus()
      setAiStatus(status)
      const generative =
        Boolean(status?.isGenerative) &&
        status?.reachable !== false &&
        status?.modelAvailable !== false
      if (generative) {
        setAiProvider('connected')
      } else if (
        status?.providerConfigured ||
        status?.reachable === false ||
        status?.modelAvailable === false ||
        status?.engine === 'provider-unreachable'
      ) {
        setAiProvider('unavailable')
      } else {
        setAiProvider('offline')
      }
      return status
    } catch {
      setAiStatus(null)
      // The backend can be healthy while the AI status endpoint or the
      // configured model is unavailable. Do not turn that into backend offline.
      setAiProvider('unavailable')
      return null
    }
  }, [])

  const checkHealth = useCallback(
    async ({ retry = false } = {}) => {
      if (retry && healthFailures.current > 0) updateConnection('reconnecting')
      try {
        const data = await api.health()
        healthFailures.current = 0
        wasOnline.current = true
        setHealth(data)
        setHealthError(null)
        setLastHealthAt(new Date().toISOString())
        updateConnection('online')
        checkAi()
        return data
      } catch (err) {
        healthFailures.current += 1
        setHealth(null)
        setHealthError(err instanceof ApiError ? err.message : 'The backend health check failed.')
        updateConnection(
          wasOnline.current && healthFailures.current === 1 ? 'reconnecting' : 'offline',
        )
        setWeatherStatus('unavailable')
        setAiProvider('unavailable')
        return null
      }
    },
    [checkAi, updateConnection],
  )

  const load = useCallback(
    async ({ quiet = false, force = false } = {}) => {
      const id = ++requestId.current
      if (!quiet) setFetching(true)
      setError(null)

      // Always build the clearly-labelled demo bundle first so the command centre
      // remains usable offline. A successful live API response replaces it.
      const local = generateWeather(location, new Date())
      if (id === requestId.current) {
        setWeather(local)
        setRisks(computeAllRisks(local, location))
        setLoading(false)
      }

      try {
        const params = {
          lat: String(location.lat),
          lon: String(location.lon),
          location_id: location.id,
          name: location.name,
          state: location.state,
        }
        if (force) params.refresh = '1'
        const data = await api.weather(params)
        if (id !== requestId.current) return
        if (data?.current && data?.hourly?.length) {
          setWeather(data)
          setRisks(computeAllRisks(data, location))
          setServerMode(data.meta?.dataMode || 'demo')
          setWeatherStatus(data.meta?.dataMode === 'live' ? 'live' : 'demo')
          setError(
            data.meta?.dataMode === 'demo'
              ? {
                  soft: true,
                  message: data.meta?.fallbackReason
                    ? `Live weather was requested but the provider could not be used (${data.meta.fallbackReason}). Showing synthetic demonstration data instead.`
                    : data.meta?.notice ||
                      'Backend is online, but it is serving demonstration weather (no live provider configured).',
                }
              : null,
          )
        } else {
          setWeatherStatus('unavailable')
          setError({
            soft: true,
            message: 'The backend returned an unexpected weather payload. Showing local demonstration data only.',
          })
        }
      } catch (err) {
        if (id !== requestId.current) return
        // A weather failure is a provider failure, not proof that the backend
        // is offline. Backend status comes from /api/health.
        setWeatherStatus('unavailable')
        setServerMode((previous) => previous || 'unknown')
        setError({
          soft: true,
          message:
            connectionRef.current === 'offline'
              ? 'Backend not reachable. Showing local demonstration data only — nothing is live.'
              : err.message || 'The weather provider is unavailable. Showing local demonstration data.',
        })
      } finally {
        if (id === requestId.current) {
          setFetching(false)
          setRefreshedAt(new Date().toISOString())
        }
      }

      try {
        const alertData = await api.alerts()
        if (id === requestId.current && Array.isArray(alertData?.alerts)) {
          setAlerts(alertData.alerts)
        }
      } catch {
        if (id === requestId.current) setAlerts(DEMO_ALERTS)
      }
    },
    [location],
  )

  useEffect(() => {
    checkHealth()
    const healthTimer = setInterval(() => checkHealth({ retry: true }), HEALTH_POLL_MS)
    const onOnline = () => checkHealth({ retry: true })
    const onOffline = () => {
      updateConnection('offline')
      setAiProvider('unavailable')
    }
    const onVisibility = () => {
      if (document.visibilityState === 'visible') checkHealth({ retry: true })
    }
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      clearInterval(healthTimer)
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [checkHealth, updateConnection])

  useEffect(() => {
    setLoading(true)
    setWeather(null)
    setRisks([])
    setWeatherStatus('checking')
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.id, location.lat, location.lon])

  // After an outage, refresh weather once the backend is reachable again so the
  // weather-provider label reflects a fresh response rather than stale data.
  useEffect(() => {
    if (connection === 'offline' || connection === 'reconnecting') {
      needsRefresh.current = true
    } else if (connection === 'online' && needsRefresh.current) {
      needsRefresh.current = false
      load({ quiet: true, force: true })
    }
  }, [connection, load])

  useEffect(() => {
    if (!alerts.length) setAlerts(DEMO_ALERTS)
  }, [alerts.length])

  const refresh = useCallback(() => {
    checkHealth({ retry: true })
    load({ quiet: false, force: true })
  }, [checkHealth, load])

  const dataMode = weather?.meta?.dataMode === 'live' ? 'live' : 'demo'
  const topRisk = useMemo(() => (risks.length ? [...risks].sort((a, b) => b.index - a.index)[0] : null), [risks])
  const alertCount = alerts.filter((a) => a.severity === 'red' || a.severity === 'orange').length

  const value = useMemo(
    () => ({
      weather,
      risks,
      topRisk,
      alerts,
      alertCount,
      loading,
      fetching,
      error,
      connection,
      health,
      healthError,
      lastHealthAt,
      checkHealth,
      weatherStatus,
      aiProvider,
      aiStatus,
      serverMode,
      dataMode,
      refreshedAt,
      refresh,
      locationName: location?.name,
    }),
    [
      weather,
      risks,
      topRisk,
      alerts,
      alertCount,
      loading,
      fetching,
      error,
      connection,
      health,
      healthError,
      lastHealthAt,
      checkHealth,
      weatherStatus,
      aiProvider,
      aiStatus,
      serverMode,
      dataMode,
      refreshedAt,
      refresh,
      location?.name,
    ],
  )

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}

export function useData() {
  const ctx = useContext(DataContext)
  if (!ctx) throw new Error('useData must be used inside DataProvider')
  return ctx
}
