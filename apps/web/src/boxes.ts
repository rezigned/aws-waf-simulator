import type { Change, Report, Rule } from './engine'
import { actionName, ruleStatus, type Status, type Tone } from './outcome'

/** What the graph's boxes hold. The screen and the exported image both draw from this. */
export type RuleData = { rule: Rule; report?: Report; change?: Change; compared: boolean; flagged: boolean; pending: boolean; certain: boolean; idle: boolean; current: boolean; selected: boolean; onSelect: (id: number) => void }
export type ConditionData = { title: string; detail: string; result?: Status; idle: boolean; path: PathTone }
/** `before` marks where the previous version ended the request; `was` is the previous version's action. */
export type EndData = { title: string; detail: string; tone: Tone; off: boolean; current?: boolean; before?: boolean; was?: string }
/** A rule only the previous version has. */
export type GoneData = { rule: Rule; selected: boolean; onSelect: (path: string) => void }

/** The colour of the request's path: certain, or only possible. */
export type PathTone = 'flow' | 'unsure'

/** A line between boxes. `pale` is checked without a match, `before` the previous version's path. */
export interface Line { tone: Tone; pale?: boolean; dashed?: boolean; before?: boolean }
export const lineWidth = (l: Line) => (l.before || (l.tone !== 'muted' && !l.pale) ? 2 : l.pale ? 1.5 : 1)

export type Sign = '+' | '−' | '~'
/** `name` is the field that changed, when there is just one. */
export interface Delta { name?: string; labels: { sign: Sign; text: string }[] }

const plain = (json: string) => json.replace(/^"(.*)"$/s, '$1')
/** What changed in a rule, short enough for one line. */
export function deltaOf(change: Change): Delta {
  if (change.kind === 'Added') return { labels: [{ sign: '+', text: 'Added' }] }
  if (change.kind === 'Removed') return { labels: [{ sign: '−', text: 'Removed' }] }
  if (change.fields.length > 1) return { labels: [{ sign: '~', text: `${change.fields.length} fields changed` }] }
  const { path, before, after } = change.fields[0]
  const [, name, item] = path.match(/([^.[\]]+)(?:\[([^\]]*)\])?$/) ?? [, path]
  // A named item that is new or gone as a whole goes by its name, not its JSON.
  const whole = item && !/^\d+$/.test(item) && (before === null || after === null) ? item : null
  const labels: Delta['labels'] = []
  if (before !== null) labels.push({ sign: '−', text: whole ?? plain(before) })
  if (after !== null) labels.push({ sign: '+', text: whole ?? plain(after) })
  return { name, labels }
}

export type Side = 'top' | 'right' | 'bottom' | 'left'
interface Port { type: 'source' | 'target'; side: Side; left?: number }
/** Where lines meet each kind of box. `left` is the distance along a top or bottom edge. */
export const ports: Record<string, Record<string, Port>> = {
  rule: {
    in: { type: 'target', side: 'top', left: 24 }, out: { type: 'source', side: 'bottom', left: 24 },
    exit: { type: 'source', side: 'left' }, if: { type: 'source', side: 'right' },
  },
  condition: { in: { type: 'target', side: 'left' }, out: { type: 'source', side: 'right' } },
  end: { in: { type: 'target', side: 'top', left: 24 }, out: { type: 'source', side: 'bottom', left: 24 }, exit: { type: 'source', side: 'left' } },
  gone: { in: { type: 'target', side: 'top', left: 24 }, exit: { type: 'source', side: 'left' } },
  exit: { in: { type: 'target', side: 'right' } },
  frame: { out: { type: 'source', side: 'bottom', left: 36 } },
}

export const ruleKind = (rule: Rule) =>
  rule.group ? (rule.count_only ? 'Group, count only' : 'Group') : rule.action ? actionName[rule.action] : ''

export interface Mark {
  tone: Tone
  /** Checked without a match: the colour is there, but pale. */
  faint: boolean
}

/** The colour of a rule: its own result, or the path's when it was only passed through. */
export function ruleMark(rule: Rule, report?: Report, certain = report?.rules[rule.id].certain ?? true, pending = false): Mark {
  const own = report ? ruleStatus(rule, report).tone : 'muted'
  if (own !== 'muted') return { tone: own, faint: false }
  const visited = pending || (!!report && report.rules[rule.id].state !== 'Skipped')
  return visited ? { tone: certain ? 'flow' : 'unsure', faint: true } : { tone: 'muted', faint: false }
}

/** The words in a rule's box and the outline around it. */
export function ruleLook({ rule, report, change, compared, flagged, pending, certain, current }: RuleData) {
  const mark = ruleMark(rule, report, certain, pending)
  return {
    mark,
    tone: current && (mark.tone === 'plain' || mark.tone === 'muted') ? 'flow' as const : mark.tone,
    faint: mark.faint && !current,
    kind: ruleKind(rule),
    label: report ? ruleStatus(rule, report) : { tone: 'muted' as const, label: pending ? 'Checking its rules' : rule.group?.title ?? 'Not evaluated' },
    notes: [flagged && 'Finding', !compared && change?.kind].filter(Boolean).join(', '),
  }
}
