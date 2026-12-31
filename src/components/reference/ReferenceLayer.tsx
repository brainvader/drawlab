import { useRef } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { dragPhoto } from '@/core/reference'
import type { Placement } from '@/core/reference'
import type { Reference } from './useReference'

type Point = [number, number]
const far = 100000

/** The photo over the face. While it is being moved it takes every touch on the canvas; otherwise it takes none. */
export function ReferenceLayer({ reference: { photo, moving, place }, held }: { reference: Reference; held?: boolean }) {
  const pointers = useRef(new Map<number, Point>())
  const gesture = useRef<{ ids: number[]; from: Point[]; placement: Placement } | null>(null)
  if (!photo?.placement.visible) return null
  const p = photo.placement

  const at = (e: ReactPointerEvent<SVGElement>): Point => {
    const q = new DOMPoint(e.clientX, e.clientY).matrixTransform((e.currentTarget.parentNode as SVGGElement).getScreenCTM()!.inverse())
    return [q.x, q.y]
  }
  const begin = () => {
    const ids = [...pointers.current.keys()].slice(0, 2)
    gesture.current = ids.length ? { ids, from: ids.map(i => pointers.current.get(i)!), placement: p } : null
  }
  const down = (e: ReactPointerEvent<SVGElement>) => {
    if (e.button !== 0) return
    e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, at(e)); begin()
  }
  const move = (e: ReactPointerEvent<SVGElement>) => {
    const g = gesture.current
    if (!g || !pointers.current.has(e.pointerId)) return
    e.stopPropagation(); pointers.current.set(e.pointerId, at(e))
    const { x, y, scale, rotation } = dragPhoto(g.placement, g.from, g.ids.map(i => pointers.current.get(i)!))
    place({ x, y, scale, rotation })
  }
  // Lifting one of two fingers continues as a drag from where the photo is now.
  const up = (e: ReactPointerEvent<SVGElement>) => { if (pointers.current.delete(e.pointerId)) { e.stopPropagation(); begin() } }

  return (
    <g>
      <g pointerEvents="none" transform={`translate(${p.x} ${p.y}) rotate(${p.rotation}) scale(${p.scale}) translate(${-p.width / 2} ${-p.height / 2})`}>
        <image data-testid="reference-photo" href={photo.image} width={p.width} height={p.height} opacity={p.opacity} />
        {moving && <rect width={p.width} height={p.height} fill="none" stroke="#0ea5e9" strokeWidth={1.5} strokeDasharray="5 4" vectorEffect="non-scaling-stroke" />}
      </g>
      {moving && !held && <rect x={-far} y={-far} width={far * 2} height={far * 2} fill="transparent" style={{ cursor: 'move' }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />}
    </g>
  )
}
