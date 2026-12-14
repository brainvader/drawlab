import type { VectorNode } from './import'
import type { PartShape, Placed } from './render'
import { scopedAttributes, transformAttr } from './render'
import { faceTemplate } from './template'

const ns = 'http://www.w3.org/2000/svg'

function appendNodes(parent: Element, nodes: VectorNode[], prefix?: string) {
  for (const node of nodes) {
    const el = document.createElementNS(ns, node.type)
    for (const [k, v] of Object.entries(prefix === undefined ? node.attributes : scopedAttributes(node.attributes, prefix))) el.setAttribute(k, v)
    appendNodes(el, node.children, prefix)
    parent.appendChild(el)
  }
}

/** A part on its own as an SVG file. */
export function partSvg(part: PartShape) {
  const root = document.createElementNS(ns, 'svg')
  root.setAttribute('viewBox', part.viewBox.join(' '))
  appendNodes(root, part.geometry)
  return new XMLSerializer().serializeToString(root)
}

/** Transparent-background SVG of the placed parts, without editor guides. */
export function exportSvg(placed: Placed[]) {
  const { width, height } = faceTemplate
  const root = document.createElementNS(ns, 'svg')
  root.setAttribute('viewBox', `0 0 ${width} ${height}`); root.setAttribute('width', String(width)); root.setAttribute('height', String(height))
  for (const p of placed) {
    const group = document.createElementNS(ns, 'g'); group.setAttribute('transform', transformAttr(p.abs, p.part))
    const inner = document.createElementNS(ns, 'svg'); inner.setAttribute('viewBox', p.part.viewBox.join(' ')); inner.setAttribute('width', String(p.part.viewBox[2])); inner.setAttribute('height', String(p.part.viewBox[3])); inner.setAttribute('overflow', 'visible')
    appendNodes(inner, p.part.geometry, p.key); group.appendChild(inner); root.appendChild(group)
  }
  return new XMLSerializer().serializeToString(root)
}

// White background: image models often render transparent PNG areas as black.
export function exportPng(placed: Placed[], scale = 2): Promise<Blob> {
  const { width, height } = faceTemplate
  const url = URL.createObjectURL(new Blob([exportSvg(placed)], { type: 'image/svg+xml' }))
  return new Promise<Blob>((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      const canvas = document.createElement('canvas'); canvas.width = width * scale; canvas.height = height * scale
      const ctx = canvas.getContext('2d')!; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      canvas.toBlob(b => b ? resolve(b) : reject(new Error('PNGの生成に失敗しました。')), 'image/png')
    }
    img.onerror = () => reject(new Error('PNGの生成に失敗しました。'))
    img.src = url
  }).finally(() => URL.revokeObjectURL(url))
}
