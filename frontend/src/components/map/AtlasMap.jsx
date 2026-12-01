import { useEffect, useMemo, useState } from 'react'
import { MapContainer, TileLayer, Circle, CircleMarker, Marker, Tooltip, Polygon, ZoomControl, useMap, useMapEvents } from 'react-leaflet'
import { buildFieldCells, buildWindArrows, fieldValue, INDIA_BOUNDS, layerSummary, MAP_LAYER_MAP } from './field'
import { eventIcon, locationIcon, riskZoneIcon, volunteerIcon, windArrowIcon, cityDotIcon } from './markers'
import { LayerControl } from './LayerControl'
import { MapLegend, RiskLegend } from './MapLegend'
import { TONE_CLASSES } from '../../data/hazards'
import { cn, fmtDate } from '../../lib/utils'
import { LOCATION_CATALOGUE } from '../../data/locations'

const RISK_HEX = { Low: '#2FBF71', Moderate: '#2DD4E8', High: '#F5A524', Severe: '#F04452', Extreme: '#8B7CF6' }

function MapFocus({ center, zoom = 5, trigger }) {
  const map = useMap()
  useEffect(() => {
    if (!center) return
    map.flyTo(center, zoom, { duration: 0.9 })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trigger])
  return null
}

function MapClickCatcher({ onMapClick, enabled }) {
  useMapEvents({
    click(e) {
      if (enabled) onMapClick?.({ lat: e.latlng.lat, lon: e.latlng.lng })
    },
  })
  return null
}

function AutoResize() {
  const map = useMap()
  useEffect(() => {
    const container = map.getContainer()
    const observer = new ResizeObserver(() => map.invalidateSize({ pan: false }))
    observer.observe(container)
    const timer = setTimeout(() => map.invalidateSize({ pan: false }), 250)
    return () => {
      observer.disconnect()
      clearTimeout(timer)
    }
  }, [map])
  return null
}

