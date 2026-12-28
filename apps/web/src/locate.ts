import { jsonLanguage } from '@codemirror/lang-json'

export interface Span { from: number; to: number }

type Tree = ReturnType<typeof jsonLanguage.parser.parse>
type SyntaxNode = Tree['topNode']

const unquote = (raw: string): string | null => {
  try {
    return JSON.parse(raw) as string
  } catch {
    return null
  }
}

/** The value of an object's property, or null when it has no such key. */
const value = (text: string, object: SyntaxNode, key: string): SyntaxNode | null => {
  for (const p of object.getChildren('Property')) if (keyOf(text, p) === key) return p.lastChild
  return null
}
const keyOf = (text: string, property: SyntaxNode) => {
  const k = property.getChild('PropertyName')
  return k && unquote(text.slice(k.from, k.to))
}
const nameOf = (text: string, object: SyntaxNode) => {
  const v = value(text, object, 'Name')
  return v?.name === 'String' ? unquote(text.slice(v.from, v.to)) : null
}

/** Whether a property holds rule groups: the list beside a web ACL, or a resource in a CloudFormation template. */
const holdsGroup = (text: string, property: SyntaxNode) => {
  if (keyOf(text, property) === 'RuleGroups') return true
  const type = property.lastChild?.name === 'Object' ? value(text, property.lastChild, 'Type') : null
  return !!type && unquote(text.slice(type.from, type.to)) === 'AWS::WAFv2::RuleGroup'
}

/** The rule written around a position, and the rule group it belongs to. */
export function ruleAt(text: string, position: number): { name: string; group?: string } | null {
  let name: string | null = null
  let holder: SyntaxNode | null = null
  for (let n: SyntaxNode | null = jsonLanguage.parser.parse(text).resolveInner(position); n; n = n.parent) {
    if (name === null && n.name === 'Object' && value(text, n, 'Statement')) name = nameOf(text, n)
    else if (name !== null && n.name === 'Object' && value(text, n, 'Rules')) holder ??= n
    if (name !== null && holder && n.name === 'Property' && holdsGroup(text, n)) return { name, group: nameOf(text, holder) ?? undefined }
  }
  return name === null ? null : { name }
}

/**
 * Finds the object that defines a rule in a pasted document, whatever its formatting or wrapping. With `group`
 * it looks inside that rule group; without, it skips rule groups, which may use the same names.
 */
export function locateRule(text: string, name: string, group?: string): Span | null {
  const search = (node: SyntaxNode, found: (object: SyntaxNode) => boolean): SyntaxNode | null => {
    if (node.name === 'Object' && found(node)) return node
    for (let child = node.firstChild; child; child = child.nextSibling) {
      if (!group && child.name === 'Property' && holdsGroup(text, child)) continue
      const hit = search(child, found)
      if (hit) return hit
    }
    return null
  }
  const isRule = (object: SyntaxNode) => nameOf(text, object) === name && !!value(text, object, 'Statement')
  let root: SyntaxNode | null = jsonLanguage.parser.parse(text).topNode
  if (group) root = search(root, o => nameOf(text, o) === group && !!value(text, o, 'Rules'))
  const hit = root && search(root, isRule)
  return hit && { from: hit.from, to: hit.to }
}
