import type { VectorNode, ViewBox } from './import'
import { drawOrder } from './character'
import type { Character, Layer, LayerColor, Transform } from './character'
import { applyShape, drawnForRight } from './shape'
import { faceTemplate, fit, freeBox, slotSpec } from './template'

export interface PartShape { viewBox: ViewBox; geometry: VectorNode[] }
export type PartLookup = (id: string) => PartShape | undefined

/** Where a part's viewBox lands on the canvas. Rotation is about the placed part's center. */
export interface Absolute { x: number; y: number; scaleX: number; scaleY: number; rotation: number; flipX: boolean }
/** One drawn copy of a layer. A paired layer yields two: the stored left side and its mirror. */
export interface Placed { key: string; layer: Layer; mirror: boolean; part: PartShape; abs: Absolute }

const isPair = (l: Layer) => l.slot !== 'free' && !!slotSpec(l.slot).pair
const base = (l: Layer, part: PartShape) => fit(part.viewBox, l.slot === 'free' ? freeBox : slotSpec(l.slot).box)

export function toAbsolute(l: Layer, part: PartShape): Absolute {
  const b = base(l, part), t = l.transform, half = isPair(l) ? (l.spacing ?? 0) / 2 : 0
  return { x: b.x + t.x - half, y: b.y + t.y, scaleX: b.scale * t.scaleX, scaleY: b.scale * t.scaleY, rotation: t.rotation, flipX: !!l.flipX !== (isPair(l) && drawnForRight(part.geometry)) }
}

/** Inverse of toAbsolute for the stored (left) side. */
export function fromAbsolute(l: Layer, part: PartShape, a: Omit<Absolute, 'flipX'>): Transform {
  const b = base(l, part), half = isPair(l) ? (l.spacing ?? 0) / 2 : 0
  return { x: a.x - b.x + half, y: a.y - b.y, scaleX: a.scaleX / b.scale, scaleY: a.scaleY / b.scale, rotation: a.rotation }
}

/** The transform with another size, keeping the part's center where it is (a transform's x and y place the top left corner). */
export function resize(l: Layer, part: PartShape, t: Transform, scaleX: number, scaleY: number): Transform {
  const { scale } = base(l, part), [, , w, h] = part.viewBox
  return { ...t, scaleX, scaleY, x: t.x - w * scale * (scaleX - t.scaleX) / 2, y: t.y - h * scale * (scaleY - t.scaleY) / 2 }
}

/** Mirror image about the canvas's vertical center line. Applying it twice is the identity. */
export function mirrorAbsolute(a: Absolute, part: PartShape): Absolute {
  return { ...a, x: faceTemplate.width - a.x - part.viewBox[2] * a.scaleX, rotation: 0 - a.rotation, flipX: !a.flipX }
}

export function transformAttr(a: Absolute, part: PartShape) {
  const [, , w, h] = part.viewBox
  return `translate(${a.x} ${a.y}) rotate(${a.rotation} ${w * a.scaleX / 2} ${h * a.scaleY / 2}) scale(${a.scaleX} ${a.scaleY})${a.flipX ? ` translate(${w} 0) scale(-1 1)` : ''}`
}

const white = /^(?:#fff|#ffffff|white)$/i
// Eye whites, highlights, irises and pupils keep their own colors unless iris is overridden explicitly.
const ownFill = new Set(['iris', 'pupil'])
const hasIris = (nodes: VectorNode[]): boolean => nodes.some(n => n.attributes['data-role'] === 'iris' || hasIris(n.children))
/** An eye drawn without an iris shows the iris color in its pupil. */
export function recolor(nodes: VectorNode[], color?: LayerColor, irisRole = hasIris(nodes) ? 'iris' : 'pupil'): VectorNode[] {
  if (!color) return nodes
  return nodes.map(n => {
    const a = { ...n.attributes }, role = a['data-role']
    if (color.line && a.stroke && a.stroke !== 'none') a.stroke = color.line
    if (color.fill && a.fill && a.fill !== 'none' && !white.test(a.fill) && !ownFill.has(role)) a.fill = color.fill
    if (color.iris && role === irisRole) a.fill = color.iris
    return { ...n, attributes: a, children: recolor(n.children, color, irisRole) }
  })
}

export function place(c: Character, lookup: PartLookup): Placed[] {
  const out: Placed[] = []
  for (const l of drawOrder(c.layers)) {
    const shape = l.visible ? lookup(l.partId) : undefined
    if (!shape) continue
    const part = { viewBox: shape.viewBox, geometry: recolor(applyShape(shape.geometry, l.shape), l.color) }, abs = toAbsolute(l, shape)
    out.push({ key: l.id, layer: l, mirror: false, part, abs })
    if (isPair(l)) out.push({ key: `${l.id}-mirror`, layer: l, mirror: true, part, abs: mirrorAbsolute(abs, shape) })
  }
  return out
}

/** Gives every id in a placed copy a per-copy prefix so gradients and clips don't collide. */
export function scopedAttributes(attributes: Record<string, string>, prefix: string) {
  return Object.fromEntries(Object.entries(attributes).map(([k, v]) => [k, k === 'id' ? `${prefix}-${v}` : v.replace(/url\(#([\w:.-]+)\)/g, `url(#${prefix}-$1)`)]))
}
