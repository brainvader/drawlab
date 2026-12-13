import type { VectorNode, ViewBox } from './import'
import { ellipsePath, formatPoint, mapPath } from './path'
import type { Point, PointMap } from './path'

// Control points of the eye (docs/ContextMap.eye.html §3).
export const eyePoints = ['inner-canthus', 'outer-canthus', 'upper-apex', 'lower-nadir', 'pupil-center'] as const
export type EyePoint = (typeof eyePoints)[number]
export const eyePointLabel: Record<EyePoint, string> = { 'inner-canthus': '目頭', 'outer-canthus': '目尻', 'upper-apex': '上ライン頂点', 'lower-nadir': '下ライン底点', 'pupil-center': '瞳孔中心' }
export type EyePoints = Record<EyePoint, Point>

/** Differences from the part as drawn; the part itself is never rewritten. Ratios default to 1. */
export interface Shape { points: Partial<Record<EyePoint, Point>>; iris?: number; pupil?: number; upper?: number; lower?: number }
export type ShapeRatio = 'iris' | 'pupil' | 'upper' | 'lower'
export const shapeRatios: ShapeRatio[] = ['iris', 'pupil', 'upper', 'lower']
export const emptyShape = (): Shape => ({ points: {} })
export const isEmptyShape = (s: Shape) => Object.values(s.points).every(([x, y]) => !x && !y) && shapeRatios.every(k => (s[k] ?? 1) === 1)

const walk = (nodes: VectorNode[]): VectorNode[] => nodes.flatMap(n => [n, ...walk(n.children)])

/** The part's control points, or null unless it has all five (only such parts can be reshaped). */
export function readEyePoints(geometry: VectorNode[]): EyePoints | null {
  const found: Partial<EyePoints> = {}
  for (const n of walk(geometry)) for (const key of eyePoints) {
    const v = n.attributes[`data-point-${key}`]
    if (v && !found[key]) found[key] = v.split(',').map(Number) as Point
  }
  return eyePoints.every(k => found[k]) ? found as EyePoints : null
}

export const shapedPoints = (base: EyePoints, s: Shape) => Object.fromEntries(eyePoints.map(k => [k, [base[k][0] + (s.points[k]?.[0] ?? 0), base[k][1] + (s.points[k]?.[1] ?? 0)]])) as EyePoints

const cross = (a: Point, b: Point, p: Point) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])

/** The affine map taking triangle abc to triangle ABC. */
function triangleMap(a: Point, b: Point, c: Point, A: Point, B: Point, C: Point): PointMap {
  const det = cross(a, b, c)
  if (Math.abs(det) < 1e-6) return p => [p[0] + A[0] - a[0], p[1] + A[1] - a[1]]
  return p => {
    const v = cross(a, p, c) / det, w = cross(a, b, p) / det, u = 1 - v - w
    return [u * A[0] + v * B[0] + w * C[0], u * A[1] + v * B[1] + w * C[1]]
  }
}

// The line through both eye corners splits the eye. Each half follows its own lid affinely, so curves
// stay smooth, and both halves agree on the line, so lids and eye white never come apart.
function lidMap(from: EyePoints, to: EyePoints): PointMap {
  const i = from['inner-canthus'], o = from['outer-canthus'], top = from['upper-apex'], bottom = from['lower-nadir']
  const upper = triangleMap(i, o, top, to['inner-canthus'], to['outer-canthus'], to['upper-apex'])
  const lower = triangleMap(i, o, bottom, to['inner-canthus'], to['outer-canthus'], to['lower-nadir'])
  const side = Math.sign(cross(i, o, top))
  return p => cross(i, o, p) * side >= 0 ? upper(p) : lower(p)
}

type Mode = 'lid' | 'pupil' | null

function modeOf(n: VectorNode, inherited: Mode): Mode {
  const role = n.attributes['data-role'], has = (k: EyePoint) => `data-point-${k}` in n.attributes
  if (eyePoints.some(k => k !== 'pupil-center' && has(k)) || role?.startsWith('eyelash')) return 'lid'
  if (has('pupil-center') || role === 'highlight') return 'pupil'
  return inherited
}

const num = (v: string | undefined) => Number(v ?? 0)
const str = (n: number) => String(Math.round(n * 1000) / 1000 || 0)

