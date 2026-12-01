import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { safeJsonParse } from '../lib/utils'

const SettingsContext = createContext(null)
const STORAGE_KEY = 'atlas.settings.v1'

const DEFAULTS = {
  language: 'en',
  units: 'metric',
  reducedMotion: false,
  notifications: {
    demoBulletins: true,
    requestUpdates: true,
    volunteerStandby: true,
  },
  showDataTimestamps: true,
  highContrast: false,
}

export function SettingsProvider({ children }) {
  const [settings, setSettings] = useState(() => {
    const saved = safeJsonParse(localStorage.getItem(STORAGE_KEY), null)
    return { ...DEFAULTS, ...(saved || {}), notifications: { ...DEFAULTS.notifications, ...(saved?.notifications || {}) } }
  })

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings))
    document.documentElement.lang = settings.language === 'hi' ? 'hi' : 'en'
    document.documentElement.classList.toggle('reduce-motion', Boolean(settings.reducedMotion))
    document.documentElement.classList.toggle('high-contrast', Boolean(settings.highContrast))
  }, [settings])

  const updateSettings = useCallback((patch) => {
    setSettings((prev) => ({
      ...prev,
      ...patch,
      notifications: patch.notifications ? { ...prev.notifications, ...patch.notifications } : prev.notifications,
    }))
  }, [])

  const setLanguage = useCallback((language) => updateSettings({ language }), [updateSettings])
  const toggleLanguage = useCallback(() => updateSettings({ language: settings.language === 'en' ? 'hi' : 'en' }), [settings.language, updateSettings])

  const resetSettings = useCallback(() => {
    setSettings(DEFAULTS)
    localStorage.removeItem(STORAGE_KEY)
  }, [])

  const value = useMemo(
    () => ({ settings, updateSettings, setLanguage, toggleLanguage, resetSettings, isHindi: settings.language === 'hi' }),
    [settings, updateSettings, setLanguage, toggleLanguage, resetSettings],
  )

  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>
}

export function useSettings() {
  const ctx = useContext(SettingsContext)
  if (!ctx) throw new Error('useSettings must be used inside SettingsProvider')
  return ctx
}
