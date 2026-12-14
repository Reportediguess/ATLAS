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

const RETRY_BASE_MS = 5000
const RETRY_MAX_MS = 5 * 60 * 1000
const TRANSIENT_STATUSES = new Set([0, 408, 425, 429, 500, 502, 503, 504])

/** Exponential backoff with jitter. The first retry is ~5s, the cap 5 min. */
function backoffMs(attempts = 1) {
  const exponent = Math.max(0, Math.min(6, Number(attempts) || 1) - 1)
  const raw = Math.min(RETRY_MAX_MS, RETRY_BASE_MS * 2 ** exponent)
  const jitter = 0.8 + Math.random() * 0.4
  return Math.round(raw * jitter)
}

function temporaryFailure(error) {
  if (!(error instanceof ApiError)) return true
  return TRANSIENT_STATUSES.has(error.status) || error.status >= 500
}

function friendlyError(error) {
  if (!(error instanceof ApiError)) return error?.message || 'The request could not be delivered.'
  if (error.status === 401) return 'Your session expired before delivery. Sign in again, then retry. The record is still stored on this device.'
  if (error.status === 403) return 'This account is not allowed to submit this SOS. Sign in with a permitted account or contact an administrator.'
  if (error.status === 404) return 'The SOS endpoint was not found. Check that the backend is up to date.'
  if (error.status === 409) return 'The server rejected this record as a conflict. It may already exist; use Retry to reconcile.'
  if (error.status === 422) return 'The server rejected the request fields. Check the category, message and timestamp, then retry.'
  if (error.status === 429) return 'The server is rate-limiting requests. The SOS remains on this device and will retry automatically.'
  if (error.status >= 500) return 'The backend is temporarily unavailable. The SOS remains on this device and will retry automatically.'
  return error.message || 'The server rejected the request. Nothing was delivered.'
}

function localStatusFromServer(serverStatus, current) {
  const status = String(serverStatus || '').toLowerCase()
  if (status === 'received') return current === 'acknowledged' ? 'acknowledged' : 'sent'
  if (['accepted', 'acknowledged', 'en_route', 'on_scene', 'completed', 'cancelled'].includes(status)) return status
  return current
}