/** Moves one element's coordinates. `scale` is set when f is a uniform scaling, so circles can stay circles. */
function moveElement(n: VectorNode, f: PointMap, scale: number | null): VectorNode {
  const a = { ...n.attributes }
  const at = (x: string, y: string) => { const p = f([num(a[x]), num(a[y])]); a[x] = str(p[0]); a[y] = str(p[1]) }
  if (n.type === 'path' && a.d) a.d = mapPath(a.d, f)
  else if (n.type === 'line') { at('x1', 'y1'); at('x2', 'y2') }
  else if ((n.type === 'polyline' || n.type === 'polygon') && a.points) a.points = mapPath(`M${a.points}`, f).replace(/[ML]/g, '')
  else if (n.type === 'circle' || n.type === 'ellipse') {
    if (scale !== null) { at('cx', 'cy'); for (const k of ['r', 'rx', 'ry']) if (a[k]) a[k] = str(num(a[k]) * scale) }
    else {
      const rx = num(a.rx ?? a.r ?? a.ry), ry = num(a.ry ?? a.r ?? a.rx)
      const { cx, cy, r: _r, rx: _rx, ry: _ry, ...rest } = a
      return { ...n, type: 'path', attributes: { ...rest, d: mapPath(ellipsePath(num(cx), num(cy), rx, ry), f) } }
    }
  }
  return { ...n, attributes: a }
}

const clipId = 'eye-opening'

/** Hides the iris, pupil and highlight outside the lids, so a narrowed eye covers them. */
function clipToLids(geometry: VectorNode[]): VectorNode[] {
  const lid = (role: string) => walk(geometry).find(n => n.attributes['data-role'] === role && n.type === 'path')?.attributes.d
  const upper = lid('upper-lid'), lower = lid('lower-lid')
  if (!upper || !lower) return geometry
  const clip = (nodes: VectorNode[]): VectorNode[] => nodes.filter(n => !(n.type === 'defs' && n.children[0]?.attributes.id === clipId)).map(n =>
    /^(iris|pupil|highlight)$/.test(n.attributes['data-role'] ?? '') && (!n.attributes['clip-path'] || n.attributes['clip-path'] === `url(#${clipId})`) ? { ...n, attributes: { ...n.attributes, 'clip-path': `url(#${clipId})` } } : { ...n, children: clip(n.children) })
  // Filling an open lid closes it along the line between the corners, so the two lids
  // together cover the opening. Even-odd removes the part under an upper lid lowered past that line.
  const opening: VectorNode = { type: 'defs', attributes: {}, children: [{ type: 'clipPath', attributes: { id: clipId }, children: [{ type: 'path', attributes: { d: `${upper} ${lower}`, 'clip-rule': 'evenodd' }, children: [] }] }] }
  return [opening, ...clip(geometry)]
}

export function applyShape(geometry: VectorNode[], shape?: Shape): VectorNode[] {
  const from = shape && !isEmptyShape(shape) ? readEyePoints(geometry) : null
  if (!shape || !from) return geometry
  const to = shapedPoints(from, shape), lids = lidMap(from, to), c = from['pupil-center'], C = to['pupil-center']
  const visit = (n: VectorNode, inherited: Mode, outerScale: number): VectorNode => {
    if (n.type === 'defs') return n
    const mode = modeOf(n, inherited), role = n.attributes['data-role']
    const scale = role === 'iris' ? shape.iris ?? 1 : role === 'pupil' ? shape.pupil ?? 1 : outerScale
    const follow: PointMap = p => [C[0] + (p[0] - c[0]) * scale, C[1] + (p[1] - c[1]) * scale]
    const moved = mode === 'lid' ? moveElement(n, lids, null) : mode === 'pupil' ? moveElement(n, follow, scale) : { ...n, attributes: { ...n.attributes } }
    for (const k of eyePoints) if (`data-point-${k}` in moved.attributes) moved.attributes[`data-point-${k}`] = formatPoint(to[k])
    const width = /^(upper-lid|eyelash-upper)$/.test(role ?? '') ? shape.upper : /^(lower-lid|eyelash-lower)$/.test(role ?? '') ? shape.lower : undefined
    if (width !== undefined && moved.attributes['stroke-width']) moved.attributes['stroke-width'] = str(num(moved.attributes['stroke-width']) * width)
    return { ...moved, children: n.children.map(child => visit(child, mode, scale)) }
  }
  return clipToLids(geometry.map(n => visit(n, null, 1)))
}

