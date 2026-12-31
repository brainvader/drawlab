import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Upload, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Thumbnail } from '@/components/Vector'
import { partSvg } from '@/core/export'
import { importSvg } from '@/core/import'
import type { VectorNode, ViewBox } from '@/core/import'
import { categoryOf, definePart, partTypes } from '@/core/part'
import type { CatalogEntry, PartDefinition } from '@/core/part'
import type { Point } from '@/core/path'
import { kindFor, normalizePlaced, readPoints } from '@/core/shape'
import { addUserPart, updateUserPart } from '@/storage/catalog'
import { PointPicker } from './PointPicker'
import { hasStorage, openDatabase } from '@/storage/db'
import { addCatalogPart, nextPartId } from '@/store/creator'

const words = (s: string) => s.split(/[\s,、，]+/).map(w => w.trim()).filter(Boolean)
const paired = new Set(['eye', 'eyebrow'])
// Eyes need lids, iris and pupil marked in the SVG itself (docs/ContextMap.eye.html), so only these get points by clicking.
const pickable = new Set(['eyebrow', 'outline', 'nose', 'mouth'])

/** The SVG's group naming its part type, or a new one wrapping the whole drawing. */
function wrap(geometry: VectorNode[], partType: string): VectorNode[] {
  return findPartType(geometry) ? geometry : [{ type: 'g', attributes: { 'data-part': partType, ...paired.has(partType) && { 'data-side': 'left' } }, children: geometry }]
}

/** Writes control points onto the group that names the part type. */
function withPoints(geometry: VectorNode[], points: Record<string, Point>): VectorNode[] {
  let done = false
  const visit = (n: VectorNode): VectorNode => {
    if (done) return n
    if (n.attributes['data-part']) { done = true; return { ...n, attributes: { ...n.attributes, ...Object.fromEntries(Object.entries(points).map(([k, [x, y]]) => [`data-point-${k}`, `${x},${y}`])) } } }
    return { ...n, children: n.children.map(visit) }
  }
  return geometry.map(visit)
}

function findPartType(nodes: VectorNode[]): string | undefined {
  for (const n of nodes) { const v = n.attributes['data-part'] ?? findPartType(n.children); if (v) return v }
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="block"><span className="mb-1 block text-[11px] text-muted-foreground">{label}</span>{children}</label>
}
const input = 'h-8 w-full border bg-background px-2 text-xs outline-none focus:border-ring'

