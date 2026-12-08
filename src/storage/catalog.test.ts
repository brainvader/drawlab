import { describe, it, expect } from 'vitest'
import catalog from '../data/parts-catalog.json'
import { memoryDb } from './memoryDb'
import { addUserPart, listUserParts, seedCatalog, listParts } from './catalog'
import type { CatalogEntry } from './catalog'

describe('パーツカタログをDBに用意する', () => {
  it('空のDBにparts-catalog.jsonの全パーツが登録される', async () => {
    const db = memoryDb()
    expect(await seedCatalog(db, catalog as CatalogEntry[])).toBe(catalog.length)
    expect(await listParts(db)).toEqual([...catalog].sort((a, b) => a.id.localeCompare(b.id)))
  })

  it('登録済みのパーツは重ねて登録せず、カタログに増えたパーツだけを追加する', async () => {
    const db = memoryDb()
    await seedCatalog(db, (catalog as CatalogEntry[]).slice(0, 2))
    expect(await seedCatalog(db, catalog as CatalogEntry[])).toBe(catalog.length - 2)
    expect(await seedCatalog(db, catalog as CatalogEntry[])).toBe(0)
    expect(await listParts(db)).toHaveLength(catalog.length)
  })

  it('アプリで登録したパーツだけがSVGつきで読み戻せる', async () => {
    const db = memoryDb(), entry = { ...(catalog as CatalogEntry[])[0], id: 'eye-u0001', svgPath: '' }
    await seedCatalog(db, catalog as CatalogEntry[])
    await addUserPart(db, entry, '<svg/>')
    expect(await listUserParts(db)).toEqual([{ entry, svg: '<svg/>' }])
  })

  it('配列のフィールド（印象・タグ）と接続点が元の形で読み戻せる', async () => {
    const db = memoryDb()
    await seedCatalog(db, catalog as CatalogEntry[])
    const [first] = await listParts(db)
    expect(first.impressions).toEqual(['やさしい'])
    expect(first.tags).toEqual(['#基本', '#標準'])
    expect(first.anchorPoints).toEqual({ primary: null, secondary: null })
  })
})
