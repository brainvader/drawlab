import type { VectorNode, ViewBox } from './import'
import { bendPath, ellipsePath, formatPoint, mapPath } from './path'
import type { Point, PointMap } from './path'
import { thinPlate } from './warp'

export type Points = Record<string, Point>

/** Differences from the part as drawn; the part itself is never rewritten. Ratios default to 1. */
export interface Shape { points: Record<string, Point>; iris?: number; pupil?: number; upper?: number; lower?: number; weight?: number }
export type ShapeRatio = 'iris' | 'pupil' | 'upper' | 'lower' | 'weight'
export const shapeRatios: ShapeRatio[] = ['iris', 'pupil', 'upper', 'lower', 'weight']
export const emptyShape = (): Shape => ({ points: {} })
export const isEmptyShape = (s: Shape) => Object.values(s.points).every(([x, y]) => !x && !y) && shapeRatios.every(k => (s[k] ?? 1) === 1)

export interface PointSpec { key: string; label: string; /** On the symmetry axis: moves only up and down. */ axis?: boolean }
export interface SliderSpec { id: string; label: string; min: number; max: number; step: number; get: (s: Shape) => number; set: (s: Shape, v: number) => Shape; text?: (v: number) => string }
export interface ShapeKind {
  partType: 'eye' | 'eyebrow' | 'outline'
  label: string
  points: PointSpec[]
  /** The points are on the viewer's left half; the right half mirrors them about the axis points. */
  symmetric?: boolean
  /** Nose-side and outer-side points of a part drawn for one side of the face. */
  sides?: [string, string]
  sliders: (base: Points, box: ViewBox) => SliderSpec[]
  presets: { id: string; label: string; shape: (base: Points, box: ViewBox) => Shape }[]
}

const walk = (nodes: VectorNode[]): VectorNode[] => nodes.flatMap(n => [n, ...walk(n.children)])
const num = (v: string | undefined) => Number(v ?? 0)
const str = (n: number) => String(Math.round(n * 1000) / 1000 || 0)
const cross = (a: Point, b: Point, p: Point) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])

export const shapedPoints = (base: Points, s: Shape): Points => Object.fromEntries(Object.entries(base).map(([k, p]) => [k, [p[0] + (s.points[k]?.[0] ?? 0), p[1] + (s.points[k]?.[1] ?? 0)]]))

/** Moves a control point to an absolute position, at most half the part's size outside its viewBox. */
export function movePoint(kind: ShapeKind, base: Points, shape: Shape, key: string, to: Point, [x, y, w, h]: ViewBox): Shape {
  const clamp = (v: number, lo: number, size: number) => Math.round(Math.max(lo - size / 2, Math.min(lo + size * 1.5, v)) * 100) / 100
  const axis = kind.points.find(p => p.key === key)?.axis
  return { ...shape, points: { ...shape.points, [key]: [axis ? 0 : clamp(to[0], x, w) - base[key][0], clamp(to[1], y, h) - base[key][1]] } }
}

/** A slider that moves one point along x (axis 0) or y (axis 1); sign -1 makes "up" or "outward to the left" positive. */
function pointSlider(kind: () => ShapeKind, base: Points, box: ViewBox, id: string, label: string, key: string, axis: 0 | 1, sign: 1 | -1, range: number): SliderSpec {
  return {
    id, label, min: -range, max: range, step: range / 100,
    get: s => (s.points[key]?.[axis] ?? 0) * sign,
    set: (s, v) => { const to: Point = [...shapedPoints(base, s)[key]]; to[axis] = base[key][axis] + v * sign; return movePoint(kind(), base, s, key, to, box) },
  }
}
const ratioSlider = (id: ShapeRatio, label: string): SliderSpec => ({ id, label, min: .3, max: 2, step: .05, get: s => s[id] ?? 1, set: (s, v) => ({ ...s, [id]: v }), text: v => `${Math.round(v * 100)}%` })

