import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { api, ApiError } from '../lib/api'
import { useAuth } from './AuthContext'

/**
 * In-app volunteer inbox and notification polling.
 *
 * This context never claims browser push, SMS, email or telephone delivery.
 * The backend returns in-app records only; the client refreshes them on a
 * short interval and when the tab becomes visible again.
 */

const InboxContext = createContext(null)
const POLL_MS = 20000

export function InboxProvider({ children }) {
  const { token, user, isVolunteer, isAdmin } = useAuth()
  const [inbox, setInbox] = useState([])
  const [notifications, setNotifications] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(false)
  const [lastPolledAt, setLastPolledAt] = useState(null)
  const [error, setError] = useState(null)
  const pollingRef = useRef(false)
  const canReceiveOperational = Boolean(isVolunteer)

  const refresh = useCallback(async () => {
    if (!token) {
      setInbox([])
      setNotifications([])
      setUnreadCount(0)
      return { inbox: [], notifications: [] }
    }
    if (pollingRef.current) return { inbox: [], notifications: [], skipped: true }
    pollingRef.current = true
    setLoading(true)
    let nextInbox = []
    let nextNotifications = []
    try {
      const requests = [api.notifications(token)]
      if (canReceiveOperational) requests.push(api.sosInbox(token))
      const results = await Promise.allSettled(requests)
      const notificationResult = results[0]
      if (notificationResult.status === 'fulfilled') {
        nextNotifications = notificationResult.value?.notifications || []
        setNotifications(nextNotifications)
        setUnreadCount(notificationResult.value?.unreadCount || 0)
      }
      if (canReceiveOperational) {
        const inboxResult = results[1]
        if (inboxResult.status === 'fulfilled') {
          nextInbox = inboxResult.value?.items || []
          setInbox(nextInbox)
        } else if (inboxResult.reason instanceof ApiError && ![0, 401, 403].includes(inboxResult.reason.status)) {
          setError(inboxResult.reason.message)
        }
      } else {
        setInbox([])
      }
      setLastPolledAt(new Date().toISOString())
      setError(null)
      return { inbox: nextInbox, notifications: nextNotifications }
    } catch (err) {
      setError(err?.message || 'Could not refresh in-app notifications.')
      return { inbox: nextInbox, notifications: nextNotifications }
    } finally {
      pollingRef.current = false
      setLoading(false)
    }
  }, [token, canReceiveOperational])

  useEffect(() => {
    refresh()
  }, [refresh])

  useEffect(() => {
    if (!token) return undefined
    const interval = setInterval(() => {
      refresh()
    }, POLL_MS)
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh()
    }
    const onOnline = () => refresh()
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', onOnline)
    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', onOnline)
    }
  }, [token, refresh])

  const accept = useCallback(
    async (id) => {
      const result = await api.acceptSos(id, token)
      await refresh()
      return result
    },
    [token, refresh],
  )

  const decline = useCallback(
    async (id) => {
      const result = await api.declineSos(id, token)
      await refresh()
      return result
    },
    [token, refresh],
  )

  const acknowledge = useCallback(
    async (id) => {
      const result = await api.ackSos(id, token)
      await refresh()
      return result
    },
    [token, refresh],
  )

  const updateStatus = useCallback(
    async (id, status, note = '') => {
      const result = await api.updateSosStatus(id, { status, note }, token)
      await refresh()
      return result
    },
    [token, refresh],
  )

  const markRead = useCallback(
    async (id) => {
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, read: true } : n)))
      setUnreadCount((prev) => Math.max(0, prev - 1))
      try {
        await api.readNotification(id, token)
      } catch {
        /* The next poll reconciles the authoritative unread count. */
      }
    },
    [token],
  )

  const markAllRead = useCallback(async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
    setUnreadCount(0)
    try {
      await api.readAllNotifications(token)
    } catch {
      /* The next poll reconciles. */
    }
  }, [token])

  const openCount = useMemo(
    () => inbox.filter((item) => item.canAccept || item.assignedToMe).length,
    [inbox],
  )

  const value = useMemo(
    () => ({
      inbox,
      notifications,
      unreadCount,
      openCount,
      loading,
      lastPolledAt,
      error,
      canReceiveOperational: canReceiveOperational && Boolean(token),
      refresh,
      accept,
      decline,
      acknowledge,
      updateStatus,
      markRead,
      markAllRead,
      identity: user ? { id: user.id, name: user.name, role: user.role } : null,
    }),
    [
      inbox,
      notifications,
      unreadCount,
      openCount,
      loading,
      lastPolledAt,
      error,
      canReceiveOperational,
      token,
      refresh,
      accept,
      decline,
      acknowledge,
      updateStatus,
      markRead,
      markAllRead,
      user,
    ],
  )

  return <InboxContext.Provider value={value}>{children}</InboxContext.Provider>
}

export function useInbox() {
  const ctx = useContext(InboxContext)
  if (!ctx) throw new Error('useInbox must be used inside InboxProvider')
  return ctx
}
