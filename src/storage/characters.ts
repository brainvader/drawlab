import type { Sql } from './db'

export interface CharacterRecord {
  id: string
  name: string
  // Typed by src/core/character.ts once the core model lands; storage only round-trips JSON.
  data: unknown
  createdAt: string
  updatedAt: string
}
export type CharacterSummary = Pick<CharacterRecord, 'id' | 'name' | 'updatedAt'>

interface CharacterRow { id: string; name: string; data: string; created_at: string; updated_at: string }

export async function saveCharacter(db: Sql, c: Pick<CharacterRecord, 'id' | 'name' | 'data'>): Promise<void> {
  await db.execute(
    "INSERT INTO characters (id, name, data) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name, data = excluded.data, updated_at = datetime('now')",
    [c.id, c.name, JSON.stringify(c.data)],
  )
}

export async function loadCharacter(db: Sql, id: string): Promise<CharacterRecord | null> {
  const [row] = await db.select<CharacterRow>('SELECT * FROM characters WHERE id = ?', [id])
  return row ? { id: row.id, name: row.name, data: JSON.parse(row.data), createdAt: row.created_at, updatedAt: row.updated_at } : null
}

export async function listCharacters(db: Sql): Promise<CharacterSummary[]> {
  const rows = await db.select<CharacterRow>('SELECT id, name, updated_at FROM characters ORDER BY updated_at DESC, id')
  return rows.map(r => ({ id: r.id, name: r.name, updatedAt: r.updated_at }))
}

export async function deleteCharacter(db: Sql, id: string): Promise<void> {
  await db.execute('DELETE FROM characters WHERE id = ?', [id])
}
