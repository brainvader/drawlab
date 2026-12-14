import { useMemo } from 'react'
import { emptyShape, isEmptyShape, readPoints } from '@/core/shape'
import type { ShapeEditing } from '@/components/shape/ShapeControls'
import { lookupFor, useCreator } from '@/store/creator'

/** The layer whose shape is being edited on the canvas, with its control points; edits go into the character's own undo history. */
export function useLayerShape() {
  const { character, shaping, shapePoint, selectPoint, update, breakMerge } = useCreator()
  const layer = character.layers.find(l => l.id === shaping && !l.locked)
  const part = layer && lookupFor(character)(layer.partId)
  const read = useMemo(() => part ? readPoints(part.geometry) : null, [part])
  if (!layer || !part || !read) return null
  const editing: ShapeEditing = {
    shape: layer.shape ?? emptyShape(), selected: shapePoint, select: selectPoint, breakMerge,
    edit: (shape, key) => update(layer.id, { shape: isEmptyShape(shape) ? undefined : shape }, key),
    mergeKey: () => useCreator.getState().mergeKey,
  }
  return { layer, part, kind: read.kind, base: read.points, editing }
}
