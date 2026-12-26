import type { VectorNode, ViewBox } from './import'
import { tags, safeAttribute } from './import'
import { faceTemplate } from './template'
import type { Slot } from './template'
import { validShape } from './shape'
import type { Shape } from './shape'

/** Adjustment relative to where the template fits the part: offsets in px, scales as multipliers. */
export interface Transform { x: number; y: number; scaleX: number; scaleY: number; rotation: number }
export interface LayerColor { line?: string; fill?: string; iris?: string }
export interface Layer {
  id: string
  slot: Slot | 'free'
  partId: string
  transform: Transform
  /** Extra px between the two sides of a paired slot (eyes, eyebrows). */
  spacing?: number
  flipX?: boolean
  color?: LayerColor
  shape?: Shape
  visible: boolean
  locked: boolean
}
/** An SVG imported into this character only; promoted to the catalog in the parts library. */
export interface CustomPart { id: string; label: string; partType: string; viewBox: ViewBox; geometry: VectorNode[] }
export interface Character { version: 1; template: 'face'; layers: Layer[]; customParts: CustomPart[] }

export const identity = (): Transform => ({ x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 })
export const emptyCharacter = (): Character => ({ version: 1, template: 'face', layers: [], customParts: [] })
// randomUUID exists only in secure contexts; a phone opening the dev server over the LAN is not one.
export const uid = () => crypto.randomUUID?.() ?? '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c => (Number(c) ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (Number(c) / 4)))).toString(16))

const slotRank = new Map<string, number>(faceTemplate.slots.map((s, i) => [s.slot, i]))
/** Template slots in template order, then free layers in the order they were added. */
export const drawOrder = (layers: Layer[]) => [...layers].sort((a, b) => (slotRank.get(a.slot) ?? Infinity) - (slotRank.get(b.slot) ?? Infinity))

/** Puts a part in a template slot, replacing the slot's current part. Placement and color carry over; a shape belongs to its part and does not. */
export function setSlotPart(c: Character, slot: Slot, partId: string | null): Character {
  const current = c.layers.find(l => l.slot === slot)
  if (partId === null) return { ...c, layers: c.layers.filter(l => l !== current) }
  if (current) return { ...c, layers: c.layers.map(l => l === current ? { ...l, partId, shape: l.partId === partId ? l.shape : undefined } : l) }
  return { ...c, layers: [...c.layers, { id: uid(), slot, partId, transform: identity(), visible: true, locked: false }] }
}

export function addFreeLayer(c: Character, partId: string): { character: Character; layerId: string } {
  const layer: Layer = { id: uid(), slot: 'free', partId, transform: identity(), visible: true, locked: false }
  return { character: { ...c, layers: [...c.layers, layer] }, layerId: layer.id }
}

export function updateLayer(c: Character, id: string, patch: Partial<Layer>): Character {
  return { ...c, layers: c.layers.map(l => l.id === id ? { ...l, ...patch } : l) }
}

/** Removes a layer and any custom part no other layer uses. */
export function removeLayer(c: Character, id: string): Character {
  const layers = c.layers.filter(l => l.id !== id)
  return { ...c, layers, customParts: c.customParts.filter(p => layers.some(l => l.partId === p.id)) }
}

/** Moves a free layer one step within the free layers (template slots have a fixed order). */
export function reorderFree(c: Character, id: string, direction: 1 | -1): Character {
  const free = c.layers.filter(l => l.slot === 'free'), i = free.findIndex(l => l.id === id), j = i + direction
  if (i < 0 || j < 0 || j >= free.length) return c
  ;[free[i], free[j]] = [free[j], free[i]]
  return { ...c, layers: [...c.layers.filter(l => l.slot !== 'free'), ...free] }
}

/** Validates untrusted character JSON (from the DB or a file) before it reaches the editor. */
export function parseCharacter(data: unknown): Character {
  const d = data as Character
  const fail = () => { throw new Error('キャラクターデータの形式が不正です。') }
  const finite = (n: unknown) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= 1e7
  const id = (s: unknown) => typeof s === 'string' && /^[\w-]{1,100}$/.test(s)
  const node = (n: VectorNode, depth = 0): boolean => !!n && depth < 100 && tags.has(n.type) && !!n.attributes && typeof n.attributes === 'object' && Object.entries(n.attributes).every(([k, v]) => typeof v === 'string' && safeAttribute(k, v)) && Array.isArray(n.children) && n.children.every(c => node(c, depth + 1))
  if (!d || d.version !== 1 || d.template !== 'face' || !Array.isArray(d.layers) || !Array.isArray(d.customParts)) fail()
  for (const p of d.customParts) if (!p || !id(p.id) || typeof p.label !== 'string' || typeof p.partType !== 'string' || !Array.isArray(p.viewBox) || p.viewBox.length !== 4 || !p.viewBox.every(finite) || p.viewBox[2] <= 0 || p.viewBox[3] <= 0 || !Array.isArray(p.geometry) || !p.geometry.every(n => node(n))) fail()
  const slots = new Set<string>(['free', ...faceTemplate.slots.map(s => s.slot)])
  for (const l of d.layers) {
    const t = l?.transform
    if (!l || !id(l.id) || !slots.has(l.slot) || typeof l.partId !== 'string' || typeof l.visible !== 'boolean' || typeof l.locked !== 'boolean' || !t || !['x', 'y', 'scaleX', 'scaleY', 'rotation'].every(k => finite(t[k as keyof Transform])) || t.scaleX <= 0 || t.scaleY <= 0 || (l.spacing !== undefined && !finite(l.spacing)) || (l.flipX !== undefined && typeof l.flipX !== 'boolean')) fail()
    if (l.shape !== undefined && !validShape(l.shape)) fail()
    if (l.color && Object.values(l.color).some(v => typeof v !== 'string' || !/^#[0-9a-f]{3,8}$/i.test(v))) fail()
  }
  return d
}
