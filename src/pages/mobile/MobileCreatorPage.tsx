import { useEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { ChevronLeft, Dices, Lock, LockOpen, Redo2, Undo2 } from 'lucide-react'
import { FaceView, faceArea } from '@/components/FaceView'
import { ReferenceBar } from '@/components/reference/ReferenceBar'
import { ReferenceLayer } from '@/components/reference/ReferenceLayer'
import { useReference } from '@/components/reference/useReference'
import { Thumbnail } from '@/components/Vector'
import { emptyCharacter, parseCharacter } from '@/core/character'
import { hairColors, hairSlots, irisColors, rollCharacter } from '@/core/gacha'
import { resize } from '@/core/render'
import { kindFor, readPoints } from '@/core/shape'
import { faceTemplate, slotSpec } from '@/core/template'
import type { Slot } from '@/core/template'
import { catalogParts, lookupFor, useCreator } from '@/store/creator'
import { loadCharacter } from '@/storage/characters'
import { hasStorage, openDatabase } from '@/storage/db'
import { persistCreator } from '@/storage/persist'

const locksKey = 'drawlab.m.locks'
const loadLocks = () => { try { return new Set<Slot>(JSON.parse(localStorage.getItem(locksKey) ?? '[]')) } catch { return new Set<Slot>() } }
// Slots a catalog part fits.
const slots = faceTemplate.slots.filter(s => catalogParts.some(p => s.accepts.includes(p.partType))).map(s => s.slot)
const centerX = faceTemplate.width / 2

interface Gesture { ids: number[]; start: Map<number, [number, number]>; transform: { x: number; y: number; scaleX: number; scaleY: number; rotation: number }; mirrored: boolean }

/** Phone creator: roll faces with the gacha, lock the parts worth keeping, pick parts and shapes, and nudge with fingers. */
export function MobileCreatorPage() {
  const { charaId } = useParams()
  const [params, setParams] = useSearchParams()
  const [ready, setReady] = useState(false)
  const [active, setActive] = useState<Slot>(slots.includes('eye') ? 'eye' : slots[0])
  const [locks, setLocks] = useState(loadLocks)
  const s = useCreator()
  const reference = useReference()
  const svg = useRef<SVGSVGElement>(null)
  const gesture = useRef<Gesture | null>(null)
  const pointers = useRef(new Map<number, [number, number]>())

  useEffect(() => { localStorage.setItem(locksKey, JSON.stringify([...locks])) }, [locks])
  useEffect(() => {
    let cancelled = false
    setReady(false)
    void (async () => {
      let name = '', character = emptyCharacter()
      if (hasStorage()) {
        try { const rec = await loadCharacter(await openDatabase(), charaId!); if (rec) { name = rec.name; character = parseCharacter(rec.data) } } catch { /* a new face */ }
      }
      if (params.get('gacha')) { character = rollCharacter(character, catalogParts, new Set()); setParams({}, { replace: true }) }
      if (!cancelled) { useCreator.getState().load(charaId!, name || '名称未設定', character); setReady(true) }
    })()
    return () => { cancelled = true }
  }, [charaId]) // eslint-disable-line react-hooks/exhaustive-deps

  // Autosave shortly after each change, and on leaving the screen.
  useEffect(() => {
    if (!ready || !hasStorage()) return
    let timer: ReturnType<typeof setTimeout> | undefined, pending = false
    const flush = () => { pending = false; void persistCreator() }
    const unsubscribe = useCreator.subscribe((n, p) => {
      if (n.character === p.character && n.name === p.name) return
      pending = true; clearTimeout(timer); timer = setTimeout(flush, 600)
    })
    return () => { unsubscribe(); clearTimeout(timer); if (pending) flush() }
  }, [ready])

  const layer = s.character.layers.find(l => l.slot === active)
  const part = layer && lookupFor(s.character)(layer.partId)
  const read = part && readPoints(part.geometry)
  const kind = layer && read && kindFor(catalogParts.find(p => p.id === layer.partId)?.partType)
  const gacha = () => useCreator.setState(st => ({ character: rollCharacter(st.character, catalogParts, locks), past: [...st.past.slice(-99), st.character], future: [], mergeKey: null }))
  // Front and back hair change color together.
  const hairColor = (fill: string) => { s.breakMerge(); for (const l of s.character.layers) if (hairSlots.includes(l.slot as Slot)) s.update(l.id, { color: { ...l.color, fill } }, 'hair-color'); s.breakMerge() }
  const toggleLock = (slot: Slot) => setLocks(l => { const n = new Set(l); if (n.has(slot)) n.delete(slot); else n.add(slot); return n })

  // Fingers on the face move the part of the chosen slot: one drags it, two pinch to resize and twist to turn. For a
  // pair (eyes, brows), a gesture on the right half acts on the mirrored side, so the motion is flipped.
  const toCanvas = (x: number, y: number): [number, number] => { const p = new DOMPoint(x, y).matrixTransform(svg.current!.getScreenCTM()!.inverse()); return [p.x, p.y] }
  const begin = () => {
    if (!layer) return
    const ids = [...pointers.current.keys()].slice(0, 2), pts = ids.map(id => pointers.current.get(id)!)
    const cx = pts.reduce((a, p) => a + p[0], 0) / pts.length
    gesture.current = { ids, start: new Map(ids.map(id => [id, pointers.current.get(id)!])), transform: { ...layer.transform }, mirrored: !!slotSpec(active).pair && cx > centerX }
  }
  const down = (e: ReactPointerEvent<SVGSVGElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    pointers.current.set(e.pointerId, toCanvas(e.clientX, e.clientY))
    begin()
  }
  const move = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!pointers.current.has(e.pointerId)) return
    pointers.current.set(e.pointerId, toCanvas(e.clientX, e.clientY))
    const g = gesture.current
    if (!g || !layer || !part) return
    const sign = g.mirrored ? -1 : 1, [a, b] = g.ids.map(id => pointers.current.get(id)), [a0, b0] = g.ids.map(id => g.start.get(id))
    if (!a || !a0) return
    if (!b || !b0) { s.transform(layer.id, { x: g.transform.x + (a[0] - a0[0]) * sign, y: g.transform.y + a[1] - a0[1] }, 'drag'); return }
    const d0 = Math.hypot(b0[0] - a0[0], b0[1] - a0[1]), d = Math.hypot(b[0] - a[0], b[1] - a[1])
    const turn = (Math.atan2(b[1] - a[1], b[0] - a[0]) - Math.atan2(b0[1] - a0[1], b0[0] - a0[0])) * 180 / Math.PI
    const k = Math.max(.3 / g.transform.scaleX, Math.min(3 / g.transform.scaleX, d / Math.max(1, d0)))
    s.transform(layer.id, { ...resize(layer, part, g.transform, g.transform.scaleX * k, g.transform.scaleY * k), rotation: g.transform.rotation + turn * sign }, 'drag')
  }
  const up = (e: ReactPointerEvent<SVGSVGElement>) => {
    pointers.current.delete(e.pointerId)
    // Lifting one of two fingers continues as a drag from where things are now.
    if (pointers.current.size) begin(); else { gesture.current = null; s.breakMerge() }
  }

  if (!ready) return <div className="p-4 text-xs text-muted-foreground">読み込み中…</div>
  return (
    <div className="flex h-dvh flex-col bg-background">
      <header className="flex h-12 shrink-0 items-center gap-1 border-b px-1">
        <Link to="/m" aria-label="一覧へ" className="p-2"><ChevronLeft className="size-5" /></Link>
        <input aria-label="名前" value={s.name} onChange={e => s.rename(e.target.value)} className="min-w-0 flex-1 bg-transparent px-1 text-sm font-semibold outline-none" />
        <button aria-label="元に戻す" disabled={!s.past.length} onClick={s.undo} className="p-2 disabled:opacity-30"><Undo2 className="size-5" /></button>
        <button aria-label="やり直す" disabled={!s.future.length} onClick={s.redo} className="p-2 disabled:opacity-30"><Redo2 className="size-5" /></button>
      </header>
      <div className="relative min-h-0 flex-1 bg-muted/30">
        <FaceView ref={svg} character={s.character} scope="m-edit" viewBox={faceArea} aria-label="顔" className="size-full touch-none"
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onContextMenu={e => e.preventDefault()}>
          <ReferenceLayer reference={reference} />
        </FaceView>
        <ReferenceBar reference={reference} className="absolute top-2 left-2" />
        {(layer || reference.moving) && <p className="pointer-events-none absolute bottom-1 left-0 w-full text-center text-[10px] text-muted-foreground">指1本で{reference.moving ? '写真' : slotSpec(active).label}を動かす・2本で大きさと傾き</p>}
      </div>
      <div className="shrink-0 border-t">
        <div className="flex items-center gap-2 px-3 pt-3">
          <button onClick={gacha} className="flex h-11 flex-1 items-center justify-center gap-2 bg-foreground text-sm font-semibold text-background active:opacity-80"><Dices className="size-5" />ガチャ</button>
          <span className="w-24 text-[10px] leading-tight text-muted-foreground">鍵をかけた部位は残ります</span>
        </div>
        <nav aria-label="部位" className="flex gap-1.5 overflow-x-auto px-3 py-2">
          {slots.map(slot => (
            <span key={slot} className={`flex shrink-0 items-center border ${active === slot ? 'border-foreground bg-foreground/5' : ''}`}>
              <button onClick={() => setActive(slot)} className="py-1.5 pr-1 pl-3 text-xs">{slotSpec(slot).label}</button>
              <button aria-label={`${slotSpec(slot).label}に鍵`} aria-pressed={locks.has(slot)} onClick={() => toggleLock(slot)} className={`p-1.5 ${locks.has(slot) ? 'text-amber-600' : 'text-muted-foreground/60'}`}>
                {locks.has(slot) ? <Lock className="size-3.5" /> : <LockOpen className="size-3.5" />}
              </button>
            </span>
          ))}
        </nav>
        <div className="flex gap-2 overflow-x-auto px-3 pb-2">
          {catalogParts.filter(p => slotSpec(active).accepts.includes(p.partType)).map(p => (
            <button key={p.id} aria-label={p.label} aria-pressed={layer?.partId === p.id} onClick={() => s.choosePart(active, p.id)}
              className={`size-14 shrink-0 border p-1 ${layer?.partId === p.id ? 'border-foreground' : ''}`}><Thumbnail part={p} scope={`m-thumb-${p.id}`} className="size-full" /></button>
          ))}
        </div>
        {(kind || active === 'eye' || hairSlots.includes(active)) && <div className="flex gap-1.5 overflow-x-auto px-3 pb-3">
          {layer && read && part && kind && kind.presets.map(pr => (
            <button key={pr.id} onClick={() => s.update(layer.id, { shape: pr.shape(read.points, part.viewBox) })} className="shrink-0 border px-2.5 py-1 text-xs active:bg-muted">{pr.label}</button>
          ))}
          {layer && active === 'eye' && irisColors.map(c => (
            <button key={c} aria-label={`瞳の色 ${c}`} onClick={() => s.update(layer.id, { color: { ...layer.color, iris: c } })}
              className={`size-7 shrink-0 rounded-full border-2 ${layer.color?.iris === c ? 'border-foreground' : 'border-transparent'}`} style={{ background: c }} />
          ))}
          {layer && hairSlots.includes(active) && hairColors.map(c => (
            <button key={c} aria-label={`髪の色 ${c}`} onClick={() => hairColor(c)}
              className={`size-7 shrink-0 rounded-full border-2 ${layer.color?.fill === c ? 'border-foreground' : 'border-transparent'}`} style={{ background: c }} />
          ))}
        </div>}
      </div>
    </div>
  )
}
