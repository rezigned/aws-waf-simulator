import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Doc, Documents } from './documents'
import type { Answer, Outline, Redacted, Side } from './engine'
import type { Focus } from './graph'
import { locateRule, ruleAt, type Span } from './locate'

export type Version = 'compare' | 'current' | 'previous'

/** The version to draw. Comparing draws the current one, with the previous one added to it. */
export const sideOf = (answer: Answer | Redacted | null | undefined, version: Version): Side | null =>
  (version === 'previous' && answer?.previous) || answer?.current || null

const parentOf = (outline: Outline | undefined, id: number) => outline?.rules.find(r => r.group?.members.includes(id))

/**
 * The selected rule, kept in step between the graph, the lists and the documents. It is held by its real path,
 * so it survives edits and redaction; `good` has the real names, `shown` those on the page, and ids are the same
 * in both.
 */
export function useSelection({ good, shown, version, setVersion, documents, open, setOpen }: {
  good: Answer | null
  shown: Answer | Redacted | null | undefined
  version: Version
  setVersion: (version: Version) => void
  /** As shown. */
  documents: Documents
  open: Doc
  setOpen: (doc: Doc) => void
}) {
  const [selected, setSelected] = useState<string | null>(null)
  const [focus, setFocus] = useState<Focus | null>(null)
  const real = sideOf(good, version)
  const rule = real?.outline.rules.find(r => r.path === selected)
  const select = useCallback((id: number) => setSelected(real?.outline.rules[id].path ?? null), [real])

  // A removed rule exists only in the previous version. Its path as shown differs from the real one when redacted.
  const gone = version === 'compare' && !rule ? good?.previous?.outline.rules.find(r => r.path === selected) : undefined
  const selectGone = useCallback((shownPath: string) => {
    const id = shown?.previous?.outline.rules.find(r => r.path === shownPath)?.id
    const path = id === undefined ? null : good?.previous?.outline.rules[id].path ?? null
    // It has no details panel to close, so a second click clears it.
    setSelected(now => (now === path ? null : path))
  }, [shown, good])

  // Where the selected rule is written: in both versions while comparing, and in the group that holds it.
  const spans = useMemo(() => {
    const out: Partial<Record<Doc, Span>> = {}
    const id = (rule ?? gone)?.id
    const old = !!gone || version === 'previous'
    const outline = old ? shown?.previous?.outline : shown?.current?.outline
    if (id === undefined || !outline) return out
    const parent = parentOf(outline, id)
    const mains: Doc[] = old ? ['previous'] : version === 'compare' ? ['current', 'previous'] : ['current']
    for (const d of parent ? ['shared' as const, ...mains] : mains) {
      const span = locateRule(documents[d], outline.rules[id].name, parent?.group?.title)
      if (span) out[d] = span
    }
    return out
  }, [rule, gone, version, shown, documents])
  // Selecting a rule opens a document it is in, unless the open one has it; changing tabs by hand still works.
  useEffect(() => {
    const [first] = Object.keys(spans) as Doc[]
    if (first && !spans[open]) setOpen(first)
  }, [selected, version])

  /** Selects the rule written at a position, comparing the versions when the one shown does not have it. */
  const pick = (doc: Doc, position: number) => {
    const at = ruleAt(documents[doc], position)
    if (!at) return
    const find = (outline?: Outline) => outline?.rules.find(r => r.name === at.name && parentOf(outline, r.id)?.group?.title === at.group)
    const here = find(sideOf(shown, version)?.outline)
    const newer = here ?? find(shown?.current?.outline)
    const found = newer ?? find(shown?.previous?.outline)
    if (!found) return
    if (!here) setVersion('compare')
    const source = here ? real : newer ? good?.current : good?.previous
    setSelected(source?.outline.rules[found.id].path ?? null)
    setFocus({ id: found.id, gone: !newer, nearby: true })
  }

  return {
    rule, gone, spans, focus, setFocus, select, selectGone, pick,
    clear: () => setSelected(null),
    /** Identifies what is selected, and in which version. */
    key: `${version}:${selected}`,
  }
}
