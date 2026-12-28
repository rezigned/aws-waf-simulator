import { ControlButton, Controls } from '@xyflow/react'
import { ChevronLeftIcon, ChevronRightIcon, PauseIcon, PlayIcon, SkipBackIcon, type LucideIcon } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { cn } from '@/lib/utils'
import type { Outline, Report } from './engine'
import { actionName, ruleStatus } from './outcome'

const DWELL = 900
/** A bar of buttons over the graph. The colours are set here because Tailwind's reset clears React Flow's own. */
export const floating = 'm-3! overflow-hidden rounded-sm border bg-background shadow-none! [&>button:hover:enabled]:bg-muted'
const SPEEDS = [1, 2, 4, 0.5]

/** What the graph may show at one step. `visited` rules are on the path; `known` ones have their result. */
export interface Moment { visited: Set<number>; known: Set<number>; current: number | null }

interface Playback {
  count: number
  position: number
  playing: boolean
  speed: number
  caption: string
  /** `null` while the whole path is shown without a current step. */
  moment: Moment | null
  go: (position: number) => void
  toggle: () => void
  setSpeed: (speed: number) => void
}

/** The rules the request reaches, in order; `null` stands for the default action. */
function stepsOf(outline: Outline, report: Report): (number | null)[] {
  const reached = (id: number) => report.rules[id].state !== 'Skipped'
  const steps: (number | null)[] = outline.chain.filter(reached)
    .flatMap(id => [id, ...(outline.rules[id].group?.members.filter(reached) ?? [])])
  if (report.outcomes.some(o => o.rule === null)) steps.push(null)
  return steps
}

function momentAt(outline: Outline, steps: (number | null)[], position: number): Moment {
  const done = steps.slice(0, position + 1).filter(id => id !== null)
  const visited = new Set(done)
  const later = new Set(steps.slice(position + 1))
  // A group has no result until its own rules are finished.
  const known = new Set(done.filter(id => !outline.rules[id].group?.members.some(m => later.has(m))))
  return { visited, known, current: steps[position] }
}

/** Steps through one path. `path` identifies it, and a different one starts over with everything shown. */
export function usePlayback(outline: Outline, report: Report | undefined, path: string): Playback {
  const steps = useMemo(() => (report ? stepsOf(outline, report) : []), [outline, report])
  const [state, setState] = useState<{ path: string; at: number | null; playing: boolean }>({ path, at: null, playing: false })
  const [speed, setSpeed] = useState(1)
  const last = steps.length - 1
  const at = state.path === path ? state.at : null
  const playing = state.path === path && state.playing
  const position = at ?? last

  useEffect(() => {
    if (!playing) return
    const timer = setTimeout(() => setState({ path, at: position + 1, playing: position + 1 < last }), DWELL / speed)
    return () => clearTimeout(timer)
  }, [playing, position, last, speed, path])

  const moment = useMemo(
    () => (at === null || at > last ? null : momentAt(outline, steps, at)),
    [outline, steps, at, last],
  )
  const rule = steps[position] ?? null
  let caption = ''
  if (report && at !== null) {
    caption = rule === null ? `Default action: ${actionName[outline.default_action]}`
      : `${outline.rules[rule].name}: ${moment?.known.has(rule) ? ruleStatus(outline.rules[rule], report).label : 'checking its rules'}`
  }
  return {
    count: steps.length, position, playing, speed, caption, moment, setSpeed,
    go: to => setState({ path, at: Math.max(0, Math.min(to, last)), playing: false }),
    toggle: () => setState(playing ? { path, at: position, playing: false }
      : { path, at: position >= last ? 0 : position, playing: last > 0 }),
  }
}

/** Looks like the zoom buttons. The words come first, so the buttons keep still. */
export function PlaybackControls({ playback: p }: { playback: Playback }) {
  const ended = p.position >= p.count - 1
  const [Icon, label] = p.playing ? [PauseIcon, 'Pause'] : [PlayIcon, ended ? 'Play from the start' : 'Play']
  const button = (name: string, off: boolean, act: () => void, Shape: LucideIcon) => (
    <ControlButton aria-label={name} title={name} disabled={off} onClick={act} className="border-l border-b-0! disabled:cursor-default disabled:[&>svg]:opacity-30">
      <Shape className="fill-none!" />
    </ControlButton>
  )
  return (
    <Controls
      orientation="horizontal" position="top-right" showZoom={false} showFitView={false} showInteractive={false}
      aria-label="Step through the evaluation" className={cn(floating, 'max-w-[calc(100%-1.5rem)]')}
    >
      {/* Announced only while stepping by hand; autoplay would talk over itself. */}
      <p aria-live={p.playing ? 'off' : 'polite'} title={p.caption} className="max-w-72 min-w-0 self-center truncate px-2 text-xs text-muted-foreground tabular-nums">
        {p.caption ? `${p.position + 1} of ${p.count}. ${p.caption}` : `${p.count} ${p.count === 1 ? 'step' : 'steps'}`}
      </p>
      {button('Back to the first step', p.position <= 0, () => p.go(0), SkipBackIcon)}
      {button('Previous step', p.position <= 0, () => p.go(p.position - 1), ChevronLeftIcon)}
      {button(label, p.count < 2, p.toggle, Icon)}
      {button('Next step', ended, () => p.go(p.position + 1), ChevronRightIcon)}
      <ControlButton
        aria-label={`Playback speed ${p.speed}×`} title="Playback speed" className="w-8! border-l border-b-0! text-xs tabular-nums"
        onClick={() => p.setSpeed(SPEEDS[(SPEEDS.indexOf(p.speed) + 1) % SPEEDS.length])}
      >
        {p.speed}×
      </ControlButton>
    </Controls>
  )
}
