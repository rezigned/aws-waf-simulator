import { Background, Controls, Handle, MiniMap, Position, ReactFlow, type Node, type NodeProps, type ReactFlowInstance } from '@xyflow/react'
import { useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, type Ref } from 'react'
import { cn } from '@/lib/utils'
import { ports, ruleKind, ruleLook, type ConditionData, type EndData, type GoneData, type PathTone, type RuleData } from './boxes'
import { Delta, DiffLabel } from './delta'
import { saveGraph, type Format } from './export'
import { layout, RULE, type GraphInput } from './layout'
import { border, sign, text, type Tone } from './outcome'
import { floating, PlaybackControls, usePlayback } from './playback'
import { drawPath } from './trace'
import { Marker, Priority, StatusText } from './verdict'

/** The strips along the top and bottom that the floating controls cover. */
const CONTROLS = 50
/** Where the graph starts, clear of the playback controls. */
const START = { x: 176, y: 64, zoom: 0.85 }
const hidden = { opacity: 0, pointerEvents: 'none' } as const
const Ports = ({ of }: { of: string }) => Object.entries(ports[of]).map(([id, p]) => (
  <Handle key={id} id={id} type={p.type} position={p.side as Position} isConnectable={false} style={{ ...hidden, left: p.left }} />
))

/** Checked without a match. */
const pale: Record<PathTone, string> = { flow: 'border-flow/40', unsure: 'border-unsure/40' }

/** The selected rule: a solid edge in its border's colour. The padding gives back what the edge takes, so the text stays put. */
const selectedEdge = 'border-l-5 pl-2 [border-left-style:solid]'

/** The current step: the outline itself, solid and thicker. */
const stepOutline: Record<Tone, string> = {
  allow: 'border-allow ring-1 ring-allow', block: 'border-block ring-1 ring-block', verify: 'border-verify ring-1 ring-verify',
  unsure: 'border-unsure border-solid ring-1 ring-unsure', flow: 'border-flow ring-1 ring-flow',
  plain: 'border-flow ring-1 ring-flow', muted: 'border-flow ring-1 ring-flow',
}

function RuleNode({ data }: NodeProps<Node<RuleData>>) {
  const { rule, current, selected } = data
  const look = ruleLook(data)
  return (
    <>
      <button
        type="button"
        onClick={() => data.onSelect(rule.id)}
        aria-pressed={selected}
        title={rule.name.length > 22 ? rule.path : undefined}
        data-rule={rule.path}
        className={cn(
          'nopan pointer-events-auto flex size-full cursor-pointer flex-col justify-center gap-1 rounded-sm border bg-card px-3 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring',
          look.faint && !selected ? pale[look.tone as PathTone] : border[look.tone],
          data.idle && 'bg-background text-muted-foreground',
          current && stepOutline[look.tone],
          selected && selectedEdge,
          // An unreached rule's own border is too light for the edge to show.
          selected && !current && look.tone === 'muted' && 'border-muted-foreground',
        )}
      >
        <span className="flex w-full items-baseline gap-2">
          <Priority value={rule.priority} mark={look.mark} idle={data.idle} />
          <span className="min-w-0 flex-1 truncate font-medium">{rule.name}</span>
          <span className={cn('flex shrink-0 items-center gap-1.5 self-center text-xs', sign[look.label.tone] ? 'text-foreground' : 'text-muted-foreground')}>
            {sign[look.label.tone] && <Marker tone={look.label.tone} />}{look.kind}
          </span>
        </span>
        <span className="flex w-full justify-between gap-2 text-xs text-muted-foreground">
          <span className={cn('min-w-0 truncate', text[look.label.tone])}>{look.label.label}</span>
          {look.notes && <span className="shrink-0 text-foreground">{look.notes}</span>}
        </span>
        {data.compared && data.change && <Delta change={data.change} className="text-foreground" />}
      </button>
      <Ports of="rule" />
    </>
  )
}

