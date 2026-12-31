import { describe, it, expect } from 'vitest'
import { initialPlacement } from '../core/reference'
import { deleteCharacter, saveCharacter } from './characters'
import { memoryDb } from './memoryDb'
import { loadPhoto, savePhoto, savePlacement } from './references'
import { sync } from './sync'

describe('参考写真の保存', () => {
  it('位置だけの変更も残り、同期では送られず、キャラクターを消すと一緒に消える', async () => {
    const db = memoryDb(), placement = initialPlacement(800, 1000)
    await saveCharacter(db, { id: 'a', name: 'A', data: {} })
    await savePhoto(db, 'a', { image: 'data:photo', placement })
    await savePlacement(db, 'a', { ...placement, x: 10 })
    expect(await loadPhoto(db, 'a')).toEqual({ image: 'data:photo', placement: { ...placement, x: 10 } })
    let sent = ''
    await sync(db, async req => { sent += JSON.stringify(req); return { store: 's', cursor: 0, more: false, items: [] } })
    expect(sent).toContain('"a"'); expect(sent).not.toContain('data:photo')
    await deleteCharacter(db, 'a')
    expect(await loadPhoto(db, 'a')).toBeNull()
  })
})
