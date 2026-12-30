import { describe, it, expect } from 'vitest'
import { deleteCharacter, loadCharacter, saveCharacter } from './characters'
import { addUserPart, listUserParts } from './catalog'
import type { CatalogEntry } from './catalog'
import { memoryDb } from './memoryDb'
import { sync } from './sync'
import type { SyncItem, SyncPost } from './sync'

/** The rules of server/src/sync.rs. */
function fakeServer(store = 'one', page = 50): SyncPost {
  const rows = new Map<string, SyncItem & { seq: number }>()
  let seq = 0
  return async ({ cursor, items }) => {
    const lost: SyncItem[] = []
    for (const i of items) {
      const k = `${i.kind}/${i.id}`, old = rows.get(k)
      if (!old || i.changedAt > old.changedAt) rows.set(k, { ...i, seq: ++seq })
      else if (old.changedAt > i.changedAt) lost.push(old)
    }
    const rest = [...rows.values()].filter(r => r.seq > cursor).sort((a, b) => a.seq - b.seq), out = rest.slice(0, page)
    return { store, cursor: out[out.length - 1]?.seq ?? cursor, more: rest.length > page, items: [...lost, ...out] }
  }
}
const tick = () => new Promise(r => setTimeout(r, 5))
const face = (name: string) => ({ id: 'a', name, data: { name } })

describe('PCとスマホの同期', () => {
  it('片方で作った顔と登録パーツがもう片方に届き、2回目は何も動かない', async () => {
    const pc = memoryDb(), phone = memoryDb(), post = fakeServer()
    const entry: CatalogEntry = { id: 'eye-u1', label: '目', category: 'eye', partType: 'eye', side: 'left', difficulty: 1, desc: '', impressions: ['x'], tags: [], svgPath: '', normalizedViewBox: '0 0 1 1', anchorPoints: null }
    await saveCharacter(phone, face('スマホ')); await addUserPart(pc, entry, '<svg/>')
    await sync(phone, post); await sync(pc, post); await sync(phone, post)
    expect(await loadCharacter(pc, 'a')).toEqual(await loadCharacter(phone, 'a'))
    expect(await listUserParts(phone)).toEqual([{ entry, svg: '<svg/>' }])
    for (const db of [pc, phone]) expect(await sync(db, post)).toEqual({ sent: 0, received: [], tooLarge: [] })
  })

  it('両方で直したら、先に同期したほうではなく新しく直したほうが両方に残る', async () => {
    const pc = memoryDb(), phone = memoryDb(), post = fakeServer()
    await saveCharacter(pc, face('最初')); await sync(pc, post); await sync(phone, post)
    await tick(); await saveCharacter(pc, face('古い'))
    await tick(); await saveCharacter(phone, face('新しい'))
    await sync(phone, post); await sync(pc, post); await sync(phone, post)
    for (const db of [pc, phone]) expect((await loadCharacter(db, 'a'))!.name).toBe('新しい')
  })

  it('削除も届く。削除のあとに直した顔は残る', async () => {
    const pc = memoryDb(), phone = memoryDb(), post = fakeServer()
    await saveCharacter(pc, face('最初')); await sync(pc, post); await sync(phone, post)
    await tick(); await deleteCharacter(pc, 'a'); await sync(pc, post); await sync(phone, post)
    expect(await loadCharacter(phone, 'a')).toBeNull()
    await tick(); await saveCharacter(phone, face('復活')); await sync(phone, post); await sync(pc, post)
    expect((await loadCharacter(pc, 'a'))!.name).toBe('復活')
  })

  it('時計が進んだ端末の変更を受け取ったあとでも、こちらの編集が勝つ', async () => {
    const pc = memoryDb(), phone = memoryDb(), post = fakeServer()
    await post({ cursor: 0, items: [{ kind: 'character', id: 'a', body: JSON.stringify({ name: '未来', data: {}, createdAt: 'x', updatedAt: 'x' }), changedAt: '2099-01-01T00:00:00.000Z' }] })
    await sync(pc, post); await saveCharacter(pc, face('こちら')); await sync(pc, post); await sync(phone, post)
    expect((await loadCharacter(phone, 'a'))!.name).toBe('こちら')
  })

  it('通信中に直した内容は、次に送られる', async () => {
    const pc = memoryDb(), phone = memoryDb(), post = fakeServer()
    await saveCharacter(pc, face('前'))
    await sync(pc, async req => { const res = await post(req); if (req.items.length) { await tick(); await saveCharacter(pc, face('後')) } return res })
    expect((await loadCharacter(pc, 'a'))!.name).toBe('後')
    await sync(pc, post); await sync(phone, post)
    expect((await loadCharacter(phone, 'a'))!.name).toBe('後')
  })

  it('件数が多くても全部届き、別のサーバーにつないだら全部送り直す', async () => {
    const pc = memoryDb(), phone = memoryDb(), one = fakeServer('one', 7), two = fakeServer('two', 7)
    for (let i = 0; i < 120; i++) await saveCharacter(pc, { ...face('x'), id: `c${i}` })
    expect((await sync(pc, one)).sent).toBe(120)
    expect((await sync(phone, one)).received).toHaveLength(120)
    expect((await sync(pc, two)).sent).toBe(120)
    expect((await sync(memoryDb(), two)).received).toHaveLength(120)
  })
})
