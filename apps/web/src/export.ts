import mono from '@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2?url'
import sans from '@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?url'
import { getSmoothStepPath, Position, type BuiltInEdge, type Node } from '@xyflow/react'
import { deltaOf, lineWidth, ports, ruleKind, ruleLook, type ConditionData, type EndData, type GoneData, type Line, type Mark, type RuleData, type Sign } from './boxes'
import { sign, type Status, type Tone } from './outcome'

export type Format = 'svg' | 'png'

const MARGIN = 32
// Lines stop this far from a box, as on screen.
const PORT = 3
const PAD = 13
// Browsers refuse larger canvases, so a very long chain is drawn at a lower resolution.
const MAX_SIDE = 16000
const MAX_AREA = 100_000_000

const SANS = "Geist, 'Geist Variable', ui-sans-serif, system-ui, sans-serif"
const MONO = "'Geist Mono', 'Geist Mono Variable', ui-monospace, monospace"

interface Paint { color: string; alpha: number }
type Theme = Record<'background' | 'card' | 'muted' | 'border' | 'foreground' | 'soft' | 'link' | 'allow' | 'block' | 'verify' | 'unsure' | 'flow' | 'blockLabel' | 'verifyLabel' | 'flowLabel' | 'flowPale' | 'unsurePale' | 'added' | 'removed' | 'edited' | 'editedFill', Paint>

