import { useEffect, useRef, type ReactNode } from 'react'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { ruleKind, ruleMark } from './boxes'
import { Delta, DiffLabel } from './delta'
import type { Change, Outline, Report, Rule } from './engine'
import type { Focus } from './graph'
import { actionName, defaultStatus, ruleStatus, truthOf, verdictOf } from './outcome'
import { Priority, StatusBadge, StatusText } from './verdict'

interface Shared {
  outline: Outline
  changes: Map<string, Change>
  selected: number | null
  onSelect: (id: number) => void
  focus: Focus | null
}

/** Every rule in the order it is evaluated, with a group's rules after the group. */
const inOrder = (outline: Outline) =>
  outline.chain.flatMap(id => [
    { rule: outline.rules[id], member: false },
    ...(outline.rules[id].group?.members ?? []).map(m => ({ rule: outline.rules[m], member: true })),
  ])

/**
 * A scrolling table that keeps its header in view and brings the focused rule into view. The current column
 * comes into view when `column` changes.
 */
function Frame({ focus, column, children }: { focus: Focus | null; column?: string; children: ReactNode }) {
  const host = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // The lists have no rows for removed rules.
    if (focus && !focus.gone) host.current!.querySelector(`[data-row="${focus.id ?? 'default'}"]`)?.scrollIntoView({ block: focus.nearby ? 'nearest' : 'center' })
  }, [focus])
  useEffect(() => {
    const current = host.current!.querySelector<HTMLElement>('th[aria-current]')
    if (!current) return
    // Only sideways: scrollIntoView would also move the page. The first column stays pinned over the left edge.
    const box = current.closest<HTMLElement>('[data-slot=table-container]')!
    const first = current.offsetLeft - current.parentElement!.querySelector('th')!.offsetWidth
    const last = current.offsetLeft + current.offsetWidth - box.clientWidth
    box.scrollLeft = Math.min(first, Math.max(last, box.scrollLeft))
  }, [column])
  return (
    <div ref={host} className="max-h-[70vh] min-h-0 min-w-0 flex-1 *:data-[slot=table-container]:max-h-[inherit] *:data-[slot=table-container]:overflow-auto lg:max-h-none lg:*:data-[slot=table-container]:h-full">
      <Table>{children}</Table>
    </div>
  )
}

const head = 'sticky top-0 z-10 bg-background'
// The margin keeps a row clear of the pinned header when it scrolls into view.
const row = 'group cursor-pointer scroll-mt-14 hover:bg-muted data-[state=selected]:bg-selected'

function RuleName({ rule, member, flagged, children, selected, onSelect }: { rule: Rule; member: boolean; flagged: boolean; children?: ReactNode; selected: boolean; onSelect: (id: number) => void }) {
  return (
    <div className={cn(member && 'pl-4')}>
      <button
        type="button" aria-pressed={selected} data-rule={rule.path} onClick={e => { e.stopPropagation(); onSelect(rule.id) }}
        className="cursor-pointer text-left font-medium break-words outline-none focus-visible:underline"
      >
        {rule.name}
      </button>
      {flagged && <p className="text-foreground">Finding</p>}
      {children && <div className="mt-0.5 flex text-foreground">{children}</div>}
    </div>
  )
}

function Conditions({ outline, report, id }: { outline: Outline; report?: Report; id: number }) {
  const c = outline.nodes[id]
  const result = report?.nodes[id].result
  return (
    <li>
      <div className="flex flex-wrap items-baseline gap-x-2">
        <span className="font-medium">{c.title}</span>
        <span className="min-w-0 font-mono wrap-anywhere text-muted-foreground">{c.detail}</span>
        {result && <StatusText status={truthOf[result]} />}
      </div>
      {c.kids.length > 0 && (
        <ul className="mt-1 space-y-1 border-l pl-3">
          {c.kids.map(k => <Conditions key={k} outline={outline} report={report} id={k} />)}
        </ul>
      )}
    </li>
  )
}

