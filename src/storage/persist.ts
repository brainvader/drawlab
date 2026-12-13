import { useCreator } from '@/store/creator'
import { saveCharacter } from './characters'
import { openDatabase } from './db'

/** Writes the character open in the creator to SQLite. */
export async function persistCreator() {
  const s = useCreator.getState()
  await saveCharacter(await openDatabase(), { id: s.charaId!, name: s.name.trim() || '名称未設定', data: s.character })
}
