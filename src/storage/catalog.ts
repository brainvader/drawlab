import type { Sql } from './db'
import type { CatalogEntry } from '../core/part'

export type { CatalogEntry }

interface PartRow {
  id: string; label: string; category: string; part_type: string; side: string | null; difficulty: number; description: string
  impressions: string; tags: string; svg_path: string; normalized_view_box: string; anchor_points: string | null; svg: string | null
}

/** Registers bundled catalog parts the DB does not have yet. Existing rows are left as they are. Returns how many parts were inserted. */
export async function seedCatalog(db: Sql, entries: CatalogEntry[]): Promise<number> {
  const known = new Set((await db.select<{ id: string }>('SELECT id FROM parts')).map(r => r.id))
  const missing = entries.filter(e => !known.has(e.id))
  for (const e of missing) {
    await insertPart(db, e, null)
  }
  return missing.length
}

async function insertPart(db: Sql, e: CatalogEntry, svg: string | null) {
  await db.execute(
    'INSERT INTO parts (id, label, category, part_type, side, difficulty, description, impressions, tags, svg_path, normalized_view_box, anchor_points, svg) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    [e.id, e.label, e.category, e.partType, e.side, e.difficulty, e.desc, JSON.stringify(e.impressions), JSON.stringify(e.tags), e.svgPath, e.normalizedViewBox, e.anchorPoints == null ? null : JSON.stringify(e.anchorPoints), svg],
  )
}

const toEntry = (r: PartRow): CatalogEntry => ({
  id: r.id, label: r.label, category: r.category, partType: r.part_type, side: r.side, difficulty: r.difficulty, desc: r.description,
  impressions: JSON.parse(r.impressions), tags: JSON.parse(r.tags), svgPath: r.svg_path, normalizedViewBox: r.normalized_view_box,
  anchorPoints: r.anchor_points == null ? null : JSON.parse(r.anchor_points),
})

export async function listParts(db: Sql): Promise<CatalogEntry[]> {
  return (await db.select<PartRow>('SELECT * FROM parts ORDER BY id')).map(toEntry)
}

/** Parts registered in the app, with their SVG source. */
export async function listUserParts(db: Sql): Promise<{ entry: CatalogEntry; svg: string }[]> {
  return (await db.select<PartRow>('SELECT * FROM parts WHERE svg IS NOT NULL ORDER BY id')).map(r => ({ entry: toEntry(r), svg: r.svg! }))
}

/** Changes the catalog information of a registered part; its SVG stays as registered. */
export async function updateUserPart(db: Sql, e: CatalogEntry): Promise<void> {
  await db.execute(
    'UPDATE parts SET label = ?, category = ?, part_type = ?, difficulty = ?, description = ?, impressions = ?, tags = ? WHERE id = ? AND svg IS NOT NULL',
    [e.label, e.category, e.partType, e.difficulty, e.desc, JSON.stringify(e.impressions), JSON.stringify(e.tags), e.id],
  )
}

export async function deleteUserPart(db: Sql, id: string): Promise<void> {
  await db.execute('DELETE FROM parts WHERE id = ? AND svg IS NOT NULL', [id])
}

/** Stores a part registered on another device, replacing this device's copy. A bundled part is never replaced. */
export async function putUserPart(db: Sql, e: CatalogEntry, svg: string): Promise<void> {
  await db.execute('DELETE FROM parts WHERE id = ? AND svg IS NOT NULL', [e.id])
  if (!(await db.select('SELECT id FROM parts WHERE id = ?', [e.id])).length) await insertPart(db, e, svg)
}

export const addUserPart = (db: Sql, entry: CatalogEntry, svg: string): Promise<void> => insertPart(db, entry, svg)
