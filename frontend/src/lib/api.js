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

/**
 * Stream an assistant response over Server-Sent Events.
 *
 * The backend emits `event: meta|delta|tool|error|done` blocks. This parser is
 * intentionally small and does not assume a library. It rejects non-2xx
 * responses with the same ApiError shape as the normal client.
 */
async function streamChat(payload, { token, signal, onEvent } = {}) {
  const res = await fetch(`${API_BASE}/ai/chat/stream`, {
    method: 'POST',
    headers: {
      Accept: 'text/event-stream',
      'Content-Type': 'application/json',
      ...(token || authToken ? { Authorization: `Bearer ${token || authToken}` } : {}),
    },
    body: JSON.stringify(payload),
    signal,
  })

  if (!res.ok) {
    const text = await res.text()
    let data = null
    try {
      data = text ? JSON.parse(text) : null
    } catch {
      data = { detail: text }
    }
    const message = data?.detail || data?.message || `Request failed (${res.status})`
    throw new ApiError(typeof message === 'string' ? message : JSON.stringify(message), res.status, data)
  }
  if (!res.body) throw new ApiError('Streaming is not supported by this browser.', 0, null)

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  const dispatch = (block) => {
    let event = 'message'
    const dataLines = []
    for (const line of block.split('\n')) {
      if (line.startsWith('event:')) event = line.slice(6).trim()
      else if (line.startsWith('data:')) dataLines.push(line.slice(5).trim())
    }
    if (!dataLines.length) return
    const raw = dataLines.join('\n')
    try {
      onEvent?.(event, JSON.parse(raw))
    } catch {
      // A malformed event should not kill an otherwise usable stream.
    }
  }

  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      buffer = buffer.replace(/\r\n/g, '\n')
      let boundary = buffer.indexOf('\n\n')
      while (boundary !== -1) {
        const block = buffer.slice(0, boundary).replace(/\r/g, '')
        buffer = buffer.slice(boundary + 2)
        if (block.trim()) dispatch(block)
        boundary = buffer.indexOf('\n\n')
      }
    }
    if (buffer.trim()) dispatch(buffer.replace(/\r/g, ''))
  } finally {
    reader.releaseLock?.()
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
  geocode: (query, count = 8) => {
    const q = new URLSearchParams({ q: query, count: String(count) }).toString()
    return request(`/geocode?${q}`, { timeout: 9000 })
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
  getSos: (id, token) => request(`/sos/${id}`, { token }),
  updateSosConsent: (id, payload, token) => request(`/sos/${id}/consent`, { method: 'POST', body: payload, token }),
  sosInbox: (token) => request('/sos/inbox', { token }),
  ackSos: (id, token) => request(`/sos/${id}/acknowledge`, { method: 'POST', token }),
  acceptSos: (id, token) => request(`/sos/${id}/accept`, { method: 'POST', token }),
  declineSos: (id, token) => request(`/sos/${id}/decline`, { method: 'POST', token }),
  updateSosStatus: (id, payload, token) => request(`/sos/${id}/status`, { method: 'POST', body: payload, token }),
  cancelSos: (id, token) => request(`/sos/${id}/cancel`, { method: 'POST', token }),
  notifications: (token) => request('/notifications', { token }),
  readNotification: (id, token) => request(`/notifications/${id}/read`, { method: 'POST', token }),
  readAllNotifications: (token) => request('/notifications/read-all', { method: 'POST', token }),
  chat: (payload, token) => request('/ai/chat', { method: 'POST', body: payload, token, timeout: 45000 }),
  chatStream: streamChat,
  aiStatus: () => request('/ai/status', { timeout: 5000 }),
  aiUsage: (token) => request('/ai/usage', { token }),
}
