import { useRef } from 'react'
import { Eye, EyeOff, ImagePlus, Move, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { confirmDanger } from '@/lib/confirm'
import type { Reference } from './useReference'

/** Picks the reference photo and sets how it lies over the face. `sliders` adds size and tilt, for a mouse without a second finger. */
export function ReferenceBar({ reference: { photo, moving, setMoving, error, add, place, remove }, sliders, className = '' }: { reference: Reference; sliders?: boolean; className?: string }) {
  const input = useRef<HTMLInputElement>(null)
  const p = photo?.placement
  const slider = (label: string, min: number, max: number, value: number, change: (v: number) => void) => (
    <label className="flex items-center gap-1.5 px-1 text-[10px] whitespace-nowrap text-muted-foreground">{label}
      <input type="range" aria-label={`写真の${label}`} min={min} max={max} step="any" value={value} onChange={e => change(Number(e.target.value))} className="w-20" />
    </label>
  )
  return (
    <div className={`border bg-background px-1 py-1 shadow-sm ${className}`}>
      <input ref={input} type="file" accept="image/*" aria-label="参考写真のファイル" className="hidden" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void add(f) }} />
      {!p ? <Button variant="ghost" size="sm" onClick={() => input.current!.click()}><ImagePlus />参考写真</Button> : (
        <div className="flex items-center gap-0.5">
          <Button variant="ghost" size="icon-sm" title="写真の表示" aria-label="写真の表示" aria-pressed={p.visible} onClick={() => { if (p.visible) setMoving(false); place({ visible: !p.visible }) }}>{p.visible ? <Eye /> : <EyeOff />}</Button>
          {p.visible && <>
            <Button variant={moving ? 'default' : 'ghost'} size="sm" aria-pressed={moving} onClick={() => setMoving(!moving)}><Move />{moving ? '完了' : '動かす'}</Button>
            {slider('濃さ', .05, 1, p.opacity, opacity => place({ opacity }))}
            {/* Size runs on a logarithmic scale, so small and large photos are equally easy to set. */}
            {sliders && moving && <>
              {slider('大きさ', Math.log(50), Math.log(4000), Math.log(p.scale * p.height), v => place({ scale: Math.exp(v) / p.height }))}
              {slider('傾き', -180, 180, p.rotation, rotation => place({ rotation: Math.abs(rotation) < 2 ? 0 : rotation }))}
            </>}
          </>}
          <Button variant="ghost" size="icon-sm" title="写真を入れ替える" aria-label="写真を入れ替える" onClick={() => input.current!.click()}><ImagePlus /></Button>
          <Button variant="ghost" size="icon-sm" title="写真を外す" aria-label="写真を外す" onClick={() => void confirmDanger('参考写真を外しますか？', '写真を外す').then(ok => ok ? remove() : undefined)}><Trash2 /></Button>
        </div>
      )}
      {error && <p role="alert" className="px-2 pb-1 text-[11px] text-destructive">{error}</p>}
    </div>
  )
}
