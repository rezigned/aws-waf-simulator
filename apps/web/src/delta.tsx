import { cn } from '@/lib/utils'
import { deltaOf, type Sign } from './boxes'
import type { Change } from './engine'

/** Like a git diff. Kept to small labels, because a green or red box means allowed or blocked. */
const tint: Record<Sign, string> = {
  '+': 'bg-green-500/15 text-green-700 dark:text-green-300',
  '−': 'bg-red-500/15 text-red-700 dark:text-red-300',
  '~': 'bg-yellow-500/20 text-yellow-800 dark:text-yellow-300',
}

export function DiffLabel({ sign, text, className }: { sign: Sign; text: string; className?: string }) {
  return (
    <span title={text} className={cn('min-w-0 truncate rounded-xs px-1 text-xs', tint[sign], className)}>
      <span className="mr-1 font-mono">{sign}</span>{text}
    </span>
  )
}

/** What changed in a rule, on one line. */
export function Delta({ change, className }: { change: Change; className?: string }) {
  const { name, labels } = deltaOf(change)
  return (
    <span className={cn('flex w-full min-w-0 items-center gap-1.5 text-xs', className)}>
      {name && <span className="shrink-0">{name}</span>}
      {labels.map(l => <DiffLabel key={l.sign} {...l} />)}
    </span>
  )
}

/** A value from either version in full, or nothing when that version has none. */
export function DiffValue({ sign, value }: { sign: Sign; value: string | null }) {
  if (value === null) return null
  return <span className={cn('rounded-xs box-decoration-clone px-1 font-mono text-xs wrap-anywhere', tint[sign])}>{sign} {value}</span>
}
