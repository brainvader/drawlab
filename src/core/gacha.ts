import { setSlotPart, updateLayer } from './character'
import type { Character, Layer } from './character'
import { resize } from './render'
import type { PartShape } from './render'
import { kindFor, lerpShape, readPoints } from './shape'
import type { Shape } from './shape'
import { faceTemplate } from './template'
import type { Slot } from './template'

/**
 * Gacha: a random face from the catalog. Besides which part goes in each slot, it rolls the part's shape (a mix of two of
 * its presets), its placement (within ranges that still read as a face), the iris color and one hair color for front and back, so even a small catalog
 * gives many faces. Locked slots are left exactly as they are.
 */
export interface GachaPart extends PartShape { id: string; partType: string }
type Random = () => number

const between = (random: Random, lo: number, hi: number) => lo + (hi - lo) * random()
const pick = <T,>(random: Random, list: readonly T[]) => list[Math.min(list.length - 1, Math.floor(random() * list.length))]

/** Placement ranges per slot, for the part's center, in canvas px (the canvas is 600 wide) and degrees. */
export const gachaRanges: Partial<Record<Slot, { y: [number, number]; scale: [number, number]; rotation?: [number, number]; spacing?: [number, number] }>> = {
  hair_back: { y: [-3, 3], scale: [1, 1.05] },
  outline: { y: [0, 0], scale: [.95, 1.05] },
  eye: { y: [-8, 8], scale: [.85, 1.15], rotation: [-4, 4], spacing: [-16, 20] },
  eyebrow: { y: [-8, 8], scale: [.9, 1.15], rotation: [-8, 8], spacing: [-10, 16] },
  nose: { y: [-6, 6], scale: [.8, 1.2] },
  mouth: { y: [-6, 10], scale: [.8, 1.2] },
  hair_front: { y: [-3, 3], scale: [1, 1.05] },
}
export const irisColors = ['#4a3426', '#6b4423', '#8a5a2b', '#2f4f7f', '#3f6f4f', '#7a2e3a', '#5b3f8f', '#2a2a2a']
export const hairColors = ['#3b3438', '#5a4238', '#8a6248', '#c9a36a', '#e6d3a8', '#a8a4ad', '#7c8fb0', '#b9788c', '#a3543f']
export const hairSlots: readonly Slot[] = ['hair_back', 'hair_front']

/** A random shape for a part: two of its presets mixed at a random ratio. Parts without control points get none. */
function rollShape(part: GachaPart, random: Random): Shape | undefined {
  const read = readPoints(part.geometry), kind = kindFor(part.partType)
  if (!read || !kind || read.kind.partType !== kind.partType) return undefined
  const a = pick(random, kind.presets).shape(read.points, part.viewBox), b = pick(random, kind.presets).shape(read.points, part.viewBox)
  return lerpShape(a, b, random())
}

function rollLayer(layer: Layer, part: GachaPart, random: Random): Partial<Layer> {
  const r = gachaRanges[layer.slot as Slot]
  if (!r) return {}
  const scale = between(random, ...r.scale)
  const patch: Partial<Layer> = {
    transform: resize(layer, part, { x: 0, y: between(random, ...r.y), scaleX: 1, scaleY: 1, rotation: r.rotation ? between(random, ...r.rotation) : 0 }, scale, scale),
    shape: rollShape(part, random),
  }
  if (r.spacing) patch.spacing = between(random, ...r.spacing)
  if (layer.slot === 'eye') patch.color = { ...layer.color, iris: pick(random, irisColors) }
  return patch
}

/** Rolls every slot that is not locked. A slot no catalog part fits keeps what it has. */
export function rollCharacter(c: Character, parts: GachaPart[], locked: ReadonlySet<Slot>, random: Random = Math.random): Character {
  let out = c
  // Hair that stays keeps its color, and the rest is rolled to match it.
  const kept = c.layers.find(l => hairSlots.includes(l.slot as Slot) && locked.has(l.slot as Slot))
  const hair = kept ? kept.color?.fill : pick(random, hairColors)
  for (const spec of faceTemplate.slots) {
    if (locked.has(spec.slot)) continue
    const candidates = parts.filter(p => spec.accepts.includes(p.partType))
    if (!candidates.length) continue
    const part = pick(random, candidates)
    out = setSlotPart(out, spec.slot, part.id)
    const layer = out.layers.find(l => l.slot === spec.slot)!
    out = updateLayer(out, layer.id, { ...rollLayer(layer, part, random), ...hairSlots.includes(spec.slot) && { color: hair ? { fill: hair } : undefined }, flipX: false })
  }
  return out
}
