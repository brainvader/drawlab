import { useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { RotateCcw, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Part } from '@/components/Vector'
import type { VectorNode, ViewBox } from '@/core/import'
import type { Point } from '@/core/path'
import type { ShapeKind } from '@/core/shape'

/**
 * Places a kind's control points on a drawing: clicking puts the next point, dragging a placed point moves it,
 * and the last point can be taken back.
 */
export function PointPicker({ kind, viewBox, geometry, placed, onChange }: { kind: ShapeKind; viewBox: ViewBox; geometry: VectorNode[]; placed: Point[]; onChange: (placed: Point[]) => void }) {
  const layer = useRef<SVGGElement>(null)
  const [dragging, setDragging] = useState<number | null>(null)
  const [x, y, w, h] = viewBox, pad = Math.max(w, h) * .1, unit = Math.max(w, h) / 100
  const next = kind.points[placed.length]
  const at = (e: ReactPointerEvent): Point => {
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(layer.current!.getScreenCTM()!.inverse())
    return [Math.round(p.x * 100) / 100, Math.round(p.y * 100) / 100]
  }
  const down = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (e.button !== 0 || !next) return
    onChange([...placed, at(e)])
  }
  const grab = (e: ReactPointerEvent<SVGGElement>, i: number) => {
    if (e.button !== 0) return
    e.stopPropagation(); e.currentTarget.ownerSVGElement!.setPointerCapture(e.pointerId)
    setDragging(i)
  }
  const move = (e: ReactPointerEvent) => { if (dragging !== null) onChange(placed.map((p, i) => i === dragging ? at(e) : p)) }
  const end = () => setDragging(null)

  return (
    <div className="flex flex-col gap-1">
      <p className="text-[11px] leading-5">
        {next ? <>制御点を置きます。<b className="text-violet-700">「{next.label}」</b>をクリックしてください（{placed.length + 1} / {kind.points.length}）。{next.optional && 'この絵にない場合は、置かずに登録できます。'}</> : <>制御点をすべて置きました。</>}
        {kind.symmetric && '左右どちら側に置いてもかまいません。'}
        {!!placed.length && '置いた点はドラッグで動かせます。'}
      </p>
      <svg aria-label="制御点を置く" viewBox={`${x - pad} ${y - pad} ${w + pad * 2} ${h + pad * 2}`} onPointerDown={down} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end} onContextMenu={e => e.preventDefault()}
        className={`h-48 w-full touch-none select-none border bg-muted/40 ${next ? 'cursor-crosshair' : ''}`}>
        <g transform={`translate(${x} ${y})`}><Part part={{ viewBox, geometry }} scope="point-picker" /></g>
        <g ref={layer}>
          {placed.map(([px, py], i) => <g key={i} data-testid={`placed-${kind.points[i].key}`} onPointerDown={e => grab(e, i)} style={{ cursor: dragging === i ? 'grabbing' : 'grab' }}>
            <circle cx={px} cy={py} r={4 * unit} fill="transparent" />
            <circle cx={px} cy={py} r={1.5 * unit} fill={dragging === i ? '#6d28d9' : '#8b5cf6'} stroke="white" strokeWidth={1} vectorEffect="non-scaling-stroke" />
            <text x={px} y={py - 3 * unit} textAnchor="middle" fontSize={4 * unit} fill="#6d28d9" stroke="white" strokeWidth={unit} paintOrder="stroke" pointerEvents="none">{kind.points[i].label}</text>
          </g>)}
        </g>
      </svg>
      {!!placed.length && <div className="flex gap-1">
        <Button type="button" variant="ghost" size="xs" onClick={() => onChange(placed.slice(0, -1))}><Undo2 />1つ戻す</Button>
        <Button type="button" variant="ghost" size="xs" onClick={() => onChange([])}><RotateCcw />すべて置き直す</Button>
      </div>}
    </div>
  )
}
