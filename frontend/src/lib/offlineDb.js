/**
 * ATLAS AI — offline storage (IndexedDB).
 *
 * Stores the SOS outbox, the local emergency profile and the last known location.
 * These records are designed to survive page reloads and network loss. Delivery
 * status is only advanced after a real backend response — see SosContext.
 */

import { openDB } from 'idb'

const DB_NAME = 'atlas-offline'
const DB_VERSION = 2

let dbPromise = null

function getDb() {
  if (!dbPromise) {
    dbPromise = openDB(DB_NAME, DB_VERSION, {
      upgrade(db, oldVersion) {
        if (!db.objectStoreNames.contains('sos')) {
          const store = db.createObjectStore('sos', { keyPath: 'id' })
          store.createIndex('status', 'status')
          store.createIndex('createdAt', 'createdAt')
        }
        if (!db.objectStoreNames.contains('profile')) {
          db.createObjectStore('profile', { keyPath: 'id' })
        }
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'key' })
        }
        // v2 adds a dedicated last-known-location record
        if (oldVersion < 2 && !db.objectStoreNames.contains('location')) {
          db.createObjectStore('location', { keyPath: 'id' })
        }
      },
      blocked() {
        console.warn('[ATLAS] Offline database upgrade blocked by another open tab.')
      },
      blocking() {
        console.warn('[ATLAS] A newer version of the offline database is waiting.')
      },
      terminated() {
        console.warn('[ATLAS] Offline database connection terminated.')
        dbPromise = null
      },
    })
  }
  return dbPromise
}

export function newClientId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID()
  return `sos-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

export async function addSos(record) {
  const db = await getDb()
  await db.put('sos', record)
  return record
}

export async function updateSos(id, patch) {
  const db = await getDb()
  const existing = await db.get('sos', id)
  if (!existing) return null
  const next = { ...existing, ...patch, updatedAt: new Date().toISOString() }
  await db.put('sos', next)
  return next
}

export async function getSos(id) {
  const db = await getDb()
  return db.get('sos', id)
}

export async function listSos() {
  const db = await getDb()
  const all = await db.getAll('sos')
  return all.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
}

export async function removeSos(id) {
  const db = await getDb()
  await db.delete('sos', id)
}

export async function countPendingSos() {
  const all = await listSos()
  return all.filter((s) => ['pending_offline', 'queued', 'sending', 'failed'].includes(s.status)).length
}

export async function saveEmergencyProfile(profile) {
  const db = await getDb()
  const record = { ...profile, id: 'primary', updatedAt: new Date().toISOString() }
  await db.put('profile', record)
  return record
}

export async function getEmergencyProfile() {
  const db = await getDb()
  return (await db.get('profile', 'primary')) || null
}

export async function saveLastLocation(location) {
  const db = await getDb()
  const record = { ...location, id: 'last-known', savedAt: new Date().toISOString() }
  await db.put('location', record)
  return record
}

export async function getLastLocation() {
  const db = await getDb()
  return (await db.get('location', 'last-known')) || null
}

export async function clearLastLocation() {
  const db = await getDb()
  await db.delete('location', 'last-known')
}

export async function setSetting(key, value) {
  const db = await getDb()
  await db.put('settings', { key, value, updatedAt: new Date().toISOString() })
}

export async function getSetting(key, fallback = null) {
  const db = await getDb()
  const row = await db.get('settings', key)
  return row ? row.value : fallback
}

export async function clearOfflineData() {
  const db = await getDb()
  await Promise.all(['sos', 'profile', 'location'].map((store) => db.clear(store)))
}

/** Diagnostics used by the Settings privacy panel. */
export async function offlineDiagnostics() {
  try {
    const [sos, profile, location] = await Promise.all([listSos(), getEmergencyProfile(), getLastLocation()])
    return {
      available: true,
      sosCount: sos.length,
      pendingCount: sos.filter((s) => ['pending_offline', 'queued', 'failed'].includes(s.status)).length,
      hasProfile: Boolean(profile),
      hasLocation: Boolean(location),
      lastLocationAt: location?.savedAt || null,
    }
  } catch (error) {
    return { available: false, error: error?.message || 'IndexedDB is unavailable in this browser.' }
  }
}
