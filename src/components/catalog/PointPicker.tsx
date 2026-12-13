import { useRef } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Part } from '@/components/Vector'
import type { VectorNode, ViewBox } from '@/core/import'
import type { Point } from '@/core/path'
import type { ShapeKind } from '@/core/shape'

/** Places a kind's control points on a drawing by clicking them in order. */
export function PointPicker({ kind, viewBox, geometry, placed, onChange }: { kind: ShapeKind; viewBox: ViewBox; geometry: VectorNode[]; placed: Point[]; onChange: (placed: Point[]) => void }) {
  const layer = useRef<SVGGElement>(null)
  const [x, y, w, h] = viewBox, pad = Math.max(w, h) * .1, unit = Math.max(w, h) / 100
  const next = kind.points[placed.length]
  const click = (e: ReactPointerEvent) => {
    if (!next) return
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(layer.current!.getScreenCTM()!.inverse())
    onChange([...placed, [Math.round(p.x * 100) / 100, Math.round(p.y * 100) / 100]])
  }
  return (
    <div className="flex flex-col gap-1">
      <p className="text-[11px]">{next ? <>制御点を置きます。<b className="text-violet-700">「{next.label}」</b>をクリックしてください（{placed.length + 1} / {kind.points.length}）。{kind.symmetric && '左右どちら側に置いてもかまいません。'}</> : <>制御点をすべて置きました。</>}</p>
      <svg aria-label="制御点を置く" viewBox={`${x - pad} ${y - pad} ${w + pad * 2} ${h + pad * 2}`} onPointerDown={click} className={`h-48 w-full border bg-muted/40 ${next ? 'cursor-crosshair' : ''}`}>
        <g transform={`translate(${x} ${y})`}><Part part={{ viewBox, geometry }} scope="point-picker" /></g>
        <g ref={layer}>
          {placed.map(([px, py], i) => <g key={i} pointerEvents="none">
            <circle cx={px} cy={py} r={1.5 * unit} fill="#8b5cf6" stroke="white" strokeWidth={1} vectorEffect="non-scaling-stroke" />
            <text x={px} y={py - 3 * unit} textAnchor="middle" fontSize={4 * unit} fill="#6d28d9" stroke="white" strokeWidth={unit} paintOrder="stroke">{kind.points[i].label}</text>
          </g>)}
        </g>
      </svg>
      {!!placed.length && <Button type="button" variant="ghost" size="xs" className="self-start" onClick={() => onChange([])}><RotateCcw />置き直す</Button>}
    </div>
  )
}
