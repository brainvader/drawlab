import { useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { Part } from '@/components/Vector'
import { applyShape, eyePointLabel, eyePoints, movePoint, shapedPoints } from '@/core/shape'
import type { EyePoint, EyePoints } from '@/core/shape'
import { drawnForRight, recolor } from '@/core/render'
import type { PartShape } from '@/core/render'
import type { LayerColor } from '@/core/character'
import { useShape } from '@/store/shape'

/** Both eyes side by side. The stored eye has draggable control points; the other is its mirror image. */
export function ShapeCanvas({ part, base, color, showPoints }: { part: PartShape; base: EyePoints; color?: LayerColor; showPoints: boolean }) {
  const { shape, selected, select, edit, breakMerge } = useShape()
  const eye = useRef<SVGGElement>(null), drag = useRef<{ key: EyePoint; dx: number; dy: number } | null>(null)
  const [hover, setHover] = useState<EyePoint | null>(null)
  const [x, y, w, h] = part.viewBox, right = drawnForRight(part), unit = w / 100
  const shown: PartShape = { viewBox: part.viewBox, geometry: recolor(applyShape(part.geometry, shape), color) }
  const points = shapedPoints(base, shape)
  const at = (e: ReactPointerEvent) => new DOMPoint(e.clientX, e.clientY).matrixTransform(eye.current!.getScreenCTM()!.inverse())

  const start = (e: ReactPointerEvent<SVGElement>, key: EyePoint) => {
    if (e.button !== 0) return
    e.stopPropagation(); e.currentTarget.ownerSVGElement!.setPointerCapture(e.pointerId)
    const p = at(e)
    breakMerge(); select(key)
    drag.current = { key, dx: points[key][0] - p.x, dy: points[key][1] - p.y }
  }
  const move = (e: ReactPointerEvent) => {
    const d = drag.current
    if (!d) return
    const p = at(e)
    edit(movePoint(base, shape, d.key, [p.x + d.dx, p.y + d.dy], part.viewBox), 'drag')
  }
  const end = () => { if (drag.current) { drag.current = null; breakMerge() } }

  return (
    <svg aria-label="シェイプのプレビュー" viewBox={`0 0 ${w * 2} ${h}`} className="min-h-0 w-full flex-1 touch-none border bg-white select-none"
      onPointerDown={() => select(null)} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>
      <line x1={w} x2={w} y1={0} y2={h} stroke="var(--border)" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
      <g transform={`translate(${right ? w : w * 2} 0) scale(-1 1)`}><Part part={shown} scope="shape-mirror" /></g>
      <g transform={right ? `translate(${w} 0)` : undefined}>
        <Part part={shown} scope="shape-edit" />
        <g ref={eye} transform={`translate(${-x} ${-y})`}>
          {showPoints && eyePoints.map(key => {
            const [px, py] = points[key], active = selected === key
            return (
              <g key={key} data-testid={`point-${key}`} style={{ cursor: 'move' }} onPointerDown={e => start(e, key)} onPointerEnter={() => setHover(key)} onPointerLeave={() => setHover(null)}>
                <circle cx={px} cy={py} r={5 * unit} fill="transparent" />
                <circle cx={px} cy={py} r={1.5 * unit} fill={active ? '#8b5cf6' : 'white'} stroke="#8b5cf6" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
              </g>
            )
          })}
          {showPoints && eyePoints.filter(k => k === hover || k === selected).map(k => (
            <text key={k} x={points[k][0]} y={points[k][1] - 3.5 * unit} textAnchor="middle" fontSize={4 * unit} fill="#6d28d9" stroke="white" strokeWidth={unit} paintOrder="stroke" pointerEvents="none">{eyePointLabel[k]}</text>
          ))}
        </g>
      </g>
    </svg>
  )
}
