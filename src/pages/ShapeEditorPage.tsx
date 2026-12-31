import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { BookPlus, Check, ChevronLeft, CircleDot, Redo2, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Part, Thumbnail } from '@/components/Vector'
import { ShapeCanvas } from '@/components/shape/ShapeCanvas'
import { ShapeControls } from '@/components/shape/ShapeControls'
import { updateLayer } from '@/core/character'
import { partSvg } from '@/core/export'
import type { VectorNode } from '@/core/import'
import { categoryOf, definePart } from '@/core/part'
import type { CatalogEntry } from '@/core/part'
import { place, transformAttr } from '@/core/render'
import { applyShape, isEmptyShape, movePoint, readPoints, shapeKinds, shapedPoints } from '@/core/shape'
import { addUserPart } from '@/storage/catalog'
import { hasStorage, openDatabase } from '@/storage/db'
import { persistCreator } from '@/storage/persist'
import { addCatalogPart, catalogParts, lookupFor, nextPartId, useCreator } from '@/store/creator'
import { useShape } from '@/store/shape'
import { cn } from '@/lib/utils'

/** Imported SVGs may carry control points without naming their part type, which the catalog requires. */
function withPartType(geometry: VectorNode[], partType: string, oneSided: boolean): VectorNode[] {
  return JSON.stringify(geometry).includes('"data-part":') ? geometry : [{ type: 'g', attributes: { 'data-part': partType, ...oneSided && { 'data-side': 'left' } }, children: geometry }]
}

