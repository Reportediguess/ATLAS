import { createContext, useCallback, useContext, useMemo, useState } from 'react'

const UIContext = createContext(null)

export function UIProvider({ children }) {
  const [navOpen, setNavOpen] = useState(false)
  const [commandOpen, setCommandOpen] = useState(false)
  const [profileOpen, setProfileOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)

  const closeAll = useCallback(() => {
    setNavOpen(false)
    setCommandOpen(false)
    setProfileOpen(false)
    setNotificationsOpen(false)
  }, [])

  const value = useMemo(
    () => ({
      navOpen,
      setNavOpen,
      commandOpen,
      setCommandOpen,
      profileOpen,
      setProfileOpen,
      notificationsOpen,
      setNotificationsOpen,
      closeAll,
    }),
    [navOpen, commandOpen, profileOpen, notificationsOpen, closeAll],
  )

  return <UIContext.Provider value={value}>{children}</UIContext.Provider>
}

export function useUI() {
  const ctx = useContext(UIContext)
  if (!ctx) throw new Error('useUI must be used inside UIProvider')
  return ctx
}
