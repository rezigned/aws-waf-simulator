type Json = null | boolean | number | string | Json[] | { [key: string]: Json }

const isObject = (v: Json): v is { [key: string]: Json } => typeof v === 'object' && v !== null && !Array.isArray(v)

/** `after`'s order, with what only `before` has slotted in behind the entry it followed there. */
function merged(before: string[], after: string[]) {
  const order = [...after]
  const known = new Set(after)
  before.forEach((name, i) => {
    if (!known.has(name)) order.splice(i === 0 ? 0 : order.indexOf(before[i - 1]) + 1, 0, name)
  })
  return order
}

/** The items by name, when every one has a name of its own. WAF gives the order of such lists no meaning. */
function byName(list: Json[]) {
  const items = new Map<string, Json>()
  for (const item of list) {
    const name = isObject(item) ? item.Name : null
    if (typeof name !== 'string' || !name || items.has(name)) return null
    items.set(name, item)
  }
  return items
}

/** Puts the fields and named items of both documents in the same order, so a text diff shows only real changes. */
export function align(before: Json, after: Json): [Json, Json] {
  if (isObject(before) && isObject(after)) {
    const a: [string, Json][] = []
    const b: [string, Json][] = []
    for (const key of merged(Object.keys(before), Object.keys(after))) {
      const [inA, inB] = [Object.hasOwn(before, key), Object.hasOwn(after, key)]
      const [x, y] = inA && inB ? align(before[key], after[key]) : [before[key], after[key]]
      if (inA) a.push([key, x])
      if (inB) b.push([key, y])
    }
    return [Object.fromEntries(a), Object.fromEntries(b)]
  }
  if (Array.isArray(before) && Array.isArray(after)) {
    const [a, b] = [byName(before), byName(after)]
    if (!a || !b) {
      const pairs = before.map((x, i) => (i < after.length ? align(x, after[i]) : null))
      return [before.map((x, i) => pairs[i]?.[0] ?? x), after.map((y, i) => pairs[i]?.[1] ?? y)]
    }
    const left: Json[] = []
    const right: Json[] = []
    for (const name of merged([...a.keys()], [...b.keys()])) {
      const [x, y] = [a.get(name), b.get(name)]
      const [p, q] = x !== undefined && y !== undefined ? align(x, y) : [x, y]
      if (p !== undefined) left.push(p)
      if (q !== undefined) right.push(q)
    }
    return [left, right]
  }
  return [before, after]
}
