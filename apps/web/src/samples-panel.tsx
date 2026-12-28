import { Button } from '@/components/ui/button'
import { Table, TableBody, TableCell, TableRow } from '@/components/ui/table'
import type { Report } from './engine'
import { verdictOf } from './outcome'
import { RequestForm } from './request-form'
import { newSample, sampleName, type Sample } from './samples'
import { StatusBadge } from './verdict'

/** The sample requests with their results, and a form for the active one. */
export function SamplesPanel(props: {
  samples: Sample[]
  onChange: (samples: Sample[]) => void
  active: string | null
  onActivate: (id: string | null) => void
  /** Results in the order of `samples`. */
  reports?: Report[]
  redact: boolean
}) {
  const { samples, onChange, active, onActivate, redact } = props
  const index = samples.findIndex(s => s.id === active)
  const sample = samples[index]
  const add = (s: Sample) => {
    onChange([...samples, s])
    onActivate(s.id)
  }
  const remove = () => {
    const rest = samples.filter(s => s.id !== active)
    onChange(rest)
    onActivate(rest[Math.min(index, rest.length - 1)]?.id ?? null)
  }
  const patch = (p: Partial<Sample>) => onChange(samples.map(s => (s.id === active ? { ...s, ...p } : s)))
  return (
    <>
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <h2 className="mr-auto font-medium">Sample requests</h2>
          <Button size="sm" disabled={redact} onClick={() => add(newSample())}>Add request</Button>
        </div>
        {samples.length === 0 && <p className="text-sm text-muted-foreground">Add a request to see its path through the rules.</p>}
        <Table className="table-fixed">
          <TableBody>
            {samples.map((s, i) => {
              const name = sampleName(s, i, redact)
              const v = verdictOf(props.reports?.[i])
              return (
                <TableRow key={s.id} data-state={s.id === active ? 'selected' : undefined} className="group cursor-pointer data-[state=selected]:bg-selected data-[state=selected]:hover:bg-selected" onClick={() => onActivate(s.id)}>
                  <TableCell className="pl-3.5 group-data-[state=selected]:shadow-[inset_4px_0_var(--flow)]">
                    <button type="button" aria-pressed={s.id === active} title={name} className="block max-w-full cursor-pointer truncate text-left text-sm font-medium outline-none focus-visible:underline">{name}</button>
                    <p title={redact ? undefined : `${s.method} ${s.uri}`} className="truncate font-mono text-xs text-muted-foreground">{s.method}{!redact && ` ${s.uri}`}</p>
                  </TableCell>
                  <TableCell className="w-26 text-right"><StatusBadge status={v} /></TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </section>
      {sample && (
        <section className="space-y-3 border-t pt-4">
          <div className="flex items-center gap-2">
            <h2 className="mr-auto min-w-0 truncate font-medium">Edit request</h2>
            <Button variant="outline" size="sm" disabled={redact} onClick={() => add(newSample({ ...sample, name: `${sample.name} copy` }))}>Duplicate</Button>
            <Button variant="outline" size="sm" disabled={redact} onClick={remove}>Delete</Button>
          </div>
          {redact ? <p className="text-sm text-muted-foreground">Turn off Redact to see and edit this request.</p> : <RequestForm sample={sample} onChange={patch} />}
        </section>
      )}
    </>
  )
}
