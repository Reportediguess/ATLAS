import L from 'leaflet'
import { TYPE_META } from '../../data/disasters'

export function locationIcon({ pulse = true } = {}) {
  return L.divIcon({
    className: 'atlas-location-marker',
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    html: `
      <div style="position:relative;width:34px;height:34px;display:grid;place-items:center;">
        ${pulse ? '<span style="position:absolute;width:30px;height:30px;border-radius:999px;background:rgba(45,212,232,0.16);animation:atlasMapPulse 2.4s ease-out infinite;"></span>' : ''}
        <span style="position:absolute;width:20px;height:20px;border-radius:999px;background:rgba(45,212,232,0.18);border:1px solid rgba(45,212,232,0.7);"></span>
        <span style="position:relative;width:8px;height:8px;border-radius:999px;background:#2dd4e8;box-shadow:0 0 14px rgba(45,212,232,0.95);border:1.5px solid #071322;"></span>
      </div>`,
  })
}

export function cityDotIcon() {
  return L.divIcon({
    className: 'atlas-location-marker',
    iconSize: [8, 8],
    iconAnchor: [4, 4],
    html: '<span style="display:block;width:6px;height:6px;border-radius:999px;background:rgba(148,178,220,0.55);border:1px solid rgba(7,19,34,0.9);"></span>',
  })
}

export function eventIcon(type) {
  const hex = TYPE_META[type]?.hex || '#2DD4E8'
  return L.divIcon({
    className: 'atlas-event-marker',
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    html: `
      <div style="width:24px;height:24px;display:grid;place-items:center;">
        <span style="position:absolute;width:20px;height:20px;border-radius:999px;background:${hex}22;border:1px solid ${hex}aa;"></span>
        <span style="position:relative;width:7px;height:7px;border-radius:2px;transform:rotate(45deg);background:${hex};box-shadow:0 0 10px ${hex}aa;"></span>
      </div>`,
  })
}

export function windArrowIcon(direction, speed) {
  const opacity = Math.min(0.85, 0.35 + speed / 100)
  return L.divIcon({
    className: 'atlas-wind-marker',
    iconSize: [20, 20],
    iconAnchor: [10, 10],
    html: `
      <div style="width:20px;height:20px;display:grid;place-items:center;opacity:${opacity};">
        <svg width="16" height="16" viewBox="0 0 16 16" style="transform:rotate(${direction}deg);">
          <path d="M8 1.8 L12 12 L8 9.8 L4 12 Z" fill="#dff7ff" fill-opacity="0.9"/>
        </svg>
      </div>`,
  })
}

export function volunteerIcon(available = true) {
  const hex = available ? '#2FBF71' : '#8298B7'
  return L.divIcon({
    className: 'atlas-volunteer-marker',
    iconSize: [22, 22],
    iconAnchor: [11, 11],
    html: `
      <div style="width:22px;height:22px;display:grid;place-items:center;">
        <span style="position:absolute;width:18px;height:18px;border-radius:999px;background:${hex}22;border:1px solid ${hex}aa;"></span>
        <span style="position:relative;width:7px;height:7px;border-radius:999px;background:${hex};box-shadow:0 0 10px ${hex}99;"></span>
      </div>`,
  })
}

export function riskZoneIcon(level) {
  return L.divIcon({
    className: 'atlas-event-marker',
    iconSize: [70, 18],
    iconAnchor: [35, 9],
    html: `<span style="display:inline-flex;align-items:center;gap:4px;padding:2px 6px;border-radius:4px;background:rgba(4,8,15,0.78);border:1px solid rgba(148,178,220,0.18);font:600 8px/1 Inter,sans-serif;letter-spacing:0.06em;color:#dbe7f7;text-transform:uppercase;white-space:nowrap;"><span style="width:5px;height:5px;border-radius:999px;background:${level}"></span>DEMO ZONE</span>`,
  })
}
