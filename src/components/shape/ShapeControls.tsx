import { useEffect, useMemo, useRef } from 'react'
import type { ReactNode } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { lerpShape, movePoint, shapedPoints } from '@/core/shape'
import type { Points, Shape, ShapeKind } from '@/core/shape'
import type { ViewBox } from '@/core/import'
import { cn } from '@/lib/utils'

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="border-b px-4 py-3"><h2 className="mb-2 text-[11px] font-semibold text-muted-foreground">{title}</h2>{children}</section>
}

const round = (n: number) => Math.round(n * 10) / 10
const signed = (v: number) => `${v > 0 ? '+' : ''}${round(v)}`

/** How a shape is read and changed: the shape editor's own store, or a layer of the open character. */
export interface ShapeEditing {
  shape: Shape; selected: string | null
  select: (point: string | null) => void
  /** Consecutive edits sharing a merge key form one undo step until breakMerge. */
  edit: (shape: Shape, mergeKey?: string) => void
  breakMerge: () => void
  mergeKey: () => string | null
}

export function ShapeControls({ kind, base, viewBox, editing, className }: { kind: ShapeKind; base: Points; viewBox: ViewBox; editing: ShapeEditing; className?: string }) {
  const { shape, selected, select, edit, breakMerge } = editing
  const points = shapedPoints(base, shape), [vx, vy, vw, vh] = viewBox
  const sliders = useMemo(() => kind.sliders(base, viewBox), [kind, base, viewBox])
  const frame = useRef(0)
  useEffect(() => () => cancelAnimationFrame(frame.current), [base])

  const set = (key: string, axis: 0 | 1, v: number, merge?: string) => {
    if (!Number.isFinite(v)) return
    const to: [number, number] = [...points[key]]
    to[axis] = v
    edit(movePoint(kind, base, shape, key, to, viewBox), merge)
  }
  const preset = (make: (base: Points, box: ViewBox) => typeof shape) => {
    cancelAnimationFrame(frame.current)
    const from = shape, to = make(base, viewBox), began = performance.now()
    breakMerge()
    edit(from, 'preset')
    const tick = (now: number) => {
      // An edit or undo made meanwhile wins over the rest of the animation.
      if (editing.mergeKey() !== 'preset') return
      const t = Math.max(0, Math.min(1, (now - began) / 200))
      edit(t === 1 ? to : lerpShape(from, to, t * (2 - t)), 'preset')
      if (t < 1) frame.current = requestAnimationFrame(tick)
      else breakMerge()
    }
    frame.current = requestAnimationFrame(tick)
  }
  const spec = selected ? kind.points.find(p => p.key === selected) : undefined

  return (
    <div className={className}>
      <Section title="プリセット">
        <div className="flex flex-wrap gap-1.5">{kind.presets.map(p => <Button key={p.id} variant="outline" size="xs" onClick={() => preset(p.shape)}>{p.label}</Button>)}</div>
      </Section>
      <Section title="パラメータ">
        <div className="flex flex-col gap-2.5">
          {sliders.map(s => {
            const v = s.get(shape)
            return (
              <label key={s.id} className="block">
                <span className="flex justify-between text-[11px]"><span>{s.label}</span><span className="tabular-nums text-muted-foreground">{s.text ? s.text(v) : signed(v)}</span></span>
                <input type="range" aria-label={s.label} min={s.min} max={s.max} step={s.step} value={v} onChange={e => edit(s.set(shape, Number(e.target.value)), s.id)} onPointerUp={breakMerge} onBlur={breakMerge} className="w-full accent-violet-500" />
              </label>
            )
          })}
        </div>
      </Section>
      <Section title="制御点">
        <ul>
          {kind.points.map(({ key, label }) => (
            <li key={key}><button onClick={() => select(key)} aria-pressed={selected === key} className={cn('flex w-full justify-between px-2 py-1 text-xs hover:bg-muted', selected === key && 'bg-secondary font-semibold')}>
              <span>{label}</span><span className="tabular-nums text-muted-foreground">{round(points[key][0])}, {round(points[key][1])}</span>
            </button></li>
          ))}
        </ul>
        {selected && spec && (
          <div className="mt-2 flex items-end gap-2">
            {([0, 1] as const).map(axis => (
              <label key={axis} className="min-w-0 flex-1 text-[10px] text-muted-foreground">{axis ? 'Y' : 'X'}
                <input type="number" step={1} disabled={!axis && spec.axis} min={axis ? vy - vh / 2 : vx - vw / 2} max={axis ? vy + vh * 1.5 : vx + vw * 1.5} value={round(points[selected][axis])} onChange={e => { if (e.target.value !== '') set(selected, axis, Number(e.target.value), `${selected}:${axis}`) }} onBlur={breakMerge} className="h-8 w-full border bg-background px-2 text-xs tabular-nums text-foreground disabled:text-muted-foreground" />
              </label>
            ))}
            <Button variant="outline" size="icon-sm" aria-label="上へ1動かす" onClick={() => set(selected, 1, points[selected][1] - 1)}><ChevronUp /></Button>
            <Button variant="outline" size="icon-sm" aria-label="下へ1動かす" onClick={() => set(selected, 1, points[selected][1] + 1)}><ChevronDown /></Button>
          </div>
        )}
        {kind.symmetric && <p className="mt-2 text-[10px] leading-5 text-muted-foreground">左半分の点を動かすと、右半分も鏡写しで動きます。頭頂とあご先は上下にだけ動きます。</p>}
      </Section>
    </div>
  )
}
