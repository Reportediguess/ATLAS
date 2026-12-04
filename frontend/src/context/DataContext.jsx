import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { generateWeather } from '../data/weather'
import { DEMO_ALERTS } from '../data/alerts'
import { computeAllRisks } from '../lib/risk'
import { api, ApiError } from '../lib/api'
import { useLocation } from './LocationContext'

const DataContext = createContext(null)

export function DataProvider({ children }) {
  const { location } = useLocation()
  const [weather, setWeather] = useState(null)
  const [risks, setRisks] = useState([])
  const [alerts, setAlerts] = useState([])
  const [loading, setLoading] = useState(true)
  const [fetching, setFetching] = useState(false)
  const [error, setError] = useState(null)
  const [connection, setConnection] = useState('checking') // checking | online | offline
  const [refreshedAt, setRefreshedAt] = useState(null)
  const [serverMode, setServerMode] = useState(null)
  const requestId = useRef(0)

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
          setConnection('online')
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
        }
      } catch (err) {
        if (id !== requestId.current) return
        setConnection('offline')
        setServerMode('local-demo')
        setError({
          soft: true,
          message:
            err instanceof ApiError && err.status === 0
              ? 'Backend not reachable. Showing local demonstration data only — nothing is live.'
              : err.message || 'Weather request failed. Showing local demonstration data.',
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
    setLoading(true)
    setWeather(null)
    setRisks([])
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.id, location.lat, location.lon])

  useEffect(() => {
    if (!alerts.length) setAlerts(DEMO_ALERTS)
  }, [alerts.length])

  const refresh = useCallback(() => load({ quiet: false, force: true }), [load])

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
      serverMode,
      dataMode,
      refreshedAt,
      refresh,
      locationName: location?.name,
    }),
    [weather, risks, topRisk, alerts, alertCount, loading, fetching, error, connection, serverMode, dataMode, refreshedAt, refresh, location?.name],
  )

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}

export function useData() {
  const ctx = useContext(DataContext)
  if (!ctx) throw new Error('useData must be used inside DataProvider')
  return ctx
}