export function SosProvider({ children }) {
  const { token, user } = useAuth()
  const [queue, setQueue] = useState([])
  const [profile, setProfile] = useState(null)
  const [lastKnown, setLastKnown] = useState(null)
  const [online, setOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine)
  const [hydrated, setHydrated] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [lastSyncAt, setLastSyncAt] = useState(null)
  const [storageError, setStorageError] = useState(null)
  const syncingRef = useRef(false)
  const reconcilingRef = useRef(false)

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
   * Attempt delivery of due queued SOS records. Status only advances after a real
   * backend response. Transient failures receive exponential backoff; permanent
   * 4xx client errors stop automatic retries and show a useful message.
   */
  const flush = useCallback(
    async ({ force = false } = {}) => {
      if (syncingRef.current || typeof navigator === 'undefined' || !navigator.onLine) {
        return { attempted: 0, sent: 0, deferred: 0 }
      }
      const rows = await refresh()
      const pending = rows.filter(
        (r) => ['pending_offline', 'queued', 'sending', 'failed'].includes(r.status) && !r.permanent,
      )
      if (!pending.length) return { attempted: 0, sent: 0, deferred: 0 }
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
        return { attempted: 0, sent: 0, localOnly: true, deferred: pending.length }
      }

      const now = Date.now()
      const due = force
        ? pending
        : pending.filter((r) => !r.nextAttemptAt || new Date(r.nextAttemptAt).getTime() <= now)
      if (!due.length) {
        return { attempted: 0, sent: 0, deferred: pending.length }
      }

      syncingRef.current = true
      setSyncing(true)
      let sent = 0
      let attempted = 0
      try {
        for (const rec of due) {
          attempted += 1
          const attempts = (rec.attempts || 0) + 1
          await updateSos(rec.id, {
            status: 'sending',
            attempts,
            lastAttemptAt: new Date().toISOString(),
            nextAttemptAt: null,
            permanent: false,
          })
          await refresh()
          try {
            const res = await api.sos(
              {
                client_id: rec.clientId || rec.id,
                hazard_type: rec.hazardType,
                severity: rec.severity,
                people: rec.people,
                need: rec.need,
                notes: rec.notes,
                contact_name: rec.contactName,
                contact_phone: rec.contactPhone,
                consent_location: Boolean(rec.consentVolunteerLocation),
                consent_contact: Boolean(rec.consentContact),
                consent_medical: Boolean(rec.consentMedical),
                location: rec.location,
                profile_snapshot: rec.profileSnapshot || null,
                created_at_client: rec.createdAt,
              },
              token,
            )
            const serverStatus = res?.status || 'received'
            await updateSos(rec.id, {
              status: localStatusFromServer(serverStatus, rec.status),
              serverId: res?.id || rec.serverId || null,
              serverStatus,
              deliveryStatus: res?.deliveryStatus || null,
              deliveryStage: res?.deliveryStage || null,
              consentVolunteerLocation: res?.consentLocation ?? Boolean(rec.consentVolunteerLocation),
              consentContact: res?.consentContact ?? Boolean(rec.consentContact),
              consentMedical: res?.consentMedical ?? Boolean(rec.consentMedical),
              sentAt: res?.receivedAt || new Date().toISOString(),
              acknowledgedAt: res?.acknowledgedAt || null,
              acknowledgedBy: res?.acknowledgedBy || null,
              acceptedAt: res?.acceptedAt || null,
              assignedVolunteerId: res?.assignedVolunteerId || null,
              assignedVolunteerName: res?.assignedVolunteerName || null,
              duplicate: Boolean(res?.duplicate),
              lastError: null,
              nextAttemptAt: null,
              permanent: false,
            })
            sent += 1
          } catch (error) {
            const transient = temporaryFailure(error)
            if (transient) {
              const delay = backoffMs(attempts)
              await updateSos(rec.id, {
                status: error instanceof ApiError && error.status === 0 ? 'pending_offline' : 'queued',
                lastError: `${friendlyError(error)} Automatic retry scheduled in ${Math.max(1, Math.round(delay / 1000))}s.`,
                lastErrorStatus: error instanceof ApiError ? error.status : 0,
                nextAttemptAt: new Date(Date.now() + delay).toISOString(),
                permanent: false,
                retryable: true,
              })
            } else {
              await updateSos(rec.id, {
                status: 'failed',
                lastError: friendlyError(error),
                lastErrorStatus: error instanceof ApiError ? error.status : 0,
                nextAttemptAt: null,
                permanent: true,
                retryable: false,
              })
            }
          }
          await refresh()
        }
      } finally {
        syncingRef.current = false
        setSyncing(false)
        setLastSyncAt(new Date().toISOString())
        await refresh()
      }
      return { attempted, sent, deferred: pending.length - attempted }
    },
    [refresh, token],
  )

  /**
   * Poll the backend for authoritative SOS status. This is what lets a local
   * record move to ACCEPTED / EN ROUTE / COMPLETED after a volunteer acts.
   */
  const reconcile = useCallback(async () => {
    if (!token || typeof navigator === 'undefined' || !navigator.onLine || reconcilingRef.current) return
    reconcilingRef.current = true
    try {
      const data = await api.listSos(token)
      const serverRows = Array.isArray(data) ? data : data?.sos || []
      const byClient = new Map(serverRows.map((row) => [row.clientId, row]))
      const local = await listSos()
      for (const rec of local) {
        const server = byClient.get(rec.clientId || rec.id)
        if (!server) continue
        const nextStatus = localStatusFromServer(server.status, rec.status)
        const patch = {
          serverId: server.id,
          serverStatus: server.status,
          deliveryStatus: server.deliveryStatus || null,
          deliveryStage: server.deliveryStage || null,
          consentVolunteerLocation: Boolean(server.consentLocation),
          consentContact: Boolean(server.consentContact),
          consentMedical: Boolean(server.consentMedical),
          acknowledgedAt: server.acknowledgedAt || rec.acknowledgedAt || null,
          acknowledgedBy: server.acknowledgedBy || null,
          acceptedAt: server.acceptedAt || null,
          assignedVolunteerId: server.assignedVolunteerId || null,
          assignedVolunteerName: server.assignedVolunteerName || null,
          lastError: null,
          permanent: false,
          nextAttemptAt: null,
        }
        if (nextStatus !== rec.status || server.status !== rec.serverStatus) {
          await updateSos(rec.id, { ...patch, status: nextStatus })
        }
      }
      await refresh()
    } catch {
      /* A temporary reconciliation failure is not a delivery failure. */
    } finally {
      reconcilingRef.current = false
    }
  }, [token, refresh])

  // Retry when connectivity returns, when a session appears, or when the tab is
  // visible again. Backoff keeps repeated failures from hammering the server.
  useEffect(() => {
    if (!hydrated) return undefined
    if (online && token) {
      const timer = setTimeout(() => flush(), 500)
      return () => clearTimeout(timer)
    }
    return undefined
  }, [online, token, hydrated, flush])

  useEffect(() => {
    if (!hydrated || !online || !token) return undefined
    const retryTimer = setInterval(() => {
      flush()
    }, 15000)
    const reconcileTimer = setInterval(() => {
      reconcile()
    }, 30000)
    return () => {
      clearInterval(retryTimer)
      clearInterval(reconcileTimer)
    }
  }, [hydrated, online, token, flush, reconcile])

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible' || !hydrated || !token || !online) return
      flush()
      reconcile()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [hydrated, token, online, flush, reconcile])

  const createSos = useCallback(
    async (form) => {
      const now = new Date().toISOString()
      const id = newClientId()
      const canAttempt = Boolean(token) && (typeof navigator === 'undefined' || navigator.onLine)
      const record = {
        id,
        clientId: id,
        createdAt: now,
        updatedAt: now,
        status: canAttempt ? 'queued' : 'pending_offline',
        attempts: 0,
        lastAttemptAt: null,
        nextAttemptAt: null,
        permanent: false,
        retryable: true,
        lastError: !token
          ? 'Local demonstration session — remote delivery is disabled.'
          : !canAttempt
            ? 'Device is offline. Request stored locally with its original timestamp.'
            : null,
        hazardType: form.hazardType,
        severity: form.severity || 'high',
        people: Number(form.people) || 1,
        need: form.need || '',
        notes: form.notes || '',
        contactName: form.contactName || user?.name || '',
        contactPhone: form.contactPhone || '',
        consentVolunteerLocation: Boolean(form.consentVolunteerLocation),
        consentContact: Boolean(form.consentContact),
        consentMedical: Boolean(form.consentMedical),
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
        deliveryStatus: null,
        deliveryStage: null,
        sentAt: null,
        acknowledgedAt: null,
        acceptedAt: null,
        assignedVolunteerId: null,
        assignedVolunteerName: null,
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
          permanent: false,
          retryable: true,
          nextAttemptAt: null,
          lastError: !token
            ? 'Local demonstration session — remote delivery is disabled.'
            : !navigator.onLine
              ? 'Still offline. Request remains queued on this device.'
              : null,
        })
        await refresh()
        if (navigator.onLine && token) {
          return flush({ force: true })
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
      const record = (await listSos()).find((row) => row.id === id)
      if (!record) return null
      try {
        if (record.serverId && token && navigator.onLine) {
          await api.cancelSos(record.serverId, token)
        }
        await updateSos(id, {
          status: 'cancelled',
          cancelledAt: new Date().toISOString(),
          nextAttemptAt: null,
          permanent: true,
          lastError: null,
        })
      } catch (error) {
        await updateSos(id, {
          status: 'failed',
          lastError: `${friendlyError(error)} The local record has not been marked cancelled on the server.`,
          permanent: !temporaryFailure(error),
        })
        throw error
      } finally {
        await refresh()
      }
      return record
    },
    [refresh, token],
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

  const updateConsent = useCallback(
    async (serverId, patch) => {
      if (!token) throw new Error('Sign in to change consent.')
      if (!serverId) throw new Error('This record has not been confirmed by the backend yet.')
      const res = await api.updateSosConsent(serverId, patch, token)
      const local = await listSos()
      const record = local.find((row) => row.serverId === serverId)
      if (record) {
        await updateSos(record.id, {
          consentVolunteerLocation: Boolean(res.consentLocation),
          consentContact: Boolean(res.consentContact),
          consentMedical: Boolean(res.consentMedical),
        })
      }
      await refresh()
      return res
    },
    [refresh, token],
  )

  const pendingCount = useMemo(
    () => queue.filter((s) => ['pending_offline', 'queued', 'sending', 'failed'].includes(s.status)).length,
    [queue],
  )
  const acknowledgedCount = useMemo(
    () => queue.filter((s) => ['acknowledged', 'accepted', 'en_route', 'on_scene', 'completed'].includes(s.status)).length,
    [queue],
  )
  const nextRetryAt = useMemo(() => {
    const times = queue
      .filter((s) => s.nextAttemptAt && !s.permanent)
      .map((s) => new Date(s.nextAttemptAt).getTime())
      .filter((n) => Number.isFinite(n))
    return times.length ? new Date(Math.min(...times)).toISOString() : null
  }, [queue])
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
      lastSyncAt,
      nextRetryAt,
      createSos,
      retry,
      cancel,
      remove: removeRecord,
      saveProfile,
      updateConsent,
      flush,
      reconcile,
      refresh,
    }),
    [queue, pendingCount, acknowledgedCount, latest, profile, lastKnown, online, syncing, hydrated, storageError, lastSyncAt, nextRetryAt, createSos, retry, cancel, removeRecord, saveProfile, updateConsent, flush, reconcile, refresh],
  )

  return <SosContext.Provider value={value}>{children}</SosContext.Provider>
}

export function useSos() {
  const ctx = useContext(SosContext)
  if (!ctx) throw new Error('useSos must be used inside SosProvider')
  return ctx
}
