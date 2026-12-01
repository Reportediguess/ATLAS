import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, Crosshair, Loader2, MapPin, Search, ShieldCheck } from 'lucide-react'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'
import { LOCATION_CATALOGUE, searchLocations } from '../../data/locations'
import { useLocation } from '../../context/LocationContext'
import { cn, safeJsonParse } from '../../lib/utils'

const RECENT_KEY = 'atlas.recent.locations.v1'

export function LocationSearch({ open, onClose }) {
  const { location, setLocation, requestDeviceLocation, device } = useLocation()
  const [query, setQuery] = useState('')
  const [cursor, setCursor] = useState(0)
  const [geoLoading, setGeoLoading] = useState(false)
  const [geoError, setGeoError] = useState(null)
  const [recent, setRecent] = useState(() => safeJsonParse(localStorage.getItem(RECENT_KEY), []) || [])
  const inputRef = useRef(null)

  const results = useMemo(() => searchLocations(query).slice(0, 40), [query])

  useEffect(() => {
    if (!open) return
    setQuery('')
    setCursor(0)
    setGeoError(null)
    const timer = setTimeout(() => inputRef.current?.focus(), 120)
    return () => clearTimeout(timer)
  }, [open])

  const choose = (loc) => {
    setLocation(loc, 'search')
    const next = [loc, ...recent.filter((r) => r.id !== loc.id)].slice(0, 5)
    setRecent(next)
    localStorage.setItem(RECENT_KEY, JSON.stringify(next))
    onClose()
  }

  const useDevice = async () => {
    setGeoLoading(true)
    setGeoError(null)
    try {
      await requestDeviceLocation()
      onClose()
    } catch (error) {
      setGeoError(error.message)
    } finally {
      setGeoLoading(false)
    }
  }

  const onKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setCursor((c) => Math.min(results.length - 1, c + 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setCursor((c) => Math.max(0, c - 1))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (results[cursor]) choose(results[cursor])
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Select a location"
      description="Search an Indian city or district. Choosing a location changes the weather and risk context; it does not enable device tracking."
      width="max-w-xl"
      icon={MapPin}
    >
      <div className="relative">
        <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-atlas-faint" />
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setCursor(0)
          }}
          onKeyDown={onKeyDown}
          placeholder="Search Mumbai, Wayanad, Guwahati…"
          className="input h-10 pl-9 pr-16"
          aria-label="Search locations"
        />
        <span className="kbd absolute right-2.5 top-1/2 -translate-y-1/2">Enter</span>
      </div>

      {!query && recent.length > 0 && (
        <div className="mt-3">
          <p className="label-xs mb-1.5">Recent</p>
          <div className="flex flex-wrap gap-1.5">
            {recent.map((r) => (
              <button
                key={r.id}
                onClick={() => choose(r)}
                className="rounded-full border border-white/[0.08] bg-white/[0.03] px-2.5 py-1 text-[10px] text-atlas-muted transition-colors hover:border-atlas-cyan/30 hover:text-atlas-cyan"
              >
                {r.name}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="mt-3 flex flex-wrap gap-1.5">
        {['mumbai', 'delhi', 'chennai', 'kolkata', 'kochi', 'guwahati'].map((id) => {
          const loc = LOCATION_CATALOGUE.find((l) => l.id === id)
          return (
            <button
              key={id}
              onClick={() => choose(loc)}
              className="rounded-full border border-white/[0.07] bg-white/[0.025] px-2.5 py-1 text-[10px] text-atlas-muted transition-colors hover:border-white/15 hover:text-slate-200"
            >
              {loc.name}
            </button>
          )
        })}
      </div>

      <div className="mt-3">
        <div className="flex items-center justify-between">
          <p className="label-xs">{query ? `${results.length} matches` : 'All reference locations'}</p>
          <p className="text-[9px] text-atlas-faint">Approximate centroids</p>
        </div>
        <div className="mt-1.5 max-h-[300px] overflow-y-auto pr-1">
          {results.length === 0 ? (
            <p className="py-8 text-center text-xs text-atlas-muted">No locations match “{query}”. Try a city or district name.</p>
          ) : (
            results.map((loc, i) => {
              const active = loc.id === location?.id
              return (
                <button
                  key={loc.id}
                  onMouseEnter={() => setCursor(i)}
                  onClick={() => choose(loc)}
                  className={cn(
                    'flex w-full items-center gap-3 rounded-lg border px-2.5 py-2 text-left transition-colors',
                    cursor === i ? 'border-white/[0.1] bg-white/[0.055]' : 'border-transparent hover:bg-white/[0.035]',
                    active && 'border-atlas-cyan/25 bg-atlas-cyan/[0.06]',
                  )}
                >
                  <span className={cn('grid h-7 w-7 shrink-0 place-items-center rounded-md border', active ? 'border-atlas-cyan/30 bg-atlas-cyan/10 text-atlas-cyan' : 'border-white/[0.07] bg-white/[0.03] text-atlas-faint')}>
                    <MapPin size={12.5} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate text-xs font-medium text-slate-100">{loc.name}</span>
                      {active && <Check size={11} className="text-atlas-cyan" />}
                    </span>
                    <span className="block truncate text-[9.5px] text-atlas-faint">
                      {loc.district}, {loc.state} · {loc.region}
                    </span>
                  </span>
                  <span className="mono shrink-0 text-[8.5px] text-atlas-faint">
                    {loc.lat.toFixed(2)}, {loc.lon.toFixed(2)}
                  </span>
                </button>
              )
            })
          )}
        </div>
      </div>

      <div className="mt-3 rounded-lg border border-white/[0.08] bg-[#06101d] p-3">
        <div className="flex items-start gap-2.5">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-atlas-cyan/20 bg-atlas-cyan/[0.07] text-atlas-cyan">
            <Crosshair size={15} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium text-slate-200">Use my current location</p>
            <p className="mt-0.5 text-[10px] leading-relaxed text-atlas-muted">
              Optional. Your browser will ask for permission only after you tap below. ATLAS uses the fix to centre the weather view and stores the last known point on this device. Sharing with volunteers is a separate setting, off by default.
            </p>
            {geoError && <p className="mt-1.5 text-[10px] text-atlas-red">{geoError || device.error}</p>}
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Button size="sm" variant="outline" icon={geoLoading ? Loader2 : Crosshair} onClick={useDevice} disabled={geoLoading} className={geoLoading ? '[&_svg]:animate-spin' : ''}>
                {geoLoading ? 'Requesting permission…' : 'Enable & use my location'}
              </Button>
              <span className="flex items-center gap-1 text-[9px] text-atlas-faint">
                <ShieldCheck size={10} /> No background tracking
              </span>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  )
}