function ConditionNode({ data }: NodeProps<Node<ConditionData>>) {
  const { title, detail, result, idle, path } = data
  return (
    <>
      <div
        title={detail}
        className={cn('pointer-events-auto flex size-full flex-col justify-center gap-0.5 rounded-sm border bg-background px-3 text-xs', result && (result.tone === 'muted' ? pale[path] : border[result.tone]), idle && 'text-muted-foreground')}
      >
        <span className="flex justify-between gap-2">
          <span className="truncate font-medium">{title}</span>
          {result && <StatusText status={result} className="shrink-0" />}
        </span>
        <span className="truncate font-mono text-muted-foreground">{detail}</span>
      </div>
      <Ports of="condition" />
    </>
  )
}

function EndNode({ data }: NodeProps<Node<EndData>>) {
  return (
    <>
      <div className={cn('flex size-full items-center gap-2 rounded-sm border bg-background px-3 text-sm', border[data.tone], data.off && 'opacity-50', data.current && stepOutline[data.tone])}>
        <span>{data.title}</span>
        <StatusText status={{ tone: data.tone, label: data.detail }} className="font-medium" />
        {data.was && <DiffLabel sign="−" text={data.was} className="ml-auto" />}
      </div>
      <Ports of="end" />
    </>
  )
}

function ExitNode({ data }: NodeProps<Node<EndData>>) {
  return (
    <>
      <div className={cn('flex size-full items-center justify-center gap-1.5 rounded-sm border bg-background text-xs font-medium', data.before ? 'border-dashed border-muted-foreground text-muted-foreground' : border[data.tone], data.off && 'text-muted-foreground opacity-50')}>
        {!data.off && !data.before && <Marker tone={data.tone} />}{data.title}
      </div>
      <Ports of="exit" />
    </>
  )
}

function GoneNode({ data }: NodeProps<Node<GoneData>>) {
  const { rule, selected } = data
  return (
    <>
      <button
        type="button" title={rule.path} aria-pressed={selected} onClick={() => data.onSelect(rule.path)}
        className={cn(
          'nopan pointer-events-auto flex size-full cursor-pointer flex-col justify-center gap-1 rounded-sm border border-dashed border-muted-foreground bg-background px-3 text-left text-xs text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring',
          selected && selectedEdge,
        )}
      >
        <span className="flex w-full items-baseline gap-2">
          <Priority value={rule.priority} mark={{ tone: 'muted', faint: false }} idle />
          <span className="min-w-0 flex-1 truncate text-sm font-medium line-through">{rule.name}</span>
          <span>{ruleKind(rule)}</span>
        </span>
        <span className="flex"><DiffLabel sign="−" text="Removed" /></span>
      </button>
      <Ports of="gone" />
    </>
  )
}

function FrameNode() {
  return (
    <>
      <div className="size-full rounded-sm border bg-muted/50" />
      <Ports of="frame" />
    </>
  )
}

const nodeTypes = { rule: RuleNode, condition: ConditionNode, end: EndNode, exit: ExitNode, gone: GoneNode, frame: FrameNode }

/**
 * A rule to bring into view, or `null` for the default action. `gone` means an id in the previous version, and
 * `nearby` leaves the view alone when the rule can be seen already.
 */
export interface Focus { id: number | null; gone?: boolean; nearby?: boolean }

export interface GraphHandle { save: (format: Format) => Promise<void> }

