import { ChevronLeftIcon, DownloadIcon, ListTreeIcon, ScanSearchIcon } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import { Changes } from './changes'
import { docs, DocumentTabs, type Doc, type Documents } from './documents'
import { pretty } from './editors'
import type { Fault } from './engine'
import type { Format } from './export'
import { readFile, useFileDrop } from './file-drop'
import { Findings } from './findings'
import { RuleGraph, type GraphHandle } from './graph'
import { Header } from './header'
import { Inspector } from './inspector'
import { RuleList, RuleTable } from './rule-lists'
import { example, exampleSamples, sampleName, type Assumed, type Sample } from './samples'
import { SamplesPanel } from './samples-panel'
import { sideOf, useSelection, type Version } from './use-selection'
import { useSimulator } from './use-simulator'
import { Verdict } from './verdict'

/** The views that show rules and share the details panel. */
const ruleViews = ['graph', 'list', 'table']
const ruleView = 'flex min-h-0 flex-1 flex-col gap-3 lg:flex-row'

/** The name of the input at fault. */
function faultSource({ source }: Fault, samples: Sample[]): string {
  if (source in docs) return docs[source as Doc].title
  const index = /^request (\d+)$/.exec(source)
  return index ? `Request “${samples[Number(index[1])]?.name ?? ''}”` : 'Simulator'
}

