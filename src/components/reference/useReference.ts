import { useEffect, useRef, useState } from 'react'
import { initialPlacement } from '@/core/reference'
import type { Placement } from '@/core/reference'
import { hasStorage, openDatabase } from '@/storage/db'
import { persistCreator } from '@/storage/persist'
import { deletePhoto, loadPhoto, savePhoto, savePlacement } from '@/storage/references'
import type { ReferencePhoto } from '@/storage/references'
import { useCreator } from '@/store/creator'

const maxSide = 1600

/** Shrinks a photo to what the canvas can use. */
async function readPhoto(file: File): Promise<ReferencePhoto> {
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error('この画像は読み込めませんでした。JPEGかPNGで試してください。') })
  const k = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height)), canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * k); canvas.height = Math.round(bitmap.height * k)
  const g = canvas.getContext('2d')!
  g.fillStyle = 'white'; g.fillRect(0, 0, canvas.width, canvas.height)
  g.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return { image: canvas.toDataURL('image/jpeg', .85), placement: initialPlacement(canvas.width, canvas.height) }
}

/** The reference photo of the character open in the creator, kept on this device. */
export function useReference() {
  const id = useCreator(s => s.charaId)
  const [photo, setPhoto] = useState<ReferencePhoto | null>(null)
  const [moving, setMoving] = useState(false)
  const [error, setError] = useState('')
  const pending = useRef<{ timer: ReturnType<typeof setTimeout>; save: () => void } | null>(null)
  const flush = () => { if (pending.current) { clearTimeout(pending.current.timer); pending.current.save(); pending.current = null } }

  useEffect(() => {
    let cancelled = false
    setPhoto(null); setMoving(false); setError('')
    if (id && hasStorage()) void openDatabase().then(db => loadPhoto(db, id)).then(p => { if (!cancelled) setPhoto(p) }, () => {})
    return () => { cancelled = true; flush() }
  }, [id])

  const add = async (file: File) => {
    setError('')
    try {
      const next = await readPhoto(file)
      flush(); setPhoto(next); setMoving(true)
      // Saved with its character, which may be a new one with no changes yet.
      if (id && hasStorage()) { await persistCreator(); await savePhoto(await openDatabase(), id, next) }
    } catch (e) { setError(e instanceof Error ? e.message : String(e)) }
  }
  const place = (change: Partial<Placement>) => {
    if (!photo || !id) return
    const placement = { ...photo.placement, ...change }
    setPhoto({ ...photo, placement })
    if (!hasStorage()) return
    if (pending.current) clearTimeout(pending.current.timer)
    const save = () => void openDatabase().then(db => savePlacement(db, id, placement))
    pending.current = { save, timer: setTimeout(flush, 400) }
  }
  const remove = async () => {
    if (pending.current) { clearTimeout(pending.current.timer); pending.current = null }
    setPhoto(null); setMoving(false)
    if (id && hasStorage()) await deletePhoto(await openDatabase(), id)
  }

  // A copied picture can be pasted straight onto the canvas.
  const latest = useRef(add)
  latest.current = add
  useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      const file = [...e.clipboardData?.files ?? []].find(f => f.type.startsWith('image/'))
      if (file) { e.preventDefault(); void latest.current(file) }
    }
    window.addEventListener('paste', paste)
    return () => window.removeEventListener('paste', paste)
  }, [])

  return { photo, moving, setMoving, error, add, place, remove }
}
export type Reference = ReturnType<typeof useReference>
