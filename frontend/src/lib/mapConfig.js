/**
 * ATLAS base-map configuration.
 *
 * Default: OpenStreetMap raster tiles — free, no key, no account.
 *
 * Optional: CARTO "Dark Matter" raster tiles. CARTO raster basemaps require a
 * Basemaps API key (free tier) appended as `?key=...`. Set VITE_CARTO_API_KEY
 * in frontend/.env.local to use them. Anything prefixed with VITE_ is bundled
 * into the browser build, so only put a browser-visible, domain-restricted
 * map token here — never a private server credential.
 *
 * VITE_MAP_PROVIDER can force `osm` or `carto`. With no value the app uses
 * CARTO when a key is present, otherwise OpenStreetMap.
 */

const env = import.meta.env || {}

const CARTO_KEY = String(env.VITE_CARTO_API_KEY || '').trim()
const REQUESTED_PROVIDER = String(env.VITE_MAP_PROVIDER || '').trim().toLowerCase()

const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors'

const CARTO_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attribution/" target="_blank" rel="noreferrer">CARTO</a>'

export const BASE_MAPS = {
  osm: {
    id: 'osm',
    label: 'OpenStreetMap',
    shortLabel: 'OpenStreetMap base',
    // Requested explicitly by the task and the OpenStreetMap tile policy.
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: OSM_ATTRIBUTION,
    textAttribution: 'OpenStreetMap contributors',
    maxZoom: 19,
    minZoom: 0,
    className: 'atlas-osm-tiles',
    requiresKey: false,
  },
  carto: {
    id: 'carto',
    label: 'CARTO Dark Matter',
    shortLabel: 'CARTO dark base',
    // CARTO raster basemaps need ?key=YOUR_KEY. See carto.com/basemaps/apikey.
    url: `https://{s}.basemaps.cartocdn.com/rastertiles/dark_all/{z}/{x}/{y}.png?key=${encodeURIComponent(CARTO_KEY)}`,
    attribution: CARTO_ATTRIBUTION,
    textAttribution: 'OpenStreetMap contributors · CARTO',
    subdomains: 'abcd',
    maxZoom: 19,
    minZoom: 0,
    className: 'atlas-carto-tiles',
    requiresKey: true,
  },
}

export const HAS_CARTO_KEY = Boolean(CARTO_KEY)

export function resolveBaseMapId() {
  if (REQUESTED_PROVIDER === 'osm') return 'osm'
  if (REQUESTED_PROVIDER === 'carto') return CARTO_KEY ? 'carto' : 'osm'
  return CARTO_KEY ? 'carto' : 'osm'
}

export function resolveBaseMap() {
  return BASE_MAPS[resolveBaseMapId()] || BASE_MAPS.osm
}

/**
 * Module-level "which base map is actually on screen" store. The configured
 * provider can differ from the running one (an invalid CARTO key falls back to
 * OpenStreetMap), so UI labels subscribe here instead of reading the config.
 */
let activeBaseMapId = resolveBaseMapId()
const baseMapListeners = new Set()

export function getActiveBaseMapId() {
  return activeBaseMapId
}

export function setActiveBaseMapId(id) {
  if (!BASE_MAPS[id] || id === activeBaseMapId) return
  activeBaseMapId = id
  baseMapListeners.forEach((listener) => listener())
}

export function subscribeBaseMap(listener) {
  baseMapListeners.add(listener)
  return () => baseMapListeners.delete(listener)
}

export const ACTIVE_BASE_MAP = resolveBaseMap()

/**
 * Shown when a keyed provider was requested but cannot be used. Normal
 * deployments (no key, default OSM) get `null` and see no banner.
 */
export const BASE_MAP_CONFIG_NOTICE =
  REQUESTED_PROVIDER === 'carto' && !CARTO_KEY
    ? 'CARTO base map requested without an API key. Using OpenStreetMap instead.'
    : null

/**
 * CARTO answers a missing or invalid key with HTTP 200 and a static watermark
 * image (`ETag: "wm-…"`), so Leaflet's `tileerror` never fires. Validate one
 * tile up front and report whether the key is usable. Network/CORS failures
 * are treated as "unverified" so a transient outage does not disable CARTO.
 */
export async function validateCartoKey() {
  if (!CARTO_KEY) return { ok: false, reason: 'missing' }
  const probe = `https://a.basemaps.cartocdn.com/rastertiles/dark_all/3/4/2.png?key=${encodeURIComponent(CARTO_KEY)}`
  try {
    const response = await fetch(probe, { cache: 'no-store' })
    if (!response.ok) return { ok: false, reason: `HTTP ${response.status}` }
    const etag = response.headers.get('etag') || ''
    const length = Number(response.headers.get('content-length'))
    // The watermark ETag starts with `wm-`; content length is a backup for
    // proxies that strip ETag (the watermark is ~2.5 KB).
    const watermark = /(^|\W)wm-/i.test(etag) || (!etag && length === 2513)
    return watermark ? { ok: false, reason: 'invalid or expired key' } : { ok: true }
  } catch {
    return { ok: true, unverified: true }
  }
}
