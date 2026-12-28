import type { Action, Report, Rule, State, Truth } from './engine'

export type Tone = 'allow' | 'block' | 'verify' | 'unsure' | 'flow' | 'plain' | 'muted'

const blue = 'text-blue-600 dark:text-blue-400'
/** Text beside a coloured line or dot. Only the request's path colours its text. */
export const text: Record<Tone, string> = {
  allow: 'text-foreground', block: 'text-foreground', verify: 'text-foreground', unsure: 'text-foreground', flow: blue,
  plain: 'text-foreground', muted: 'text-muted-foreground',
}
export const border: Record<Tone, string> = {
  allow: 'border-allow', block: 'border-block', verify: 'border-verify', unsure: 'border-unsure border-dashed', flow: 'border-flow',
  plain: 'border-foreground/60', muted: 'border-border',
}

/** A small solid label. Bright green and orange need dark text; the others are a shade darker so white is readable. */
export const solid: Record<Tone, string> = {
  allow: 'bg-allow text-neutral-950', block: 'bg-red-600 text-white', verify: 'bg-violet-600 text-white',
  unsure: 'bg-unsure text-neutral-950', flow: 'bg-blue-600 text-white',
  plain: 'bg-foreground/7 text-foreground', muted: 'bg-foreground/7 text-foreground',
}

/** The sign for a result, drawn in a 24-unit circle: allowed, blocked, stopped to verify or pay, or uncertain. */
export const sign: Partial<Record<Tone, string>> = {
  allow: 'm7 12.5 3.5 3.5L17 9', block: 'm8 8 8 8M16 8l-8 8', verify: 'M12 6.5v6.5M12 17v.01',
  unsure: 'M8.8 9.2a3.2 3.2 0 1 1 4.9 2.7c-1 .6-1.7 1.2-1.7 2.3M12 18v.01',
}

export const actionName: Record<Action, string> = {
  Allow: 'Allow', Block: 'Block', Count: 'Count', Captcha: 'CAPTCHA', Challenge: 'Challenge', Monetize: 'Monetize',
}
export const actionTone: Record<Action, Tone> = {
  Allow: 'allow', Block: 'block', Count: 'plain', Captcha: 'verify', Challenge: 'verify', Monetize: 'verify',
}
export const past: Record<Action, string> = {
  Allow: 'Allowed', Block: 'Blocked', Count: 'Counted', Captcha: 'CAPTCHA', Challenge: 'Challenge', Monetize: 'Payment required',
}

export interface Status { tone: Tone; label: string }

export const verdictOf = (r: Report | undefined): Status =>
  !r ? { tone: 'muted', label: 'Not evaluated' }
    : r.verdict ? { tone: actionTone[r.verdict], label: past[r.verdict] }
      : { tone: 'unsure', label: 'Depends' }

const states: Record<Exclude<State, 'Terminated'>, Status> = {
  Skipped: { tone: 'muted', label: 'Not reached' },
  Passed: { tone: 'muted', label: 'No match' },
  Matched: { tone: 'flow', label: 'Matched, continues' },
  MayMatch: { tone: 'unsure', label: 'May match' },
  MayTerminate: { tone: 'unsure', label: 'May end here' },
}

export function ruleStatus(rule: Rule, report: Report): Status {
  const { state, certain } = report.rules[rule.id]
  if (state !== 'Terminated') return states[state]
  const action = report.outcomes.find(o => o.rule === rule.id)?.action ?? rule.action
  // The request may have ended at an earlier rule.
  if (action && !certain) return { tone: 'unsure', label: `${past[action]} if reached` }
  return action ? { tone: actionTone[action], label: past[action] } : { tone: 'plain', label: 'Ended in this group' }
}

export function defaultStatus(report: Report): Status {
  const end = report.outcomes.find(o => o.rule === null)
  if (!end) return states.Skipped
  return end.certain ? { tone: actionTone[end.action], label: past[end.action] } : states.MayTerminate
}

export const truthOf: Record<Truth, Status> = {
  Match: { tone: 'flow', label: 'Match' },
  NoMatch: { tone: 'muted', label: 'No match' },
  Unknown: { tone: 'unsure', label: 'Unknown' },
}
