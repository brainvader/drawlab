import { listUserParts, putUserPart } from './catalog'
import type { CatalogEntry } from './catalog'
import type { Sql } from './db'

/** One changed character or registered part. body is JSON text, or null once deleted. */
export interface SyncItem { kind: 'character' | 'part'; id: string; body: string | null; changedAt: string }
export interface SyncRequest { cursor: number; items: SyncItem[] }
export interface SyncResponse { store: string; cursor: number; more: boolean; items: SyncItem[] }
export type SyncPost = (req: SyncRequest) => Promise<SyncResponse>

/** `tooLarge` lists items the server cannot hold; they stay on this device only. */
export interface SyncResult { sent: number; received: SyncItem[]; tooLarge: string[] }

interface Mark { kind: SyncItem['kind']; id: string; changed_at: string; deleted: number }
interface CharacterBody { name: string; data: unknown; createdAt: string; updatedAt: string }
interface PartBody { entry: CatalogEntry; svg: string }

// The server's limits: MAX_BODY and MAX_ITEMS in server/src/request.rs.
const maxBody = 1_900_000, maxItems = 50, maxRequest = 4_000_000
const bytes = (s: string) => new TextEncoder().encode(s).length

async function readBody(db: Sql, m: Mark): Promise<string | null> {
  if (m.deleted) return null
  if (m.kind === 'character') {
    const [r] = await db.select<{ name: string; data: string; created_at: string; updated_at: string }>('SELECT * FROM characters WHERE id = ?', [m.id])
    return r ? JSON.stringify({ name: r.name, data: JSON.parse(r.data), createdAt: r.created_at, updatedAt: r.updated_at } satisfies CharacterBody) : null
  }
  const part = (await listUserParts(db)).find(p => p.entry.id === m.id)
  return part ? JSON.stringify(part satisfies PartBody) : null
}

/** Takes over a change from another device, unless this one has a newer change of its own. Returns whether it did. */
async function apply(db: Sql, i: SyncItem): Promise<boolean> {
  const [local] = await db.select<Mark>('SELECT * FROM sync_items WHERE kind = ? AND id = ?', [i.kind, i.id])
  if (local && local.changed_at >= i.changedAt) return false
  if (i.kind === 'character') {
    if (i.body === null) await db.execute('DELETE FROM characters WHERE id = ?', [i.id])
    else {
      const b = JSON.parse(i.body) as CharacterBody
      await db.execute(
        'INSERT INTO characters (id, name, data, created_at, updated_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name, data = excluded.data, created_at = excluded.created_at, updated_at = excluded.updated_at',
        [i.id, b.name, JSON.stringify(b.data), b.createdAt, b.updatedAt],
      )
    }
  } else if (i.body === null) await db.execute('DELETE FROM parts WHERE id = ? AND svg IS NOT NULL', [i.id])
  else { const b = JSON.parse(i.body) as PartBody; await putUserPart(db, b.entry, b.svg) }
  // The write above was marked as a change made here; it is the other device's.
  await db.execute(
    'INSERT INTO sync_items (kind, id, changed_at, deleted, dirty) VALUES (?, ?, ?, ?, 0) ON CONFLICT(kind, id) DO UPDATE SET changed_at = excluded.changed_at, dirty = 0',
    [i.kind, i.id, i.changedAt, i.body === null ? 1 : 0],
  )
  return true
}

const setState = (db: Sql, key: string, value: string) =>
  db.execute('INSERT INTO sync_state (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', [key, value])

/** Sends every change made here and takes over every change made elsewhere. The newer change of an item wins. */
export async function sync(db: Sql, post: SyncPost): Promise<SyncResult> {
  const state = new Map((await db.select<{ key: string; value: string }>('SELECT * FROM sync_state')).map(r => [r.key, r.value]))
  let cursor = Number(state.get('cursor') ?? 0), store = state.get('store')
  const received = new Map<string, SyncItem>(), sent = new Set<string>(), tooLarge = new Set<string>()
  const key = (i: { kind: string; id: string }) => `${i.kind}/${i.id}`

  for (;;) {
    const items: SyncItem[] = []
    let size = 0, left = false
    for (const m of await db.select<Mark>('SELECT * FROM sync_items WHERE dirty = 1 ORDER BY changed_at')) {
      if (tooLarge.has(key(m))) continue
      if (items.length === maxItems) { left = true; break }
      const body = await readBody(db, m), n = body === null ? 0 : bytes(body)
      if (n > maxBody) { tooLarge.add(key(m)); continue }
      if (items.length && size + n > maxRequest) { left = true; break }
      size += n; items.push({ kind: m.kind, id: m.id, body, changedAt: m.changed_at })
    }
    const res = await post({ cursor, items })
    if (store !== undefined && res.store !== store) {
      // Another server: it has seen nothing from here, and its cursor starts over.
      store = res.store; cursor = 0
      await db.execute('UPDATE sync_items SET dirty = 1')
      await setState(db, 'cursor', '0'); await setState(db, 'store', store)
      continue
    }
    // Something edited again while the request was under way has a newer changed_at, and stays to be sent.
    for (const i of items) { await db.execute('UPDATE sync_items SET dirty = 0 WHERE kind = ? AND id = ? AND changed_at = ?', [i.kind, i.id, i.changedAt]); sent.add(key(i)) }
    for (const i of res.items) if (await apply(db, i)) received.set(key(i), i)
    cursor = res.cursor; store = res.store
    await setState(db, 'cursor', String(cursor)); await setState(db, 'store', store)
    if (!left && !res.more) return { sent: sent.size, received: [...received.values()], tooLarge: [...tooLarge] }
  }
}
