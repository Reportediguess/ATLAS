import { cn } from '../../lib/utils'
import { ArrowLeft, ChevronRight } from 'lucide-react'
import { Link } from 'react-router-dom'

export function PageHeader({ eyebrow, title, description, actions, tags, backTo, backLabel = 'Back', className }) {
  return (
    <div className={cn('mb-4 flex flex-col gap-3 sm:mb-5', className)}>
      {backTo && (
        <Link to={backTo} className="inline-flex w-fit items-center gap-1.5 text-[11px] font-medium text-atlas-muted transition-colors hover:text-atlas-cyan">
          <ArrowLeft size={12} /> {backLabel}
        </Link>
      )}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          {eyebrow && (
            <div className="mb-1.5 flex items-center gap-1.5">
              <span className="h-1 w-1 rounded-full bg-atlas-cyan" />
              <p className="label">{eyebrow}</p>
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-[22px] font-semibold leading-tight tracking-tight text-white sm:text-[25px]">{title}</h1>
            {tags}
          </div>
          {description && <p className="mt-1 max-w-3xl text-xs leading-relaxed text-atlas-muted">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </div>
  )
}

export function Breadcrumbs({ items = [] }) {
  return (
    <nav aria-label="Breadcrumb" className="flex items-center gap-1 text-[10px] text-atlas-faint">
      {items.map((item, i) => (
        <span key={i} className="flex items-center gap-1">
          {i > 0 && <ChevronRight size={10} />}
          {item.to ? (
            <Link to={item.to} className="hover:text-atlas-cyan">
              {item.label}
            </Link>
          ) : (
            <span className="text-atlas-muted">{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  )
}
