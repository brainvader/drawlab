import { ChevronLeft, Download, ImageDown } from 'lucide-react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { useCreator } from '@/store/creator'

export type SaveState = 'saved' | 'saving' | 'unsaved' | 'error' | 'memory'
const saveLabel: Record<SaveState, string> = { saved: '自動保存済み', saving: '保存中…', unsaved: '未保存の変更', error: '保存に失敗しました', memory: 'ブラウザでは保存されません' }

export function TopBar({ saveState, onExportSvg, onExportPng }: { saveState: SaveState; onExportSvg: () => void; onExportPng: () => void }) {
  const { name, rename, character } = useCreator()
  const empty = !character.layers.length
  return (
    <header className="flex h-14 shrink-0 items-center gap-3 border-b bg-background px-3">
      <Button asChild variant="ghost" size="icon-sm" aria-label="プロジェクト一覧へ" title="プロジェクト一覧へ"><Link to="/"><ChevronLeft /></Link></Button>
      <span className="text-[10px] tracking-widest text-muted-foreground">キャラクリエイター</span>
      <span className="h-5 w-px bg-border" />
      <div className="flex min-w-0 flex-col">
        <input aria-label="キャラクター名" value={name} maxLength={100} placeholder="名称未設定" onChange={e => rename(e.target.value)} className="w-56 bg-transparent text-sm font-semibold outline-none" />
        <span className={saveState === 'error' ? 'text-[10px] text-destructive' : 'text-[10px] text-muted-foreground'}>{saveLabel[saveState]}</span>
      </div>
      <div className="ml-auto flex gap-2">
        <Button variant="outline" size="sm" disabled={empty} onClick={onExportSvg}><Download />SVG</Button>
        <Button size="sm" disabled={empty} onClick={onExportPng}><ImageDown />PNG</Button>
      </div>
    </header>
  )
}
