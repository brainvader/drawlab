import { useState } from 'react'
import { isTauri } from '@tauri-apps/api/core'
import { RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { hasStorage } from '@/storage/db'
import { SyncAuthError, configureSync, syncNow, syncReady } from '@/storage/syncClient'

const field = 'h-8 border bg-transparent px-2 text-xs outline-none focus:border-foreground'

/** Exchanges characters and registered parts with the other devices. The desktop app asks for its token the first time. */
export function SyncButton({ onSynced }: { onSynced: () => void | Promise<void> }) {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [login, setLogin] = useState(false)
  const [asking, setAsking] = useState(false)
  if (!hasStorage()) return null

  const run = async () => {
    setBusy(true); setMessage(''); setLogin(false)
    try {
      if (!await syncReady()) { setAsking(true); return }
      const r = await syncNow()
      await onSynced()
      const done = r.sent || r.received.length ? `同期しました（送信${r.sent}・受信${r.received.length}）` : '最新です'
      setMessage(r.tooLarge.length ? `${done}。大きすぎて送れないものが${r.tooLarge.length}件あります` : done)
    } catch (e) {
      if (!(e instanceof SyncAuthError)) setMessage(`同期できませんでした。${e instanceof Error ? e.message : String(e)}`)
      else if (isTauri()) { setMessage('トークンが受け付けられませんでした。入力し直してください。'); setAsking(true) }
      else { setMessage('ログインが切れています。'); setLogin(true) }
    } finally { setBusy(false) }
  }

  return (
    <div className="flex items-center gap-2">
      <span role="status" className="text-[11px] text-muted-foreground">{message}{login && <button className="ml-1 underline" onClick={() => location.reload()}>ログインする</button>}</span>
      <Button variant="ghost" size="sm" disabled={busy} onClick={() => void run()}><RefreshCw className={busy ? 'animate-spin' : ''} />同期</Button>
      {asking && (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-black/30">
          <form role="dialog" aria-label="同期の設定" className="flex w-96 flex-col gap-3 border bg-background p-5 shadow-lg" onSubmit={e => {
            e.preventDefault()
            const f = new FormData(e.currentTarget)
            void configureSync(String(f.get('id')), String(f.get('secret'))).then(() => { setAsking(false); return run() }, err => setMessage(`設定を保存できませんでした。${String(err)}`))
          }}>
            <h2 className="text-sm font-semibold">同期の設定</h2>
            <p className="text-xs text-muted-foreground">Cloudflare Access のサービストークンを入れてください。このPCの資格情報に保存されます。</p>
            <label className="flex flex-col gap-1 text-xs">Client ID<input name="id" required autoComplete="off" className={field} /></label>
            <label className="flex flex-col gap-1 text-xs">Client Secret<input name="secret" type="password" required autoComplete="off" className={field} /></label>
            <div className="flex justify-end gap-2"><Button type="button" variant="ghost" size="sm" onClick={() => setAsking(false)}>やめる</Button><Button type="submit" size="sm">保存して同期</Button></div>
          </form>
        </div>
      )}
    </div>
  )
}
