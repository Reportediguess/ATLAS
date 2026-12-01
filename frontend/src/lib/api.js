/**
 * ATLAS AI — API client.
 *
 * The frontend is designed to run with the FastAPI backend. When the backend is
 * unreachable, read-only demonstration data is used and the UI clearly switches
 * to "DEMO" mode. Authentication in local demo mode is explicitly local-only.
 */

const API_BASE = import.meta.env.VITE_API_URL || '/api'

export class ApiError extends Error {
  constructor(message, status = 0, details = null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.details = details
  }
}

let authToken = null

export function setAuthToken(token) {
  authToken = token || null
}

export function getAuthToken() {
  return authToken
}

async function request(path, { method = 'GET', body, token, timeout = 9000, headers = {} } = {}) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeout)
  try {
    const res = await fetch(`${API_BASE}${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(token || authToken ? { Authorization: `Bearer ${token || authToken}` } : {}),
        ...headers,
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    })
    const text = await res.text()
    let data = null
    try {
      data = text ? JSON.parse(text) : null
    } catch {
      data = { detail: text }
    }
    if (!res.ok) {
      const message = data?.detail || data?.message || `Request failed (${res.status})`
      throw new ApiError(typeof message === 'string' ? message : JSON.stringify(message), res.status, data)
    }
    return data
  } catch (error) {
    if (error.name === 'AbortError') throw new ApiError('The server did not respond in time.', 0, null)
    if (error instanceof ApiError) throw error
    throw new ApiError('Cannot reach the ATLAS backend. Demonstration data may still be available.', 0, null)
  } finally {
    clearTimeout(timer)
  }
}

export const api = {
  request,
  health: () => request('/health', { timeout: 4000 }),

  login: (email, password) => request('/auth/login', { method: 'POST', body: { email, password } }),
  register: (payload) => request('/auth/register', { method: 'POST', body: payload }),
  me: (token) => request('/auth/me', { token }),

  weather: (params) => {
    const q = new URLSearchParams(params).toString()
    return request(`/weather?${q}`, { timeout: 12000 })
  },
  alerts: () => request('/alerts'),
  disasters: (params = {}) => {
    const q = new URLSearchParams(params).toString()
    return request(`/disasters${q ? `?${q}` : ''}`)
  },
  risk: (params) => {
    const q = new URLSearchParams(params).toString()
    return request(`/risk?${q}`)
  },
  volunteers: (params = {}) => {
    const q = new URLSearchParams(params).toString()
    return request(`/volunteers${q ? `?${q}` : ''}`)
  },
  requests: () => request('/requests'),
  createRequest: (payload, token) => request('/requests', { method: 'POST', body: payload, token }),
  updateRequest: (id, payload, token) => request(`/requests/${id}`, { method: 'PATCH', body: payload, token }),
  sos: (payload, token) => request('/sos', { method: 'POST', body: payload, token, timeout: 12000 }),
  listSos: (token) => request('/sos', { token }),
  ackSos: (id, token) => request(`/sos/${id}/acknowledge`, { method: 'POST', token }),
  chat: (payload, token) => request('/ai/chat', { method: 'POST', body: payload, token, timeout: 30000 }),
}
