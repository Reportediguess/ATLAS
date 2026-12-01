import { cn, initials } from '../../lib/utils'

const TONE_LIST = [
  'from-[#1d4f8f] to-[#12345e] text-[#9cc6ff] border-[#2f6ba8]/40',
  'from-[#17606a] to-[#0d3d45] text-[#8ce4ef] border-[#2b7f8b]/40',
  'from-[#5b4a1a] to-[#3d310f] text-[#f0ce84] border-[#8a6f2a]/40',
  'from-[#5a2832] to-[#3c1a22] text-[#f0a4ae] border-[#8b3d49]/40',
  'from-[#3c3268] to-[#261f45] text-[#c0b4ff] border-[#5e50a0]/40',
  'from-[#1d5a3c] to-[#123a27] text-[#96dfb4] border-[#2f7a52]/40',
]

function hash(str = '') {
  let h = 0
  for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) | 0
  return Math.abs(h)
}

export function Avatar({ name = '', size = 32, className, src, status, ring = false }) {
  const tone = TONE_LIST[hash(name) % TONE_LIST.length]
  return (
    <span className={cn('relative inline-flex shrink-0', className)}>
      <span
        className={cn(
          'grid place-items-center rounded-full border bg-gradient-to-br font-semibold',
          tone,
          ring && 'ring-2 ring-atlas-bg',
        )}
        style={{ width: size, height: size, fontSize: size * 0.34 }}
      >
        {src ? <img src={src} alt="" className="h-full w-full rounded-full object-cover" /> : initials(name) || '?'}
      </span>
      {status && (
        <span
          className={cn(
            'absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#081322]',
            status === 'available' && 'bg-atlas-green',
            status === 'busy' && 'bg-atlas-amber',
            status === 'offline' && 'bg-atlas-faint',
            status === 'verified' && 'bg-atlas-cyan',
          )}
        />
      )}
    </span>
  )
}

export function AvatarGroup({ names = [], size = 24, max = 4 }) {
  return (
    <div className="flex -space-x-1.5">
      {names.slice(0, max).map((n, i) => (
        <Avatar key={`${n}-${i}`} name={n} size={size} className="ring-2 ring-[#081322]" />
      ))}
      {names.length > max && (
        <span className="grid place-items-center rounded-full border border-white/10 bg-atlas-raised text-[9px] font-medium text-atlas-muted ring-2 ring-[#081322]" style={{ width: size, height: size }}>
          +{names.length - max}
        </span>
      )}
    </div>
  )
}
