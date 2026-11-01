import { useRef } from 'react'
import { Ban, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Thumbnail } from '@/components/Vector'
import { importSvg } from '@/core/import'
import { uid } from '@/core/character'
import type { CustomPart } from '@/core/character'
import { slotSpec } from '@/core/template'
import { catalogParts, useCreator } from '@/store/creator'
import { railLabel } from './CategoryRail'
import { cn } from '@/lib/utils'

interface Card { id: string; label: string; part: CustomPart | (typeof catalogParts)[number]; custom: boolean }

export function PartsPanel({ onMessage }: { onMessage: (text: string, error?: boolean) => void }) {
  const { activeSlot, character, choosePart, addFree, addCustomParts, select, selected } = useCreator()
  const input = useRef<HTMLInputElement>(null)
  const free = activeSlot === 'free'
  const accepts = free ? null : slotSpec(activeSlot).accepts
  const current = free ? null : character.layers.find(l => l.slot === activeSlot)
  const cards: Card[] = [
    ...catalogParts.filter(p => !accepts || accepts.includes(p.partType)).map(p => ({ id: p.id, label: p.label, part: p, custom: false })),
    ...character.customParts.filter(p => !accepts || accepts.includes(p.partType)).map(p => ({ id: p.id, label: p.label, part: p, custom: true })),
  ]

  const importFiles = async (files: File[]) => {
    const parts: CustomPart[] = [], notes: string[] = []
    for (const file of files) {
      try {
        if (file.size > 5 * 1024 * 1024) throw new Error('SVGは5MB以下にしてください。')
        const { viewBox, geometry, warnings } = importSvg(await file.text())
        parts.push({ id: uid(), label: file.name.replace(/\.svg$/i, ''), partType: accepts?.[0] ?? 'free', viewBox, geometry })
        notes.push(...warnings)
      } catch (e) { notes.push(`${file.name}: ${e instanceof Error ? e.message : '読み込みに失敗しました。'}`) }
    }
    if (parts.length) addCustomParts(free ? parts : parts.slice(0, 1), activeSlot)
    onMessage(`${parts.length}個のSVGを取り込みました。${[...new Set(notes)].join(' ')}`, notes.length > 0)
  }

  return (
    <aside className="flex min-h-0 flex-col border-r bg-background">
      <div className="flex items-center justify-between border-b px-4 py-3">
        <h2 className="text-sm font-semibold">{railLabel(activeSlot)}</h2>
        <Button variant="outline" size="xs" onClick={() => input.current?.click()}><Upload />SVGを取り込む</Button>
        <input ref={input} type="file" accept=".svg,image/svg+xml" multiple={free} hidden aria-label="SVGファイル選択" onChange={e => { void importFiles([...e.target.files ?? []]); e.target.value = '' }} />
      </div>
      <div className="grid min-h-0 grid-cols-2 content-start gap-2 overflow-y-auto p-3">
        {!free && (
          <button onClick={() => choosePart(activeSlot, null)} className={cn('flex aspect-square flex-col items-center justify-center gap-1 border text-[11px] text-muted-foreground hover:bg-muted', !current && 'border-violet-400 bg-violet-50')}>
            <Ban className="size-5" />なし
          </button>
        )}
        {cards.map(c => (
          <button key={c.id} title={c.label} onClick={() => free ? addFree(c.id) : choosePart(activeSlot, c.id)}
            className={cn('flex aspect-square flex-col items-stretch border p-2 text-left hover:bg-muted', current?.partId === c.id && 'border-violet-400 bg-violet-50')}>
            <Thumbnail part={c.part} scope={`card-${c.id}`} className="min-h-0 flex-1" />
            <span className="mt-1 truncate text-[11px]">{c.label}</span>
            <span className="text-[9px] text-muted-foreground">{c.custom ? '取り込み' : c.id}</span>
          </button>
        ))}
        {!cards.length && <p className="col-span-2 py-6 text-center text-xs leading-6 text-muted-foreground">この部位のパーツはまだありません。<br />SVGを取り込んで使えます。</p>}
      </div>
      {free && character.layers.some(l => l.slot === 'free') && (
        <div className="border-t p-3">
          <h3 className="mb-2 text-[11px] font-semibold text-muted-foreground">配置中</h3>
          <ul className="flex flex-col gap-1">
            {character.layers.filter(l => l.slot === 'free').map(l => {
              const label = catalogParts.find(p => p.id === l.partId)?.label ?? character.customParts.find(p => p.id === l.partId)?.label ?? l.partId
              return <li key={l.id}><button onClick={() => select(l.id)} className={cn('w-full truncate px-2 py-1 text-left text-xs hover:bg-muted', selected === l.id && 'bg-secondary font-semibold')}>{label}</button></li>
            })}
          </ul>
        </div>
      )}
    </aside>
  )
}
