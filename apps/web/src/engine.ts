// Types mirror what the Blood core derives; `rules` and `nodes` in a report share ids with the outline.
export type Action = 'Allow' | 'Block' | 'Count' | 'Captcha' | 'Challenge' | 'Monetize'
export type Truth = 'Match' | 'NoMatch' | 'Unknown'
export type State = 'Skipped' | 'Passed' | 'Matched' | 'Terminated' | 'MayMatch' | 'MayTerminate'

export interface Rule {
  id: number
  name: string
  path: string
  priority: number
  action: Action | null
  overridden: Action | null
  count_only: boolean
  labels: string[]
  root: number | null
  group: { title: string; managed: boolean; resolved: boolean; members: number[] } | null
}
export type FindingKind = 'Unreachable' | 'NeverMatches' | 'AllowSkipsRules' | 'UnusedOverride'
export interface Finding { kind: FindingKind; rule: number; others: number[]; detail: string }
interface Condition { id: number; title: string; detail: string; kids: number[] }
export interface Outline {
  name: string
  default_action: Action
  search_strings: 'plain' | 'base64'
  chain: number[]
  rules: Rule[]
  nodes: Condition[]
  warnings: string[]
  findings: Finding[]
}
export interface Report {
  request: string
  verdict: Action | null
  outcomes: { action: Action; rule: number | null; certain: boolean }[]
  summary: string
  labels: string[]
  possible_labels: string[]
  rules: { state: State; certain: boolean; note: string }[]
  nodes: { result: Truth | null; note: string }[]
}
export interface Side { outline: Outline; reports: Report[] }
export interface Change {
  kind: 'Added' | 'Removed' | 'Changed'
  rule: string
  fields: { path: string; before: string | null; after: string | null }[]
}
export interface Fault { source: string; at: string; why: string }
/** The answer in placeholders. Rule and node ids match the real one. */
export interface Redacted { current: Side; previous: Side | null; changes: Change[]; before: string; after: string; shared: string }
export interface Answer { fault: Fault | null; current: Side | null; previous: Side | null; changes: Change[]; redacted: Redacted | null }
interface Ask { current: string; previous: string; shared: string; search: string; requests: string[]; redact: boolean }

interface Exports {
  memory: WebAssembly.Memory
  __wasm_call_ctors?: () => void
  blood_alloc: (size: number, align: number) => number
  blood_free: (ptr: number, size: number) => void
  waf_respond: (input: number, inputLen: number, out: number, outLen: number) => number
}

export type Engine = (ask: Ask) => Answer

export async function loadEngine(): Promise<Engine> {
  const response = await fetch(`${import.meta.env.BASE_URL}waf.wasm`)
  if (!response.ok) throw new Error(`waf.wasm: HTTP ${response.status}`)
  const module = await WebAssembly.compile(await response.arrayBuffer())
  const start = () => {
    const e = new WebAssembly.Instance(module, {}).exports as unknown as Exports
    e.__wasm_call_ctors?.()
    return e
  }
  let e = start()
  let capacity = 1 << 20

  const alloc = (size: number) => {
    const ptr = e.blood_alloc(size, 16) >>> 0
    if (ptr === 0) throw new Error('The simulator ran out of memory.')
    return ptr
  }
  return ask => {
    try {
      const input = new TextEncoder().encode(JSON.stringify(ask))
      const from = alloc(input.length)
      new Uint8Array(e.memory.buffer, from, input.length).set(input)
      for (;;) {
        const to = alloc(capacity)
        const size = e.waf_respond(from, input.length, to, capacity) >>> 0
        const text = size <= capacity ? new TextDecoder().decode(new Uint8Array(e.memory.buffer, to, size)) : null
        e.blood_free(to, capacity)
        if (text !== null) {
          e.blood_free(from, input.length)
          return JSON.parse(text) as Answer
        }
        capacity = size
      }
    } catch (error) {
      // A trap leaves the instance unusable.
      e = start()
      throw error
    }
  }
}
