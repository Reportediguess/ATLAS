import { useEffect, useRef, useState } from 'react'
import { TileLayer } from 'react-leaflet'
import {
  BASE_MAPS,
  BASE_MAP_CONFIG_NOTICE,
  resolveBaseMapId,
  setActiveBaseMapId,
  validateCartoKey,
} from '../../lib/mapConfig'

/**
 * Renders the base raster tiles and owns provider fallback.
 *
 * - Verifies a configured CARTO key before mounting CARTO tiles (CARTO serves
 *   a watermark with HTTP 200 for bad keys, so `tileerror` is not enough).
 * - Falls back to OpenStreetMap automatically when CARTO tiles fail.
 * - Reports loading / error state upward so the page can show a status chip and
 *   a retry control without changing the map layout.
 */
export function BaseTileLayer({ retryToken = 0, onStatus }) {
  const [providerId, setProviderId] = useState(null)
  const errors = useRef(0)
  const loadedOnce = useRef(false)
  const cancelled = useRef(false)
  // Sticky message for the current provider attempt (e.g. invalid CARTO key).
  // Tile `load` events must not erase it, or the user never learns why the
  // provider changed.
  const noticeRef = useRef(BASE_MAP_CONFIG_NOTICE)
  const retryRef = useRef(false)

  useEffect(() => {
    cancelled.current = false
    errors.current = 0
    loadedOnce.current = false
    noticeRef.current = BASE_MAP_CONFIG_NOTICE
    retryRef.current = false

    const preferred = resolveBaseMapId()

    if (preferred !== 'carto') {
      setActiveBaseMapId('osm')
      setProviderId('osm')
      onStatus?.({
        loading: true,
        providerId: 'osm',
        notice: BASE_MAP_CONFIG_NOTICE,
        canRetry: false,
      })
      return () => {
        cancelled.current = true
      }
    }

    // Validate the CARTO key before showing any tiles to avoid a watermark flash.
    setProviderId(null)
    onStatus?.({
      loading: true,
      providerId: 'carto',
      notice: 'Checking CARTO API key…',
      canRetry: false,
    })

    validateCartoKey().then((result) => {
      if (cancelled.current) return
      if (result.ok) {
        setActiveBaseMapId('carto')
        setProviderId('carto')
        onStatus?.({
          loading: true,
          providerId: 'carto',
          notice: BASE_MAP_CONFIG_NOTICE,
          canRetry: false,
        })
      } else {
        noticeRef.current = `CARTO API key was not accepted (${result.reason}). Using the OpenStreetMap base map.`
        retryRef.current = true
        setActiveBaseMapId('osm')
        setProviderId('osm')
        onStatus?.({
          loading: true,
          providerId: 'osm',
          notice: noticeRef.current,
          canRetry: true,
        })
      }
    })

    return () => {
      cancelled.current = true
    }
  }, [retryToken, onStatus])

  if (!providerId) return null

  const provider = BASE_MAPS[providerId] || BASE_MAPS.osm
  const report = (next) => onStatus?.({ providerId, ...next })

  const handleLoading = () => {
    if (!loadedOnce.current) {
      report({ loading: true, notice: noticeRef.current, canRetry: retryRef.current })
    }
  }

  const handleLoad = () => {
    loadedOnce.current = true
    report({ loading: false, notice: noticeRef.current, canRetry: retryRef.current })
  }

  const handleTileError = () => {
    errors.current += 1
    if (errors.current < 6) return

    if (providerId === 'carto') {
      // A revoked key normally shows the watermark, but a network failure or a
      // future CARTO change can surface as tile errors. Fall back rather than
      // leaving a blank/watermarked base map.
      noticeRef.current = 'CARTO tiles could not be loaded. Switched to OpenStreetMap.'
      retryRef.current = true
      loadedOnce.current = false
      setActiveBaseMapId('osm')
      setProviderId('osm')
      report({
        loading: true,
        providerId: 'osm',
        notice: noticeRef.current,
        canRetry: true,
      })
    } else {
      noticeRef.current = 'Base map tiles could not be loaded. Check your connection, then retry.'
      retryRef.current = true
      report({
        loading: false,
        notice: noticeRef.current,
        canRetry: true,
      })
    }
  }

  // Only pass `subdomains` when the provider defines them. Passing
  // `undefined` overrides Leaflet's default and crashes `_getSubdomain`.
  const subdomainProps = provider.subdomains ? { subdomains: provider.subdomains } : {}

  return (
    <TileLayer
      key={`${provider.id}-${retryToken}`}
      url={provider.url}
      attribution={provider.attribution}
      {...subdomainProps}
      minZoom={provider.minZoom}
      maxZoom={provider.maxZoom}
      className={provider.className}
      eventHandlers={{
        loading: handleLoading,
        load: handleLoad,
        tileerror: handleTileError,
      }}
    />
  )
}
