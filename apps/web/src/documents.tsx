import { LockIcon } from 'lucide-react'
import { useCallback, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import { JsonEditor } from './editors'
import type { Span } from './locate'
import { example } from './samples'

export type Doc = 'current' | 'previous' | 'shared'
/** The text of each document. */
export type Documents = Record<Doc, string>
export const docs: Record<Doc, { title: string; help: string }> = {
  current: { title: 'Web ACL', help: 'Paste or drop a web ACL from the console, “aws wafv2 get-web-acl” or CloudFormation JSON.' },
  previous: { title: 'Previous version', help: 'Optional. Paste or drop the older web ACL to see what changed.' },
  shared: { title: 'References', help: 'Optional. IP sets, regex pattern sets and rule groups the web ACL refers to by ARN.' },
}
const docNames = Object.keys(docs) as Doc[]

/** The pasted documents, one editor each. */
export function DocumentTabs(props: {
  /** As shown, so masked while redacted. */
  documents: Documents
  open: Doc
  onOpen: (doc: Doc) => void
  onWrite: (doc: Doc, text: string) => void
  /** Reads a chosen file into the open document. */
  onFile: (files: FileList | null) => Promise<void>
  /** Why the last file could not be read. */
  error: string
  /** Whether a file is being dragged over the page. */
  dragging: boolean
  redact: boolean
  search: string
  onSearch: (search: string) => void
  /** How search strings are read when that is left to the simulator. */
  detected?: string
  /** Where the selected rule is written, and what identifies that selection. */
  spans: Partial<Record<Doc, Span>>
  target: string
  onPick: (doc: Doc, position: number) => void
}) {
  const { documents, spans, redact } = props
  const dropping = props.dragging && !redact
  const picker = useRef<HTMLInputElement>(null)
  // The height someone dragged the editor to, kept when another document's editor replaces it.
  const editorHeight = useRef<string | undefined>(undefined)
  const keepHeight = useCallback((box: HTMLDivElement | null) => {
    if (!box) return
    const watch = new ResizeObserver(() => { if (box.style.height) editorHeight.current = box.style.height })
    watch.observe(box)
    return () => watch.disconnect()
  }, [])
  return (
    <>
      <Tabs value={props.open} onValueChange={v => props.onOpen(v as Doc)}>
        <TabsList className="w-full">
          {docNames.map(d => <TabsTrigger key={d} value={d}>{docs[d].title}</TabsTrigger>)}
        </TabsList>
        {docNames.map(d => (
          <TabsContent key={d} value={d} className="space-y-2">
            <p className="min-h-10 text-sm text-muted-foreground">{redact ? 'Redacted and read-only. Countries, limits, priorities and AWS’s own names are kept.' : docs[d].help}</p>
            <p className="flex items-center gap-1.5 text-sm font-medium"><LockIcon aria-hidden="true" className="size-3.5 shrink-0" />Your JSON never leaves your browser.</p>
            <div ref={keepHeight} style={{ height: editorHeight.current }} className={cn('relative h-[clamp(15rem,36vh,30rem)] min-h-30 resize-y overflow-hidden rounded-sm border text-xs [&_.cm-scroller]:font-mono!', dropping && 'border-flow')}>
              {/* A new editor each way, so undo cannot bring the real text back. */}
              <JsonEditor key={redact ? 'redacted' : 'real'} readOnly={redact} label={docs[d].title} value={documents[d]} placeholder="{ }" onChange={v => props.onWrite(d, v)} span={spans[d] ?? null} target={spans[d] ? props.target : null} onPick={p => props.onPick(d, p)} />
              {dropping && (
                <div className="absolute inset-0 grid place-items-center bg-background/90 text-sm font-medium text-blue-600 dark:text-blue-400">
                  Drop to replace “{docs[d].title}”
                </div>
              )}
            </div>
            {props.error && <p role="alert" className="text-sm text-destructive">{props.error}</p>}
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Button variant="outline" size="sm" disabled={redact} onClick={() => picker.current?.click()}>Open file</Button>
              <Button variant="outline" size="sm" disabled={redact} onClick={() => props.onWrite(d, example[d])}>Load example</Button>
              <Button variant="outline" size="sm" disabled={redact || !documents[d]} onClick={() => props.onWrite(d, '')}>Clear</Button>
            </div>
            {d === 'current' && (
              <label className="flex items-center justify-between gap-2 text-sm text-muted-foreground">Search strings
                <NativeSelect value={props.search} disabled={redact} onChange={e => props.onSearch(e.target.value)}>
                  <NativeSelectOption value="auto">{props.detected ? `Detected: ${props.detected}` : 'Detect'}</NativeSelectOption>
                  <NativeSelectOption value="plain">Plain text</NativeSelectOption>
                  <NativeSelectOption value="base64">Base64</NativeSelectOption>
                </NativeSelect>
              </label>
            )}
          </TabsContent>
        ))}
      </Tabs>
      <input
        ref={picker} type="file" accept=".json,application/json" hidden aria-label="JSON file"
        onChange={e => { void props.onFile(e.target.files).finally(() => { if (picker.current) picker.current.value = '' }) }}
      />
    </>
  )
}
