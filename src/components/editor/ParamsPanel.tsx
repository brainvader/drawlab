import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { ArrowDown, ArrowUp, BookPlus, Check, Eye, EyeOff, FlipHorizontal2, Lock, LockOpen, RotateCcw, Spline, Trash2 } from 'lucide-react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { identity } from '@/core/character'
import type { LayerColor } from '@/core/character'
import { slotSpec } from '@/core/template'
import { readPoints } from '@/core/shape'
import { catalogParts, lookupFor, useCreator } from '@/store/creator'
import { ShapeControls } from '@/components/shape/ShapeControls'
import { railLabel } from './CategoryRail'
import { useLayerShape } from './useLayerShape'

const round = (v: number) => String(Math.round(v * 100) / 100)

function NumberField({ label, value, onChange, min, suffix, disabled }: { label: string; value: number; onChange: (v: number) => void; min?: number; suffix?: string; disabled?: boolean }) {
  const [draft, setDraft] = useState(round(value))
  useEffect(() => setDraft(round(value)), [value])
  const commit = () => { const n = Number(draft); if (draft.trim() && Number.isFinite(n) && Math.abs(n) <= 1e7 && (min === undefined || n >= min)) onChange(n); else setDraft(round(value)) }
  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-[10px] text-muted-foreground">{label}</span>
      <span className="flex h-8 items-center border bg-background px-2 focus-within:border-ring">
        <input type="number" step="any" min={min} disabled={disabled} value={draft} onChange={e => setDraft(e.target.value)} onBlur={commit}
          onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { setDraft(round(value)); e.currentTarget.blur() } }}
          className="w-full bg-transparent text-xs tabular-nums outline-none [appearance:textfield] disabled:text-muted-foreground [&::-webkit-inner-spin-button]:appearance-none" />
        <span className="text-[10px] text-muted-foreground">{suffix}</span>
      </span>
    </label>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="border-b px-4 py-3"><h3 className="mb-2 text-[11px] font-semibold text-muted-foreground">{title}</h3>{children}</section>
}

function ColorField({ label, value, onChange }: { label: string; value?: string; onChange: (v: string | undefined) => void }) {
  return (
    <div className="flex items-center gap-2 text-xs">
      <input type="color" aria-label={label} value={value ?? '#4b4651'} onChange={e => onChange(e.target.value)} className="size-7 cursor-pointer border bg-background p-0.5" />
      <span className="flex-1">{label}</span>
      {value ? <button className="text-[10px] text-muted-foreground hover:text-foreground" onClick={() => onChange(undefined)}>元の色</button> : <span className="text-[10px] text-muted-foreground">元の色</span>}
    </div>
  )
}