export function ShapeEditorPage() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const { charaId, character, update } = useCreator()
  const shapeStore = useShape(), { shape, load, undo, redo, past, future } = shapeStore
  const editing = { ...shapeStore, mergeKey: () => useShape.getState().mergeKey }
  const [showPoints, setShowPoints] = useState(true)
  const [label, setLabel] = useState<string | null>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const chara = params.get('chara')
  const lookup = lookupFor(character)
  const layer = chara && chara === charaId ? character.layers.find(l => l.id === params.get('layer') && !l.locked) : undefined
  const reshapable = catalogParts.filter(p => readPoints(p.geometry))
  const partId = layer?.partId ?? params.get('part') ?? reshapable[0]?.id ?? ''
  const part = lookup(partId)
  const read = useMemo(() => part ? readPoints(part.geometry) : null, [part])
  const kind = read?.kind, base = read?.points

  // Keyed by which part is open, not by its saved shape: saving must not reset the undo history.
  useEffect(() => { load(layer?.shape); setLabel(null); setMessage('') }, [partId, layer?.id])
  // The store outlives the page: leave nothing (such as a selected eyebrow point) for the next part opened.
  useEffect(() => () => load(), [])

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const target = e.target as HTMLInputElement, input = target.tagName === 'INPUT'
      if (input && target.type !== 'range') return
      const s = useShape.getState()
      if ((e.ctrlKey || e.metaKey) && /^[zy]$/i.test(e.key)) { e.preventDefault(); if (e.key.toLowerCase() === 'y' || e.shiftKey) s.redo(); else s.undo(); return }
      if (e.key === 'Escape') s.select(null)
      if (!input && e.key.startsWith('Arrow') && s.selected && kind && base && part) {
        e.preventDefault()
        const n = e.shiftKey ? 5 : 1, [x, y] = shapedPoints(base, s.shape)[s.selected]
        s.edit(movePoint(kind, base, s.shape, s.selected, [x + (e.key === 'ArrowRight' ? n : e.key === 'ArrowLeft' ? -n : 0), y + (e.key === 'ArrowDown' ? n : e.key === 'ArrowUp' ? -n : 0)], part.viewBox), `nudge:${s.selected}`)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [kind, base, part])

  const apply = async () => {
    if (!layer) return
    update(layer.id, { shape: isEmptyShape(shape) ? undefined : shape })
    try { if (hasStorage()) await persistCreator() } catch { setMessage('キャラクターの保存に失敗しました。もう一度お試しください。'); return }
    navigate(`/chara-creator/${chara}`)
  }

  const register = async () => {
    const name = label?.trim()
    if (!part || !kind || !name || busy) return
    setBusy(true)
    const { partType } = kind, id = nextPartId(partType), difficulty = catalogParts.find(p => p.id === partId)?.difficulty ?? 1
    const entry: CatalogEntry = { id, label: name, category: categoryOf(partType), partType, side: kind.sides ? 'left' : null, difficulty, desc: '', impressions: [], tags: [], svgPath: '', normalizedViewBox: part.viewBox.join(' '), anchorPoints: null }
    try {
      const svg = partSvg({ viewBox: part.viewBox, geometry: withPartType(applyShape(part.geometry, shape), partType, !!kind.sides) }), defined = definePart(entry, svg)
      if (hasStorage()) await addUserPart(await openDatabase(), entry, svg)
      addCatalogPart(defined)
      setLabel(null); setMessage(`「${name}」を図鑑に登録しました。${hasStorage() ? '' : 'ブラウザでは、再読み込みすると消えます。'}`)
    } catch (e) { setMessage(`登録に失敗しました。${e instanceof Error ? e.message : String(e)}`) }
    finally { setBusy(false) }
  }

  const face = layer && place(updateLayer(character, layer.id, { shape }), lookup)
  const listed = kind ? reshapable.filter(p => p.partType === kind.partType) : reshapable
  return (
    <div className="flex h-dvh flex-col bg-background">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b px-3">
        <Button asChild variant="ghost" size="icon-sm"><Link to={layer ? `/chara-creator/${chara}` : '/'} aria-label={layer ? '反映せずに戻る' : 'プロジェクト一覧へ'} title={layer ? '反映せずに戻る' : 'プロジェクト一覧へ'}><ChevronLeft /></Link></Button>
        <h1 className="shrink-0 text-sm font-semibold">シェイプエディター</h1>
        {message && <p role="status" className="truncate text-xs text-muted-foreground">{message}</p>}
        <div className="ml-auto flex shrink-0 items-center gap-2">
          {label === null
            ? <Button variant="outline" size="sm" disabled={!base} onClick={() => setLabel('')}><BookPlus />図鑑に登録</Button>
            : <form className="flex gap-1" onSubmit={e => { e.preventDefault(); void register() }}>
                <input autoFocus aria-label="パーツの名前" placeholder="パーツの名前" maxLength={50} value={label} onChange={e => setLabel(e.target.value)} className="h-8 w-40 border px-2 text-xs" />
                <Button size="sm" disabled={!label.trim() || busy}>登録</Button>
                <Button type="button" variant="ghost" size="sm" onClick={() => setLabel(null)}>やめる</Button>
              </form>}
          {layer && <Button size="sm" onClick={() => void apply()}><Check />キャラに反映</Button>}
        </div>
      </header>
      {part && kind && base ? (
        <main className="grid min-h-0 flex-1 grid-cols-[240px_minmax(0,1fr)_200px]">
          <ShapeControls kind={kind} base={base} viewBox={part.viewBox} editing={editing} className="min-h-0 overflow-y-auto border-r bg-background" />
          <div className="flex min-h-0 flex-col gap-2 bg-muted/40 p-4">
            <ShapeCanvas part={part} kind={kind} base={base} color={layer?.color} showPoints={showPoints} />
            <div className="flex justify-center gap-1">
              <Button variant="outline" size="icon-sm" aria-label="元に戻す" title="元に戻す（Ctrl+Z）" disabled={!past.length} onClick={undo}><Undo2 /></Button>
              <Button variant="outline" size="icon-sm" aria-label="やり直す" title="やり直す（Ctrl+Shift+Z）" disabled={!future.length} onClick={redo}><Redo2 /></Button>
              <Button variant={showPoints ? 'secondary' : 'outline'} size="sm" aria-pressed={showPoints} onClick={() => setShowPoints(v => !v)}><CircleDot />制御点</Button>
            </div>
          </div>
          <aside className="min-h-0 overflow-y-auto border-l p-3">
            {face ? <>
              <h2 className="mb-2 text-[11px] font-semibold text-muted-foreground">顔での見え方</h2>
              <svg aria-label="顔のプレビュー" viewBox="130 130 340 340" className="w-full border bg-white">
                {face.map(p => <g key={p.key} transform={transformAttr(p.abs, p.part)}><Part part={p.part} scope={`face-${p.key}`} /></g>)}
              </svg>
            </> : <>
              <nav aria-label="部位" className="mb-3 flex gap-1">
                {shapeKinds.map(k => { const first = reshapable.find(p => p.partType === k.partType); return <button key={k.partType} disabled={!first} aria-current={k.partType === kind?.partType} onClick={() => first && setParams({ part: first.id })} className={cn('flex-1 py-1 text-xs text-muted-foreground hover:bg-muted disabled:opacity-40', k.partType === kind?.partType && 'bg-secondary font-semibold text-foreground')}>{k.label}</button> })}
              </nav>
              <h2 className="mb-2 text-[11px] font-semibold text-muted-foreground">元にする{kind?.label ?? 'パーツ'}</h2>
              <div className="flex flex-col gap-2">
                {listed.map(p => <button key={p.id} onClick={() => setParams({ part: p.id })} aria-pressed={p.id === partId} className={cn('border p-2 text-left text-[11px] hover:bg-muted', p.id === partId && 'border-violet-400 bg-violet-50')}><Thumbnail part={p} scope={`source-${p.id}`} className="h-20 w-full" />{p.label}</button>)}
              </div>
            </>}
          </aside>
        </main>
      ) : <p className="p-6 text-sm text-muted-foreground">このパーツには制御点がないため、形を編集できません。</p>}
    </div>
  )
}
