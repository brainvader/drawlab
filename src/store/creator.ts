import { create } from 'zustand'
import catalog from '@/data/parts-catalog.json'
import { bundledParts } from '@/core/part'
import type { CatalogEntry, PartDefinition } from '@/core/part'
import { addFreeLayer, emptyCharacter, removeLayer, reorderFree, setSlotPart, updateLayer } from '@/core/character'
import type { Character, CustomPart, Layer, Transform } from '@/core/character'
import type { PartLookup } from '@/core/render'
import type { Slot } from '@/core/template'

export const catalogParts: PartDefinition[] = bundledParts(catalog as CatalogEntry[])
const catalogById = new Map(catalogParts.map(p => [p.id, p]))
// Parts registered in the app; the bundled ones come from the catalog file and cannot be edited or deleted.
const userParts = new Set<string>()
export const isUserPart = (id: string) => userParts.has(id)

/** Adds or replaces a part registered in the app. */
export function addCatalogPart(p: PartDefinition) {
  const i = catalogParts.findIndex(x => x.id === p.id)
  if (i >= 0 && !userParts.has(p.id)) return
  if (i >= 0) catalogParts[i] = p
  else catalogParts.push(p)
  catalogById.set(p.id, p); userParts.add(p.id)
}
export function removeCatalogPart(id: string) {
  if (!userParts.has(id)) return
  catalogParts.splice(catalogParts.findIndex(p => p.id === id), 1)
  catalogById.delete(id); userParts.delete(id)
}

/** Registered parts are numbered "<partType>-u0001" so they never collide with parts bundled in a later version. */
export function nextPartId(partType: string) {
  const prefix = `${partType}-u`, used = catalogParts.map(p => p.id.startsWith(prefix) ? Number(p.id.slice(prefix.length)) || 0 : 0)
  return `${prefix}${String(Math.max(0, ...used) + 1).padStart(4, '0')}`
}
export const lookupFor = (c: Character): PartLookup => id => catalogById.get(id) ?? c.customParts.find(p => p.id === id)

export type RailItem = Slot | 'free'

interface State {
  charaId: string | null; name: string; character: Character
  selected: string | null; activeSlot: RailItem
  /** The layer whose shape is being edited on the canvas, and its selected control point. */
  shaping: string | null; shapePoint: string | null
  past: Character[]; future: Character[]; mergeKey: string | null; mergeAt: number
  load: (charaId: string, name: string, character: Character) => void
  rename: (name: string) => void
  setActiveSlot: (slot: RailItem) => void
  select: (layerId: string | null) => void
  setShaping: (layerId: string | null) => void
  selectPoint: (point: string | null) => void
  choosePart: (slot: Slot, partId: string | null) => void
  addCustomParts: (parts: CustomPart[], slot: RailItem) => void
  addFree: (partId: string) => void
  update: (id: string, patch: Partial<Layer>, mergeKey?: string) => void
  transform: (id: string, patch: Partial<Transform>, mergeKey?: string) => void
  remove: (id: string) => void
  reorder: (id: string, direction: 1 | -1) => void
  undo: () => void; redo: () => void; breakMerge: () => void
}

// Edits sharing a merge key form one undo step: a whole drag, or bursts of typing and nudging less than a second apart.
const commit = (s: State, character: Character, key?: string) => {
  const now = Date.now(), merge = !!key && key === s.mergeKey && (key === 'drag' || now - s.mergeAt < 1000)
  return { character, past: merge ? s.past : [...s.past.slice(-99), s.character], future: merge ? s.future : [], mergeKey: key ?? null, mergeAt: now }
}
const keepSelection = (s: State, c: Character) => c.layers.some(l => l.id === s.selected) ? s.selected : null
// Shape editing belongs to the selected layer and ends when another one is selected.
const followSelection = (s: State, selected: string | null) => selected === s.shaping ? {} : { shaping: null, shapePoint: null }

export const useCreator = create<State>(set => ({
  charaId: null, name: '', character: emptyCharacter(), selected: null, activeSlot: 'outline', shaping: null, shapePoint: null,
  past: [], future: [], mergeKey: null, mergeAt: 0,
  load: (charaId, name, character) => set({ charaId, name, character, selected: null, shaping: null, shapePoint: null, past: [], future: [], mergeKey: null }),
  rename: name => set({ name }),
  setActiveSlot: activeSlot => set(s => { const selected = s.character.layers.find(l => l.slot === activeSlot)?.id ?? (activeSlot === 'free' ? s.selected : null); return { activeSlot, selected, ...followSelection(s, selected) } }),
  select: selected => set(s => ({ selected, activeSlot: s.character.layers.find(l => l.id === selected)?.slot ?? s.activeSlot, ...followSelection(s, selected) })),
  setShaping: shaping => set(s => ({ shaping, shapePoint: null, mergeKey: null, ...shaping && { selected: shaping, activeSlot: s.character.layers.find(l => l.id === shaping)?.slot ?? s.activeSlot } })),
  selectPoint: shapePoint => set({ shapePoint }),
  choosePart: (slot, partId) => set(s => { const character = setSlotPart(s.character, slot, partId); return { ...commit(s, character), selected: character.layers.find(l => l.slot === slot)?.id ?? null, shaping: null, shapePoint: null } }),
  addCustomParts: (parts, slot) => set(s => {
    let character: Character = { ...s.character, customParts: [...s.character.customParts, ...parts] }, selected = s.selected
    if (slot === 'free') for (const p of parts) { const r = addFreeLayer(character, p.id); character = r.character; selected = r.layerId }
    else if (parts[0]) { character = setSlotPart(character, slot, parts[0].id); selected = character.layers.find(l => l.slot === slot)!.id }
    return { ...commit(s, character), selected }
  }),
  addFree: partId => set(s => { const r = addFreeLayer(s.character, partId); return { ...commit(s, r.character), selected: r.layerId } }),
  update: (id, patch, key) => set(s => commit(s, updateLayer(s.character, id, patch), key)),
  transform: (id, patch, key) => set(s => {
    if (Object.values(patch).some(v => !Number.isFinite(v) || Math.abs(v) > 1e7) || (patch.scaleX ?? 1) <= 0 || (patch.scaleY ?? 1) <= 0) return {}
    const l = s.character.layers.find(l => l.id === id)
    if (!l || l.locked) return {}
    return commit(s, updateLayer(s.character, id, { transform: { ...l.transform, ...patch } }), key)
  }),
  remove: id => set(s => { const l = s.character.layers.find(l => l.id === id); if (!l || l.locked) return {}; return { ...commit(s, removeLayer(s.character, id)), selected: null, shaping: null, shapePoint: null } }),
  reorder: (id, direction) => set(s => commit(s, reorderFree(s.character, id, direction))),
  undo: () => set(s => { const prev = s.past[s.past.length - 1]; if (!prev) return {}; return { character: prev, past: s.past.slice(0, -1), future: [s.character, ...s.future], mergeKey: null, selected: keepSelection(s, prev) } }),
  redo: () => set(s => { const next = s.future[0]; if (!next) return {}; return { character: next, past: [...s.past, s.character], future: s.future.slice(1), mergeKey: null, selected: keepSelection(s, next) } }),
  breakMerge: () => set({ mergeKey: null }),
}))