// ── Eye (docs/ContextMap.eye.html §3) ──────────────────────────────────────

const eyeKeys = ['inner-canthus', 'outer-canthus', 'upper-apex', 'lower-nadir', 'pupil-center']

/** Height, at the upper apex, of the line between the eye corners. */
function cornerLine(p: Points) {
  const i = p['inner-canthus'], o = p['outer-canthus'], dx = o[0] - i[0]
  return Math.abs(dx) < 1e-6 ? (i[1] + o[1]) / 2 : i[1] + (o[1] - i[1]) * (p['upper-apex'][0] - i[0]) / dx
}
const opening = (p: Points) => p['lower-nadir'][1] - p['upper-apex'][1]

/** 0 = closed (upper lid on the lower lid), 0.5 = as drawn, 1 = half again as wide. */
export function openness(base: Points, shape: Shape) {
  const ratio = opening(base) ? opening(shapedPoints(base, shape)) / opening(base) : 1
  return Math.max(0, Math.min(1, ratio <= 1 ? ratio / 2 : ratio - .5))
}
export function setOpenness(base: Points, shape: Shape, value: number, viewBox: ViewBox): Shape {
  const now = shapedPoints(base, shape), ratio = value <= .5 ? value * 2 : value + .5
  return movePoint(eye, base, shape, 'upper-apex', [now['upper-apex'][0], now['lower-nadir'][1] - opening(base) * ratio], viewBox)
}

const eye: ShapeKind = {
  partType: 'eye', label: '目',
  points: [{ key: 'inner-canthus', label: '目頭' }, { key: 'outer-canthus', label: '目尻' }, { key: 'upper-apex', label: '上ライン頂点' }, { key: 'lower-nadir', label: '下ライン底点' }, { key: 'pupil-center', label: '瞳孔中心' }],
  sides: ['inner-canthus', 'outer-canthus'],
  sliders: (base, box) => [
    { id: 'openness', label: '目の開閉', min: 0, max: 1, step: .01, get: s => openness(base, s), set: (s, v) => setOpenness(base, s, v, box), text: v => v.toFixed(2) },
    pointSlider(() => eye, base, box, 'outer-y', '目尻の高さ', 'outer-canthus', 1, -1, box[3] * .2),
    pointSlider(() => eye, base, box, 'inner-y', '目頭の高さ', 'inner-canthus', 1, -1, box[3] * .2),
    pointSlider(() => eye, base, box, 'gaze-x', '寄り目・離れ目', 'pupil-center', 0, 1, box[2] * .2),
    pointSlider(() => eye, base, box, 'gaze-y', '視線の高さ', 'pupil-center', 1, -1, box[3] * .2),
    ratioSlider('iris', '虹彩の大きさ'), ratioSlider('pupil', '瞳孔の大きさ'), ratioSlider('upper', '上ラインの太さ'), ratioSlider('lower', '下ラインの太さ'),
  ],
  presets: [
    { id: 'base', label: '元の形', shape: emptyShape },
    { id: 'droopy', label: 'たれ目', shape: p => tilt(p, .16) },
    { id: 'upturned', label: 'つり目', shape: p => tilt(p, -.16) },
    { id: 'big', label: '大きい目', shape: p => ({ points: { 'upper-apex': [0, -(cornerLine(p) - p['upper-apex'][1]) * .35], 'lower-nadir': [0, (p['lower-nadir'][1] - cornerLine(p)) * .2] }, iris: 1.25, pupil: 1.25 }) },
    { id: 'half', label: 'ジト目', shape: p => ({ points: { 'upper-apex': [0, (cornerLine(p) - p['upper-apex'][1]) * .55], 'lower-nadir': [0, -(p['lower-nadir'][1] - cornerLine(p)) * .3] } }) },
  ],
}
function tilt(p: Points, slope: number): Shape {
  const width = Math.abs(p['outer-canthus'][0] - p['inner-canthus'][0])
  return { points: { 'outer-canthus': [0, p['inner-canthus'][1] + width * slope - p['outer-canthus'][1]] } }
}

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
function lidMap(from: Points, to: Points): PointMap {
  const i = from['inner-canthus'], o = from['outer-canthus'], top = from['upper-apex'], bottom = from['lower-nadir']
  const upper = triangleMap(i, o, top, to['inner-canthus'], to['outer-canthus'], to['upper-apex'])
  const lower = triangleMap(i, o, bottom, to['inner-canthus'], to['outer-canthus'], to['lower-nadir'])
  const side = Math.sign(cross(i, o, top))
  return p => cross(i, o, p) * side >= 0 ? upper(p) : lower(p)
}

