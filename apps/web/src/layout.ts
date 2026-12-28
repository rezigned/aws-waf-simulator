import type { BuiltInEdge, Node } from '@xyflow/react'
import { lineWidth, type Line, type PathTone } from './boxes'
import type { Change, Outline, Report, Rule } from './engine'
import { actionName, actionTone, past, truthOf, type Tone } from './outcome'
import type { Moment } from './playback'

export const RULE = { width: 270, height: 58 }
const CONDITION = { width: 270, height: 58 }
const EXIT = { width: 116, height: 32 }
const BEFORE = { width: 124, height: 32 }
/** The extra line that says what changed. */
const DELTA = 20
const GAP = 18
const FRAME = 12
const EXIT_X = -(EXIT.width + 72)
const CONDITION_X = RULE.width + 64

const stroke: Record<Tone, string> = {
  allow: 'var(--allow)', block: 'var(--block)', verify: 'var(--verify)', unsure: 'var(--unsure)', flow: 'var(--flow)',
  plain: 'var(--foreground)', muted: 'var(--border)',
}

export interface GraphInput {
  outline: Outline
  report?: Report
  changes: Map<string, Change>
  /** The previous version, to draw its removed rules and its path as well. */
  compare?: Outline
  /** The selected removed rule, by its path in `compare`. */
  selectedGone?: string
  onSelectGone: (path: string) => void
  before?: Report
  conditions: boolean
  selected: number | null
  onSelect: (id: number) => void
  /** Hides what the evaluation has not reached yet. */
  moment: Moment | null
}

