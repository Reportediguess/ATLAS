import {
  Activity,
  AlertTriangle,
  CloudLightning,
  Droplets,
  Flame,
  HeartPulse,
  LifeBuoy,
  Mountain,
  ShieldAlert,
  Snowflake,
  Sun,
  ThermometerSun,
  Tornado,
  Waves,
  Wind,
} from 'lucide-react'

const MAP = {
  Waves,
  Tornado,
  CloudLightning,
  ThermometerSun,
  Mountain,
  Flame,
  HeartPulse,
  Activity,
  LifeBuoy,
  Wind,
  Droplets,
  Sun,
  Snowflake,
  ShieldAlert,
  AlertTriangle,
}

export function iconFor(name, fallback = AlertTriangle) {
  return MAP[name] || fallback
}

export function HazardIcon({ name, ...props }) {
  const Icon = iconFor(name)
  return <Icon {...props} />
}
