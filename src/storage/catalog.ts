import type { Sql } from './db'

/** One entry of src/data/parts-catalog.json (schema: docs/agent-workflow.md §3). */
export interface CatalogEntry {
  id: string
  label: string
  category: string
  partType: string
  side: string | null
  difficulty: number
  desc: string
  impressions: string[]
  tags: string[]
  svgPath: string
  normalizedViewBox: string
  anchorPoints: unknown
}

interface PartRow {
  id: string; label: string; category: string; part_type: string; side: string | null; difficulty: number; description: string
  impressions: string; tags: string; svg_path: string; normalized_view_box: string; anchor_points: string | null
}

/** Registers the bundled catalog into an empty parts table. Returns how many parts were inserted. */
export async function seedCatalog(db: Sql, entries: CatalogEntry[]): Promise<number> {
  const [{ count }] = await db.select<{ count: number }>('SELECT COUNT(*) AS count FROM parts')
  if (count > 0) return 0
  for (const e of entries) {
    await db.execute(
      'INSERT INTO parts (id, label, category, part_type, side, difficulty, description, impressions, tags, svg_path, normalized_view_box, anchor_points) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [e.id, e.label, e.category, e.partType, e.side, e.difficulty, e.desc, JSON.stringify(e.impressions), JSON.stringify(e.tags), e.svgPath, e.normalizedViewBox, e.anchorPoints == null ? null : JSON.stringify(e.anchorPoints)],
    )
  }
  return entries.length
}

export async function listParts(db: Sql): Promise<CatalogEntry[]> {
  const rows = await db.select<PartRow>('SELECT * FROM parts ORDER BY id')
  return rows.map(r => ({
    id: r.id, label: r.label, category: r.category, partType: r.part_type, side: r.side, difficulty: r.difficulty, desc: r.description,
    impressions: JSON.parse(r.impressions), tags: JSON.parse(r.tags), svgPath: r.svg_path, normalizedViewBox: r.normalized_view_box,
    anchorPoints: r.anchor_points == null ? null : JSON.parse(r.anchor_points),
  }))
}
