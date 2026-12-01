import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { CheckCircle2, Info, TriangleAlert, X } from 'lucide-react'
import { cn } from '../lib/utils'

const ToastContext = createContext(null)
let idCounter = 0

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const timers = useRef(new Map())

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
    const timer = timers.current.get(id)
    if (timer) clearTimeout(timer)
    timers.current.delete(id)
  }, [])

  const push = useCallback(
    ({ title, message, type = 'info', duration = 4500 }) => {
      const id = ++idCounter
      setToasts((prev) => [...prev.slice(-3), { id, title, message, type }])
      if (duration > 0) {
        const timer = setTimeout(() => dismiss(id), duration)
        timers.current.set(id, timer)
      }
      return id
    },
    [dismiss],
  )

  useEffect(() => () => timers.current.forEach((t) => clearTimeout(t)), [])

  const value = useMemo(() => ({ push, dismiss }), [push, dismiss])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[120] flex w-[min(92vw,360px)] flex-col gap-2 no-print" role="status" aria-live="polite">
        {toasts.map((t) => {
          const Icon = t.type === 'success' ? CheckCircle2 : t.type === 'error' || t.type === 'warning' ? TriangleAlert : Info
          return (
            <div
              key={t.id}
              className={cn(
                'pointer-events-auto flex animate-slide-in items-start gap-2.5 rounded-lg border bg-atlas-raised/95 p-3 shadow-panel backdrop-blur-xl',
                t.type === 'success' && 'border-atlas-green/25',
                t.type === 'error' && 'border-atlas-red/30',
                t.type === 'warning' && 'border-atlas-amber/30',
                t.type === 'info' && 'border-white/10',
              )}
            >
              <Icon
                size={16}
                className={cn(
                  'mt-0.5 shrink-0',
                  t.type === 'success' && 'text-atlas-green',
                  t.type === 'error' && 'text-atlas-red',
                  t.type === 'warning' && 'text-atlas-amber',
                  t.type === 'info' && 'text-atlas-cyan',
                )}
              />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-100">{t.title}</p>
                {t.message ? <p className="mt-0.5 text-xs leading-relaxed text-atlas-muted">{t.message}</p> : null}
              </div>
              <button onClick={() => dismiss(t.id)} className="rounded p-0.5 text-atlas-faint hover:text-white" aria-label="Dismiss notification">
                <X size={13} />
              </button>
            </div>
          )
        })}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used inside ToastProvider')
  return ctx
}
