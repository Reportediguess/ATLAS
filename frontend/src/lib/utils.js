import { clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs) {
  return twMerge(clsx(inputs))
}

export const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n))

/** Number formatting with Indian digit grouping where useful. */
export function fmtNumber(value, digits = 0) {
  if (value == null || Number.isNaN(Number(value))) return '—'
  return new Intl.NumberFormat('en-IN', {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  }).format(Number(value))
}

export function compactNumber(value) {
  if (value == null || Number.isNaN(Number(value))) return '—'
  const n = Number(value)
  if (n >= 1e7) return `${(n / 1e7).toFixed(n >= 1e8 ? 0 : 1)} cr`
  if (n >= 1e5) return `${(n / 1e5).toFixed(n >= 1e6 ? 0 : 1)} lakh`
  if (n >= 1e3) return `${(n / 1e3).toFixed(n >= 1e4 ? 0 : 1)}k`
  return String(n)
}

export function usd(value) {
  if (!value) return '—'
  if (value >= 1e9) return `$${(value / 1e9).toFixed(1)}B`
  if (value >= 1e6) return `$${(value / 1e6).toFixed(0)}M`
  return `$${fmtNumber(value)}`
}

const IST = 'Asia/Kolkata'

export function fmtDate(value, opts = {}) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: IST,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    ...opts,
  }).format(d)
}

export function fmtTime(value, opts = {}) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return '—'
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: IST,
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
    ...opts,
  }).format(d)
}

export function fmtDateTime(value) {
  if (!value) return '—'
  return `${fmtDate(value)} · ${fmtTime(value)} IST`
}

export function fmtShortDay(value) {
  return fmtDate(value, { weekday: 'short', day: 'numeric', month: 'short' })
}

export function fmtHour(value) {
  return fmtTime(value, { hour: '2-digit', minute: '2-digit', hour12: false })
}

export function relativeTime(value) {
  if (!value) return '—'
  const then = new Date(value).getTime()
  if (Number.isNaN(then)) return '—'
  const diff = Date.now() - then
  const abs = Math.abs(diff)
  const suffix = diff >= 0 ? 'ago' : 'from now'
  const mins = Math.round(abs / 60000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins} min ${suffix}`
  const hours = Math.round(mins / 60)
  if (hours < 24) return `${hours} hr ${suffix}`
  const days = Math.round(hours / 24)
  if (days < 30) return `${days} day${days === 1 ? '' : 's'} ${suffix}`
  return `${Math.round(days / 30)} mo ${suffix}`
}

export function dateStamp(value = new Date()) {
  const d = new Date(value)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}${m}${day}`
}

export function defaultPeriod() {
  // The demonstration uses a rolling 24-hour assessment window ending "now".
  return { from: Date.now() - 86400000, to: Date.now() }
}

/** Beaufort-style descriptive band for wind speeds. */
export function windBand(kmh) {
  if (kmh == null) return { label: 'Unknown', description: 'No wind measurement available.' }
  if (kmh < 2) return { label: 'Calm', description: 'Smoke rises vertically.' }
  if (kmh < 12) return { label: 'Light breeze', description: 'Leaves rustle; wind felt on the face.' }
  if (kmh < 20) return { label: 'Gentle breeze', description: 'Small branches move; loose paper lifts.' }
  if (kmh < 30) return { label: 'Moderate breeze', description: 'Dust and loose paper rise; small branches sway.' }
  if (kmh < 40) return { label: 'Fresh breeze', description: 'Small trees sway; umbrellas become difficult to use.' }
  if (kmh < 50) return { label: 'Strong breeze', description: 'Large branches move; walking against the wind is tiring.' }
  if (kmh < 62) return { label: 'Near gale', description: 'Whole trees move; loose objects are blown around.' }
  if (kmh < 75) return { label: 'Gale', description: 'Twigs break; structural damage is possible.' }
  if (kmh < 89) return { label: 'Strong gale', description: 'Roof tiles and branches can be dislodged.' }
  if (kmh < 103) return { label: 'Storm', description: 'Trees uprooted; significant structural damage likely.' }
  if (kmh < 118) return { label: 'Violent storm', description: 'Widespread damage; avoid travel.' }
  return { label: 'Hurricane force', description: 'Extremely dangerous; shelter in a sturdy building.' }
}

export function formatCoords(lat, lon, precision = 3) {
  if (lat == null || lon == null) return '—'
  const ns = lat >= 0 ? 'N' : 'S'
  const ew = lon >= 0 ? 'E' : 'W'
  return `${Math.abs(lat).toFixed(precision)}°${ns}, ${Math.abs(lon).toFixed(precision)}°${ew}`
}

export function initials(name = '') {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('')
}

export function safeJsonParse(value, fallback = null) {
  try {
    return value ? JSON.parse(value) : fallback
  } catch {
    return fallback
  }
}

/** Download a text blob (CSV/JSON) without any network request. */
export function downloadBlob(filename, content, type = 'text/plain;charset=utf-8') {
  const blob = content instanceof Blob ? content : new Blob([content], { type })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Copy text with a graceful fallback. */
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

/** Convert an array of objects to CSV. */
export function toCsv(rows, columns) {
  const escape = (v) => {
    const s = v == null ? '' : String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const header = columns.map((c) => escape(c.label)).join(',')
  const body = rows.map((r) => columns.map((c) => escape(typeof c.value === 'function' ? c.value(r) : r[c.key])).join(',')).join('\n')
  return `\uFEFF${header}\n${body}`
}

export function timeAgoShort(iso) {
  if (!iso) return '—'
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000)
  if (mins < 1) return 'now'
  if (mins < 60) return `${mins}m`
  const h = Math.round(mins / 60)
  if (h < 24) return `${h}h`
  return `${Math.round(h / 24)}d`
}
