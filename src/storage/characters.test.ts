import { describe, it, expect } from 'vitest'
import { memoryDb } from './memoryDb'
import { saveCharacter, loadCharacter, listCharacters, deleteCharacter } from './characters'

describe('キャラクターを保存・読み込みする', () => {
  it('保存したキャラクターのデータがそのまま読み戻せる', async () => {
    const db = memoryDb()
    const data = { template: 'face', layers: [{ slot: 'eye', partId: 'eye-0001' }] }
    await saveCharacter(db, { id: 'sachi', name: 'さち', data })
    expect(await loadCharacter(db, 'sachi')).toMatchObject({ id: 'sachi', name: 'さち', data })
  })

  it('同じIDで保存すると上書きされ、作成日時は変わらない', async () => {
    const db = memoryDb()
    await saveCharacter(db, { id: 'sachi', name: 'さち', data: { v: 1 } })
    const before = await loadCharacter(db, 'sachi')
    await saveCharacter(db, { id: 'sachi', name: 'サチ', data: { v: 2 } })
    expect(await loadCharacter(db, 'sachi')).toMatchObject({ name: 'サチ', data: { v: 2 }, createdAt: before!.createdAt })
    expect(await listCharacters(db)).toHaveLength(1)
  })

  it('一覧にはIDと名前と更新日時が並び、削除すると消える', async () => {
    const db = memoryDb()
    await saveCharacter(db, { id: 'a', name: 'A', data: {} })
    await saveCharacter(db, { id: 'b', name: 'B', data: {} })
    expect((await listCharacters(db)).map(c => c.id).sort()).toEqual(['a', 'b'])
    expect(Object.keys((await listCharacters(db))[0]).sort()).toEqual(['id', 'name', 'updatedAt'])
    await deleteCharacter(db, 'a')
    expect(await loadCharacter(db, 'a')).toBeNull()
    expect(await listCharacters(db)).toHaveLength(1)
  })
})
