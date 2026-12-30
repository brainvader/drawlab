import { invoke, isTauri } from '@tauri-apps/api/core'
import { definePart } from '../core/part'
import { addCatalogPart, removeCatalogPart } from '../store/creator'
import { openDatabase } from './db'
import { sync } from './sync'
import type { SyncPost, SyncResult } from './sync'

/** The login or token was not accepted. */
export class SyncAuthError extends Error {}

async function send(body: string): Promise<[number, string]> {
  if (isTauri()) return invoke<[number, string]>('sync_post', { body })
  // An expired login is answered with a redirect to the login page, which only a page load can follow.
  const res = await fetch('/api/sync', { method: 'POST', headers: { 'content-type': 'application/json' }, body, redirect: 'manual' })
  return [res.type === 'opaqueredirect' ? 401 : res.status, await res.text()]
}

const post: SyncPost = async req => {
  const [status, text] = await send(JSON.stringify(req))
  if ((status >= 300 && status < 400) || status === 401 || status === 403) throw new SyncAuthError()
  let body: unknown
  try { body = JSON.parse(text) } catch { throw new Error(`サーバーから返事がありません（${status}）`) }
  if (status !== 200) throw new Error((body as { error?: string }).error ?? `サーバーのエラー（${status}）`)
  return body as Awaited<ReturnType<SyncPost>>
}

/** Syncs with the server and brings the loaded parts catalog up to date. */
export async function syncNow(): Promise<SyncResult> {
  const result = await sync(await openDatabase(), post)
  for (const { kind, id, body } of result.received) {
    if (kind !== 'part') continue
    if (body === null) { removeCatalogPart(id); continue }
    const { entry, svg } = JSON.parse(body)
    try { addCatalogPart(definePart(entry, svg)) } catch (e) { console.error(`Failed to load part ${id}`, e) }
  }
  return result
}

export const syncReady = () => isTauri() ? invoke<boolean>('sync_ready') : Promise.resolve(true)
export const configureSync = (clientId: string, clientSecret: string) => invoke<void>('sync_configure', { clientId, clientSecret })
