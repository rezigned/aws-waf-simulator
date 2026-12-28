import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { cn } from '@/lib/utils'
import { DiffLabel, DiffValue } from './delta'
import { JsonDiff } from './editors'
import type { Change, Side } from './engine'
import { verdictOf } from './outcome'
import { StatusBadge } from './verdict'

export function Changes(props: { current: Side | null; previous: Side | null; changes: Change[]; before: string; after: string }) {
  const { current, previous, changes } = props
  if (!current || !previous) return <p className="text-sm text-muted-foreground">Paste the older web ACL under “Previous version” to compare the two.</p>
  return (
    <div className="space-y-8 text-sm">
      <section className="space-y-2">
        <h2 className="font-medium">Sample requests</h2>
        <Table>
          <TableHeader><TableRow><TableHead>Request</TableHead><TableHead>Previous version</TableHead><TableHead>Current version</TableHead></TableRow></TableHeader>
          <TableBody>
            {current.reports.map((now, i) => {
              const then = previous.reports[i]
              const differs = now.summary !== then.summary
              return (
                <TableRow key={i} className={cn(!differs && 'text-muted-foreground')}>
                  <TableCell>{now.request}</TableCell>
                  <TableCell className="whitespace-normal">{then.summary}</TableCell>
                  <TableCell className="whitespace-normal">
                    {differs ? <><StatusBadge status={verdictOf(now)} className="mr-2" />{now.summary}</> : 'Same'}
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </section>
      <section className="space-y-2">
        <h2 className="font-medium">Rules and settings</h2>
        {changes.length === 0 ? <p className="text-muted-foreground">The two versions are equivalent.</p> : (
          <Table>
            <TableHeader><TableRow><TableHead>Rule</TableHead><TableHead>Field</TableHead><TableHead>Previous</TableHead><TableHead>Current</TableHead></TableRow></TableHeader>
            <TableBody>
              {changes.flatMap(c => (c.kind === 'Changed' ? c.fields : [null]).map((f, i) => (
                <TableRow key={`${c.kind}:${c.rule}:${i}`}>
                  <TableCell className="align-top font-medium">{i === 0 && (c.rule || 'Web ACL settings')}</TableCell>
                  <TableCell className="align-top font-mono text-xs break-all whitespace-normal">{f ? f.path : <DiffLabel sign={c.kind === 'Added' ? '+' : '−'} text={c.kind} className="font-sans" />}</TableCell>
                  <TableCell className="align-top font-mono text-xs break-all whitespace-normal"><DiffValue sign="−" value={f?.before ?? null} /></TableCell>
                  <TableCell className="align-top font-mono text-xs break-all whitespace-normal"><DiffValue sign="+" value={f?.after ?? null} /></TableCell>
                </TableRow>
              )))}
            </TableBody>
          </Table>
        )}
      </section>
      <section className="space-y-2">
        <h2 className="font-medium">JSON</h2>
        <p className="text-muted-foreground">Fields and named items are shown in the same order on both sides, so line numbers can differ from your files.</p>
        <div className="rounded-sm border text-xs [&_.cm-scroller]:font-mono!"><JsonDiff before={props.before} after={props.after} /></div>
      </section>
    </div>
  )
}