type Mode = 'lid' | 'pupil' | null

function modeOf(n: VectorNode, inherited: Mode): Mode {
  const role = n.attributes['data-role'], has = (k: string) => `data-point-${k}` in n.attributes
  if (eyeKeys.some(k => k !== 'pupil-center' && has(k)) || role?.startsWith('eyelash')) return 'lid'
  if (has('pupil-center') || role === 'highlight') return 'pupil'
  return inherited
}

const clipId = 'eye-opening'

/** Hides the iris, pupil and highlight outside the lids, so a narrowed eye covers them. */
function clipToLids(geometry: VectorNode[]): VectorNode[] {
  const lid = (role: string) => walk(geometry).find(n => n.attributes['data-role'] === role && n.type === 'path')?.attributes.d
  const upper = lid('upper-lid'), lower = lid('lower-lid')
  if (!upper || !lower) return geometry
  const clip = (nodes: VectorNode[]): VectorNode[] => nodes.filter(n => !(n.type === 'defs' && n.children[0]?.attributes.id === clipId)).map(n =>
    /^(white-eye|iris|pupil|highlight)$/.test(n.attributes['data-role'] ?? '') && (!n.attributes['clip-path'] || n.attributes['clip-path'] === `url(#${clipId})`) ? { ...n, attributes: { ...n.attributes, 'clip-path': `url(#${clipId})` } } : { ...n, children: clip(n.children) })
  // Filling an open lid closes it along the line between the corners, so the two lids
  // together cover the opening. Even-odd removes the part under an upper lid lowered past that line.
  const opening: VectorNode = { type: 'defs', attributes: {}, children: [{ type: 'clipPath', attributes: { id: clipId }, children: [{ type: 'path', attributes: { d: `${upper} ${lower}`, 'clip-rule': 'evenodd' }, children: [] }] }] }
  return [opening, ...clip(geometry)]
}

function applyEye(geometry: VectorNode[], from: Points, shape: Shape): VectorNode[] {
  const to = shapedPoints(from, shape), lids = lidMap(from, to), c = from['pupil-center'], C = to['pupil-center']
  const visit = (n: VectorNode, inherited: Mode, outerScale: number): VectorNode => {
    if (n.type === 'defs') return n
    const mode = modeOf(n, inherited), role = n.attributes['data-role']
    const scale = role === 'iris' ? shape.iris ?? 1 : role === 'pupil' ? shape.pupil ?? 1 : outerScale
    const follow: PointMap = p => [C[0] + (p[0] - c[0]) * scale, C[1] + (p[1] - c[1]) * scale]
    const moved = mode === 'lid' ? moveElement(n, lids, null) : mode === 'pupil' ? moveElement(n, follow, scale) : { ...n, attributes: { ...n.attributes } }
    writePoints(moved, to)
    const width = /^(upper-lid|eyelash-upper)$/.test(role ?? '') ? shape.upper : /^(lower-lid|eyelash-lower)$/.test(role ?? '') ? shape.lower : undefined
    if (width !== undefined && moved.attributes['stroke-width']) moved.attributes['stroke-width'] = str(num(moved.attributes['stroke-width']) * width)
    return { ...moved, children: n.children.map(child => visit(child, mode, scale)) }
  }
  return clipToLids(geometry.map(n => visit(n, null, 1)))
}

