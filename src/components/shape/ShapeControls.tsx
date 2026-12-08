import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { eyePointLabel, eyePoints, lerpShape, movePoint, openness, presets, presetShape, setOpenness, shapedPoints } from '@/core/shape'
import type { EyePoint, EyePoints, PresetId, ShapeRatio } from '@/core/shape'
import type { ViewBox } from '@/core/import'
import { useShape } from '@/store/shape'
import { cn } from '@/lib/utils'

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="border-b px-4 py-3"><h2 className="mb-2 text-[11px] font-semibold text-muted-foreground">{title}</h2>{children}</section>
}

function Slider({ label, value, min, max, step, text, onChange }: { label: string; value: number; min: number; max: number; step: number; text: string; onChange: (v: number) => void }) {
  const breakMerge = useShape(s => s.breakMerge)
  return (
    <label className="block">
      <span className="flex justify-between text-[11px]"><span>{label}</span><span className="tabular-nums text-muted-foreground">{text}</span></span>
      <input type="range" aria-label={label} min={min} max={max} step={step} value={value} onChange={e => onChange(Number(e.target.value))} onPointerUp={breakMerge} onBlur={breakMerge} className="w-full accent-violet-500" />
    </label>
  )
}

const ratios: { key: ShapeRatio; label: string }[] = [{ key: 'iris', label: '虹彩の大きさ' }, { key: 'pupil', label: '瞳孔の大きさ' }, { key: 'upper', label: '上ラインの太さ' }, { key: 'lower', label: '下ラインの太さ' }]
const round = (n: number) => Math.round(n * 10) / 10

export function ShapeControls({ base, viewBox }: { base: EyePoints; viewBox: ViewBox }) {
  const { shape, selected, select, edit, breakMerge } = useShape()
  const points = shapedPoints(base, shape), [vx, vy, vw, vh] = viewBox
  const frame = useRef(0)
  useEffect(() => () => cancelAnimationFrame(frame.current), [base])

  const set = (key: EyePoint, axis: 0 | 1, v: number, merge?: string) => {
    if (!Number.isFinite(v)) return
    const to: [number, number] = [...points[key]]
    to[axis] = v
    edit(movePoint(base, shape, key, to, viewBox), merge)
  }
  const preset = (id: PresetId) => {
    cancelAnimationFrame(frame.current)
    const from = shape, to = presetShape(id, base), began = performance.now()
    breakMerge()
    edit(from, 'preset')
    const tick = (now: number) => {
      // An edit or undo made meanwhile wins over the rest of the animation.
      if (useShape.getState().mergeKey !== 'preset') return
      const t = Math.max(0, Math.min(1, (now - began) / 200))
      edit(t === 1 ? to : lerpShape(from, to, t * (2 - t)), 'preset')
      if (t < 1) frame.current = requestAnimationFrame(tick)
      else breakMerge()
    }
    frame.current = requestAnimationFrame(tick)
  }
  const pointSlider = (label: string, key: EyePoint, axis: 0 | 1, sign: 1 | -1 = 1) => {
    const d = round((points[key][axis] - base[key][axis]) * sign), range = axis ? vh * .2 : vw * .2
    return <Slider label={label} value={d} min={-range} max={range} step={.5} text={`${d > 0 ? '+' : ''}${d}`} onChange={v => set(key, axis, base[key][axis] + v * sign, `${key}:${axis}`)} />
  }
  const open = openness(base, shape)

  return (
    <aside className="min-h-0 overflow-y-auto border-r bg-background">
      <Section title="プリセット">
        <div className="flex flex-wrap gap-1.5">{presets.map(p => <Button key={p.id} variant="outline" size="xs" onClick={() => preset(p.id)}>{p.label}</Button>)}</div>
      </Section>
      <Section title="パラメータ">
        <div className="flex flex-col gap-2.5">
          <Slider label="目の開閉" value={open} min={0} max={1} step={.01} text={open.toFixed(2)} onChange={v => edit(setOpenness(base, shape, v, viewBox), 'openness')} />
          {pointSlider('目尻の高さ', 'outer-canthus', 1, -1)}
          {pointSlider('目頭の高さ', 'inner-canthus', 1, -1)}
          {pointSlider('寄り目・離れ目', 'pupil-center', 0)}
          {pointSlider('視線の高さ', 'pupil-center', 1, -1)}
          {ratios.map(({ key, label }) => <Slider key={key} label={label} value={shape[key] ?? 1} min={.3} max={2} step={.05} text={`${Math.round((shape[key] ?? 1) * 100)}%`} onChange={v => edit({ ...shape, [key]: v }, key)} />)}
        </div>
      </Section>
      <Section title="制御点">
        <ul>
          {eyePoints.map(key => (
            <li key={key}><button onClick={() => select(key)} aria-pressed={selected === key} className={cn('flex w-full justify-between px-2 py-1 text-xs hover:bg-muted', selected === key && 'bg-secondary font-semibold')}>
              <span>{eyePointLabel[key]}</span><span className="tabular-nums text-muted-foreground">{round(points[key][0])}, {round(points[key][1])}</span>
            </button></li>
          ))}
        </ul>
        {selected && (
          <div className="mt-2 flex items-end gap-2">
            {([0, 1] as const).map(axis => (
              <label key={axis} className="min-w-0 flex-1 text-[10px] text-muted-foreground">{axis ? 'Y' : 'X'}
                <input type="number" step={1} min={axis ? vy : vx} max={axis ? vy + vh : vx + vw} value={round(points[selected][axis])} onChange={e => { if (e.target.value !== '') set(selected, axis, Number(e.target.value), `${selected}:${axis}`) }} onBlur={breakMerge} className="h-8 w-full border bg-background px-2 text-xs tabular-nums text-foreground" />
              </label>
            ))}
            <Button variant="outline" size="icon-sm" aria-label="上へ1動かす" onClick={() => set(selected, 1, points[selected][1] - 1)}><ChevronUp /></Button>
            <Button variant="outline" size="icon-sm" aria-label="下へ1動かす" onClick={() => set(selected, 1, points[selected][1] + 1)}><ChevronDown /></Button>
          </div>
        )}
      </Section>
    </aside>
  )
}