export function AtlasMap({
  center = [22.5, 79.5],
  zoom = 5,
  className = 'h-[480px]',
  activeLayer = 'temperature',
  onLayerChange,
  overlays = {},
  onToggleOverlay,
  selectedLocation,
  onSelectLocation,
  riskZones = [],
  riskLayer = 'flood',
  events = [],
  alerts = [],
  volunteers = [],
  onEventClick,
  onAlertClick,
  onMapClick,
  pinnedPoint,
  showLayerControl = true,
  showLegend = true,
  showCities = true,
  interactive = true,
  scrollWheelZoom = false,
}) {
  const [layer, setLayer] = useState(activeLayer)
  useEffect(() => setLayer(activeLayer), [activeLayer])

  const cells = useMemo(() => buildFieldCells(layer, new Date(), layer === 'clouds' ? 1.9 : 1.7), [layer])
  const arrows = useMemo(() => (layer === 'wind' ? buildWindArrows(new Date(), 3.4) : []), [layer])
  const meta = MAP_LAYER_MAP[layer] || MAP_LAYER_MAP.temperature
  const showRisk = Boolean(overlays.risk)
  const showWarnings = Boolean(overlays.warnings)
  const showHistorical = Boolean(overlays.historical)
  const showVolunteers = Boolean(overlays.volunteers)

  const changeLayer = (id) => {
    setLayer(id)
    onLayerChange?.(id)
  }

  const centerKey = `${selectedLocation?.id}-${selectedLocation?.lat}-${selectedLocation?.lon}`

  return (
    <div className={cn('relative isolate overflow-hidden bg-[#06101d]', className)} aria-label="Interactive map of India with weather layers">
      <MapContainer
        center={selectedLocation ? [selectedLocation.lat, selectedLocation.lon] : center}
        zoom={selectedLocation ? zoom : 5}
        minZoom={4}
        maxZoom={12}
        zoomControl={false}
        scrollWheelZoom={scrollWheelZoom}
        dragging={interactive}
        style={{ height: '100%', width: '100%' }}
        maxBounds={[[2.5, 63], [40, 102]]}
        maxBoundsViscosity={0.8}
        attributionControl
        className={cn(onMapClick && 'cursor-crosshair')}
      >
        <TileLayer
          url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions" target="_blank" rel="noreferrer">CARTO</a>'
          subdomains="abcd"
          maxZoom={19}
        />
        <ZoomControl position="topright" />
        <AutoResize />
        <MapClickCatcher onMapClick={onMapClick} enabled={Boolean(onMapClick)} />
        <MapFocus center={selectedLocation ? [selectedLocation.lat, selectedLocation.lon] : center} zoom={zoom} trigger={centerKey} />

        {/* Synthetic field cells */}
        {cells.map((cell, i) => (
          <Circle
            key={`cell-${layer}-${i}`}
            center={[cell.lat, cell.lon]}
            radius={105000}
            interactive={false}
            pathOptions={{
              stroke: false,
              fillColor: cell.color,
              fillOpacity: layer === 'clouds' ? 0.32 : layer === 'rainfall' ? 0.34 : 0.36,
            }}
          />
        ))}

        {arrows.map((a, i) => (
          <Marker key={`wind-${i}`} position={[a.lat, a.lon]} icon={windArrowIcon(a.direction, a.speed)} interactive={false} />
        ))}

        {/* Reference cities */}
        {showCities &&
          LOCATION_CATALOGUE.map((l) => (
            <CircleMarker
              key={l.id}
              center={[l.lat, l.lon]}
              radius={2.6}
              pathOptions={{ color: 'rgba(190,214,244,0.55)', weight: 1, fillColor: '#9fb6d4', fillOpacity: 0.55 }}
              eventHandlers={{ click: () => onSelectLocation?.(l) }}
            >
              <Tooltip direction="top" className="atlas-tooltip" offset={[0, -4]}>
                <span className="font-medium text-slate-100">{l.name}</span>
                <span className="ml-1 text-atlas-faint">{l.state}</span>
              </Tooltip>
            </CircleMarker>
          ))}

        {/* Warnings (sample) */}
        {showWarnings &&
          alerts.map((a) => {
            if (!a.polygon) return null
            const hex = a.severity === 'red' ? '#F04452' : a.severity === 'orange' ? '#F5A524' : '#F5D04A'
            return (
              <Polygon
                key={a.id}
                positions={a.polygon}
                pathOptions={{ color: hex, weight: 1.2, dashArray: '5 4', fillColor: hex, fillOpacity: 0.07 }}
                eventHandlers={{ click: () => onAlertClick?.(a) }}
              >
                <Tooltip sticky className="atlas-tooltip">
                  <span className="font-semibold">{a.hazard} · SAMPLE</span>
                  <div>{a.region}</div>
                </Tooltip>
              </Polygon>
            )
          })}

        {/* Risk zones derived from synthetic demo risk indices */}
        {showRisk &&
          riskZones.map(({ location, risk }) => {
            if (!risk || risk.index < 20) return null
            const hex = RISK_HEX[risk.level?.label] || '#F5A524'
            return (
              <Circle
                key={`risk-${location.id}`}
                center={[location.lat, location.lon]}
                radius={58000 + risk.index * 1250}
                pathOptions={{ color: hex, weight: 1.1, dashArray: '3 5', fillColor: hex, fillOpacity: 0.08 + risk.index / 900 }}
                eventHandlers={{ click: () => onSelectLocation?.(location) }}
              >
                <Tooltip direction="top" className="atlas-tooltip" offset={[0, -6]}>
                  <span className="font-semibold">{location.name}</span>
                  <div>
                    {risk.hazardLabel} index {risk.index}/100 · {risk.level?.label}
                  </div>
                  <div className="text-[9px] opacity-70">Not a probability · demo</div>
                </Tooltip>
              </Circle>
            )
          })}

        {/* Historical events */}
        {showHistorical &&
          events.map((e) => (
            <Marker key={e.id} position={[e.lat, e.lon]} icon={eventIcon(e.type)} eventHandlers={{ click: () => onEventClick?.(e) }}>
              <Tooltip direction="top" className="atlas-tooltip" offset={[0, -8]}>
                <span className="font-semibold">{e.name}</span>
                <div className="text-[9px] text-atlas-faint">
                  {fmtDate(e.dateStart)} · {e.type}
                </div>
              </Tooltip>
            </Marker>
          ))}

        {/* Volunteers */}
        {showVolunteers &&
          volunteers.map((v) => (
            <Marker key={v.id} position={[v.lat, v.lon]} icon={volunteerIcon(v.availability === 'available')}>
              <Tooltip direction="top" className="atlas-tooltip" offset={[0, -6]}>
                <span className="font-semibold">{v.name}</span>
                <div className="text-[9px] text-atlas-faint">
                  {v.skills?.slice(0, 2).join(' · ')} · {v.availability}
                </div>
              </Tooltip>
            </Marker>
          ))}

        {/* Pinned point */}
        {pinnedPoint && (
          <Marker position={[pinnedPoint.lat, pinnedPoint.lon]} icon={locationIcon({ pulse: false })}>
            <Tooltip permanent direction="top" className="atlas-tooltip" offset={[0, -10]}>
              Pinned point
            </Tooltip>
          </Marker>
        )}

        {/* Selected location */}
        {selectedLocation && (
          <Marker position={[selectedLocation.lat, selectedLocation.lon]} icon={locationIcon()} zIndexOffset={900}>
            <Tooltip direction="top" className="atlas-tooltip" offset={[0, -12]}>
              <span className="font-semibold">{selectedLocation.name}</span>
              <div className="text-[9px] text-atlas-faint">{selectedLocation.state}</div>
            </Tooltip>
          </Marker>
        )}
      </MapContainer>

      {showLayerControl && (
        <LayerControl activeLayer={layer} onChangeLayer={changeLayer} overlays={overlays} onToggleOverlay={onToggleOverlay} compact={false} />
      )}

      {showLegend && !showRisk && <MapLegend layerId={layer} extra={`${layerSummary(layer, fieldValue(layer, selectedLocation?.lat || 22, selectedLocation?.lon || 79))} at centre`} />}
      {showRisk && <RiskLegend />}

      <div className="pointer-events-none absolute right-3 top-3 z-[500] hidden rounded-md border border-white/[0.1] bg-[#050e19]/85 px-2 py-1 text-right backdrop-blur-md sm:block">
        <p className="mono text-[8.5px] uppercase tracking-[0.12em] text-atlas-faint">India · WGS84</p>
        <p className="mono mt-0.5 text-[8.5px] text-atlas-muted">
          {selectedLocation ? `${selectedLocation.lat.toFixed(2)}°N ${selectedLocation.lon.toFixed(2)}°E` : '22.50°N 79.50°E'}
        </p>
      </div>
      <div className="pointer-events-none absolute bottom-3 right-3 z-[450] rounded border border-atlas-amber/20 bg-[#050e19]/85 px-1.5 py-0.5 text-[8px] font-semibold uppercase tracking-[0.1em] text-atlas-amber/90 backdrop-blur-md">
        {meta.kind === 'synthetic' ? 'Synthetic demo field' : meta.kind}
      </div>
    </div>
  )
}