// ── Eyebrow ────────────────────────────────────────────────────────────────

const browLength = (p: Points) => Math.hypot(p['brow-tail'][0] - p['brow-head'][0], p['brow-tail'][1] - p['brow-head'][1])

const eyebrow: ShapeKind = {
  partType: 'eyebrow', label: '眉',
  points: [{ key: 'brow-head', label: '眉頭' }, { key: 'brow-peak', label: '眉山' }, { key: 'brow-tail', label: '眉尻' }],
  sides: ['brow-head', 'brow-tail'],
  sliders: (base, box) => {
    const r = browLength(base) * .3
    return [
      pointSlider(() => eyebrow, base, box, 'tail-y', '眉尻の高さ', 'brow-tail', 1, -1, r),
      pointSlider(() => eyebrow, base, box, 'peak-y', '眉山の高さ', 'brow-peak', 1, -1, r),
      pointSlider(() => eyebrow, base, box, 'head-y', '眉頭の高さ', 'brow-head', 1, -1, r),
      ratioSlider('weight', '線の太さ'),
    ]
  },
  presets: [
    { id: 'base', label: '元の形', shape: emptyShape },
    { id: 'flat', label: '平行眉', shape: p => ({ points: { 'brow-tail': [0, p['brow-head'][1] - p['brow-tail'][1]], 'brow-peak': [0, (p['brow-head'][1] - p['brow-peak'][1]) * .6] } }) },
    { id: 'worried', label: '困り眉', shape: p => ({ points: { 'brow-head': [0, -browLength(p) * .12], 'brow-tail': [0, browLength(p) * .1] } }) },
    { id: 'angry', label: '怒り眉', shape: p => ({ points: { 'brow-head': [0, browLength(p) * .12], 'brow-tail': [0, -browLength(p) * .08] } }) },
    { id: 'arched', label: 'アーチ眉', shape: p => ({ points: { 'brow-peak': [0, -browLength(p) * .1] } }) },
  ],
}

// ── Outline ────────────────────────────────────────────────────────────────

const sideKeys = ['temple', 'cheek', 'jaw']

/** Moves the given side points outward (to the viewer's left) by the same amount. */
function widen(keys: string[], id: string, label: string, box: ViewBox): SliderSpec {
  const range = box[2] * .15
  return {
    id, label, min: -range, max: range, step: range / 100,
    get: s => -(s.points[keys[0]]?.[0] ?? 0),
    set: (s, v) => {
      const d = v + (s.points[keys[0]]?.[0] ?? 0)
      return { ...s, points: { ...s.points, ...Object.fromEntries(keys.map(k => [k, [(s.points[k]?.[0] ?? 0) - d, s.points[k]?.[1] ?? 0]])) } }
    },
  }
}

const outline: ShapeKind = {
  partType: 'outline', label: '輪郭', symmetric: true,
  points: [{ key: 'crown', label: '頭頂', axis: true }, { key: 'temple', label: 'こめかみ' }, { key: 'cheek', label: '頬' }, { key: 'jaw', label: 'エラ' }, { key: 'chin', label: 'あご先', axis: true }],
  sliders: (base, box) => [
    widen(sideKeys, 'width', '顔の幅', box),
    widen(['cheek'], 'cheek', '頬のふくらみ', box),
    widen(['jaw'], 'jaw', 'エラの張り', box),
    pointSlider(() => outline, base, box, 'chin', 'あごの長さ', 'chin', 1, 1, box[3] * .15),
    pointSlider(() => outline, base, box, 'crown', '頭の高さ', 'crown', 1, -1, box[3] * .15),
  ],
  presets: [
    { id: 'base', label: '元の形', shape: emptyShape },
    { id: 'round', label: '丸顔', shape: (_, b) => ({ points: { chin: [0, -b[3] * .05], jaw: [-b[2] * .015, -b[3] * .025], cheek: [-b[2] * .04, 0] } }) },
    { id: 'long', label: '面長', shape: (_, b) => ({ points: { chin: [0, b[3] * .08], cheek: [b[2] * .03, 0], jaw: [b[2] * .02, 0] } }) },
    { id: 'heart', label: '逆三角', shape: (_, b) => ({ points: { jaw: [b[2] * .07, 0], chin: [0, b[3] * .03], temple: [-b[2] * .03, 0] } }) },
    { id: 'square', label: 'ベース型', shape: (_, b) => ({ points: { jaw: [-b[2] * .05, b[3] * .01], chin: [0, b[3] * .015] } }) },
  ],
}

