import { useEffect, useState } from 'react'
import { useParams, useSearchParams } from 'react-router'
import { isTauri } from '@tauri-apps/api/core'
import { Check, TriangleAlert, X } from 'lucide-react'
import { CategoryRail } from '@/components/editor/CategoryRail'
import { PartsPanel } from '@/components/editor/PartsPanel'
import { CharaPreview } from '@/components/editor/CharaPreview'
import { ParamsPanel } from '@/components/editor/ParamsPanel'
import { TopBar } from '@/components/editor/TopBar'
import type { SaveState } from '@/components/editor/TopBar'
import { emptyCharacter, parseCharacter } from '@/core/character'
import { place, toAbsolute } from '@/core/render'
import { exportPng, exportSvg } from '@/core/export'
import { openDatabase } from '@/storage/db'
import { persistCreator as persist } from '@/storage/persist'
import { loadCharacter } from '@/storage/characters'
import { faceTemplate } from '@/core/template'
import { emptyShape, isEmptyShape, movePoint, readPoints, shapedPoints } from '@/core/shape'
import { catalogParts, lookupFor, useCreator } from '@/store/creator'
import { saveFile } from '@/lib/saveFile'

export function CharaCreatorPage() {
  const { charaId } = useParams()
  const [params, setParams] = useSearchParams()
  const [ready, setReady] = useState(false)
  const [saveState, setSaveState] = useState<SaveState>(isTauri() ? 'saved' : 'memory')
  const [message, setMessage] = useState<{ text: string; error?: boolean } | null>(null)
  const notify = (text: string, error?: boolean) => setMessage({ text, error })

  useEffect(() => {
    // Coming back from the shape editor: keep the open character and its undo history.
    if (useCreator.getState().charaId === charaId) { setReady(true); return }
    let cancelled = false
    setReady(false)
    void (async () => {
      let name = '', character = emptyCharacter()
      if (isTauri()) {
        try { const rec = await loadCharacter(await openDatabase(), charaId!); if (rec) { name = rec.name; character = parseCharacter(rec.data) } }
        catch (e) { notify(`読み込みに失敗しました。${e instanceof Error ? e.message : ''}`, true) }
      }
      if (!cancelled) { useCreator.getState().load(charaId!, name, character); setReady(true) }
    })()
    return () => { cancelled = true }
  }, [charaId])

  // Opened from the parts library with ?use=<partId>: put that part in the first slot that takes it.
  const use = params.get('use')
  useEffect(() => {
    if (!ready || !use) return
    const s = useCreator.getState(), part = catalogParts.find(p => p.id === use), slot = part && faceTemplate.slots.find(x => x.accepts.includes(part.partType))
    if (slot) { s.choosePart(slot.slot, part.id); s.setActiveSlot(slot.slot) }
    else if (part) s.addFree(part.id)
    setParams({}, { replace: true })
  }, [ready, use]) // eslint-disable-line react-hooks/exhaustive-deps

  // Autosave: every change is written to SQLite shortly after editing pauses, and flushed when leaving the screen.
  useEffect(() => {
    if (!ready || !isTauri()) return
    let timer: ReturnType<typeof setTimeout> | undefined, pending = false
    const flush = async () => {
      pending = false; setSaveState('saving')
      try { await persist(); setSaveState('saved') } catch { setSaveState('error') }
    }
    const unsubscribe = useCreator.subscribe((s, prev) => {
      if (s.character === prev.character && s.name === prev.name) return
      pending = true; setSaveState('unsaved'); clearTimeout(timer); timer = setTimeout(flush, 600)
    })
    return () => { unsubscribe(); clearTimeout(timer); if (pending) void persist() }
  }, [ready])

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (/INPUT|TEXTAREA/.test((e.target as HTMLElement).tagName)) return
      const s = useCreator.getState(), l = s.character.layers.find(l => l.id === s.selected)
      if ((e.ctrlKey || e.metaKey) && /^[zy]$/i.test(e.key)) { e.preventDefault(); if (e.key.toLowerCase() === 'y' || e.shiftKey) s.redo(); else s.undo(); return }
      // While a shape is edited, Esc and the arrow keys act on its control points.
      const shaped = s.shaping ? s.character.layers.find(l => l.id === s.shaping) : undefined
      if (shaped) {
        if (e.key === 'Escape') { if (s.shapePoint) s.selectPoint(null); else s.setShaping(null) }
        const part = lookupFor(s.character)(shaped.partId), read = part && readPoints(part.geometry)
        if (read && s.shapePoint && e.key.startsWith('Arrow')) {
          e.preventDefault()
          // Right moves right on screen even when the edited copy is drawn flipped.
          const n = e.shiftKey ? 5 : 1, dx = toAbsolute(shaped, part).flipX ? -1 : 1, shape = shaped.shape ?? emptyShape(), [x, y] = shapedPoints(read.points, shape)[s.shapePoint]
          const next = movePoint(read.kind, read.points, shape, s.shapePoint, [x + dx * (e.key === 'ArrowRight' ? n : e.key === 'ArrowLeft' ? -n : 0), y + (e.key === 'ArrowDown' ? n : e.key === 'ArrowUp' ? -n : 0)], part.viewBox)
          s.update(shaped.id, { shape: isEmptyShape(next) ? undefined : next }, `nudge:${s.shapePoint}`)
        }
        return
      }
      if (e.key === 'Escape') s.select(null)
      if (l && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); s.remove(l.id) }
      if (l && !l.locked && e.key.startsWith('Arrow')) {
        e.preventDefault()
        const n = e.shiftKey ? 10 : 1, t = l.transform
        s.transform(l.id, { x: t.x + (e.key === 'ArrowRight' ? n : e.key === 'ArrowLeft' ? -n : 0), y: t.y + (e.key === 'ArrowDown' ? n : e.key === 'ArrowUp' ? -n : 0) }, `nudge:${l.id}`)
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])

  const filename = () => useCreator.getState().name.replace(/[\\/:*?"<>|]/g, '_').trim() || 'character'
  const placed = () => { const c = useCreator.getState().character; return place(c, lookupFor(c)) }
  const exportAs = async (kind: 'svg' | 'png') => {
    try {
      const ok = kind === 'svg'
        ? await saveFile(exportSvg(placed()), `${filename()}.svg`, { name: 'SVG', extensions: ['svg'] })
        : await saveFile(await exportPng(placed()), `${filename()}.png`, { name: 'PNG', extensions: ['png'] })
      if (ok) notify(kind === 'svg' ? 'SVGを書き出しました（背景透過）。' : 'PNGを書き出しました（白背景・1200×1200px）。')
    } catch (e) { notify(`書き出しに失敗しました。${e instanceof Error ? e.message : String(e)}`, true) }
  }

  return (
    <div className="flex h-dvh min-h-[640px] min-w-[1000px] flex-col bg-background">
      <TopBar saveState={saveState} onExportSvg={() => void exportAs('svg')} onExportPng={() => void exportAs('png')} />
      {ready && <main className="grid min-h-0 flex-1 grid-cols-[auto_240px_minmax(400px,1fr)_260px]">
        <CategoryRail />
        <PartsPanel onMessage={notify} />
        <CharaPreview />
        <ParamsPanel />
      </main>}
      {message && (
        <div role="status" className={`fixed bottom-20 left-1/2 z-10 flex max-w-xl -translate-x-1/2 items-center gap-3 border bg-background px-4 py-3 text-xs shadow-lg ${message.error ? 'text-amber-700' : ''}`}>
          {message.error ? <TriangleAlert className="size-4 shrink-0" /> : <Check className="size-4 shrink-0" />}
          <span className="leading-5">{message.text}</span>
          <button aria-label="通知を閉じる" onClick={() => setMessage(null)}><X className="size-4" /></button>
        </div>
      )}
    </div>
  )
}