/** The page's colours as hex, because design tools do not read oklch or CSS variables. */
function readTheme(): Theme {
  const style = getComputedStyle(document.documentElement)
  const dark = document.documentElement.classList.contains('dark')
  const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
  const read = (name: string): Paint => {
    pen.clearRect(0, 0, 1, 1)
    pen.fillStyle = style.getPropertyValue(name)
    pen.fillRect(0, 0, 1, 1)
    const [r, g, b, a] = pen.getImageData(0, 0, 1, 1).data
    return { color: '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join(''), alpha: Math.round((a / 255) * 100) / 100 }
  }
  return {
    background: read('--background'), card: read('--card'), muted: read('--muted'), border: read('--border'),
    foreground: read('--foreground'), soft: read('--muted-foreground'),
    link: read(dark ? '--color-blue-400' : '--color-blue-600'),
    allow: read('--allow'), block: read('--block'), verify: read('--verify'), unsure: read('--unsure'), flow: read('--flow'),
    blockLabel: read('--color-red-600'), verifyLabel: read('--color-violet-600'), flowLabel: read('--color-blue-600'),
    flowPale: read(dark ? '--color-blue-300' : '--color-blue-700'), unsurePale: read(dark ? '--color-orange-300' : '--color-orange-700'),
    added: read(dark ? '--color-green-300' : '--color-green-700'), removed: read(dark ? '--color-red-300' : '--color-red-700'),
    edited: read(dark ? '--color-yellow-300' : '--color-yellow-800'), editedFill: read('--color-yellow-500'),
  }
}

/** Solid, because lines that overlap would show through each other. */
const mix = (a: Paint, b: Paint, share: number): Paint => {
  const part = (p: Paint, i: number) => parseInt(p.color.slice(1 + i * 2, 3 + i * 2), 16)
  return { color: '#' + [0, 1, 2].map(i => Math.round(part(a, i) * share + part(b, i) * (1 - share)).toString(16).padStart(2, '0')).join(''), alpha: 1 }
}

// The first pattern is what XML does not allow, even escaped, including half of an emoji.
const escape = (s: string) =>
  s.replace(/[\0-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff\p{Cs}]/gu, '\ufffd').replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`)

interface TextStyle { size?: number; weight?: number; mono?: boolean; paint: Paint; end?: boolean; max?: number }

/** Draws the graph as plain shapes and text, so it stays editable and sharp at any size. */
function drawSvg(nodes: Node[], edges: BuiltInEdge[], theme: Theme, fontFaces: string) {
  const left = Math.min(...nodes.map(n => n.position.x)) - MARGIN
  const top = Math.min(...nodes.map(n => n.position.y)) - MARGIN
  const width = Math.max(...nodes.map(n => n.position.x + n.width!)) + MARGIN - left
  const height = Math.max(...nodes.map(n => n.position.y + n.height!)) + MARGIN - top
  const out: string[] = []
  const pen = document.createElement('canvas').getContext('2d')!

  const paint = (kind: 'fill' | 'stroke', p: Paint, alpha = 1) => {
    const a = Math.round(p.alpha * alpha * 100) / 100
    return `${kind}="${p.color}"${a < 1 ? ` ${kind}-opacity="${a}"` : ''}`
  }
  const measure = (s: string, { size = 12, weight = 400, mono }: TextStyle) => {
    pen.font = `${weight} ${size}px ${mono ? MONO : SANS}`
    return pen.measureText(s).width
  }
  /** Draws one line centred on `y`, shortened to `max`, and returns its width. */
  const write = (x: number, y: number, s: string, style: TextStyle): number => {
    let shown = s
    const { max = Infinity, size = 12, weight = 400 } = style
    if (measure(s, style) > max) {
      const letters = Array.from(s)
      let low = 0
      let high = letters.length
      while (low < high) {
        const middle = Math.ceil((low + high) / 2)
        if (measure(letters.slice(0, middle).join('') + '…', style) <= max) low = middle
        else high = middle - 1
      }
      shown = letters.slice(0, low).join('') + '…'
    }
    out.push(`<text x="${x}" y="${y + size * 0.35}" font-size="${size}"${weight !== 400 ? ` font-weight="${weight}"` : ''}${style.mono ? ` font-family="${MONO}"` : ''}${style.end ? ' text-anchor="end"' : ''} ${paint('fill', style.paint)}>${escape(shown)}</text>`)
    return measure(shown, style)
  }
  /** Draws `Marker` in verdict.tsx and returns the room it takes, with the space after it. */
  const markerRoom = (tone: Tone) => (sign[tone] ? 18 : 0)
  const marker = (x: number, y: number, tone: Tone) => {
    const { fill, text } = priorityLook({ tone, faint: false })
    out.push(`<g transform="translate(${x} ${y - 6}) scale(0.5)"><circle cx="12" cy="12" r="12" ${fill}/><path d="${sign[tone]}" fill="none" ${paint('stroke', text)} stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></g>`)
  }
  const line = (tone: Tone) => (tone === 'plain' ? theme.foreground : tone === 'muted' ? theme.border : theme[tone])
  const ink = (tone: Tone) => (tone === 'flow' ? theme.link : tone === 'muted' ? theme.soft : theme.foreground)
  /** Matches `Priority` in verdict.tsx. */
  const priorityLook = ({ tone, faint }: Mark) => {
    if (faint && (tone === 'flow' || tone === 'unsure')) return { fill: paint('fill', theme[tone], 0.15), text: theme[`${tone}Pale`] }
    const dark = { color: '#0a0a0a', alpha: 1 }
    const white = { color: '#ffffff', alpha: 1 }
    if (tone === 'allow' || tone === 'unsure') return { fill: paint('fill', theme[tone]), text: dark }
    if (tone === 'plain' || tone === 'muted') return { fill: paint('fill', theme.foreground, 0.07), text: theme.foreground }
    return { fill: paint('fill', theme[`${tone}Label`]), text: white }
  }
  const status = (x: number, y: number, s: Status, style: Omit<TextStyle, 'paint'> = {}) => {
    const shift = markerRoom(s.tone)
    if (shift) marker(x, y, s.tone)
    write(x + shift, y, s.label, { ...style, paint: ink(s.tone), max: style.max && style.max - shift })
  }
  const box = (n: Node, fill: string, tone: Tone, look: { faint?: boolean; heavy?: boolean; before?: boolean } = {}) => {
    // On screen the heavier outline grows outwards.
    const inset = look.heavy ? 0 : 0.5
    const dashed = look.before || (tone === 'unsure' && !look.faint && !look.heavy)
    const alpha = look.faint ? 0.4 : tone === 'plain' ? 0.6 : 1
    out.push(`<rect x="${n.position.x + inset}" y="${n.position.y + inset}" width="${n.width! - inset * 2}" height="${n.height! - inset * 2}" rx="2" ${fill} ${paint('stroke', look.before ? theme.soft : line(tone), alpha)}${look.heavy ? ' stroke-width="2"' : ''}${dashed ? ' stroke-dasharray="3 2"' : ''}/>`)
  }

  const signWidth = (sign: Sign) => measure(sign, { mono: true, paint: theme.soft }) + 4
  const labelWidth = (sign: Sign, text: string) => signWidth(sign) + measure(text, { paint: theme.soft }) + 8
  /** Draws `DiffLabel` in delta.tsx and returns its width. */
  const diffLabel = (x: number, y: number, sign: Sign, text: string, max = Infinity) => {
    const [fill, ink] = sign === '+' ? [paint('fill', theme.allow, 0.15), theme.added]
      : sign === '−' ? [paint('fill', theme.block, 0.15), theme.removed] : [paint('fill', theme.editedFill, 0.2), theme.edited]
    const at = out.push('') - 1
    write(x + 4, y, sign, { mono: true, paint: ink })
    const wide = signWidth(sign) + 8 + write(x + 4 + signWidth(sign), y, text, { paint: ink, max: max - signWidth(sign) - 8 })
    out[at] = `<rect x="${x}" y="${y - 8}" width="${wide}" height="16" rx="2" ${fill}/>`
    return wide
  }

  /** Draws `Priority` in verdict.tsx and returns its width. */
  const number = (x: number, y: number, value: number, mark: Mark, idle: boolean) => {
    const { fill, text } = priorityLook(mark)
    const style = { mono: true, paint: idle ? theme.soft : text }
    const digits = measure(String(value), style)
    const wide = Math.max(24, digits + 8)
    out.push(`<rect x="${x}" y="${y - 8}" width="${wide}" height="16" rx="2" ${fill}/>`)
    write(x + (wide - digits) / 2, y, String(value), style)
    return wide
  }

  const draw: Record<string, (n: Node) => void> = {
    frame: n => box(n, paint('fill', theme.muted, 0.5), 'muted'),
    rule(n) {
      const data = n.data as RuleData
      const { rule, idle, current } = data
      const look = ruleLook(data)
      const { x, y } = n.position
      const right = x + n.width! - PAD
      box(n, paint('fill', idle ? theme.background : theme.card), look.tone, { faint: look.faint, heavy: current })
      const name = x + PAD + number(x + PAD, y + 19, rule.priority, look.mark, idle) + 8
      const { tone, label } = look.label
      let kind = write(right, y + 19, look.kind, { end: true, paint: sign[tone] ? theme.foreground : theme.soft })
      if (sign[tone]) {
        kind += markerRoom(tone)
        marker(right - kind, y + 19, tone)
      }
      kind += 8
      write(name, y + 19, rule.name, { size: 14, weight: 500, paint: idle ? theme.soft : theme.foreground, max: right - kind - name })
      const notes = look.notes ? write(right, y + 41, look.notes, { end: true, paint: theme.foreground }) + 8 : 0
      write(x + PAD, y + 41, label, { paint: ink(tone), max: right - notes - x - PAD })
      if (data.compared && data.change) {
        const { name: field, labels } = deltaOf(data.change)
        let from = x + PAD
        if (field) from += write(from, y + 61, field, { paint: theme.foreground }) + 6
        // Two values share what is left, and a short one leaves its room to the other.
        labels.forEach((l, i) => {
          const rest = right - from
          const next = labels[i + 1]
          const max = next ? Math.max(rest / 2, rest - labelWidth(next.sign, next.text) - 6) : rest
          from += diffLabel(from, y + 61, l.sign, l.text, max) + 6
        })
      }
    },
    gone(n) {
      const { rule } = n.data as GoneData
      const { x, y } = n.position
      const right = x + n.width! - PAD
      box(n, paint('fill', theme.background), 'muted', { before: true })
      const name = x + PAD + number(x + PAD, y + 19, rule.priority, { tone: 'muted', faint: false }, true) + 8
      const kind = write(right, y + 19, ruleKind(rule), { end: true, paint: theme.soft }) + 8
      const wide = write(name, y + 19, rule.name, { size: 14, weight: 500, paint: theme.soft, max: right - kind - name })
      out.push(`<path d="M${name} ${y + 19.5}h${wide}" ${paint('stroke', theme.soft)}/>`)
      diffLabel(x + PAD, y + 41, '−', 'Removed')
    },
    condition(n) {
      const { title, detail, result, idle, path } = n.data as ConditionData
      const { x, y } = n.position
      const right = x + n.width! - PAD
      const checked = result?.tone === 'muted'
      box(n, paint('fill', theme.background), checked ? path : result?.tone ?? 'muted', { faint: checked })
      let room = right - x - PAD
      if (result) {
        const wide = measure(result.label, { paint: theme.soft }) + markerRoom(result.tone)
        status(right - wide, y + 20, result)
        room -= wide + 8
      }
      write(x + PAD, y + 20, title, { weight: 500, paint: idle ? theme.soft : theme.foreground, max: room })
      write(x + PAD, y + 38, detail, { mono: true, paint: theme.soft, max: right - x - PAD })
    },
    end(n) {
      const { title, detail, tone, off, current, was } = n.data as EndData
      const { x } = n.position
      const y = n.position.y + n.height! / 2
      if (off) out.push('<g opacity="0.5">')
      box(n, paint('fill', theme.background), tone, { heavy: current })
      const from = x + PAD + write(x + PAD, y, title, { size: 14, paint: theme.foreground }) + 8
      if (was) diffLabel(x + n.width! - PAD - labelWidth('−', was), y, '−', was)
      status(from, y, { tone, label: detail }, { size: 14, weight: 500, max: x + n.width! - PAD - from })
      if (off) out.push('</g>')
    },
    exit(n) {
      const { title, tone, off, before } = n.data as EndData
      const y = n.position.y + n.height! / 2
      const style = { weight: 500, paint: off || before ? theme.soft : theme.foreground }
      const shift = off || before ? 0 : markerRoom(tone)
      const from = n.position.x + (n.width! - measure(title, style) - shift) / 2
      if (off) out.push('<g opacity="0.5">')
      box(n, paint('fill', theme.background), tone, { before })
      if (shift) marker(from, y, tone)
      write(from + shift, y, title, style)
      if (off) out.push('</g>')
    },
  }

  const byId = new Map(nodes.map(n => [n.id, n]))
  const meet = (id: string, port: string) => {
    const n = byId.get(id)!
    const { side, left: along } = ports[n.type!][port]
    const { x, y } = n.position
    if (side === 'top' || side === 'bottom') return { x: x + along!, y: side === 'top' ? y - PORT : y + n.height! + PORT, at: side as Position }
    return { x: side === 'left' ? x - PORT : x + n.width! + PORT, y: y + n.height! / 2, at: side as Position }
  }
  const connect = (e: BuiltInEdge) => {
    const a = meet(e.source, e.sourceHandle!)
    const b = meet(e.target, e.targetHandle!)
    const { line: look } = e.data as { line: Line }
    const colour = look.before ? theme.soft : look.pale ? mix(line(look.tone), theme.background, 0.4) : line(look.tone)
    const [path] = getSmoothStepPath({
      sourceX: a.x, sourceY: a.y, sourcePosition: a.at, targetX: b.x, targetY: b.y, targetPosition: b.at,
      ...(e as { pathOptions?: object }).pathOptions,
    })
    out.push(`<path d="${path}" fill="none" ${paint('stroke', colour)} stroke-width="${lineWidth(look)}"${look.dashed ? ' stroke-dasharray="5 4"' : ''}/>`)
  }

  for (const n of nodes) if (n.type === 'frame') draw.frame(n)
  for (const e of edges) if (!e.data!.live) connect(e)
  for (const e of edges) if (e.data!.live) connect(e)
  for (const n of nodes) if (n.type !== 'frame') draw[n.type!](n)

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${left} ${top} ${width} ${height}" font-family="${SANS}">`
    + `<style>${fontFaces}</style><rect x="${left}" y="${top}" width="${width}" height="${height}" ${paint('fill', theme.background)}/>${out.join('')}</svg>`
  return { svg, width, height }
}

