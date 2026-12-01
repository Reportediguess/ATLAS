import { useEffect, useRef } from 'react'

export function useClickOutside(onOutside, enabled = true) {
  const ref = useRef(null)
  useEffect(() => {
    if (!enabled) return undefined
    const handler = (event) => {
      if (ref.current && !ref.current.contains(event.target)) onOutside?.(event)
    }
    document.addEventListener('mousedown', handler)
    document.addEventListener('touchstart', handler, { passive: true })
    const onKey = (e) => {
      if (e.key === 'Escape') onOutside?.(e)
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', handler)
      document.removeEventListener('touchstart', handler)
      document.removeEventListener('keydown', onKey)
    }
  }, [onOutside, enabled])
  return ref
}