export function ParamsPanel() {
  const { charaId, character, selected, update, transform, remove, reorder, setShaping } = useCreator()
  const editingShape = useLayerShape()
  const l = character.layers.find(l => l.id === selected)
  if (!l) return (
    <aside className="flex flex-col items-center justify-center border-l bg-background p-6 text-center text-xs leading-6 text-muted-foreground">
      パーツを選ぶと、<br />位置や大きさを調整できます。
    </aside>
  )
  const pair = l.slot !== 'free' && !!slotSpec(l.slot).pair
  const name = catalogParts.find(p => p.id === l.partId)?.label ?? character.customParts.find(p => p.id === l.partId)?.label ?? l.partId
  const t = l.transform, locked = l.locked
  const setColor = (key: keyof LayerColor, v: string | undefined) => {
    const color = { ...l.color, [key]: v }
    if (v === undefined) delete color[key]
    update(l.id, { color: Object.keys(color).length ? color : undefined })
  }
  const shape = lookupFor(character)(l.partId), reshapable = !locked && !!shape && !!readPoints(shape.geometry)
  if (editingShape && editingShape.layer.id === l.id) {
    const { kind, base, part, editing } = editingShape
    return (
      <aside className="flex min-h-0 flex-col overflow-y-auto border-l bg-background">
        <div className="flex items-start gap-2 border-b px-4 py-3">
          <div className="min-w-0 flex-1">
            <p className="text-[10px] tracking-widest text-muted-foreground">{railLabel(l.slot)}・形を編集中</p>
            <p className="mt-1 truncate text-sm font-semibold">{name}</p>
          </div>
          <Button size="xs" title="形の編集を終える（Esc）" onClick={() => setShaping(null)}><Check />完了</Button>
        </div>
        <p className="border-b px-4 py-2 text-[10px] leading-5 text-muted-foreground">キャンバス上の点をドラッグして形を変えます。{kind.sides ? '反対側も鏡写しで動きます。' : ''}変更はそのままキャラに保存され、Ctrl+Zで戻せます。</p>
        <ShapeControls kind={kind} base={base} viewBox={part.viewBox} editing={editing} />
        <div className="p-3">
          <Button asChild variant="outline" size="xs" className="w-full"><Link to={`/shape-editor?chara=${charaId}&layer=${l.id}`}><BookPlus />この形を図鑑に登録（別画面）</Link></Button>
        </div>
      </aside>
    )
  }
  const free = l.slot === 'free', frees = character.layers.filter(x => x.slot === 'free')

  return (
    <aside className="flex min-h-0 flex-col overflow-y-auto border-l bg-background">
      <div className="border-b px-4 py-3">
        <p className="text-[10px] tracking-widest text-muted-foreground">{railLabel(l.slot)}</p>
        <p className="mt-1 truncate text-sm font-semibold">{name}</p>
        <div className="mt-2 flex gap-1">
          <Button variant="outline" size="icon-xs" aria-label={l.visible ? '非表示にする' : '表示する'} title={l.visible ? '非表示にする' : '表示する'} onClick={() => update(l.id, { visible: !l.visible })}>{l.visible ? <Eye /> : <EyeOff />}</Button>
          <Button variant="outline" size="icon-xs" aria-label={locked ? 'ロック解除' : 'ロック'} title={locked ? 'ロック解除' : 'ロック'} onClick={() => update(l.id, { locked: !locked })}>{locked ? <Lock /> : <LockOpen />}</Button>
          <Button variant="outline" size="icon-xs" aria-label="調整をリセット" title="位置・大きさ・回転をリセット" disabled={locked} onClick={() => update(l.id, { transform: identity(), spacing: undefined })}><RotateCcw /></Button>
        </div>
      </div>
      {reshapable && <Section title="形">
        <Button variant="outline" size="xs" className="w-full" onClick={() => setShaping(l.id)}><Spline />形を編集{l.shape ? '（調整済み）' : ''}</Button>
      </Section>}
      <Section title="位置（枠からのずれ）">
        <div className="grid grid-cols-2 gap-2">
          <NumberField label="X" value={t.x} suffix="px" disabled={locked} onChange={x => transform(l.id, { x })} />
          <NumberField label="Y" value={t.y} suffix="px" disabled={locked} onChange={y => transform(l.id, { y })} />
        </div>
      </Section>
      {pair && <Section title="左右の間隔">
        <NumberField label="眉間の幅（広げると左右が外へ）" value={l.spacing ?? 0} suffix="px" disabled={locked} onChange={spacing => update(l.id, { spacing })} />
      </Section>}
      <Section title="大きさ">
        <div className="grid grid-cols-2 gap-2">
          <NumberField label="横" value={t.scaleX * 100} min={1} suffix="%" disabled={locked} onChange={v => transform(l.id, { scaleX: v / 100 })} />
          <NumberField label="縦" value={t.scaleY * 100} min={1} suffix="%" disabled={locked} onChange={v => transform(l.id, { scaleY: v / 100 })} />
        </div>
      </Section>
      <Section title="回転">
        <NumberField label={pair ? '角度（右側は逆向き）' : '角度'} value={t.rotation} suffix="°" disabled={locked} onChange={rotation => transform(l.id, { rotation })} />
        {!pair && <Button variant="outline" size="xs" className="mt-2" aria-pressed={!!l.flipX} disabled={locked} onClick={() => update(l.id, { flipX: !l.flipX })}><FlipHorizontal2 />左右反転{l.flipX ? '中' : ''}</Button>}
      </Section>
      <Section title="色">
        <div className="flex flex-col gap-2">
          <ColorField label="線" value={l.color?.line} onChange={v => setColor('line', v)} />
          <ColorField label="塗り" value={l.color?.fill} onChange={v => setColor('fill', v)} />
          {l.slot === 'eye' && <ColorField label="虹彩" value={l.color?.iris} onChange={v => setColor('iris', v)} />}
        </div>
      </Section>
      {free && <Section title="重なり順（自由配置の中で）">
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" size="xs" disabled={frees[frees.length - 1]?.id === l.id} onClick={() => reorder(l.id, 1)}><ArrowUp />前面へ</Button>
          <Button variant="outline" size="xs" disabled={frees[0]?.id === l.id} onClick={() => reorder(l.id, -1)}><ArrowDown />背面へ</Button>
        </div>
      </Section>}
      <div className="p-3">
        <Button variant="destructive" size="xs" className="w-full" disabled={locked} onClick={() => remove(l.id)}><Trash2 />{free ? 'パーツを削除' : 'この部位を空にする'}</Button>
      </div>
    </aside>
  )
}