/** The fonts as data, so the file looks the same where Geist is not installed. */
async function readFonts(): Promise<string> {
  const face = async (family: string, url: string) => {
    const bytes = new Uint8Array(await (await fetch(url)).arrayBuffer())
    let binary = ''
    for (const b of bytes) binary += String.fromCharCode(b)
    return `@font-face{font-family:'${family}';font-weight:100 900;src:url(data:font/woff2;base64,${btoa(binary)}) format('woff2')}`
  }
  const faces = await Promise.all([face('Geist', sans), face('Geist Mono', mono)])
  return faces.join('')
}

async function toPng({ svg, width, height }: ReturnType<typeof drawSvg>): Promise<Blob> {
  const scale = Math.min(2, MAX_SIDE / Math.max(width, height), Math.sqrt(MAX_AREA / (width * height)))
  const image = new Image()
  // The content security policy in vite.config.ts allows data images but not blob ones.
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = Math.floor(width * scale)
  canvas.height = Math.floor(height * scale)
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height)
  const blob = await new Promise<Blob | null>(done => canvas.toBlob(done, 'image/png'))
  if (!blob) throw new Error('The browser returned no image.')
  return blob
}

/** Saves the whole graph, not just the part in view. */
export async function saveGraph(nodes: Node[], edges: BuiltInEdge[], name: string, format: Format) {
  // Text is measured with the page's fonts, so they must be there first.
  const [faces] = await Promise.all([
    readFonts(), ...["400 12px 'Geist Variable'", "500 14px 'Geist Variable'", "400 12px 'Geist Mono Variable'"].map(f => document.fonts.load(f)),
  ])
  const drawing = drawSvg(nodes, edges, readTheme(), faces)
  const blob = format === 'svg' ? new Blob([drawing.svg], { type: 'image/svg+xml' }) : await toPng(drawing)
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'web-acl'}.${format}`
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
}