// ── Shared ─────────────────────────────────────────────────────────────────

export const shapeKinds: ShapeKind[] = [eye, eyebrow, outline]
export const kindFor = (partType: string | undefined) => shapeKinds.find(k => k.partType === partType)

const partTypeOf = (nodes: VectorNode[]): string | undefined => walk(nodes).find(n => n.attributes['data-part'])?.attributes['data-part']

/** The part's kind and control points, or null unless it has every point its kind needs. */
export function readPoints(geometry: VectorNode[]): { kind: ShapeKind; points: Points } | null {
  const kind = kindFor(partTypeOf(geometry))
  if (!kind) return null
  const found: Points = {}
  for (const n of walk(geometry)) for (const { key } of kind.points) {
    const v = n.attributes[`data-point-${key}`]
    if (v && !found[key]) found[key] = v.split(',').map(Number) as Point
  }
  return kind.points.every(p => found[p.key]) ? { kind, points: found } : null
}

/** The x of the symmetry axis of a symmetric part. */
export const axisOf = (kind: ShapeKind, p: Points) => { const a = kind.points.filter(s => s.axis).map(s => p[s.key][0]); return a.reduce((x, y) => x + y, 0) / a.length }

/** The viewer's-right copies of a symmetric part's side points. */
export function mirroredPoints(kind: ShapeKind, base: Points, now: Points): Point[] {
  const a = axisOf(kind, base)
  return kind.points.filter(s => !s.axis).map(s => [2 * a - now[s.key][0], now[s.key][1]])
}

function writePoints(n: VectorNode, to: Points) {
  for (const k of Object.keys(to)) if (`data-point-${k}` in n.attributes) n.attributes[`data-point-${k}`] = formatPoint(to[k])
}

/** Moves one element's coordinates. `scale` is set when f is a uniform scaling, so circles can stay circles; `bends` when f is not affine. */
function moveElement(n: VectorNode, f: PointMap, scale: number | null, bends = false): VectorNode {
  const a = { ...n.attributes }, movePath = bends ? bendPath : mapPath
  const at = (x: string, y: string) => { const p = f([num(a[x]), num(a[y])]); a[x] = str(p[0]); a[y] = str(p[1]) }
  if (n.type === 'path' && a.d) a.d = movePath(a.d, f)
  else if (n.type === 'line') { at('x1', 'y1'); at('x2', 'y2') }
  else if ((n.type === 'polyline' || n.type === 'polygon') && a.points) a.points = mapPath(`M${a.points}`, f).replace(/[ML]/g, '')
  else if (n.type === 'circle' || n.type === 'ellipse') {
    if (scale !== null) { at('cx', 'cy'); for (const k of ['r', 'rx', 'ry']) if (a[k]) a[k] = str(num(a[k]) * scale) }
    else {
      const rx = num(a.rx ?? a.r ?? a.ry), ry = num(a.ry ?? a.r ?? a.rx)
      const { cx, cy, r: _r, rx: _rx, ry: _ry, ...rest } = a
      return { ...n, type: 'path', attributes: { ...rest, d: movePath(ellipsePath(num(cx), num(cy), rx, ry), f) } }
    }
  }
  else if (n.type === 'rect') {
    const x = num(a.x), y = num(a.y), w = num(a.width), h = num(a.height)
    const { x: _x, y: _y, width: _w, height: _h, rx: _rx, ry: _ry, ...rest } = a
    return { ...n, type: 'path', attributes: { ...rest, d: mapPath(`M${x},${y} H${x + w} V${y + h} H${x} Z`, f) } }
  }
  return { ...n, attributes: a }
}

