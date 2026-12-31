import type { Placement } from '../core/reference'
import type { Sql } from './db'

/** image is a data URL. */
export interface ReferencePhoto { image: string; placement: Placement }

export async function loadPhoto(db: Sql, characterId: string): Promise<ReferencePhoto | null> {
  const [r] = await db.select<{ image: string; placement: string }>('SELECT image, placement FROM reference_photos WHERE character_id = ?', [characterId])
  return r ? { image: r.image, placement: JSON.parse(r.placement) } : null
}
export async function savePhoto(db: Sql, characterId: string, p: ReferencePhoto): Promise<void> {
  await db.execute('INSERT INTO reference_photos (character_id, image, placement) VALUES (?, ?, ?) ON CONFLICT(character_id) DO UPDATE SET image = excluded.image, placement = excluded.placement', [characterId, p.image, JSON.stringify(p.placement)])
}
export async function savePlacement(db: Sql, characterId: string, p: Placement): Promise<void> {
  await db.execute('UPDATE reference_photos SET placement = ? WHERE character_id = ?', [JSON.stringify(p), characterId])
}
export async function deletePhoto(db: Sql, characterId: string): Promise<void> {
  await db.execute('DELETE FROM reference_photos WHERE character_id = ?', [characterId])
}