/** One request against every rule, with the conditions written out. */
export function RuleList({ outline, report, changes, conditions, selected, onSelect, focus }: Shared & { report?: Report; conditions: boolean }) {
  const flagged = new Set(outline.findings.map(f => f.rule))
  const ending = report && defaultStatus(report)
  return (
    <Frame focus={focus}>
      <TableHeader>
        <TableRow>
          <TableHead className={cn(head, 'w-px text-right')}>Priority</TableHead>
          <TableHead className={head}>Rule</TableHead>
          {conditions && <TableHead className={head}>Conditions</TableHead>}
          <TableHead className={head}>Action</TableHead>
          {report && <TableHead className={head}>Result</TableHead>}
        </TableRow>
      </TableHeader>
      <TableBody className="[&_td]:align-top">
        {inOrder(outline).map(({ rule, member }) => {
          const change = changes.get(rule.path)
          return (
            <TableRow
              key={rule.id} data-row={rule.id} data-state={selected === rule.id ? 'selected' : undefined} onClick={() => onSelect(rule.id)}
              className={cn(row, report?.rules[rule.id].state === 'Skipped' && 'text-muted-foreground')}
            >
              <TableCell className="text-right"><Priority value={rule.priority} mark={ruleMark(rule, report)} idle={report?.rules[rule.id].state === 'Skipped'} /></TableCell>
              <TableCell className="min-w-36 whitespace-normal">
                <RuleName rule={rule} member={member} flagged={flagged.has(rule.id)} selected={selected === rule.id} onSelect={onSelect}>
                  {change && <Delta change={change} className="max-w-64" />}
                </RuleName>
              </TableCell>
              {conditions && (
                <TableCell className="min-w-72 whitespace-normal">
                  {rule.root !== null
                    ? <ul><Conditions outline={outline} report={report} id={rule.root} /></ul>
                    : <span className="break-all text-muted-foreground">{rule.group?.title}</span>}
                </TableCell>
              )}
              <TableCell>{ruleKind(rule)}</TableCell>
              {report && <TableCell><StatusText status={ruleStatus(rule, report)} /></TableCell>}
            </TableRow>
          )
        })}
        <TableRow data-row="default" className={cn(ending?.tone === 'muted' && 'text-muted-foreground')}>
          <TableCell />
          <TableCell className="font-medium">Default action</TableCell>
          {conditions && <TableCell />}
          <TableCell>{actionName[outline.default_action]}</TableCell>
          {ending && <TableCell><StatusText status={ending} /></TableCell>}
        </TableRow>
      </TableBody>
    </Frame>
  )
}

/** Every request against every rule, one column per request. */
export function RuleTable({ outline, reports, names, active, onActivate, changes, selected, onSelect, focus }: Shared & {
  reports: Report[]
  names: string[]
  /** The index of the selected request. */
  active: number
  onActivate: (index: number) => void
}) {
  const flagged = new Set(outline.findings.map(f => f.rule))
  const pinned = 'sticky left-0 bg-background'
  const column = (i: number) => cn('min-w-32', i === active && 'bg-muted/50 group-data-[state=selected]:bg-transparent')
  return (
    <Frame focus={focus} column={`${active} ${selected !== null}`}>
      <TableHeader>
        <TableRow>
          <TableHead className={cn(head, 'left-0 z-20')}>Rule</TableHead>
          <TableHead className={head}>Action</TableHead>
          {reports.map((r, i) => (
            <TableHead key={i} className={cn(head, 'py-2 align-top', i === active && 'bg-muted')} aria-current={i === active || undefined}>
              <button type="button" title={names[i]} onClick={() => onActivate(i)} className="block max-w-40 cursor-pointer truncate outline-none hover:underline focus-visible:underline">{names[i]}</button>
              <StatusBadge status={verdictOf(r)} className="mt-1" />
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {inOrder(outline).map(({ rule, member }) => {
          const change = changes.get(rule.path)
          return (
            <TableRow key={rule.id} data-row={rule.id} data-state={selected === rule.id ? 'selected' : undefined} className={row} onClick={() => onSelect(rule.id)}>
              <TableCell className={cn(pinned, 'max-w-56 min-w-36 whitespace-normal group-hover:bg-muted group-data-[state=selected]:bg-selected')}>
                <RuleName rule={rule} member={member} flagged={flagged.has(rule.id)} selected={selected === rule.id} onSelect={onSelect}>
                  {change && <DiffLabel sign={change.kind === 'Added' ? '+' : '~'} text={change.kind} />}
                </RuleName>
              </TableCell>
              <TableCell className="text-muted-foreground">{ruleKind(rule)}</TableCell>
              {reports.map((r, i) => (
                <TableCell key={i} className={column(i)} onClick={() => onActivate(i)}><StatusText status={ruleStatus(rule, r)} className={cn(r.rules[rule.id].state === 'Skipped' && 'opacity-50')} /></TableCell>
              ))}
            </TableRow>
          )
        })}
        <TableRow data-row="default">
          <TableCell className={cn(pinned, 'font-medium')}>Default action</TableCell>
          <TableCell className="text-muted-foreground">{actionName[outline.default_action]}</TableCell>
          {reports.map((r, i) => {
            const status = defaultStatus(r)
            return <TableCell key={i} className={column(i)}><StatusText status={status} className={cn(status.tone === 'muted' && 'opacity-50')} /></TableCell>
          })}
        </TableRow>
      </TableBody>
    </Frame>
  )
}