/** Bends the whole part smoothly so every control point lands where the shape puts it. */
function applyWarp(kind: ShapeKind, geometry: VectorNode[], from: Points, shape: Shape): VectorNode[] {
  const to = shapedPoints(from, shape), keys = kind.points.map(p => p.key)
  const src = keys.map(k => from[k]), dst = keys.map(k => to[k])
  if (kind.symmetric) { src.push(...mirroredPoints(kind, from, from)); dst.push(...mirroredPoints(kind, from, to)) }
  const f = thinPlate(src, dst), weight = shape.weight ?? 1
  const visit = (n: VectorNode): VectorNode => {
    if (n.type === 'defs') return n
    const moved = moveElement(n, f, null, true)
    writePoints(moved, to)
    if (weight !== 1 && moved.attributes['stroke-width']) moved.attributes['stroke-width'] = str(num(moved.attributes['stroke-width']) * weight)
    return { ...moved, children: n.children.map(visit) }
  }
  return geometry.map(visit)
}

export function applyShape(geometry: VectorNode[], shape?: Shape): VectorNode[] {
  const read = readPoints(geometry)
  if (!read) return geometry
  const changed = !!shape && !isEmptyShape(shape)
  // An eye drawn with its white or iris past the lids is clipped to the opening even in its original shape.
  if (read.kind === eye) return changed ? applyEye(geometry, read.points, shape) : clipToLids(geometry)
  return changed ? applyWarp(read.kind, geometry, read.points, shape) : geometry
}

/** True for a one-sided part drawn with its nose side on the left, which belongs on the viewer's right. */
export function drawnForRight(geometry: VectorNode[]) {
  const read = readPoints(geometry), sides = read?.kind.sides
  return !!sides && read!.points[sides[0]][0] < read!.points[sides[1]][0]
}

export function lerpShape(a: Shape, b: Shape, t: number): Shape {
  const mix = (x: number, y: number) => x + (y - x) * t
  const keys = new Set([...Object.keys(a.points), ...Object.keys(b.points)])
  const out: Shape = { points: Object.fromEntries([...keys].map(k => { const p = a.points[k] ?? [0, 0], q = b.points[k] ?? [0, 0]; return [k, [mix(p[0], q[0]), mix(p[1], q[1])]] })) }
  for (const k of shapeRatios) if (a[k] !== undefined || b[k] !== undefined) out[k] = mix(a[k] ?? 1, b[k] ?? 1)
  return out
}

const pointNames = new Set(shapeKinds.flatMap(k => k.points.map(p => p.key)))

export function validShape(s: unknown): s is Shape {
  const d = s as Shape
  return !!d && typeof d === 'object' && !!d.points && typeof d.points === 'object'
    && Object.entries(d.points).every(([k, v]) => pointNames.has(k) && Array.isArray(v) && v.length === 2 && v.every(n => Number.isFinite(n) && Math.abs(n) <= 1e7))
    && shapeRatios.every(k => d[k] === undefined || (Number.isFinite(d[k]) && d[k]! > 0 && d[k]! <= 100))
}

/** Control points placed by clicking, made ready for the SVG: axis points on one vertical line, side points on the viewer's left. */
export function normalizePlaced(kind: ShapeKind, placed: Points): Points {
  if (!kind.symmetric) return placed
  const a = axisOf(kind, placed)
  return Object.fromEntries(kind.points.map(s => { const [x, y] = placed[s.key]; return [s.key, s.axis ? [a, y] : [x > a ? 2 * a - x : x, y]] }))
}
