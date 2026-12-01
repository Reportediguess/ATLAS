import { forwardRef } from 'react'
import { cn } from '../../lib/utils'

const VARIANTS = {
  primary: 'bg-atlas-blue text-white shadow-[0_8px_24px_-10px_rgba(47,129,247,0.9)] hover:bg-[#4a93ff] active:bg-[#2473e8]',
  secondary: 'border border-white/10 bg-white/[0.04] text-slate-200 hover:border-white/20 hover:bg-white/[0.075]',
  ghost: 'text-atlas-muted hover:bg-white/[0.055] hover:text-white',
  danger: 'bg-atlas-red text-white shadow-[0_8px_24px_-10px_rgba(240,68,82,0.9)] hover:bg-[#ff5563] active:bg-[#dd2d3c]',
  outline: 'border border-atlas-cyan/30 bg-atlas-cyan/[0.06] text-atlas-cyan hover:bg-atlas-cyan/[0.12]',
  success: 'bg-atlas-green text-[#03130a] font-semibold hover:bg-[#43d685]',
}

const SIZES = {
  xs: 'h-7 gap-1.5 rounded-md px-2 text-[11px]',
  sm: 'h-8 gap-1.5 rounded-lg px-2.5 text-xs',
  md: 'h-9 gap-2 rounded-lg px-3.5 text-sm',
  lg: 'h-11 gap-2 rounded-lg px-5 text-md',
}

export const Button = forwardRef(function Button(
  { children, className, variant = 'secondary', size = 'md', icon: Icon, iconRight: IconRight, loading = false, type = 'button', ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        'inline-flex select-none items-center justify-center whitespace-nowrap font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atlas-cyan/60 focus-visible:ring-offset-2 focus-visible:ring-offset-atlas-bg disabled:cursor-not-allowed disabled:opacity-45',
        VARIANTS[variant] || VARIANTS.secondary,
        SIZES[size] || SIZES.md,
        className,
      )}
      disabled={props.disabled || loading}
      {...props}
    >
      {loading ? (
        <span className="h-3.5 w-3.5 animate-spin rounded-full border-[1.5px] border-current border-t-transparent" aria-hidden="true" />
      ) : (
        Icon && <Icon size={size === 'lg' ? 17 : size === 'xs' ? 12 : 14} strokeWidth={2} aria-hidden="true" />
      )}
      {children}
      {IconRight && <IconRight size={size === 'lg' ? 17 : 14} strokeWidth={2} aria-hidden="true" />}
    </button>
  )
})

export function IconButton({ children, label, className, size = 'md', variant = 'ghost', ...props }) {
  const dims = { sm: 'h-7 w-7', md: 'h-8 w-8', lg: 'h-9 w-9' }
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex items-center justify-center rounded-lg text-atlas-muted transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-atlas-cyan/60 hover:bg-white/[0.06] hover:text-white disabled:opacity-40',
        variant === 'danger' && 'text-atlas-red hover:bg-atlas-red/10',
        variant === 'solid' && 'border border-white/10 bg-white/[0.04]',
        dims[size] || dims.md,
        className,
      )}
      {...props}
    >
      {children}
    </button>
  )
}
