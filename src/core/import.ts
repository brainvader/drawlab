import DOMPurify from 'dompurify'

export type VectorNode = { type: string; attributes: Record<string, string>; children: VectorNode[] }
export type ViewBox = [number, number, number, number]

export const tags = new Set(['svg', 'g', 'path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'defs', 'linearGradient', 'radialGradient', 'stop', 'clipPath'])
const attrs = new Set(['id', 'd', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'width', 'height', 'points', 'fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit', 'stroke-dasharray', 'stroke-dashoffset', 'opacity', 'transform', 'viewBox', 'preserveAspectRatio', 'clip-path', 'clip-rule', 'clipPathUnits', 'offset', 'stop-color', 'stop-opacity', 'gradientUnits', 'gradientTransform', 'spreadMethod', 'fx', 'fy', 'color', 'display', 'visibility', 'vector-effect'])
// Part semantics from docs/ContextMap.eye.html: names are kebab-case words, control points are "x,y".
const name = /^[a-z]+(?:-[a-z]+)*$/
const point = /^-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?$/

export function safeAttribute(key: string, value: string) {
  if (key === 'data-part' || key === 'data-side' || key === 'data-role') return name.test(value)
  if (key.startsWith('data-point-')) return name.test(key.slice('data-point-'.length)) && point.test(value)
  return attrs.has(key) && value.length < 500000 && !/[<>\\]/.test(value) && !/url\s*\(/i.test(value.replace(/url\(#[\w:.-]+\)/g, '')) && !/(?:javascript|data|https?|file):|@import|expression\s*\(/i.test(value)
}

const maxFileSize = 5 * 1024 * 1024

/** Parses untrusted SVG into an allowlisted vector tree. The root's presentation attributes become a wrapping group. */
export function importSvg(source: string): { viewBox: ViewBox; geometry: VectorNode[]; warnings: string[] } {
  if (source.length > maxFileSize) throw new Error('SVGは5MB以下にしてください。')
  const original = new DOMParser().parseFromString(source, 'image/svg+xml')
  if (original.querySelector('parsererror') || original.documentElement.localName !== 'svg') throw new Error('有効なSVGファイルではありません。')
  const warnings: string[] = []
  if (original.querySelector('style, text, use, image, filter, mask, foreignObject, script, animate') || original.querySelector('[filter], [mask]')) warnings.push('未対応の要素（テキスト・use・画像・フィルター等）は除去しました。必要な図形はパスに変換してください。')
  const clean = DOMPurify.sanitize(source, { USE_PROFILES: { svg: true }, FORBID_TAGS: ['style', 'script', 'foreignObject', 'image', 'use', 'a', 'animate', 'animateTransform', 'set'], FORBID_ATTR: ['href', 'xlink:href'] })
  const root = new DOMParser().parseFromString(clean, 'image/svg+xml').documentElement
  let count = 0
  const read = (el: Element, depth = 0): VectorNode[] => {
    if (++count > 50000 || depth > 100) throw new Error('SVGの階層または図形数が上限を超えています。')
    if (!tags.has(el.localName)) return []
    const attributes: Record<string, string> = {}
    // Illustrator/Inkscape inline presentation styles become explicit attributes.
    for (const item of (el.getAttribute('style') || '').split(';')) {
      const split = item.indexOf(':')
      if (split > 0) { const key = item.slice(0, split).trim(), value = item.slice(split + 1).trim(); if (safeAttribute(key, value)) attributes[key] = value }
    }
    for (const a of el.attributes) if (safeAttribute(a.name, a.value) && !(a.name in attributes)) attributes[a.name] = a.value
    return [{ type: el.localName, attributes, children: [...el.children].flatMap(child => read(child, depth + 1)) }]
  }
  const length = (v: string | null) => v && /^\d+(\.\d+)?(px)?$/.test(v) ? parseFloat(v) : NaN
  const box = root.getAttribute('viewBox')?.trim().split(/[\s,]+/).map(Number) ?? [0, 0, length(root.getAttribute('width')), length(root.getAttribute('height'))]
  if (box.length !== 4 || !box.every(Number.isFinite) || box[2] <= 0 || box[3] <= 0 || box.some(n => Math.abs(n) > 1e7)) throw new Error('SVGには正のviewBox、またはpx単位の幅・高さが必要です。')
  const tree = read(root)[0]
  const { viewBox: _vb, width: _w, height: _h, x: _x, y: _y, ...presentation } = tree.attributes
  if (!root.querySelector('path,rect,circle,ellipse,line,polyline,polygon')) throw new Error('取り込めるベクター図形がありません。')
  return { viewBox: box as ViewBox, geometry: [{ type: 'g', attributes: presentation, children: tree.children }], warnings }
}