/** Outcomes sit left of the chain, conditions right of it, and evaluation runs top to bottom. */
export function layout({ outline, report, changes, compare, before, selectedGone, onSelectGone, conditions, selected, onSelect, moment }: GraphInput) {
  const nodes: Node[] = []
  const knows = (id: number) => !moment || moment.known.has(id)
  const flagged = new Set(outline.findings.map(f => f.rule))
  const edges: BuiltInEdge[] = []
  const link = (source: string, from: string, target: string, line: Line) => {
    const live = line.tone !== 'muted' && !line.pale
    const colour = line.before ? 'var(--muted-foreground)' : line.pale ? `color-mix(in srgb, ${stroke[line.tone]} 40%, var(--background))` : stroke[line.tone]
    edges.push({
      id: `${source}:${from}>${target}`, source, sourceHandle: from, target, targetHandle: 'in', type: 'smoothstep',
      // The default offset of 20 on each side exceeds the gap between columns and kinks the line.
      pathOptions: { offset: 8, borderRadius: 4 },
      data: { live, line, dashed: line.dashed },
      focusable: false, zIndex: live ? 1 : 0,
      style: { stroke: colour, strokeWidth: lineWidth(line), strokeDasharray: line.dashed ? '5 4' : undefined },
    })
  }
  const grey: Line = { tone: 'muted' }
  const earlier: Line = { tone: 'muted', before: true, dashed: true }
  const live = (tone: Tone): Line => ({ tone, dashed: tone === 'unsure' })
  const place = (id: string, type: string, x: number, y: number, size: { width: number; height: number }, data: object, zIndex = 1) =>
    nodes.push({ id, type, position: { x, y }, ...size, data: data as Record<string, unknown>, draggable: false, zIndex })

  /**
   * The line to a condition. It is in full colour only when every condition between it and the rule is too, so
   * an unbroken line shows why the rule matched, or may match. Anything else that was checked is pale.
   */
  const reason = (above: Line, id: number, shown: boolean, path: PathTone): Line => {
    const result = shown ? report?.nodes[id].result : null
    if (!result) return grey
    if (above.pale || result === 'NoMatch') return { tone: path, pale: true }
    return live(above.tone === 'unsure' || result === 'Unknown' ? 'unsure' : 'flow')
  }

  /** Draws a condition tree and returns its height. `above` is the line that leads to it. */
  const tree = (id: number, x: number, y: number, shown: boolean, above: Line, path: PathTone): number => {
    const c = outline.nodes[id]
    const result = shown ? report?.nodes[id].result : null
    place(`c${id}`, 'condition', x, y, CONDITION, { title: c.title, detail: c.detail, result: result ? truthOf[result] : undefined, idle: !!report && !result, path })
    let height = 0
    for (const kid of c.kids) {
      const line = reason(above, kid, shown, path)
      height += tree(kid, x + CONDITION.width + 40, y + height, shown, line, path)
      link(`c${id}`, 'out', `c${kid}`, line)
    }
    return Math.max(height, CONDITION.height + 10)
  }

  // Where the previous version ended this request, unless the current one ends it there the same way.
  const top = (path: string) => path.split('/')[0]
  const kept = new Set(outline.rules.map(r => r.path))
  const endings = new Map<string, string>()
  const showBefore = !!compare && !!before && !!report && !moment
  if (showBefore) {
    for (const o of before.outcomes) {
      const path = o.rule === null ? '' : compare.rules[o.rule].path
      const same = report.outcomes.some(n => (n.rule === null ? '' : outline.rules[n.rule].path) === path && n.action === o.action && n.certain === o.certain)
      if (!same) endings.set(path && !kept.has(path) ? top(path) : path, before.verdict && o.certain ? `${past[o.action]} before` : 'May end before')
    }
  }
  const ending = (path: string, source: string, y: number, height: number) => {
    const title = endings.get(path)
    if (!title) return false
    place(`x${source}`, 'exit', -(BEFORE.width + 72), y + (height - BEFORE.height) / 2, BEFORE, { title, detail: '', tone: 'muted', off: false, before: true })
    link(source, 'exit', `x${source}`, earlier)
    return true
  }

  const exits = (rule: Rule, y: number, height: number) => {
    const found = (knows(rule.id) && report?.outcomes.filter(o => o.rule === rule.id)) || []
    if (!found.length && ending(rule.path, `r${rule.id}`, y, height)) return
    const shown = rule.action && rule.action !== 'Count' ? [rule.action]
      : rule.group && !rule.group.resolved && !rule.count_only ? [...new Set(found.map(o => o.action))] : []
    // An undecided group can end several ways; the inspector lists them.
    if (!shown.length) return
    const sure = found.length === 1 && report?.verdict != null && found[0].certain
    const tone: Tone = !found.length ? 'muted' : sure ? actionTone[found[0].action] : 'unsure'
    const title = shown.length > 1 ? (shown.includes('Allow') ? 'Any result' : shown.includes('Monetize') ? 'Block or other' : 'Block or verify') : actionName[shown[0]]
    place(`xr${rule.id}`, 'exit', EXIT_X, y + (height - EXIT.height) / 2, EXIT, { title, detail: '', tone, off: !found.length })
    link(`r${rule.id}`, 'exit', `xr${rule.id}`, live(tone))
  }

  const reached = (id: number) => (report && report.rules[id].state !== 'Skipped' && (!moment || moment.visited.has(id)))

  // Rules only the previous version has, in priority order and above a current rule with the same priority, as in a diff.
  const chain: ({ id: number } | { gone: Rule })[] = outline.chain.map(id => ({ id }))
  for (const id of compare?.chain ?? []) {
    const gone = compare!.rules[id]
    if (kept.has(gone.path)) continue
    const at = chain.findIndex(c => ('id' in c ? outline.rules[c.id].priority >= gone.priority : c.gone.priority > gone.priority))
    chain.splice(at < 0 ? chain.length : at, 0, { gone })
  }
  // How far down this chain the previous version took the request.
  const passed = new Map(compare && before ? compare.rules.map(r => [r.path, before.rules[r.id].state !== 'Skipped']) : [])
  const order = chain.flatMap(c => ('id' in c ? [c.id, ...(outline.rules[c.id].group?.members ?? [])].map(id => outline.rules[id].path) : [c.gone.path]))
  const furthest = !showBefore ? -1 : before.outcomes.some(o => o.rule === null) ? order.length : order.findLastIndex(p => passed.get(p))
  const went = (path: string) => order.indexOf(path) <= furthest && passed.get(path) !== false

  const step = (from: [string, string], id: number) => {
    const sure = report?.rules[id].certain ?? true
    link(from[0], from[1], `r${id}`, reached(id) ? live(sure ? 'flow' : 'unsure') : went(outline.rules[id].path) ? earlier : grey)
  }

  const drawRule = (id: number, x: number, y: number): number => {
    const rule = outline.rules[id]
    const shown = knows(id)
    const pending = !shown && !!moment?.visited.has(id)
    const change = changes.get(rule.path)
    const height = RULE.height + (compare && change ? DELTA : 0)
    const certain = report?.rules[id].certain ?? true
    place(`r${id}`, 'rule', x, y, { width: RULE.width, height }, { rule, report: shown ? report : undefined, pending, idle: !!report && !reached(id), certain, current: moment?.current === id, change, compared: !!compare, flagged: flagged.has(id), selected: selected === id, onSelect })
    exits(rule, y, height)
    if (!conditions || rule.root === null) return height
    const path = certain ? 'flow' : 'unsure'
    const line = reason(live('flow'), rule.root, shown, path)
    link(`r${id}`, 'if', `c${rule.root}`, line)
    // Level with the middle of the rule, so the line between them is straight.
    const drop = (height - CONDITION.height) / 2
    return Math.max(height, drop + tree(rule.root, CONDITION_X, y + drop, shown, line, path) - 10)
  }

  place('start', 'end', 0, 0, { width: RULE.width, height: 36 }, { title: 'Request', detail: report?.request ?? '', tone: report ? 'flow' : 'plain', off: false })
  let y = 36 + GAP * 1.5
  let from: [string, string] = ['start', 'out']
  for (const item of chain) {
    if ('gone' in item) {
      const { gone } = item
      const id = `p${gone.id}`
      place(id, 'gone', 0, y, RULE, { rule: gone, selected: selectedGone === gone.path, onSelect: onSelectGone })
      // Lines between current rules pass behind it; its own is needed only when the previous path ends here.
      if (order.indexOf(gone.path) === furthest) link(from[0], from[1], id, earlier)
      ending(gone.path, id, y, RULE.height)
      y += RULE.height + GAP
      continue
    }
    const { id } = item
    const rule = outline.rules[id]
    step(from, id)
    if (!rule.group?.members.length) {
      y += drawRule(id, 0, y) + GAP
      from = [`r${id}`, 'out']
      continue
    }
    const edge = y - FRAME
    let inner: [string, string] = [`r${id}`, 'out']
    y += drawRule(id, 0, y) + GAP
    for (const member of rule.group.members) {
      step(inner, member)
      y += drawRule(member, 0, y) + GAP
      inner = [`r${member}`, 'out']
    }
    const bottom = y - GAP + FRAME
    place(`g${id}`, 'frame', -FRAME, edge, { width: RULE.width + FRAME * 2, height: bottom - edge }, {}, 0)
    from = [`g${id}`, 'out']
    y = bottom + GAP * 1.5
  }
  const fallback = !moment || moment.current === null ? report?.outcomes.find(o => o.rule === null) : undefined
  const tone: Tone = !report ? 'plain' : !fallback ? 'muted' : fallback.certain ? actionTone[fallback.action] : 'unsure'
  const was = compare && compare.default_action !== outline.default_action
  place('default', 'end', 0, y, { width: RULE.width, height: 40 }, { title: 'Default action', detail: actionName[outline.default_action], tone, off: !!report && !fallback && !endings.has(''), current: moment?.current === null,
    was: was ? actionName[compare!.default_action] : undefined })
  if (!fallback) ending('', 'default', y, 40)
  link(from[0], from[1], 'default', !report ? grey : fallback ? live(tone) : furthest === order.length ? earlier : grey)
  return { nodes, edges }
}
