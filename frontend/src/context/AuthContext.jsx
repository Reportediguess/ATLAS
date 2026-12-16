import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api, ApiError, setAuthToken } from '../lib/api'
import { safeJsonParse } from '../lib/utils'
import { DEMO_ACCOUNTS, DISCLAIMER, ROLE_LABELS } from '../data/demo'
import { DEMO_VOLUNTEERS } from '../data/volunteers'

const AuthContext = createContext(null)
const STORAGE_KEY = 'atlas.auth.v1'

function localDemoUser(role) {
  const account = DEMO_ACCOUNTS[role] || DEMO_ACCOUNTS.user
  const volunteer = DEMO_VOLUNTEERS.find((v) => v.userId === account.email) || DEMO_VOLUNTEERS.find((v) => v.userId === 'u-volunteer')
  return {
    id: role === 'volunteer' ? 'u-volunteer' : role === 'admin' ? 'u-admin' : 'u-user',
    name: account.name,
    email: account.email,
    role,
    roleLabel: ROLE_LABELS[role],
    phone: account.phone,
    language: account.language,
    homeLocationId: account.homeLocationId,
    isDemo: true,
    localOnly: true,
    volunteerId: role === 'volunteer' ? volunteer?.id : null,
    volunteerVerification: role === 'volunteer' ? 'verified' : null,
  }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [token, setToken] = useState(null)
  const [status, setStatus] = useState('loading')
  const [notice, setNotice] = useState(null)

  // Restore session.
  useEffect(() => {
    let cancelled = false
    async function restore() {
      const saved = safeJsonParse(localStorage.getItem(STORAGE_KEY), null)
      if (!saved?.token && !saved?.user) {
        setStatus('anonymous')
        return
      }
      if (saved.localOnly && saved.user) {
        setAuthToken(null)
        if (!cancelled) {
          setUser({ ...saved.user, localOnly: true })
          setToken(null)
          setStatus('authenticated')
        }
        return
      }
      setAuthToken(saved.token)
      try {
        const me = await api.me(saved.token)
        if (cancelled) return
        setUser(me.user || me)
        setToken(saved.token)
        setStatus('authenticated')
      } catch (error) {
        if (cancelled) return
        if (error instanceof ApiError && error.status === 0) {
          // Backend temporarily unreachable: keep the last known non-local session
          // but flag it, rather than silently logging the user out.
          setUser(saved.user || null)
          setToken(saved.token || null)
          setStatus(saved.user ? 'authenticated' : 'anonymous')
        } else {
          localStorage.removeItem(STORAGE_KEY)
          setAuthToken(null)
          setStatus('anonymous')
        }
      }
    }
    restore()
    return () => {
      cancelled = true
    }
  }, [])

  const persist = useCallback((nextUser, nextToken, localOnly = false) => {
    setUser(nextUser)
    setToken(nextToken)
    setAuthToken(nextToken)
    setStatus('authenticated')
    if (nextUser) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ user: nextUser, token: nextToken, localOnly }))
    }
  }, [])

  const login = useCallback(
    async (email, password) => {
      const normalized = email.trim().toLowerCase()
      try {
        const data = await api.login(normalized, password)
        const nextUser = { ...data.user, localOnly: false }
        persist(nextUser, data.token, false)
        setNotice(null)
        return { user: nextUser, localOnly: false }
      } catch (error) {
        // A seeded demo account may still sign in locally when the backend is
        // genuinely unreachable. Probe `/api/health` first: a failed login on a
        // static host (HTML 404/500) or a CORS problem must not be reported as
        // "backend offline" if the API is actually reachable.
        const demoEntry = Object.entries(DEMO_ACCOUNTS).find(([, a]) => a.email === normalized && a.password === password)
        if (demoEntry) {
          let backendOnline = false
          try {
            const health = await api.health()
            backendOnline = String(health?.status || '').toLowerCase() === 'ok'
          } catch {
            backendOnline = false
          }
          if (!backendOnline) {
            const localUser = localDemoUser(demoEntry[0])
            persist(localUser, null, true)
            setNotice('Backend offline — you are in a local-only demonstration session. No server actions will be recorded.')
            return { user: localUser, localOnly: true }
          }
          if (error instanceof ApiError && error.status === 0) {
            throw new ApiError(
              'The backend is online, but the sign-in request did not complete. Check the login endpoint or CORS configuration.',
              0,
              error.details,
            )
          }
        }
        throw error
      }
    },
    [persist],
  )

  const register = useCallback(
    async ({ name, email, password, role = 'user', phone = '', language = 'en', homeLocationId = 'mumbai' }) => {
      const data = await api.register({ name, email, password, role, phone, language, home_location_id: homeLocationId })
      persist({ ...data.user, localOnly: false }, data.token, false)
      return data.user
    },
    [persist],
  )

  const demoLogin = useCallback(
    async (role = 'user') => {
      const account = DEMO_ACCOUNTS[role] || DEMO_ACCOUNTS.user
      return login(account.email, account.password)
    },
    [login],
  )

  const logout = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY)
    setAuthToken(null)
    setUser(null)
    setToken(null)
    setStatus('anonymous')
    setNotice(null)
  }, [])

  const updateUser = useCallback(
    (patch) => {
      setUser((prev) => {
        if (!prev) return prev
        const next = { ...prev, ...patch }
        const saved = safeJsonParse(localStorage.getItem(STORAGE_KEY), null)
        if (saved) localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...saved, user: next }))
        return next
      })
    },
    [],
  )

  const value = useMemo(
    () => ({
      user,
      token,
      status,
      notice,
      isAuthenticated: Boolean(user),
      isVolunteer: user?.role === 'volunteer',
      isAdmin: user?.role === 'admin',
      login,
      register,
      demoLogin,
      logout,
      updateUser,
      disclaimer: DISCLAIMER,
    }),
    [user, token, status, notice, login, register, demoLogin, logout, updateUser],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
