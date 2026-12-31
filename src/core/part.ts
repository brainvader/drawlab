import { importSvg } from './import'
import type { VectorNode, ViewBox } from './import'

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

/** A catalog entry with its geometry. The SVG stays the source of truth for coordinates and data-point values. */
export interface PartDefinition extends Omit<CatalogEntry, 'svgPath' | 'normalizedViewBox' | 'anchorPoints'> {
  viewBox: ViewBox
  geometry: VectorNode[]
}

/** 'hair' fits both the front and the back slot. Part types and their catalog category names (docs/agent-workflow.md §2), in the order they are listed. */
export const partTypes = [
  { partType: 'outline', category: '輪郭' }, { partType: 'hair-front', category: '前髪' }, { partType: 'hair-back', category: '後ろ髪' }, { partType: 'hair', category: '髪' }, { partType: 'eyebrow', category: '眉' },
  { partType: 'eye', category: '目' }, { partType: 'nose', category: '鼻' }, { partType: 'mouth', category: '口' },
] as const
export const categoryOf = (partType: string) => partTypes.find(t => t.partType === partType)?.category ?? partType

/** Parts matching every space-separated word in their label, description, impressions, tags, category or id. A leading # is optional. */
export function searchParts<T extends Omit<PartDefinition, 'viewBox' | 'geometry'>>(parts: T[], query: string): T[] {
  const words = query.normalize('NFKC').toLowerCase().split(/\s+/).map(w => w.replace(/^#/, '')).filter(Boolean)
  if (!words.length) return parts
  return parts.filter(p => {
    const text = [p.label, p.desc, p.category, p.id, ...p.impressions, ...p.tags].join(' ').normalize('NFKC').toLowerCase()
    return words.every(w => text.includes(w))
  })
}

const find = (nodes: VectorNode[], key: string): string | undefined => {
  for (const n of nodes) { const v = n.attributes[key] ?? find(n.children, key); if (v !== undefined) return v }
}

export function definePart(entry: CatalogEntry, svg: string): PartDefinition {
  const { viewBox, geometry } = importSvg(svg)
  if (viewBox.join(' ') !== entry.normalizedViewBox.trim().split(/[\s,]+/).map(Number).join(' ')) throw new Error(`${entry.id}: カタログのviewBox（${entry.normalizedViewBox}）とSVGのviewBox（${viewBox.join(' ')}）が一致しません。`)
  const partType = find(geometry, 'data-part')
  if (partType !== entry.partType) throw new Error(`${entry.id}: カタログのpartType（${entry.partType}）とSVGのdata-part（${partType ?? 'なし'}）が一致しません。`)
  const { svgPath: _path, normalizedViewBox: _box, anchorPoints: _anchors, ...meta } = entry
  return { ...meta, viewBox, geometry }
}

// Catalog svgPath values are repo-relative ("src/assets/..."); glob keys are relative to this file.
const bundled = import.meta.glob<string>('../assets/parts/*/*.svg', { query: '?raw', import: 'default', eager: true })

export function bundledParts(entries: CatalogEntry[]): PartDefinition[] {
  return entries.map(e => {
    const svg = bundled[e.svgPath.replace(/^src\//, '../')]
    if (svg === undefined) throw new Error(`${e.id}: ${e.svgPath} が同梱されていません。`)
    return definePart(e, svg)
  })
}