/** `focus` centres a rule; a new object centres it again. `request` names whose path is shown. */
export function RuleGraph(props: Omit<GraphInput, 'moment'> & { focus: Focus | null; request: string; ref?: Ref<GraphHandle> }) {
  const { outline, report, changes, compare, before, selectedGone, onSelectGone, conditions, selected, onSelect, focus, request } = props
  const [flow, setFlow] = useState<ReactFlowInstance | null>(null)
  const path = report ? JSON.stringify([request, report.outcomes, report.rules.map(r => [r.state, r.certain])]) : ''
  const playback = usePlayback(outline, report, path)
  const { moment } = playback
  const { nodes, edges } = useMemo(
    () => layout({ outline, report, changes, compare, before, selectedGone, onSelectGone, conditions, selected, onSelect, moment }),
    [outline, report, changes, compare, before, selectedGone, onSelectGone, conditions, selected, onSelect, moment],
  )
  const host = useRef<HTMLDivElement>(null)
  useImperativeHandle(props.ref, () => ({
    save: format => saveGraph(nodes, edges, report ? `${outline.name} ${report.request}` : outline.name, format),
  }), [nodes, edges, outline, report])
  // Selecting a rule redraws the graph but leaves the path alone, so only a different path is drawn again.
  const stopDrawing = useRef<(() => void) | undefined>(undefined)
  useLayoutEffect(() => {
    if (!path) return
    stopDrawing.current = drawPath(host.current!, path, nodes, edges)
    return stopDrawing.current
  }, [path])
  const nodeOf = (id: number | null, gone = false) => nodes.find(n => n.id === (id === null ? 'default' : `${gone ? 'p' : 'r'}${id}`))
  /** Moves the view only when the box is out of sight or under the controls. */
  const reveal = (node: Node) => {
    const box = host.current!.getBoundingClientRect()
    const { x, y, zoom } = flow!.getViewport()
    const top = node.position.y * zoom + y
    const left = node.position.x * zoom + x
    const inside = top >= CONTROLS && top + RULE.height * zoom <= box.height - CONTROLS && left >= 0 && left + RULE.width * zoom <= box.width
    if (!inside) void flow!.setCenter(node.position.x + RULE.width / 2, node.position.y + (box.height / zoom) / 4, { zoom, duration: 200 })
  }
  // Conditions change how far apart the rules are. The selected rule, or else the first one in view, stays where it is.
  const drawn = useRef({ nodes, conditions })
  useLayoutEffect(() => {
    const old = drawn.current
    drawn.current = { nodes, conditions }
    if (!flow || old.conditions === conditions) return
    const box = host.current!.getBoundingClientRect()
    const { x, y, zoom } = flow.getViewport()
    const inView = old.nodes.filter(n => {
      const top = n.position.y * zoom + y
      return n.position.x === 0 && top >= 0 && top + RULE.height * zoom <= box.height
    })
    const anchor = inView.find(n => n.id === `r${selected}`) ?? inView[0]
    const now = anchor && nodes.find(n => n.id === anchor.id)
    if (!now) return
    void flow.setViewport({
      zoom,
      // Without conditions nothing is right of the rules, so a view that was over there comes back.
      x: conditions ? x : Math.max(x, Math.min(START.x, box.width - RULE.width * zoom - 12)),
      // Never leaves a gap above the first box that was not there before.
      y: Math.min(y + (anchor.position.y - now.position.y) * zoom, Math.max(y, START.y)),
    })
  }, [nodes, conditions])
  // Only a new request to focus moves the view, not a redraw of the graph.
  useEffect(() => {
    const node = focus && nodeOf(focus.id, focus.gone)
    if (!node || !flow) return
    if (focus.nearby) reveal(node)
    else void flow.setCenter(node.position.x + RULE.width / 2, node.position.y, { zoom: 1, duration: 200 })
  }, [focus, flow])
  // Follow the current step, moving the view only when it would be out of sight.
  useEffect(() => {
    if (!moment || !flow) return
    stopDrawing.current?.()
    const node = nodeOf(moment.current)
    if (node) reveal(node)
    // An open inspector keeps up with the step.
    if (selected !== null && moment.current !== null) onSelect(moment.current)
  }, [moment, flow])
  return (
    <div className="flex h-full flex-col overflow-hidden rounded-sm border">
      <div ref={host} className="min-h-0 flex-1">
        <ReactFlow
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          onInit={setFlow}
          defaultViewport={START}
          minZoom={0.15}
          maxZoom={1.5}
          panOnScroll
          attributionPosition="bottom-left"
          className="[&_.react-flow\_\_attribution]:m-3! [&_.react-flow\_\_attribution]:rounded-xs [&_.react-flow\_\_attribution]:bg-background! [&_.react-flow\_\_attribution]:px-1!"
          nodesConnectable={false}
          nodesFocusable={false}
          elementsSelectable={false}
          onlyRenderVisibleElements={nodes.length > 200}
        >
          <Background gap={24} size={1} />
          <Controls orientation="horizontal" position="bottom-right" showInteractive={false} className={cn(floating, '[&>button]:border-b-0! [&>button:not(:first-child)]:border-l')} />
          {report && <PlaybackControls playback={playback} />}
          {outline.rules.length > 12 && <MiniMap pannable zoomable className="m-3! mb-13!" />}
        </ReactFlow>
      </div>
    </div>
  )
}
