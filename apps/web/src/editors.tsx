import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete'
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands'
import { json, jsonParseLinter } from '@codemirror/lang-json'
import { bracketMatching, foldGutter, foldKeymap, HighlightStyle, indentOnInput, syntaxHighlighting } from '@codemirror/language'
import { linter, lintGutter, lintKeymap } from '@codemirror/lint'
import { MergeView } from '@codemirror/merge'
import { highlightSelectionMatches, search, searchKeymap } from '@codemirror/search'
import { Annotation, Compartment, EditorState, type Range } from '@codemirror/state'
import {
  Decoration, drawSelection, EditorView, highlightActiveLine, highlightActiveLineGutter, keymap, lineNumbers, placeholder,
} from '@codemirror/view'
import { tags } from '@lezer/highlight'
import { useEffect, useMemo, useRef, useState } from 'react'
import { align } from './align'
import type { Span } from './locate'
import { useDark } from './theme'

const ink = (percent: number) => `color-mix(in srgb, var(--foreground) ${percent}%, transparent)`

/** The page's own surfaces. The flag only picks CodeMirror's defaults for what is not set here. */
const surface = (dark: boolean) => EditorView.theme({
  '&': { backgroundColor: 'var(--background)', color: 'var(--code-mark)' },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { lineHeight: '1.6' },
  '.cm-content': { caretColor: 'var(--foreground)' },
  '.cm-cursor': { borderLeftColor: 'var(--foreground)' },
  '.cm-gutters': { backgroundColor: 'var(--background)', color: 'color-mix(in srgb, var(--muted-foreground) 70%, transparent)', border: 'none' },
  '.cm-activeLine, .cm-activeLineGutter': { backgroundColor: ink(4) },
  '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground': { backgroundColor: 'color-mix(in srgb, var(--flow) 25%, transparent)' },
  '.cm-selectionMatch, &.cm-focused .cm-matchingBracket': { backgroundColor: ink(12) },
  '.cm-foldPlaceholder': { backgroundColor: 'var(--muted)', borderColor: 'var(--border)', color: 'var(--muted-foreground)' },
  // The search box, in the look of the page's own inputs and buttons.
  '.cm-panels.cm-panels-top': { borderBottom: '1px solid var(--border)' },
  '.cm-panel.cm-search': { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '6px', padding: '8px 32px 8px 8px', fontFamily: 'var(--font-sans, inherit)' },
  '.cm-panel.cm-search br': { display: 'none' },
  '.cm-panel.cm-search input, .cm-panel.cm-search button, .cm-panel.cm-search label': { margin: '0', fontSize: '12px' },
  '.cm-panel.cm-search .cm-textfield': { flex: '1 1 8rem', minWidth: '0', height: '24px', padding: '0 8px', border: '1px solid var(--border)', borderRadius: '4px', backgroundColor: 'transparent', color: 'var(--foreground)' },
  '.cm-panel.cm-search .cm-button': { height: '24px', padding: '0 8px', border: '1px solid var(--border)', borderRadius: '4px', background: 'var(--background)', color: 'var(--foreground)', fontWeight: '500', cursor: 'pointer' },
  '.cm-panel.cm-search .cm-button:hover': { background: 'var(--muted)' },
  '.cm-panel.cm-search .cm-textfield:focus-visible, .cm-panel.cm-search .cm-button:focus-visible': { outline: 'none', borderColor: 'var(--foreground)' },
  '.cm-panel.cm-search label': { display: 'flex', alignItems: 'center', gap: '4px', marginRight: '6px', color: 'var(--muted-foreground)' },
  '.cm-panel.cm-search input[type=checkbox]': { accentColor: 'var(--foreground)' },
  '.cm-panel.cm-search button[name=close]': { top: '8px', right: '8px', width: '20px', height: '24px', fontSize: '16px', color: 'var(--muted-foreground)', cursor: 'pointer' },
  '.cm-searchMatch': { backgroundColor: 'color-mix(in srgb, var(--unsure) 20%, transparent)' },
  '.cm-searchMatch.cm-searchMatch-selected': { backgroundColor: 'color-mix(in srgb, var(--unsure) 45%, var(--background))' },
  // Changed words are tinted, or the whole line when all of it is new or gone.
  '&.cm-merge-a .cm-changedText': { background: 'color-mix(in srgb, var(--block) 22%, transparent)', borderRadius: '2px' },
  '&.cm-merge-b .cm-changedText': { background: 'color-mix(in srgb, var(--allow) 25%, transparent)', borderRadius: '2px' },
  '&.cm-merge-a .cm-changedLine .cm-changedText:only-child, &.cm-merge-b .cm-changedLine .cm-changedText:only-child': { background: 'none' },
  '&.cm-merge-a .cm-changedLine:has(.cm-changedText:only-child)': { backgroundColor: 'color-mix(in srgb, var(--block) 9%, transparent)' },
  '&.cm-merge-b .cm-changedLine:has(.cm-changedText:only-child)': { backgroundColor: 'color-mix(in srgb, var(--allow) 10%, transparent)' },
  '.cm-collapsedLines': { background: 'var(--muted)', color: 'var(--muted-foreground)', padding: '4px 8px' },
  '.cm-collapsedLines:before, .cm-collapsedLines:after': { content: '""', margin: '0' },
  '.cm-panels, .cm-tooltip': { backgroundColor: 'var(--popover)', color: 'var(--popover-foreground)', borderColor: 'var(--border)' },
}, { dark })
const surfaces = { light: surface(false), dark: surface(true) }

