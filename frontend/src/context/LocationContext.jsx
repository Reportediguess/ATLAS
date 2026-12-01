import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { customLocation, findLocation, nearestLocation } from '../data/locations'
import { getLastLocation, saveLastLocation, clearLastLocation } from '../lib/offlineDb'
import { safeJsonParse } from '../lib/utils'
import { useAuth } from './AuthContext'

const LocationContext = createContext(null)
const LOCATION_KEY = 'atlas.location.v1'
const PRIVACY_KEY = 'atlas.privacy.v1'

const DEFAULT_PRIVACY = {
  deviceLocationEnabled: false,
  shareWithVolunteers: false,
  allowApproximateArea: true,
}

export function LocationProvider({ children }) {
  const { user } = useAuth()
  const [location, setLocationState] = useState(() => {
    const saved = safeJsonParse(localStorage.getItem(LOCATION_KEY), null)
    return saved || findLocation('mumbai')
  })
  const [privacy, setPrivacy] = useState(() => {
    const saved = safeJsonParse(localStorage.getItem(PRIVACY_KEY), null)
    return { ...DEFAULT_PRIVACY, ...(saved || {}) }
  })
  const [device, setDevice] = useState({
    status: 'idle', // idle | requesting | granted | denied | unavailable | error
    coords: null,
    accuracyM: null,
    capturedAt: null,
    error: null,
  })
  const [lastKnown, setLastKnown] = useState(null)

  const persistPrivacy = useCallback((next) => {
    setPrivacy(next)
    localStorage.setItem(PRIVACY_KEY, JSON.stringify(next))
  }, [])

  const setLocation = useCallback((next, source = 'manual') => {
    const withMeta = { ...next, source }
    setLocationState(withMeta)
    localStorage.setItem(LOCATION_KEY, JSON.stringify(withMeta))
  }, [])

  // Choose the user's saved home location once, if no manual selection exists.
  useEffect(() => {
    const saved = safeJsonParse(localStorage.getItem(LOCATION_KEY), null)
    if (!saved && user?.homeLocationId) {
      setLocation(findLocation(user.homeLocationId), 'home')
    }
  }, [user?.homeLocationId, setLocation])

  // Restore a last-known fix only when device location was explicitly enabled.
  useEffect(() => {
    let cancelled = false
    async function restore() {
      try {
        const saved = await getLastLocation()
        if (!cancelled && saved) {
          setLastKnown(saved)
          if (privacy.deviceLocationEnabled) {
            setDevice({
              status: 'granted',
              coords: { lat: saved.lat, lon: saved.lon },
              accuracyM: saved.accuracyM ?? null,
              capturedAt: saved.savedAt,
              error: null,
            })
          }
        }
      } catch {
        /* IndexedDB may be unavailable; location still works manually. */
      }
    }
    restore()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /**
   * Explicit, user-initiated geolocation request. Never called automatically.
   */
  const requestDeviceLocation = useCallback(
    () =>
      new Promise((resolve, reject) => {
        if (!navigator.geolocation) {
          setDevice((d) => ({ ...d, status: 'unavailable', error: 'Geolocation is not supported by this browser.' }))
          reject(new Error('Geolocation is not supported by this browser.'))
          return
        }
        setDevice((d) => ({ ...d, status: 'requesting', error: null }))
        navigator.geolocation.getCurrentPosition(
          async (pos) => {
            const lat = Number(pos.coords.latitude.toFixed(5))
            const lon = Number(pos.coords.longitude.toFixed(5))
            const capturedAt = new Date().toISOString()
            const next = {
              status: 'granted',
              coords: { lat, lon },
              accuracyM: Math.round(pos.coords.accuracy || 0),
              capturedAt,
              error: null,
            }
            setDevice(next)
            const record = {
              lat,
              lon,
              accuracyM: next.accuracyM,
              label: 'Device location',
              capturedAt,
            }
            setLastKnown({ ...record, savedAt: capturedAt })
            try {
              await saveLastLocation(record)
            } catch {
              /* Local storage failure should not break the weather request. */
            }
            const loc = customLocation(lat, lon, 'My location')
            loc.state = 'Device location'
            loc.district = `${lat.toFixed(3)}°N, ${lon.toFixed(3)}°E`
            loc.source = 'device'
            setLocationState(loc)
            localStorage.setItem(LOCATION_KEY, JSON.stringify(loc))
            persistPrivacy({ ...privacy, deviceLocationEnabled: true })
            resolve(loc)
          },
          (err) => {
            const status = err.code === err.PERMISSION_DENIED ? 'denied' : 'error'
            const message =
              err.code === err.PERMISSION_DENIED
                ? 'Location permission was denied. You can still search for a city manually.'
                : err.code === err.TIMEOUT
                  ? 'Location request timed out. Try again or select a city manually.'
                  : 'Could not determine your location. Select a city manually instead.'
            setDevice((d) => ({ ...d, status, error: message }))
            reject(new Error(message))
          },
          { enableHighAccuracy: true, timeout: 12000, maximumAge: 300000 },
        )
      }),
    [persistPrivacy, privacy],
  )

  const stopSharingLocation = useCallback(async () => {
    persistPrivacy({ ...privacy, deviceLocationEnabled: false, shareWithVolunteers: false })
    setDevice({ status: 'idle', coords: null, accuracyM: null, capturedAt: null, error: null })
    setLastKnown(null)
    try {
      await clearLastLocation()
    } catch {
      /* no-op */
    }
    if (location?.custom || location?.source === 'device') {
      setLocation(nearestLocation(location.lat, location.lon), 'manual')
    }
  }, [location, persistPrivacy, privacy, setLocation])

  const removeLastKnown = useCallback(async () => {
    setLastKnown(null)
    try {
      await clearLastLocation()
    } catch {
      /* no-op */
    }
  }, [])

  const setShareWeatherLocation = useCallback(
    (enabled) => {
      persistPrivacy({ ...privacy, deviceLocationEnabled: Boolean(enabled) })
      if (!enabled) {
        setDevice((d) => ({ ...d, status: 'idle', coords: null, accuracyM: null, capturedAt: null }))
      }
    },
    [persistPrivacy, privacy],
  )

  const setShareWithVolunteers = useCallback(
    (enabled) => {
      persistPrivacy({ ...privacy, shareWithVolunteers: Boolean(enabled) })
    },
    [persistPrivacy, privacy],
  )

  const value = useMemo(
    () => ({
      location,
      setLocation,
      device,
      lastKnown,
      privacy,
      requestDeviceLocation,
      stopSharingLocation,
      removeLastKnown,
      setShareWeatherLocation,
      setShareWithVolunteers,
      usingDeviceLocation: device.status === 'granted' && Boolean(device.coords),
      lastLocationAt: lastKnown?.savedAt || device.capturedAt || null,
    }),
    [
      location,
      setLocation,
      device,
      lastKnown,
      privacy,
      requestDeviceLocation,
      stopSharingLocation,
      removeLastKnown,
      setShareWeatherLocation,
      setShareWithVolunteers,
    ],
  )

  return <LocationContext.Provider value={value}>{children}</LocationContext.Provider>
}

export function useLocation() {
  const ctx = useContext(LocationContext)
  if (!ctx) throw new Error('useLocation must be used inside LocationProvider')
  return ctx
}
