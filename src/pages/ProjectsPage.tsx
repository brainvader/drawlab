import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { isTauri } from '@tauri-apps/api/core'
import { BookOpen, Plus, Spline, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SyncButton } from '@/components/SyncButton'
import { Part } from '@/components/Vector'
import { parseCharacter, uid } from '@/core/character'
import type { Character } from '@/core/character'
import { place, transformAttr } from '@/core/render'
import { faceTemplate } from '@/core/template'
import { hasStorage, openDatabase } from '@/storage/db'
import { deleteCharacter, listCharacters, loadCharacter } from '@/storage/characters'
import type { CharacterSummary } from '@/storage/characters'
import { lookupFor } from '@/store/creator'
import { confirmDanger } from '@/lib/confirm'

interface Card extends CharacterSummary { character: Character | null }

function Preview({ character }: { character: Character }) {
  return (
    <svg viewBox={`0 0 ${faceTemplate.width} ${faceTemplate.height}`} className="size-full">
      {place(character, lookupFor(character)).map(p => <g key={p.key} transform={transformAttr(p.abs, p.part)}><Part part={p.part} scope={`preview-${p.key}`} /></g>)}
    </svg>
  )
}

export function ProjectsPage() {
  const navigate = useNavigate()
  const [cards, setCards] = useState<Card[] | null>(hasStorage() ? null : [])
  const [error, setError] = useState<string | null>(null)

  const refresh = async () => {
    try {
      const db = await openDatabase()
      const list = await listCharacters(db)
      setCards(await Promise.all(list.map(async c => {
        const rec = await loadCharacter(db, c.id)
        try { return { ...c, character: rec ? parseCharacter(rec.data) : null } } catch { return { ...c, character: null } }
      })))
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); setCards([]) }
  }
  useEffect(() => { if (hasStorage()) void refresh() }, [])
  // A phone opening the web version gets the phone screens.
  useEffect(() => { if (!isTauri() && window.matchMedia?.('(max-width: 640px)').matches) navigate('/m', { replace: true }) }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const remove = async (c: Card) => {
    if (!await confirmDanger(`「${c.name}」を削除しますか？元に戻せません。`, '削除の確認')) return
    await deleteCharacter(await openDatabase(), c.id)
    await refresh()
  }

  return (
    <div className="min-h-dvh bg-background">
      <header className="flex h-14 items-center gap-4 border-b px-6">
        <span className="font-[Playfair_Display_Variable] text-xl font-semibold">DrawLab</span>
        <nav className="ml-auto flex gap-1">
          <SyncButton onSynced={refresh} />
          <Button asChild variant="ghost" size="sm"><Link to="/catalog"><BookOpen />パーツ図鑑</Link></Button>
          <Button asChild variant="ghost" size="sm"><Link to="/shape-editor"><Spline />シェイプエディター</Link></Button>
        </nav>
      </header>
      <main className="mx-auto max-w-5xl px-6 py-8">
        <h1 className="mb-6 text-lg font-semibold">プロジェクト</h1>
        {!hasStorage() && <p className="mb-4 text-xs text-muted-foreground">この環境では保存できないため、キャラクターは保存されません。</p>}
        {error && <p className="mb-4 text-xs text-destructive">一覧の読み込みに失敗しました。{error}</p>}
        <div className="grid grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-4">
          <button onClick={() => navigate(`/chara-creator/${uid()}`)} className="flex aspect-[4/5] flex-col items-center justify-center gap-2 border border-dashed text-sm text-muted-foreground hover:bg-muted">
            <Plus className="size-6" />新規作成
          </button>
          {cards?.map(c => (
            <div key={c.id} className="group relative flex aspect-[4/5] flex-col border hover:border-foreground/40">
              <Link to={`/chara-creator/${c.id}`} className="flex min-h-0 flex-1 flex-col">
                <div className="min-h-0 flex-1 bg-muted/40 p-2">{c.character && <Preview character={c.character} />}</div>
                <div className="border-t px-3 py-2"><p className="truncate text-sm font-semibold">{c.name}</p><p className="text-[10px] text-muted-foreground">{c.updatedAt} 更新</p></div>
              </Link>
              <Button variant="ghost" size="icon-xs" aria-label={`${c.name}を削除`} className="absolute top-1 right-1 opacity-0 group-hover:opacity-100" onClick={() => void remove(c)}><Trash2 /></Button>
            </div>
          ))}
        </div>
        {cards === null && <p className="mt-4 text-xs text-muted-foreground">読み込み中…</p>}
      </main>
    </div>
  )
}