/** Registers a new part from an SVG file, or edits the catalog information of a registered one. */
export function PartFormDialog({ part, defaultPartType, onClose, onSaved }: { part?: PartDefinition; defaultPartType: string; onClose: () => void; onSaved: (part: PartDefinition) => void }) {
  const file = useRef<HTMLInputElement>(null)
  const [svg, setSvg] = useState<{ viewBox: ViewBox; geometry: VectorNode[]; name: string } | null>(null)
  const [partType, setPartType] = useState(part?.partType ?? defaultPartType)
  const [label, setLabel] = useState(part?.label ?? '')
  const [difficulty, setDifficulty] = useState(part?.difficulty ?? 1)
  const [desc, setDesc] = useState(part?.desc ?? '')
  const [impressions, setImpressions] = useState(part?.impressions.join('、') ?? '')
  const [tags, setTags] = useState(part?.tags.join(' ') ?? '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [placed, setPlaced] = useState<Point[]>([])

  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onClose])

  const shape = part ?? (svg && { viewBox: svg.viewBox, geometry: svg.geometry })
  const declared = svg ? findPartType(svg.geometry) : undefined
  const kind = kindFor(partType)
  // A new drawing of a reshapable part without its control points: they are placed by clicking.
  const picking = !part && !!svg && !!kind && pickable.has(partType) && !readPoints(wrap(svg.geometry, partType))
  const pickedAll = !picking || placed.length >= kind.points.filter(p => !p.optional).length

  const pick = async (f?: File) => {
    if (!f) return
    try {
      if (f.size > 5 * 1024 * 1024) throw new Error('SVGは5MB以下にしてください。')
      const { viewBox, geometry, warnings } = importSvg(await f.text())
      const found = findPartType(geometry)
      setSvg({ viewBox, geometry, name: f.name }); setPlaced([])
      if (found && partTypes.some(t => t.partType === found)) setPartType(found)
      if (!label) setLabel(f.name.replace(/\.svg$/i, ''))
      setError(warnings.join(' '))
    } catch (e) { setSvg(null); setError(e instanceof Error ? e.message : String(e)) }
  }

  const save = async () => {
    setBusy(true); setError('')
    try {
      const meta = { label: label.trim(), category: categoryOf(partType), partType, difficulty, desc: desc.trim(), impressions: words(impressions).map(w => w.replace(/^#/, '')), tags: words(tags).map(w => w.startsWith('#') ? w : `#${w}`) }
      if (part) {
        const entry: CatalogEntry = { ...part, ...meta, svgPath: '', normalizedViewBox: part.viewBox.join(' '), anchorPoints: null }
        if (hasStorage()) await updateUserPart(await openDatabase(), entry)
        const saved = { ...part, ...meta }
        addCatalogPart(saved); onSaved(saved)
        return
      }
      if (!svg) return
      // A plain SVG gets wrapped in the group that names its part type; drawn-for-one-side parts are stored as the left one.
      let geometry = wrap(svg.geometry, partType)
      if (picking && kind) geometry = withPoints(geometry, normalizePlaced(kind, Object.fromEntries(placed.map((p, i) => [kind.points[i].key, p]))))
      const entry: CatalogEntry = { id: nextPartId(partType), ...meta, side: paired.has(partType) ? 'left' : null, svgPath: '', normalizedViewBox: svg.viewBox.join(' '), anchorPoints: null }
      const source = partSvg({ viewBox: svg.viewBox, geometry }), saved = definePart(entry, source)
      if (hasStorage()) await addUserPart(await openDatabase(), entry, source)
      addCatalogPart(saved); onSaved(saved)
    } catch (e) { setError(`保存できませんでした。${e instanceof Error ? e.message : String(e)}`) }
    finally { setBusy(false) }
  }

  const mismatch = !!declared && declared !== partType
  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center bg-black/30" onPointerDown={e => { if (e.target === e.currentTarget) onClose() }}>
      <form role="dialog" aria-label={part ? 'パーツの情報を編集' : 'パーツを登録'} onSubmit={e => { e.preventDefault(); void save() }} className="flex max-h-[90dvh] w-[480px] flex-col gap-3 overflow-y-auto border bg-background p-5 shadow-lg">
        <div className="flex items-center"><h2 className="text-sm font-semibold">{part ? 'パーツの情報を編集' : 'パーツを登録'}</h2><Button type="button" variant="ghost" size="icon-xs" className="ml-auto" aria-label="閉じる" onClick={onClose}><X /></Button></div>
        <div className={`h-32 items-center justify-center border bg-muted/40 p-2 ${picking ? 'hidden' : 'flex'}`}>
          {shape ? <Thumbnail part={shape} scope="part-form" className="size-full" /> : <Button type="button" variant="outline" size="sm" onClick={() => file.current?.click()}><Upload />SVGファイルを選ぶ</Button>}
        </div>
        {picking && kind && <PointPicker kind={kind} viewBox={svg!.viewBox} geometry={svg!.geometry} placed={placed} onChange={setPlaced} />}
        {!part && <input ref={file} type="file" accept=".svg,image/svg+xml" hidden aria-label="SVGファイル選択" onChange={e => { void pick(e.target.files?.[0]); e.target.value = '' }} />}
        {!part && svg && <button type="button" className="-mt-2 self-start text-[11px] text-muted-foreground underline" onClick={() => file.current?.click()}>{svg.name} を選び直す</button>}
        <div className="grid grid-cols-[1fr_120px] gap-2">
          <Field label="名前（必須）"><input className={input} value={label} maxLength={50} onChange={e => setLabel(e.target.value)} autoFocus={!!part} /></Field>
          <Field label="部位">
            <select className={input} value={partType} disabled={!!part} onChange={e => { setPartType(e.target.value); setPlaced([]) }}>
              {partTypes.map(t => <option key={t.partType} value={t.partType}>{t.category}</option>)}
            </select>
          </Field>
        </div>
        {mismatch && <p className="-mt-1 text-[11px] text-destructive">このSVGは「{categoryOf(declared)}」のパーツとして描かれています。部位を合わせてください。</p>}
        <Field label="説明"><textarea className={`${input} h-16 py-1.5`} value={desc} maxLength={500} onChange={e => setDesc(e.target.value)} /></Field>
        <Field label="印象（読点か空白で区切る。例：やさしい、クール）"><input className={input} value={impressions} onChange={e => setImpressions(e.target.value)} /></Field>
        <Field label="タグ（空白で区切る。#は自動で付く）"><input className={input} value={tags} onChange={e => setTags(e.target.value)} /></Field>
        <Field label={`描く難しさ：${difficulty}`}><input type="range" min={1} max={5} step={1} value={difficulty} onChange={e => setDifficulty(Number(e.target.value))} className="w-full accent-violet-500" /></Field>
        {error && <p role="alert" className="text-[11px] text-amber-700">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" size="sm" onClick={onClose}>キャンセル</Button>
          <Button size="sm" disabled={busy || !label.trim() || (!part && !svg) || mismatch || !pickedAll}>{part ? '保存' : '登録する'}</Button>
        </div>
      </form>
    </div>
  )
}
