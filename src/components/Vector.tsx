import { createElement } from 'react'
import type { VectorNode } from '@/core/import'
import type { PartShape } from '@/core/render'
import { scopedAttributes } from '@/core/render'
import { applyShape } from '@/core/shape'

const propName = (key: string) => key.startsWith('data-') ? key : key.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())

export function Vector({ nodes, scope }: { nodes: VectorNode[]; scope: string }) {
  return nodes.map((n, i) => createElement(n.type, { key: i, ...Object.fromEntries(Object.entries(scopedAttributes(n.attributes, scope)).map(([k, v]) => [propName(k), v])) }, n.children.length ? <Vector nodes={n.children} scope={scope} /> : undefined))
}

/** A part drawn at its viewBox size, including anything a reshape pushed past it; place it with a transform on a parent group. */
export function Part({ part, scope }: { part: PartShape; scope: string }) {
  return <svg viewBox={part.viewBox.join(' ')} width={part.viewBox[2]} height={part.viewBox[3]} overflow="visible"><Vector nodes={part.geometry} scope={scope} /></svg>
}

/** A part scaled to fit a square thumbnail, drawn as it looks on a face (eyes clipped to their lids). */
export function Thumbnail({ part, scope, className }: { part: PartShape; scope: string; className?: string }) {
  return <svg viewBox={part.viewBox.join(' ')} className={className} overflow="visible"><Vector nodes={applyShape(part.geometry)} scope={scope} /></svg>
}
