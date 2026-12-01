import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { api, ApiError } from '../lib/api'
import {
  addSos,
  getEmergencyProfile,
  getLastLocation,
  listSos,
  newClientId,
  removeSos,
  saveEmergencyProfile,
  updateSos,
} from '../lib/offlineDb'
import { useAuth } from './AuthContext'

const SosContext = createContext(null)

export function SosProvider({ children }) {
  const { token, user } = useAuth()
  const [queue, setQueue] = useState([])
  const [profile, setProfile] = useState(null)
  const [lastKnown, setLastKnown] = useState(null)
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine)
  const [hydrated, setHydrated] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [storageError, setStorageError] = useState(null)
  const syncingRef = useRef(false)

  const refresh = useCallback(async () => {
    try {
      const rows = await listSos()
      setQueue(rows)
      setStorageError(null)
      return rows
    } catch (error) {
      setStorageError(error?.message || 'IndexedDB is unavailable. SOS records cannot be saved locally in this browser.')
      return []
    }
  }, [])

  const hydrate = useCallback(async () => {
    try {
      const [rows, savedProfile, savedLocation] = await Promise.all([listSos(), getEmergencyProfile(), getLastLocation()])
      setQueue(rows)
      setProfile(savedProfile)
      setLastKnown(savedLocation)
      setHydrated(true)
      setStorageError(null)
    } catch (error) {
      setStorageError(error?.message || 'Could not open the offline database.')
      setHydrated(true)
    }
  }, [])

  useEffect(() => {
    hydrate()
  }, [hydrate])

  useEffect(() => {
    const goOnline = () => {
      setOnline(true)
      // Flush is declared below; the ref keeps the listener stable.
      setTimeout(() => window.dispatchEvent(new CustomEvent('atlas:connectivity', { detail: 'online' })), 0)
    }
    const goOffline = () => setOnline(false)
    window.addEventListener('online', goOnline)
    window.addEventListener('offline', goOffline)
    return () => {
      window.removeEventListener('online', goOnline)
      window.removeEventListener('offline', goOffline)
    }
  }, [])

  /**
   * Attempt delivery of all queued SOS records. Status only advances after a real
   * backend response. Without a token (local demo session) or connection, nothing
   * is sent and the records remain on the device.
   */
  const flush = useCallback(async () => {
    if (syncingRef.current || !navigator.onLine) return { attempted: 0, sent: 0 }
    const rows = await refresh()
    const pending = rows.filter((r) => ['pending_offline', 'queued', 'failed', 'sending'].includes(r.status))
    if (!pending.length) return { attempted: 0, sent: 0 }
    if (!token) {
      await Promise.all(
        pending.map((r) =>
          updateSos(r.id, {
            status: 'pending_offline',
            lastError: 'Local demonstration session — remote delivery is disabled. No message has left this device.',
          }),
        ),
      )
      await refresh()
      return { attempted: 0, sent: 0, localOnly: true }
    }

    syncingRef.current = true
    setSyncing(true)
    let sent = 0
    let attempted = 0
    try {
      for (const rec of pending) {
        attempted += 1
        await updateSos(rec.id, {
          status: 'sending',
          attempts: (rec.attempts || 0) + 1,
          lastAttemptAt: new Date().toISOString(),
        })
        await refresh()
        try {
          const res = await api.sos(
            {
              client_id: rec.id,
              hazard_type: rec.hazardType,
              severity: rec.severity,
              people: rec.people,
              need: rec.need,
              notes: rec.notes,
              contact_name: rec.contactName,
              contact_phone: rec.contactPhone,
              consent_location: Boolean(rec.consentVolunteerLocation),
              location: rec.location,
              profile_snapshot: rec.profileSnapshot || null,
              created_at_client: rec.createdAt,
            },
            token,
          )
          const acknowledged = res?.status === 'acknowledged'
          await updateSos(rec.id, {
            status: acknowledged ? 'acknowledged' : 'sent',
            serverId: res?.id || null,
            serverStatus: res?.status || 'received',
            sentAt: res?.receivedAt || new Date().toISOString(),
            acknowledgedAt: res?.acknowledgedAt || null,
            lastError: null,
          })
          sent += 1
        } catch (error) {
          const networkFailure = !navigator.onLine || (error instanceof ApiError && error.status === 0)
          await updateSos(rec.id, {
            status: networkFailure ? 'pending_offline' : 'failed',
            lastError: networkFailure
              ? 'No connection to the ATLAS backend. The request remains stored on this device with its original timestamp.'
              : error.message || 'The server rejected the request. Nothing was delivered.',
          })
        }
        await refresh()
      }
    } finally {
      syncingRef.current = false
      setSyncing(false)
      await refresh()
    }
    return { attempted, sent }
  }, [refresh, token])

  // Retry automatically when connectivity returns (and when a session becomes available).
  useEffect(() => {
    if (!hydrated) return
    if (online && token) {
      const timer = setTimeout(() => flush(), 600)
      return () => clearTimeout(timer)
    }
    return undefined
  }, [online, token, hydrated, flush])

  useEffect(() => {
    if (!hydrated || !online || !token) return undefined
    const interval = setInterval(() => {
      flush()
    }, 45000)
    return () => clearInterval(interval)
  }, [hydrated, online, token, flush])

  const createSos = useCallback(
    async (form) => {
      const now = new Date().toISOString()
      const id = newClientId()
      const canAttempt = Boolean(token) && navigator.onLine
      const record = {
        id,
        clientId: id,
        createdAt: now,
        updatedAt: now,
        status: canAttempt ? 'queued' : 'pending_offline',
        attempts: 0,
        lastAttemptAt: null,
        lastError: !token
          ? 'Local demonstration session — remote delivery is disabled.'
          : !navigator.onLine
            ? 'Device is offline. Request stored locally.'
            : null,
        hazardType: form.hazardType,
        severity: form.severity || 'high',
        people: Number(form.people) || 1,
        need: form.need || '',
        notes: form.notes || '',
        contactName: form.contactName || user?.name || '',
        contactPhone: form.contactPhone || '',
        consentVolunteerLocation: Boolean(form.consentVolunteerLocation),
        location: form.location || null,
        locationSource: form.locationSource || 'selected',
        profileSnapshot: profile
          ? {
              bloodGroup: profile.bloodGroup,
              allergies: profile.allergies,
              conditions: profile.conditions,
              medications: profile.medications,
              emergencyContactName: profile.emergencyContactName,
              emergencyContactPhone: profile.emergencyContactPhone,
            }
          : null,
        serverId: null,
        serverStatus: null,
        sentAt: null,
        acknowledgedAt: null,
        isDemo: true,
      }
      try {
        await addSos(record)
        await refresh()
        if (canAttempt) {
          // Give the local UI a beat to render, then attempt delivery.
          setTimeout(() => flush(), 250)
        }
        return record
      } catch (error) {
        setStorageError(error?.message || 'Could not save the SOS to IndexedDB.')
        throw error
      }
    },
    [flush, profile, refresh, token, user?.name],
  )

  const retry = useCallback(
    async (id) => {
      try {
        await updateSos(id, {
          status: navigator.onLine && token ? 'queued' : 'pending_offline',
          lastError: !token
            ? 'Local demonstration session — remote delivery is disabled.'
            : !navigator.onLine
              ? 'Still offline. Request remains queued on this device.'
              : null,
        })
        await refresh()
        if (navigator.onLine && token) {
          return flush()
        }
        return { attempted: 0, sent: 0 }
      } catch (error) {
        setStorageError(error?.message || 'Could not update the SOS record.')
        return { attempted: 0, sent: 0 }
      }
    },
    [flush, refresh, token],
  )

  const cancel = useCallback(
    async (id) => {
      await updateSos(id, { status: 'cancelled', cancelledAt: new Date().toISOString() })
      await refresh()
    },
    [refresh],
  )

  const removeRecord = useCallback(
    async (id) => {
      await removeSos(id)
      await refresh()
    },
    [refresh],
  )

  const saveProfile = useCallback(async (nextProfile) => {
    const saved = await saveEmergencyProfile(nextProfile)
    setProfile(saved)
    return saved
  }, [])

  const pendingCount = useMemo(
    () => queue.filter((s) => ['pending_offline', 'queued', 'sending', 'failed'].includes(s.status)).length,
    [queue],
  )
  const acknowledgedCount = useMemo(() => queue.filter((s) => s.status === 'acknowledged').length, [queue])
  const latest = queue[0] || null

  const value = useMemo(
    () => ({
      queue,
      pendingCount,
      acknowledgedCount,
      latest,
      profile,
      lastKnown,
      online,
      syncing,
      hydrated,
      storageError,
      createSos,
      retry,
      cancel,
      remove: removeRecord,
      saveProfile,
      flush,
      refresh,
    }),
    [queue, pendingCount, acknowledgedCount, latest, profile, lastKnown, online, syncing, hydrated, storageError, createSos, retry, cancel, removeRecord, saveProfile, flush, refresh],
  )

  return <SosContext.Provider value={value}>{children}</SosContext.Provider>
}

export function useSos() {
  const ctx = useContext(SosContext)
  if (!ctx) throw new Error('useSos must be used inside SosProvider')
  return ctx
}
