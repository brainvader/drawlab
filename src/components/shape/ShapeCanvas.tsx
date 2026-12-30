import { useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { Part } from '@/components/Vector'
import { applyShape, drawnForRight, mirroredPoints, movePoint, shapedPoints } from '@/core/shape'
import type { Points, ShapeKind } from '@/core/shape'
import { recolor } from '@/core/render'
import type { PartShape } from '@/core/render'
import type { LayerColor } from '@/core/character'
import { useShape } from '@/store/shape'

/**
 * The part with draggable control points. A one-sided part (eye, eyebrow) is shown with its mirror image beside it;
 * a symmetric part (outline) shows its other half's points as hollow markers that follow the dragged ones.
 */
export function ShapeCanvas({ part, kind, base, color, showPoints }: { part: PartShape; kind: ShapeKind; base: Points; color?: LayerColor; showPoints: boolean }) {
  const { shape, selected, select, edit, breakMerge } = useShape()
  const handles = useRef<SVGGElement>(null), drag = useRef<{ key: string; dx: number; dy: number } | null>(null)
  const [hover, setHover] = useState<string | null>(null)
  const [x, y, w, h] = part.viewBox, paired = !!kind.sides, right = paired && drawnForRight(part.geometry)
  const unit = Math.max(w, h) / 100, pad = Math.max(w, h) * .2, width = paired ? w * 2 : w
  const shown: PartShape = { viewBox: part.viewBox, geometry: recolor(applyShape(part.geometry, shape), color) }
  const points = shapedPoints(base, shape)
  const at = (e: ReactPointerEvent) => new DOMPoint(e.clientX, e.clientY).matrixTransform(handles.current!.getScreenCTM()!.inverse())

  const start = (e: ReactPointerEvent<SVGElement>, key: string) => {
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
    edit(movePoint(kind, base, shape, d.key, [p.x + d.dx, p.y + d.dy], part.viewBox), 'drag')
  }
  const end = () => { if (drag.current) { drag.current = null; breakMerge() } }
  const label = (k: string) => kind.points.find(p => p.key === k)?.label

  return (
    <svg aria-label="シェイプのプレビュー" viewBox={`${-pad} ${-pad} ${width + pad * 2} ${h + pad * 2}`} className="min-h-0 w-full flex-1 touch-none border bg-white select-none"
      onPointerDown={() => select(null)} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end} onContextMenu={e => e.preventDefault()}>
      {paired && <>
        <line x1={w} x2={w} y1={-pad} y2={h + pad} stroke="var(--border)" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
        <g transform={`translate(${right ? w : w * 2} 0) scale(-1 1)`}><Part part={shown} scope="shape-mirror" /></g>
      </>}
      <g transform={right ? `translate(${w} 0)` : undefined}>
        <Part part={shown} scope="shape-edit" />
        <g ref={handles} transform={`translate(${-x} ${-y})`}>
          {showPoints && kind.symmetric && mirroredPoints(kind, base, points).map(([px, py], i) => (
            <circle key={i} cx={px} cy={py} r={1.2 * unit} fill="none" stroke="#8b5cf6" strokeDasharray="2 2" strokeWidth={1} vectorEffect="non-scaling-stroke" pointerEvents="none" />
          ))}
          {showPoints && kind.points.map(({ key }) => {
            const [px, py] = points[key], active = selected === key
            return (
              <g key={key} data-testid={`point-${key}`} style={{ cursor: kind.points.find(p => p.key === key)?.axis ? 'ns-resize' : 'move' }} onPointerDown={e => start(e, key)} onPointerEnter={() => setHover(key)} onPointerLeave={() => setHover(null)}>
                <circle cx={px} cy={py} r={4 * unit} fill="transparent" />
                <circle cx={px} cy={py} r={1.5 * unit} fill={active ? '#8b5cf6' : 'white'} stroke="#8b5cf6" strokeWidth={1.5} vectorEffect="non-scaling-stroke" />
              </g>
            )
          })}
          {showPoints && [...new Set([hover, selected])].filter((k): k is string => !!k && !!label(k)).map(k => (
            <text key={k} x={points[k][0]} y={points[k][1] - 3.5 * unit} textAnchor="middle" fontSize={4 * unit} fill="#6d28d9" stroke="white" strokeWidth={unit} paintOrder="stroke" pointerEvents="none">{label(k)}</text>
          ))}
        </g>
      </g>
    </svg>
  )
}