/** Moves a control point to an absolute position inside the part's viewBox. */
export function movePoint(base: EyePoints, shape: Shape, key: EyePoint, to: Point, [x, y, w, h]: ViewBox): Shape {
  const clamp = (v: number, lo: number, size: number) => Math.round(Math.max(lo, Math.min(lo + size, v)) * 100) / 100
  return { ...shape, points: { ...shape.points, [key]: [clamp(to[0], x, w) - base[key][0], clamp(to[1], y, h) - base[key][1]] } }
}

/** Height, at the upper apex, of the line between the eye corners. */
function cornerLine(p: EyePoints) {
  const i = p['inner-canthus'], o = p['outer-canthus'], dx = o[0] - i[0]
  return Math.abs(dx) < 1e-6 ? (i[1] + o[1]) / 2 : i[1] + (o[1] - i[1]) * (p['upper-apex'][0] - i[0]) / dx
}

const opening = (p: EyePoints) => p['lower-nadir'][1] - p['upper-apex'][1]

/** 0 = closed (upper lid on the lower lid), 0.5 = as drawn, 1 = half again as wide. */
export function openness(base: EyePoints, shape: Shape) {
  const ratio = opening(base) ? opening(shapedPoints(base, shape)) / opening(base) : 1
  return Math.max(0, Math.min(1, ratio <= 1 ? ratio / 2 : ratio - .5))
}
export function setOpenness(base: EyePoints, shape: Shape, value: number, viewBox: ViewBox): Shape {
  const now = shapedPoints(base, shape), ratio = value <= .5 ? value * 2 : value + .5
  return movePoint(base, shape, 'upper-apex', [now['upper-apex'][0], now['lower-nadir'][1] - opening(base) * ratio], viewBox)
}

export type PresetId = 'base' | 'droopy' | 'upturned' | 'big' | 'half'
export const presets: { id: PresetId; label: string }[] = [
  { id: 'base', label: '元の形' }, { id: 'droopy', label: 'たれ目' }, { id: 'upturned', label: 'つり目' }, { id: 'big', label: '大きい目' }, { id: 'half', label: 'ジト目' },
]
export function presetShape(id: PresetId, p: EyePoints): Shape {
  const width = Math.abs(p['outer-canthus'][0] - p['inner-canthus'][0]), mid = cornerLine(p), up = mid - p['upper-apex'][1], down = p['lower-nadir'][1] - mid
  const tilt = (slope: number): Shape => ({ points: { 'outer-canthus': [0, p['inner-canthus'][1] + width * slope - p['outer-canthus'][1]] } })
  switch (id) {
    case 'base': return emptyShape()
    case 'droopy': return tilt(.16)
    case 'upturned': return tilt(-.16)
    case 'big': return { points: { 'upper-apex': [0, -up * .35], 'lower-nadir': [0, down * .2] }, iris: 1.25, pupil: 1.25 }
    case 'half': return { points: { 'upper-apex': [0, up * .55], 'lower-nadir': [0, -down * .3] } }
  }
}

export function lerpShape(a: Shape, b: Shape, t: number): Shape {
  const mix = (x: number, y: number) => x + (y - x) * t
  const out: Shape = { points: Object.fromEntries(eyePoints.map(k => { const p = a.points[k] ?? [0, 0], q = b.points[k] ?? [0, 0]; return [k, [mix(p[0], q[0]), mix(p[1], q[1])]] })) }
  for (const k of shapeRatios) out[k] = mix(a[k] ?? 1, b[k] ?? 1)
  return out
}

export function validShape(s: unknown): s is Shape {
  const d = s as Shape
  return !!d && typeof d === 'object' && !!d.points && typeof d.points === 'object'
    && Object.entries(d.points).every(([k, v]) => eyePoints.includes(k as EyePoint) && Array.isArray(v) && v.length === 2 && v.every(n => Number.isFinite(n) && Math.abs(n) <= 1e7))
    && shapeRatios.every(k => d[k] === undefined || (Number.isFinite(d[k]) && d[k]! > 0 && d[k]! <= 100))
}