/** Catppuccin's text colours: Latte when light, Mocha when dark. */
const colours = syntaxHighlighting(HighlightStyle.define([
  { tag: tags.propertyName, color: 'var(--code-key)' },
  { tag: tags.string, color: 'var(--code-text)' },
  { tag: [tags.number, tags.bool, tags.null], color: 'var(--code-value)' },
]))

const reading = [lineNumbers(), foldGutter(), drawSelection(), colours, json()]
const parse = jsonParseLinter()
const wording = EditorState.phrases.of({
  next: 'Next', previous: 'Previous', all: 'All', 'match case': 'Match case', regexp: 'Regex', 'by word': 'Whole word', replace: 'Replace', 'replace all': 'Replace all',
})
const editing = [
  reading, highlightActiveLine(), highlightActiveLineGutter(), history(), indentOnInput(), bracketMatching(), closeBrackets(), highlightSelectionMatches(),
  search({ top: true }), wording, lintGutter(), linter(view => (view.state.doc.length ? parse(view) : [])),
  EditorView.theme({ '&': { height: '100%' } }),
  keymap.of([...closeBracketsKeymap, ...defaultKeymap, ...searchKeymap, ...historyKeymap, ...foldKeymap, ...lintKeymap, indentWithTab]),
]
/** Marks text set from outside, which is not reported back as an edit. */
const external = Annotation.define<boolean>()

/** Tints a span: whole lines when it covers several, otherwise just its text. */
const tinted = (span: Span) => EditorView.decorations.compute(['doc'], ({ doc }) => {
  const to = Math.min(span.to, doc.length)
  const from = Math.min(span.from, to)
  const [first, last] = [doc.lineAt(from).number, doc.lineAt(to).number]
  if (first === last) return from < to ? Decoration.set(Decoration.mark({ class: 'bg-flow/15' }).range(from, to)) : Decoration.none
  const lines: Range<Decoration>[] = []
  for (let n = first; n <= last; n++) lines.push(Decoration.line({ class: 'bg-flow/6! dark:bg-flow/10!' }).range(doc.line(n).from))
  return Decoration.set(lines)
})

export function JsonEditor(props: {
  value: string
  onChange: (v: string) => void
  label: string
  placeholder: string
  /** The selected rule's text. It scrolls into view when `target` changes, not while the text is edited. */
  span: Span | null
  target: string | null
  /** A click in the text. */
  onPick: (position: number) => void
  readOnly: boolean
}) {
  const { span, target, value, readOnly, label } = props
  const dark = useDark()
  const host = useRef<HTMLDivElement>(null)
  const [view, setView] = useState<EditorView | null>(null)
  const { from, to } = span ?? { from: -1, to: -1 }
  const latest = useRef(props)
  latest.current = props
  const settings = useMemo(() => new Compartment(), [])
  const chosen = useMemo(() => [
    surfaces[dark ? 'dark' : 'light'], EditorState.readOnly.of(readOnly), placeholder(props.placeholder),
    EditorView.contentAttributes.of({ 'aria-label': label }), from < 0 ? [] : tinted({ from, to }),
  ], [dark, readOnly, props.placeholder, label, from, to])

  useEffect(() => {
    const created = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: latest.current.value,
        extensions: [
          editing, settings.of(chosen),
          EditorView.updateListener.of(u => {
            if (u.docChanged && !u.transactions.some(t => t.annotation(external))) latest.current.onChange(u.state.doc.toString())
          }),
          // The click itself, because a second click on the same spot does not change the cursor.
          EditorView.domEventHandlers({
            click(_, { state }) {
              const { main } = state.selection
              if (main.empty) latest.current.onPick(main.head)
            },
          }),
        ],
      }),
    })
    setView(created)
    return () => created.destroy()
  }, [settings])
  useEffect(() => {
    if (view && value !== view.state.doc.toString()) {
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value }, annotations: external.of(true) })
    }
  }, [view, value])
  useEffect(() => view?.dispatch({ effects: settings.reconfigure(chosen) }), [view, settings, chosen])
  useEffect(() => {
    if (!view || !span || target === null) return
    // A click in the rule's own text selected it, so it is in view already.
    const { head } = view.state.selection.main
    if (view.hasFocus && head >= span.from && head <= span.to) return
    // Only the editor scrolls; CodeMirror's own scrolling would move the page too.
    const line = view.state.doc.lineAt(Math.min(span.from, view.state.doc.length))
    view.scrollDOM.scrollTop = view.lineBlockAt(line.from).top - view.defaultLineHeight
    const column = span.from - line.from
    view.scrollDOM.scrollLeft = column > 40 ? (column - 4) * view.defaultCharacterWidth : 0
  }, [view, target])
  return <div ref={host} className="h-full" />
}

export const pretty = (text: string) => {
  try {
    return JSON.stringify(JSON.parse(text), null, 2)
  } catch {
    return text
  }
}

const aligned = (before: string, after: string) => {
  try {
    return align(JSON.parse(before), JSON.parse(after)).map(v => JSON.stringify(v, null, 2))
  } catch {
    return [pretty(before), pretty(after)]
  }
}

export function JsonDiff(props: { before: string; after: string }) {
  const dark = useDark()
  const host = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const shared = [reading, EditorState.readOnly.of(true), surfaces[dark ? 'dark' : 'light']]
    const [before, after] = aligned(props.before, props.after)
    const view = new MergeView({
      parent: host.current!,
      a: { doc: before, extensions: shared },
      b: { doc: after, extensions: shared },
      collapseUnchanged: { margin: 3, minSize: 6 },
      gutter: true,
    })
    return () => view.destroy()
  }, [props.before, props.after, dark])
  return <div ref={host} />
}
