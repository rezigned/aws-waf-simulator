import type { Edge, Node } from '@xyflow/react'

const SWEEP = 500
const FADE = 160

/** Identifies the last path drawn, so returning to the graph does not draw it again. */
let drawn = ''

/**
 * Draws the request's path once, top to bottom, in a fixed time however long the chain is. Nothing is left
 * behind: when the animations end, the graph's own styles apply again. Returns a function that stops it.
 */
export function drawPath(host: HTMLElement, path: string, nodes: Node[], edges: Edge[]): () => void {
  if (path === drawn || matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {}
  const running: Animation[] = []
  const box = new Map(nodes.map(n => [n.id, { top: n.position.y, bottom: n.position.y + (n.height ?? 0) }]))
  const live = edges.filter(e => e.data?.live)
  const spine = (e: Edge) => e.sourceHandle === 'out' && !e.source.startsWith('c')
  const end = Math.max(1, ...live.filter(spine).map(e => box.get(e.target)!.top))
  const when = (y: number) => (Math.min(y, end) / end) * SWEEP

  const animate = (element: Element, frames: Keyframe[], delay: number, duration: number) =>
    running.push(element.animate(frames, { delay, duration, fill: 'backwards', easing: 'linear' }))
  const fade = (element: Element, delay: number) => animate(element, [{ opacity: 0 }, { opacity: 1 }], delay, FADE)
  const find = (kind: 'edge' | 'node', id: string) => host.querySelector(`.react-flow__${kind}[data-id="${CSS.escape(id)}"]`)

  const start = () => {
    drawn = path
    for (const e of live) {
      const line = find('edge', e.id)?.querySelector<SVGPathElement>('.react-flow__edge-path')
      if (!line) continue
      const from = box.get(e.source)!
      if (spine(e) && !e.data?.dashed) {
        const length = line.getTotalLength()
        const at = when(from.bottom)
        const dash = `${length} ${length}`
        animate(line, [{ strokeDasharray: dash, strokeDashoffset: length }, { strokeDasharray: dash, strokeDashoffset: 0 }],
          at, Math.max(16, when(box.get(e.target)!.top) - at))
        continue
      }
      // Dashes mean uncertain, so those lines keep their pattern and fade in. So do side branches.
      fade(line, when(spine(e) ? from.bottom : from.top))
      const outcome = e.sourceHandle === 'exit' && find('node', e.target)
      if (outcome) fade(outcome, when(from.top))
    }
  }

  // The graph adds its lines a few frames after it mounts.
  let frame = 0
  let tries = 30
  const wait = () => {
    if (live.length && live.every(e => find('edge', e.id))) start()
    else if (tries-- > 0) frame = requestAnimationFrame(wait)
  }
  frame = requestAnimationFrame(wait)
  return () => {
    cancelAnimationFrame(frame)
    for (const a of running) a.cancel()
  }
}
