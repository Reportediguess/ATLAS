import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { DEMO_REQUESTS, mergeRequests } from '../data/requests'
import { api, ApiError } from '../lib/api'
import { safeJsonParse } from '../lib/utils'
import { useAuth } from './AuthContext'

const RequestsContext = createContext(null)
const LOCAL_KEY = 'atlas.demo.requests.v1'

function readLocal() {
  const saved = safeJsonParse(localStorage.getItem(LOCAL_KEY), null)
  return { created: saved?.created || [], updates: saved?.updates || {} }
}

function writeLocal(next) {
  localStorage.setItem(LOCAL_KEY, JSON.stringify(next))
}

export function RequestsProvider({ children }) {
  const { user, token } = useAuth()
  const [serverRequests, setServerRequests] = useState([])
  const [local, setLocal] = useState(readLocal)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [source, setSource] = useState('demo') // demo | server

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    if (!token) {
      setSource('demo')
      setLoading(false)
      return
    }
    try {
      const data = await api.requests()
      const list = Array.isArray(data) ? data : data?.requests || []
      setServerRequests(list)
      setSource('server')
    } catch (err) {
      setSource('demo')
      if (err instanceof ApiError && err.status !== 0) setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [token])

  useEffect(() => {
    load()
  }, [load])

  const requests = useMemo(() => {
    const base = mergeRequests(DEMO_REQUESTS, local.created, serverRequests)
    return base.map((r) => (local.updates[r.id] ? { ...r, ...local.updates[r.id] } : r))
  }, [local, serverRequests])

  const myRequests = useMemo(() => {
    if (!user) return []
    return requests.filter((r) => r.userId === user.id || r.requesterEmail === user.email)
  }, [requests, user])

  const volunteerQueue = useMemo(() => {
    if (!user || user.role !== 'volunteer') return []
    // The server decides identity. Never invent a volunteer id in the browser.
    const me = user.volunteerId || null
    return requests.filter((r) => r.status === 'open' || (me && r.assignedVolunteerId === me))
  }, [requests, user])

  const completedByMe = useMemo(() => {
    if (!user || user.role !== 'volunteer') return []
    const me = user.volunteerId || null
    return requests.filter((r) => me && r.assignedVolunteerId === me && r.status === 'completed')
  }, [requests, user])

  const persistLocal = useCallback((next) => {
    setLocal(next)
    writeLocal(next)
  }, [])

  const createRequest = useCallback(
    async (payload) => {
      if (!user) throw new Error('Sign in to create an assistance request.')
      const now = new Date().toISOString()
      const base = {
        type: payload.type || 'General',
        severity: payload.severity || 'medium',
        need: payload.need,
        people: Number(payload.people) || 1,
        skillsRequired: payload.skillsRequired || [],
        lat: payload.lat,
        lon: payload.lon,
        locationName: payload.locationName,
        district: payload.district,
        state: payload.state,
        locationPrecision: payload.locationPrecision || 'approximate',
        contactConsent: Boolean(payload.contactConsent),
        contactPhone: payload.contactPhone || '',
        source: 'assistance',
      }

      if (token && source === 'server') {
        try {
          const created = await api.createRequest(base, token)
          setServerRequests((prev) => [created, ...prev])
          return created
        } catch (err) {
          if (!(err instanceof ApiError) || err.status === 0) {
            // fall through to local demo persistence
          } else {
            throw err
          }
        }
      }

      const count = local.created.length + 1
      const record = {
        id: `req-local-${Date.now()}`,
        code: `REQ-${String(3100 + count)}`,
        userId: user.id,
        requesterName: user.name,
        requesterEmail: user.email,
        ...base,
        status: 'open',
        assignedVolunteerId: null,
        assignedVolunteerName: null,
        createdAt: now,
        updatedAt: now,
        isDemo: true,
        timeline: [
          { at: now, label: 'Request created', note: 'Assistance request created in the local demonstration workspace.' },
          { at: now, label: 'Awaiting volunteer match', note: 'No real notification has been sent.' },
        ],
      }
      const next = { ...local, created: [record, ...local.created] }
      persistLocal(next)
      return record
    },
    [user, token, source, local, persistLocal],
  )

  const patchRequest = useCallback(
    async (id, patch, { volunteerAction = false } = {}) => {
      const now = new Date().toISOString()
      const existing = requests.find((r) => r.id === id)
      if (!existing) throw new Error('Request not found.')

      if (token && source === 'server' && !id.startsWith('req-local-')) {
        try {
          const updated = await api.updateRequest(id, patch, token)
          setServerRequests((prev) => prev.map((r) => (r.id === id ? updated : r)))
          return updated
        } catch (err) {
          if (!(err instanceof ApiError) || err.status === 0) {
            /* fall back */
          } else {
            throw err
          }
        }
      }

      const timelineEntry = {
        at: now,
        label: patch.timelineLabel || `Status: ${patch.status || 'updated'}`,
        note: patch.timelineNote || (volunteerAction ? 'Updated by a volunteer in the demonstration workspace.' : 'Updated in the demonstration workspace.'),
      }
      const merged = {
        ...existing,
        ...patch,
        updatedAt: now,
        timeline: [...(existing.timeline || []), timelineEntry],
      }
      const next = { ...local, updates: { ...local.updates, [id]: merged } }
      persistLocal(next)
      return merged
    },
    [requests, token, source, local, persistLocal],
  )

  const acceptRequest = useCallback(
    async (id) => {
      if (!user || user.role !== 'volunteer' || user.volunteerVerification !== 'verified') {
        throw new Error('Only verified volunteers can accept requests.')
      }
      if (!user.volunteerId) throw new Error('No approved volunteer profile is linked to this account.')
      const volunteer = {
        assignedVolunteerId: user.volunteerId,
        assignedVolunteerName: user.name,
        status: 'accepted',
        timelineLabel: `Accepted by ${user.name}`,
        timelineNote: 'Volunteer accepted the request. This is a demonstration action — no real dispatch occurred.',
      }
      return patchRequest(id, volunteer, { volunteerAction: true })
    },
    [user, patchRequest],
  )

  const declineRequest = useCallback(
    async (id) => {
      if (!user || user.role !== 'volunteer') throw new Error('Only verified volunteers can decline requests.')
      return patchRequest(
        id,
        {
          status: 'declined',
          assignedVolunteerId: null,
          assignedVolunteerName: null,
          timelineLabel: 'Declined by volunteer',
          timelineNote: 'The request returns to the demonstration queue. No real notification occurred.',
        },
        { volunteerAction: true },
      )
    },
    [user, patchRequest],
  )

  const updateStatus = useCallback(
    async (id, status) => {
      if (!user || user.role !== 'volunteer') throw new Error('Only volunteers can update request status.')
      const labels = { en_route: 'Volunteer en route', on_scene: 'Volunteer on scene', completed: 'Assistance completed' }
      return patchRequest(
        id,
        { status, timelineLabel: labels[status] || `Status: ${status}`, timelineNote: 'Demonstration status update.' },
        { volunteerAction: true },
      )
    },
    [user, patchRequest],
  )

  const cancelRequest = useCallback(
    async (id) => {
      const existing = requests.find((r) => r.id === id)
      if (!existing) throw new Error('Request not found.')
      if (!user || (existing.userId !== user.id && user.role !== 'admin')) throw new Error('You cannot cancel this request.')
      if (['completed', 'cancelled'].includes(existing.status)) return existing
      return patchRequest(id, {
        status: 'cancelled',
        timelineLabel: 'Cancelled by requester',
        timelineNote: 'The requester cancelled this demonstration request.',
      })
    },
    [requests, user, patchRequest],
  )

  const value = useMemo(
    () => ({
      requests,
      myRequests,
      volunteerQueue,
      completedByMe,
      loading,
      error,
      source,
      createRequest,
      acceptRequest,
      declineRequest,
      updateStatus,
      cancelRequest,
      reload: load,
    }),
    [requests, myRequests, volunteerQueue, completedByMe, loading, error, source, createRequest, acceptRequest, declineRequest, updateStatus, cancelRequest, load],
  )

  return <RequestsContext.Provider value={value}>{children}</RequestsContext.Provider>
}

export function useRequests() {
  const ctx = useContext(RequestsContext)
  if (!ctx) throw new Error('useRequests must be used inside RequestsProvider')
  return ctx
}
