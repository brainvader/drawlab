import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Dices, Monitor, Plus, Trash2 } from 'lucide-react'
import { FaceView, faceArea } from '@/components/FaceView'
import { SyncButton } from '@/components/SyncButton'
import { parseCharacter, uid } from '@/core/character'
import type { Character } from '@/core/character'
import { confirmDanger } from '@/lib/confirm'
import { deleteCharacter, listCharacters, loadCharacter } from '@/storage/characters'
import type { CharacterSummary } from '@/storage/characters'
import { hasStorage, openDatabase } from '@/storage/db'

interface Card extends CharacterSummary { character: Character | null }

/** Phone home: start a face from the gacha or from nothing, or open a saved one. */
export function MobileHomePage() {
  const navigate = useNavigate()
  const [cards, setCards] = useState<Card[] | null>(hasStorage() ? null : [])
  const refresh = async () => {
    const db = await openDatabase()
    setCards(await Promise.all((await listCharacters(db)).map(async c => {
      const rec = await loadCharacter(db, c.id)
      try { return { ...c, character: rec ? parseCharacter(rec.data) : null } } catch { return { ...c, character: null } }
    })))
  }
  useEffect(() => { if (hasStorage()) void refresh() }, [])
  const remove = async (c: Card) => {
    if (!await confirmDanger(`「${c.name}」を削除しますか？元に戻せません。`, '削除の確認')) return
    await deleteCharacter(await openDatabase(), c.id)
    await refresh()
  }

  return (
    <div className="min-h-dvh bg-background pb-8">
      <header className="flex h-12 items-center border-b px-4">
        <h1 className="font-[Playfair_Display_Variable] text-lg font-semibold">DrawLab</h1>
        <Link to="/" className="ml-auto flex items-center gap-1 text-[11px] text-muted-foreground"><Monitor className="size-3.5" />PC向けの画面</Link>
      </header>
      <div className="grid grid-cols-2 gap-3 p-4">
        <button onClick={() => navigate(`/m/${uid()}?gacha=1`)} className="flex h-24 flex-col items-center justify-center gap-1 bg-foreground text-background active:opacity-80">
          <Dices className="size-7" /><span className="text-sm font-semibold">ガチャで作る</span>
        </button>
        <button onClick={() => navigate(`/m/${uid()}`)} className="flex h-24 flex-col items-center justify-center gap-1 border active:bg-muted">
          <Plus className="size-7" /><span className="text-sm">白紙から</span>
        </button>
      </div>
      <div className="flex items-center justify-between pr-2 pb-2 pl-4"><h2 className="shrink-0 text-xs text-muted-foreground">保存した顔</h2><SyncButton onSynced={refresh} /></div>
      <div className="grid grid-cols-2 gap-3 px-4">
        {cards?.map(c => (
          <div key={c.id} className="relative border">
            <Link to={`/m/${c.id}`} className="block">
              <div className="aspect-square bg-muted/40">{c.character && <FaceView character={c.character} scope={`m-${c.id}`} viewBox={faceArea} className="size-full" />}</div>
              <p className="truncate border-t px-2 py-1.5 text-xs font-semibold">{c.name}</p>
            </Link>
            <button aria-label={`${c.name}を削除`} onClick={() => void remove(c)} className="absolute top-1 right-1 p-1.5 text-muted-foreground"><Trash2 className="size-4" /></button>
          </div>
        ))}
      </div>
      {cards?.length === 0 && <p className="px-4 text-xs text-muted-foreground">まだありません。ガチャで1つ作ってみましょう。</p>}
    </div>
  )
}
