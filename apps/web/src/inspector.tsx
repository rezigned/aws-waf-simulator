import { XIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { DiffLabel, DiffValue } from './delta'
import type { Change, Outline, Report } from './engine'
import { findingTitle } from './findings'
import { actionName, ruleStatus, truthOf } from './outcome'
import type { Assumed } from './samples'
import { StatusText } from './verdict'

function Conditions({ outline, report, id }: { outline: Outline; report?: Report; id: number }) {
  const c = outline.nodes[id]
  const trace = report?.nodes[id]
  const result = trace?.result && truthOf[trace.result]
  return (
    <li className="space-y-0.5">
      <div className="flex justify-between gap-3">
        <span className="font-medium">{c.title}</span>
        {result && <StatusText status={result} className="shrink-0" />}
      </div>
      <p className="font-mono text-xs break-words text-muted-foreground">{c.detail}</p>
      {trace?.note && <p className="text-xs break-words">{trace.note}</p>}
      {c.kids.length > 0 && (
        <ul className="mt-2 space-y-2 border-l pl-3">
          {c.kids.map(k => <Conditions key={k} outline={outline} report={report} id={k} />)}
        </ul>
      )}
    </li>
  )
}

export function Inspector(props: {
  outline: Outline
  report?: Report
  id: number
  /** The request's name as shown, or `undefined` when none is selected. */
  request?: string
  assumed?: Assumed
  /** How the rule differs from the previous version. */
  change?: Change
  onAssume: (value: Assumed | null) => void
  onClose: () => void
}) {
  const { outline, report, id, request } = props
  const rule = outline.rules[id]
  const status = report && ruleStatus(rule, report)
  const ways = [...new Set(report?.outcomes.filter(o => o.rule === id).map(o => actionName[o.action]))]
  return (
    <aside aria-label="Selected rule" className="flex w-full flex-col gap-4 overflow-y-auto rounded-sm border p-4 text-sm lg:w-80">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="font-medium break-words">{rule.path}</h2>
          {status && <StatusText status={status} />}
        </div>
        <Button variant="ghost" size="icon-sm" className="-mt-1 -mr-1.5" aria-label="Close" title="Close" onClick={props.onClose}><XIcon /></Button>
      </div>
      {outline.findings.filter(f => f.rule === id).map((f, i) => (
        <p key={i}><span className="font-medium">{findingTitle[f.kind]}.</span> {f.detail}</p>
      ))}
      {report?.rules[id].note && <p>{report.rules[id].note}</p>}
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1">
        <dt className="text-muted-foreground">Priority</dt><dd>{rule.priority}</dd>
        {rule.action && <><dt className="text-muted-foreground">Action</dt><dd>{actionName[rule.action]}{rule.overridden && `, overrides ${actionName[rule.overridden]}`}</dd></>}
        {rule.group && <><dt className="text-muted-foreground">Rule group</dt><dd className="break-all">{rule.group.title}{rule.count_only && ', count only'}</dd></>}
        {ways.length > 1 && <><dt className="text-muted-foreground">Can end as</dt><dd>{ways.join(', ')}</dd></>}
        {rule.labels.length > 0 && <><dt className="text-muted-foreground">Adds labels</dt><dd className="font-mono text-xs break-all">{rule.labels.join('\n')}</dd></>}
      </dl>
      {props.change && (
        <div className="space-y-1.5">
          {props.change.kind === 'Added' ? <p className="flex"><DiffLabel sign="+" text="Added since the previous version" /></p>
            : <p className="text-muted-foreground">Changed since the previous version</p>}
          {props.change.kind === 'Changed' && props.change.fields.map(f => (
            <div key={f.path} className="space-y-0.5 font-mono text-xs wrap-anywhere">
              <p className="text-muted-foreground">{f.path}</p>
              {f.before !== null && <p><DiffValue sign="−" value={f.before} /></p>}
              {f.after !== null && <p><DiffValue sign="+" value={f.after} /></p>}
            </div>
          ))}
        </div>
      )}
      {request !== undefined && (
        <div className="space-y-1.5">
          <p id="assume" className="text-muted-foreground">Assume for “{request}”</p>
          <ToggleGroup
            type="single" variant="outline" size="sm" aria-labelledby="assume"
            value={props.assumed ?? 'calculated'}
            onValueChange={v => v && props.onAssume(v === 'calculated' ? null : (v as Assumed))}
          >
            <ToggleGroupItem value="calculated">Nothing</ToggleGroupItem>
            <ToggleGroupItem value="match">Match</ToggleGroupItem>
            <ToggleGroupItem value="no_match">No match</ToggleGroupItem>
          </ToggleGroup>
        </div>
      )}
      {rule.root !== null && (
        <ul className="border-t pt-4"><Conditions outline={outline} report={report} id={rule.root} /></ul>
      )}
    </aside>
  )
}
