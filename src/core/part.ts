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
