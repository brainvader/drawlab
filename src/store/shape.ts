import { create } from 'zustand'
import { emptyShape } from '@/core/shape'
import type { EyePoint, Shape } from '@/core/shape'

interface State {
  shape: Shape; selected: EyePoint | null
  past: Shape[]; future: Shape[]; mergeKey: string | null
  load: (shape?: Shape) => void
  select: (point: EyePoint | null) => void
  /** Consecutive edits sharing a merge key form one undo step until breakMerge. */
  edit: (shape: Shape, mergeKey?: string) => void
  undo: () => void; redo: () => void; breakMerge: () => void
}

export const useShape = create<State>(set => ({
  shape: emptyShape(), selected: null, past: [], future: [], mergeKey: null,
  load: shape => set({ shape: shape ?? emptyShape(), selected: null, past: [], future: [], mergeKey: null }),
  select: selected => set({ selected }),
  edit: (shape, key) => set(s => key && key === s.mergeKey ? { shape } : { shape, past: [...s.past.slice(-99), s.shape], future: [], mergeKey: key ?? null }),
  undo: () => set(s => s.past.length ? { shape: s.past[s.past.length - 1], past: s.past.slice(0, -1), future: [s.shape, ...s.future], mergeKey: null } : {}),
  redo: () => set(s => s.future.length ? { shape: s.future[0], past: [...s.past, s.shape], future: s.future.slice(1), mergeKey: null } : {}),
  breakMerge: () => set({ mergeKey: null }),
}))
