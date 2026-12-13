import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { isTauri } from '@tauri-apps/api/core'
import { ChevronLeft, Pencil, Plus, Search, Spline, Trash2, UserPlus, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Thumbnail } from '@/components/Vector'
import { PartFormDialog } from '@/components/catalog/PartFormDialog'
import { parseCharacter, uid } from '@/core/character'
import { partTypes, searchParts } from '@/core/part'
import type { PartDefinition } from '@/core/part'
import { readPoints } from '@/core/shape'
import { deleteUserPart } from '@/storage/catalog'
import { listCharacters, loadCharacter } from '@/storage/characters'
import { openDatabase } from '@/storage/db'
import { catalogParts, isUserPart, removeCatalogPart, useCreator } from '@/store/creator'
import { confirmDanger } from '@/lib/confirm'
import { cn } from '@/lib/utils'

type Tab = 'all' | string

/** Names of the saved characters (and the one open in the creator) that use a part. */
async function usersOf(partId: string): Promise<string[]> {
  const names = new Set<string>(), open = useCreator.getState()
  if (open.charaId && open.character.layers.some(l => l.partId === partId)) names.add(open.name.trim() || '名称未設定')
  if (isTauri()) {
    const db = await openDatabase()
    for (const c of await listCharacters(db)) {
      if (c.id === open.charaId) continue
      try { if (parseCharacter((await loadCharacter(db, c.id))?.data).layers.some(l => l.partId === partId)) names.add(c.name) } catch { /* unreadable characters cannot use it */ }
    }
  }
  return [...names]
}

const Stars = ({ n }: { n: number }) => <span aria-label={`難しさ${n}`} className="tracking-tighter text-amber-500">{'★'.repeat(n)}<span className="text-muted-foreground/40">{'★'.repeat(5 - n)}</span></span>

