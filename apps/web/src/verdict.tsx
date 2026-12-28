import type { ReactNode } from 'react'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import type { Mark } from './boxes'
import type { Outline, Report } from './engine'
import { border, sign, solid, text, verdictOf, type Status, type Tone } from './outcome'

const signColour: Partial<Record<Tone, string>> = {
  allow: 'fill-allow stroke-neutral-950', block: 'fill-red-600 stroke-white', verify: 'fill-violet-600 stroke-white', unsure: 'fill-unsure stroke-neutral-950',
}

/** The sign of a result, or a plain grey circle when there is none yet. */
export function Marker({ tone, className = 'size-3' }: { tone: Tone; className?: string }) {
  if (!sign[tone]) return <span className={cn('shrink-0 rounded-full bg-muted-foreground/40', className)} />
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={cn('shrink-0', signColour[tone], className)}>
      <circle cx="12" cy="12" r="12" stroke="none" />
      <path d={sign[tone]} fill="none" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

/** A result in running text, with its sign. */
export function StatusText({ status, className }: { status: Status; className?: string }) {
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-1.5', text[status.tone], className)}>
      {sign[status.tone] && <Marker tone={status.tone} />}
      <span className="truncate">{status.label}</span>
    </span>
  )
}

export function StatusBadge({ status, className }: { status: Status; className?: string }) {
  return <Badge variant="outline" className={cn('gap-1.5 bg-background text-xs dark:bg-background', border[status.tone], className)}>
    <Marker tone={status.tone} />{status.label}
  </Badge>
}

const pale: Partial<Record<Tone, string>> = {
  flow: 'bg-flow/15 text-blue-700 dark:text-blue-300', unsure: 'bg-unsure/15 text-orange-700 dark:text-orange-300',
}

/** A rule's place in the order. The colour is what happened at the rule; the number itself is not a ranking. */
export function Priority({ value, mark, idle }: { value: number; mark: Mark; idle?: boolean }) {
  return <span className={cn('inline-block min-w-6 shrink-0 rounded-xs px-1 text-center font-mono text-xs', (mark.faint && pale[mark.tone]) || solid[mark.tone], idle && 'text-muted-foreground')}>{value}</span>
}

/**
 * The result on one line, and what it rests on below. Always two lines high, so the view under it stays put
 * when another request is selected; the second line scrolls sideways when it is long.
 */
export function Verdict({ outline, report, before, onSelect, children }: {
  outline: Outline
  report: Report
  /** The previous version's result, when it differs. */
  before?: string
  onSelect: (id: number) => void
  children?: ReactNode
}) {
  const last = report.outcomes[report.outcomes.length - 1]
  const name = (id: number | null) => (id === null ? 'the default action' : outline.rules[id].path)
  const others = [...new Set(report.outcomes.map(o => o.rule))].filter(id => id !== null && id !== last.rule) as number[]
  const count = others.length === 1 ? '1 rule' : `${others.length} rules`
  const fallback = verdictOf({ ...report, verdict: last.action }).label
  const sentence = report.verdict
    ? `by ${name(last.rule)}${others.length ? `, or earlier by ${count}` : ''}`
    : `on ${count}, otherwise ${/^[A-Z]{2}/.test(fallback) ? fallback : fallback.toLowerCase()} by ${name(last.rule)}`
  const labels = [...report.labels, ...report.possible_labels.map(l => `${l} (possible)`)]
  return (
    <div aria-live="polite">
      <div className="flex h-7 items-center gap-1.5">
        <StatusBadge status={verdictOf(report)} className="mr-1.5 h-7 px-2.5 text-sm" />
        <p title={sentence} className="min-w-0 truncate text-lg font-medium">{sentence}</p>
        {children}
      </div>
      <div className="flex h-5 items-end gap-3 overflow-x-auto text-xs whitespace-nowrap text-muted-foreground [scrollbar-width:none]">
        {others.length > 0 && (
          <ul className="flex gap-1.5">
            {others.map(id => (
              <li key={id}>
                <button type="button" onClick={() => onSelect(id)} className="cursor-pointer rounded-xs bg-foreground/7 px-1.5 font-medium text-foreground outline-none hover:bg-foreground/12 focus-visible:underline">{name(id)}</button>
              </li>
            ))}
          </ul>
        )}
        {before && <span>Previous version: {before}</span>}
        {labels.length > 0 && <span className="font-mono">{labels.join('  ')}</span>}
      </div>
    </div>
  )
}