function ExportMenu({ onSave, onNotice }: { onSave: (format: Format) => Promise<void> | undefined; onNotice: (text: string) => void }) {
  const [saving, setSaving] = useState(false)
  const save = async (format: Format) => {
    setSaving(true)
    onNotice('')
    try {
      await onSave(format)
    } catch {
      onNotice(format === 'png' ? 'The PNG could not be created. Try SVG, which has no size limit.' : 'The SVG could not be created.')
    } finally {
      setSaving(false)
    }
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" disabled={saving}><DownloadIcon />{saving ? 'Exporting' : 'Export'}</Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => save('svg')}>SVG</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => save('png')}>PNG</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** The handle on the edge of the inputs that hides or shows them. */
function InputsHandle({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  const label = open ? 'Hide inputs' : 'Show inputs'
  return (
    <button
      type="button" aria-label={label} title={label} aria-expanded={open} aria-controls="inputs"
      onClick={onToggle}
      className={cn(
        'absolute top-0 left-1/2 z-10 grid h-4 w-10 -translate-x-1/2 cursor-pointer place-items-center rounded-sm border bg-background text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring lg:top-1/2 lg:left-0 lg:h-10 lg:w-4 lg:-translate-y-1/2',
        open ? '-translate-y-1/2' : 'rounded-t-none border-t-0 lg:translate-x-0 lg:rounded-t-sm lg:rounded-l-none lg:border-t lg:border-l-0',
      )}
    >
      <ChevronLeftIcon className={cn('size-3', open ? 'rotate-90 lg:rotate-0' : '-rotate-90 lg:rotate-180')} />
    </button>
  )
}

export function App() {
  const [documents, setDocuments] = useState<Documents>({ current: example.current, previous: '', shared: example.shared })
  const [openDoc, setOpenDoc] = useState<Doc>('current')
  const [search, setSearch] = useState('auto')
  const [samples, setSamples] = useState<Sample[]>(exampleSamples)
  const [active, setActive] = useState<string | null>(() => samples[0].id)
  const [collapsed, setCollapsed] = useState(false)
  const [version, setVersion] = useState<Version>('compare')
  const [view, setView] = useState('graph')
  const [conditions, setConditions] = useState(true)
  const [fileError, setFileError] = useState('')
  const [notice, setNotice] = useState('')
  const graph = useRef<GraphHandle>(null)

  const simulator = useSimulator(documents, search, samples)
  const { good, redact } = simulator
  // Until the redacted answer arrives there is nothing to show; the real one must not appear meanwhile.
  const shown = redact ? good?.redacted : good
  const side = sideOf(shown, version)
  // Without a redacted copy the documents are blank, never the real text.
  const shownDocuments = useMemo((): Documents => {
    if (!redact) return documents
    const masked = good?.redacted
    return { current: pretty(masked?.after ?? ''), previous: pretty(masked?.before ?? ''), shared: pretty(masked?.shared ?? '') }
  }, [redact, good, documents])
  const selection = useSelection({ good, shown, version, setVersion, documents: shownDocuments, open: openDoc, setOpen: setOpenDoc })
  const { rule, gone } = selection

  const write = (doc: Doc, text: string) => {
    setFileError('')
    setDocuments(all => ({ ...all, [doc]: text }))
  }
  // A loaded file, or the reason it failed, shows in the panel.
  const load = async (files: FileList | null) => {
    if (redact) {
      setNotice('Turn off redaction to load a file.')
      return
    }
    setCollapsed(false)
    return readFile(files).then(text => write(openDoc, text), (e: Error) => setFileError(e.message))
  }
  const dragging = useFileDrop(load)
  const open = !collapsed || dragging

  const index = samples.findIndex(s => s.id === active)
  const sample = samples[index]
  const report = side?.reports[index]
  // With several possible outcomes, the first uncertain rule is the one worth looking at.
  const deciding = report?.verdict ? report.outcomes.at(-1) : report?.outcomes[0]
  const earlier = version === 'previous' ? undefined : shown?.previous?.reports[index]?.summary
  const comparing = version === 'compare' ? shown?.previous : null
  const changes = useMemo(() => new Map(shown?.changes.map(c => [c.rule, c])), [shown])
  const rules = side && { outline: side.outline, changes, selected: rule?.id ?? null, onSelect: selection.select, focus: selection.focus }

  const show = (id: number) => {
    selection.select(id)
    selection.setFocus({ id })
    if (!ruleViews.includes(view)) setView('graph')
  }
  const assume = (path: string, value: Assumed | null) => {
    const { [path]: _, ...rest } = sample.assume
    const next = value ? { ...rest, [path]: value } : rest
    setSamples(samples.map(s => (s === sample ? { ...s, assume: next } : s)))
  }

  const inspector = rule && side && (
    <Inspector
      outline={side.outline} report={report} id={rule.id} request={sample && sampleName(sample, index, redact)} assumed={sample?.assume[rule.path]}
      change={version === 'previous' ? undefined : changes.get(side.outline.rules[rule.id].path)}
      onAssume={value => assume(rule.path, value)} onClose={selection.clear}
    />
  )
  const fault = simulator.answer?.fault
  const notices = (
    <>
      {simulator.crash && <Alert variant="destructive"><AlertTitle>{simulator.crash}</AlertTitle></Alert>}
      {notice && <Alert><AlertTitle>{notice}</AlertTitle></Alert>}
      {fault && (
        <Alert variant="destructive">
          <AlertTitle>{redact ? 'The input has an error. Turn off redaction to see it.' : `${faultSource(fault, samples)}: ${fault.why}`}</AlertTitle>
          <AlertDescription>{!redact && fault.at}{shown && `${redact ? '' : '. '}The results below are from the last valid input.`}</AlertDescription>
        </Alert>
      )}
      {side?.outline.warnings.map(w => <p key={w} className="text-sm text-orange-700 dark:text-orange-400">{w}</p>)}
    </>
  )

  return (
    <div className="flex min-h-dvh flex-col lg:h-dvh">
      <Header redact={redact} onRedact={on => { simulator.toggleRedact(on); setNotice(''); setFileError('') }}>
        {/* With the inputs hidden, the request is chosen here. */}
        {!open && samples.length > 0 && (
          <label className="order-last flex w-full items-center gap-2 text-sm text-muted-foreground md:order-none md:ml-auto md:w-auto">Request
            <NativeSelect value={active ?? ''} onChange={e => setActive(e.target.value)}>
              {samples.map((s, i) => <NativeSelectOption key={s.id} value={s.id}>{sampleName(s, i, redact)}</NativeSelectOption>)}
            </NativeSelect>
          </label>
        )}
      </Header>
      <main className={cn('grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)]', open && 'lg:grid-cols-[minmax(22rem,2fr)_minmax(0,5fr)]')}>
        <div id="inputs" className={cn('space-y-6 border-b p-4 lg:overflow-y-auto lg:border-r lg:border-b-0', !open && 'hidden')}>
          <DocumentTabs
            documents={shownDocuments} open={openDoc} onOpen={doc => { setOpenDoc(doc); setFileError('') }} onWrite={write} onFile={load}
            error={fileError} dragging={dragging} redact={redact} search={search} onSearch={setSearch} detected={good?.current?.outline.search_strings}
            spans={selection.spans} target={selection.key} onPick={selection.pick}
          />
          <SamplesPanel samples={samples} onChange={setSamples} active={active} onActivate={setActive} reports={good?.current?.reports} redact={redact} />
          <div className="space-y-2 border-t pt-4 text-xs text-muted-foreground">
            <p>Built with <a href="https://blood-lang.org" target="_blank" rel="noreferrer" className="font-medium text-foreground underline underline-offset-3">Blood</a></p>
            <p>Independent project, not affiliated with or endorsed by AWS. Results are simulated, so test important changes in AWS too.</p>
          </div>
        </div>

        <div className="relative flex min-h-0 min-w-0 flex-col gap-3 p-4">
          <InputsHandle open={open} onToggle={() => setCollapsed(open)} />
          {side && shown && rules ? (
            <Tabs value={view} onValueChange={v => { setView(v); selection.setFocus(null) }} className="flex min-h-0 flex-1 flex-col">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <TabsList>
                  <TabsTrigger value="graph">Graph</TabsTrigger>
                  <TabsTrigger value="list">List</TabsTrigger>
                  <TabsTrigger value="table">Table</TabsTrigger>
                  <TabsTrigger value="findings">Findings{side.outline.findings.length > 0 && ` (${side.outline.findings.length})`}</TabsTrigger>
                  <TabsTrigger value="changes">Changes{shown.previous && ` (${shown.changes.length})`}</TabsTrigger>
                </TabsList>
                {shown.previous && (
                  <label className="flex items-center gap-2 text-sm text-muted-foreground">Showing
                    <NativeSelect value={version} onChange={e => setVersion(e.target.value as Version)}>
                      <NativeSelectOption value="compare">Compare both</NativeSelectOption>
                      <NativeSelectOption value="current">Current version</NativeSelectOption>
                      <NativeSelectOption value="previous">Previous version</NativeSelectOption>
                    </NativeSelect>
                  </label>
                )}
                {(view === 'graph' || view === 'list') && (
                  <div className="ml-auto flex items-center gap-2">
                    <Button variant="outline" size="sm" onClick={() => setConditions(!conditions)}><ListTreeIcon />{conditions ? 'Hide conditions' : 'Show conditions'}</Button>
                    {view === 'graph' && <ExportMenu onSave={format => graph.current?.save(format)} onNotice={setNotice} />}
                  </div>
                )}
              </div>
              {ruleViews.includes(view) && (
                <div className="min-h-12">
                  {report && (
                    <Verdict outline={side.outline} report={report} onSelect={show} before={earlier !== report.summary ? earlier : undefined}>
                      <Button variant="ghost" size="icon" aria-label="Go to deciding rule" title="Go to deciding rule" disabled={!deciding} onClick={() => deciding && selection.setFocus({ id: deciding.rule })}><ScanSearchIcon /></Button>
                    </Verdict>
                  )}
                </div>
              )}
              {notices}
              <TabsContent value="graph" className={ruleView}>
                <div className="h-[70vh] min-w-0 flex-none lg:h-auto lg:flex-1">
                  <RuleGraph ref={graph} {...rules} report={report} compare={comparing?.outline} selectedGone={comparing && gone ? comparing.outline.rules[gone.id].path : undefined} onSelectGone={selection.selectGone} before={comparing?.reports[index]} conditions={conditions} request={`${version}:${active}`} />
                </div>
                {inspector}
              </TabsContent>
              <TabsContent value="list" className={ruleView}>
                <RuleList {...rules} report={report} conditions={conditions} />
                {inspector}
              </TabsContent>
              <TabsContent value="table" className={ruleView}>
                <RuleTable {...rules} reports={side.reports} names={samples.map((s, i) => sampleName(s, i, redact))} active={index} onActivate={i => setActive(samples[i]?.id ?? null)} />
                {inspector}
              </TabsContent>
              <TabsContent value="findings" className="min-h-0 flex-1 overflow-y-auto">
                <Findings outline={side.outline} onShow={show} />
              </TabsContent>
              <TabsContent value="changes" className="min-h-0 flex-1 overflow-y-auto">
                <Changes current={shown.current} previous={shown.previous} changes={shown.changes} before={shownDocuments.previous} after={shownDocuments.current} />
              </TabsContent>
            </Tabs>
          ) : (
            <>
              {notices}
              {!simulator.answer?.fault && !simulator.crash && <p className="text-sm text-muted-foreground">{simulator.ready ? 'Paste a web ACL to see its rules.' : 'Loading the simulator.'}</p>}
            </>
          )}
        </div>
      </main>
    </div>
  )
}