export function CatalogPage() {
  const navigate = useNavigate()
  const { charaId, name: charaName } = useCreator()
  const [, refresh] = useState(0)
  const [tab, setTab] = useState<Tab>('all')
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [form, setForm] = useState<null | 'new' | PartDefinition>(null)
  const [message, setMessage] = useState('')

  const parts = catalogParts
  const shown = useMemo(() => searchParts(parts.filter(p => tab === 'all' || p.partType === tab), query), [parts, tab, query, parts.length]) // eslint-disable-line react-hooks/exhaustive-deps
  const selected = parts.find(p => p.id === selectedId) ?? null
  const counts = (t: Tab) => t === 'all' ? parts.length : parts.filter(p => p.partType === t).length

  const remove = async (p: PartDefinition) => {
    const users = await usersOf(p.id)
    const note = users.length ? `\n\n${users.map(n => `「${n}」`).join('')}で使われています。削除すると、そのキャラクターからこのパーツが消えます。` : ''
    if (!await confirmDanger(`「${p.label}」を図鑑から削除しますか？元に戻せません。${note}`, 'パーツの削除')) return
    try {
      if (isTauri()) await deleteUserPart(await openDatabase(), p.id)
      removeCatalogPart(p.id); setSelectedId(null); setMessage(`「${p.label}」を削除しました。`); refresh(n => n + 1)
    } catch (e) { setMessage(`削除できませんでした。${e instanceof Error ? e.message : String(e)}`) }
  }

  return (
    <div className="flex h-dvh flex-col bg-background">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b px-3">
        <Button asChild variant="ghost" size="icon-sm"><Link to="/" aria-label="プロジェクト一覧へ" title="プロジェクト一覧へ"><ChevronLeft /></Link></Button>
        <h1 className="shrink-0 text-sm font-semibold">パーツ図鑑</h1>
        <label className="ml-4 flex h-8 w-80 items-center gap-2 border px-2 focus-within:border-ring">
          <Search className="size-3.5 text-muted-foreground" />
          <input aria-label="パーツを検索" placeholder="例：クール　#たれ目　猫目" value={query} onChange={e => setQuery(e.target.value)} className="min-w-0 flex-1 bg-transparent text-xs outline-none" />
          {query && <button aria-label="検索をクリア" onClick={() => setQuery('')}><X className="size-3.5 text-muted-foreground" /></button>}
        </label>
        {message && <p role="status" className="truncate text-xs text-muted-foreground">{message}</p>}
        <Button size="sm" className="ml-auto" onClick={() => setForm('new')}><Plus />パーツを登録</Button>
      </header>
      <main className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex min-h-0 flex-col">
          <nav aria-label="部位" className="flex gap-1 border-b px-3 py-2">
            {(['all', ...partTypes.map(t => t.partType)] as Tab[]).map(t => (
              <button key={t} aria-current={tab === t} onClick={() => setTab(t)} className={cn('px-3 py-1 text-xs text-muted-foreground hover:bg-muted', tab === t && 'bg-secondary font-semibold text-foreground')}>
                {t === 'all' ? 'すべて' : partTypes.find(x => x.partType === t)!.category}<span className="ml-1 text-[10px] text-muted-foreground">{counts(t)}</span>
              </button>
            ))}
          </nav>
          <div className="grid min-h-0 grid-cols-[repeat(auto-fill,minmax(150px,1fr))] content-start gap-3 overflow-y-auto p-4">
            {shown.map(p => (
              <button key={p.id} onClick={() => setSelectedId(p.id)} aria-pressed={p.id === selectedId} className={cn('flex flex-col border p-2 text-left hover:bg-muted', p.id === selectedId && 'border-violet-400 bg-violet-50')}>
                <Thumbnail part={p} scope={`zukan-${p.id}`} className="h-24 w-full" />
                <span className="mt-2 truncate text-xs font-semibold">{p.label}</span>
                <span className="flex items-center justify-between text-[10px] text-muted-foreground"><span>{p.category}{isUserPart(p.id) && '・登録'}</span><Stars n={p.difficulty} /></span>
              </button>
            ))}
            {!shown.length && <p className="col-span-full py-10 text-center text-xs text-muted-foreground">見つかりませんでした。</p>}
          </div>
        </div>
        <aside className="min-h-0 overflow-y-auto border-l">
          {selected ? (
            <div className="flex flex-col gap-3 p-4">
              <div className="flex h-44 items-center justify-center border bg-muted/30 p-3"><Thumbnail part={selected} scope="zukan-detail" className="size-full" /></div>
              <div>
                <p className="text-[10px] text-muted-foreground">{selected.category}・{selected.id}</p>
                <h2 className="text-base font-semibold">{selected.label}</h2>
                <p className="mt-1 text-[11px] text-muted-foreground">描く難しさ <Stars n={selected.difficulty} /></p>
              </div>
              {selected.desc && <p className="text-xs leading-6">{selected.desc}</p>}
              {!!(selected.impressions.length + selected.tags.length) && <div className="flex flex-wrap gap-1">
                {[...selected.impressions, ...selected.tags].map(t => <button key={t} title={`「${t}」で検索`} onClick={() => { setTab('all'); setQuery(t) }} className={cn('border px-2 py-0.5 text-[11px] hover:bg-muted', t.startsWith('#') ? 'text-violet-700' : 'text-amber-700')}>{t}</button>)}
              </div>}
              <div className="flex flex-col gap-1.5">
                {charaId && <Button size="sm" onClick={() => navigate(`/chara-creator/${charaId}?use=${selected.id}`)}><UserPlus />「{charaName.trim() || '名称未設定'}」で使う</Button>}
                <Button size="sm" variant={charaId ? 'outline' : 'default'} onClick={() => navigate(`/chara-creator/${uid()}?use=${selected.id}`)}><UserPlus />新しいキャラで使う</Button>
                {readPoints(selected.geometry) && <Button size="sm" variant="outline" onClick={() => navigate(`/shape-editor?part=${selected.id}`)}><Spline />シェイプエディターで編集</Button>}
                {isUserPart(selected.id) && <div className="grid grid-cols-2 gap-1.5">
                  <Button size="sm" variant="outline" onClick={() => setForm(selected)}><Pencil />情報を編集</Button>
                  <Button size="sm" variant="outline" className="text-destructive" onClick={() => void remove(selected)}><Trash2 />削除</Button>
                </div>}
              </div>
            </div>
          ) : <p className="p-6 text-center text-xs leading-6 text-muted-foreground">パーツを選ぶと、<br />詳しい情報が見られます。</p>}
        </aside>
      </main>
      {form && <PartFormDialog part={form === 'new' ? undefined : form} defaultPartType={tab === 'all' ? 'eye' : tab} onClose={() => setForm(null)}
        onSaved={p => { setForm(null); setSelectedId(p.id); setTab(p.partType); setQuery(''); setMessage(form === 'new' ? `「${p.label}」を登録しました。${isTauri() ? '' : 'ブラウザでは、再読み込みすると消えます。'}` : `「${p.label}」の情報を保存しました。`); refresh(n => n + 1) }} />}
    </div>
  )
}
