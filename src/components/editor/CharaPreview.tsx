import { useEffect, useMemo, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { Grid2x2, Hand, LayoutTemplate, Maximize, Minus, MousePointer2, Plus, Redo2, Undo2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ReferenceBar } from '@/components/reference/ReferenceBar'
import { ReferenceLayer } from '@/components/reference/ReferenceLayer'
import { useReference } from '@/components/reference/useReference'
import { Part } from '@/components/Vector'
import { useCreator, lookupFor } from '@/store/creator'
import { faceTemplate, slotSpec } from '@/core/template'
import { fromAbsolute, mirrorAbsolute, place, transformAttr } from '@/core/render'
import type { Absolute, Placed } from '@/core/render'
import type { Transform } from '@/core/character'
import { mirroredPoints, movePoint, shapedPoints } from '@/core/shape'
import { useLayerShape } from './useLayerShape'

type Operation =
  | { mode: 'move' | 'scale' | 'rotate'; placed: Placed; start: DOMPoint; t0: Transform; left0: Absolute }
  | { mode: 'pan'; x: number; y: number; pan: { x: number; y: number } }
  | { mode: 'point'; key: string; frame: SVGGElement; dx: number; dy: number }

const { width: W, height: H } = faceTemplate
// Screen pixels within which a dragged part's center jumps onto the vertical center line.
const snapDistance = 6
const center = (a: Absolute, p: Placed) => ({ x: a.x + p.part.viewBox[2] * a.scaleX / 2, y: a.y + p.part.viewBox[3] * a.scaleY / 2 })

export function CharaPreview() {
  const { character, selected, select, transform, breakMerge, undo, redo, past, future, shaping } = useCreator()
  const editingShape = useLayerShape()
  const reference = useReference()
  const placed = useMemo(() => place(character, lookupFor(character)), [character])
  const svg = useRef<SVGSVGElement>(null), world = useRef<SVGGElement>(null), host = useRef<HTMLDivElement>(null), op = useRef<Operation | null>(null)
  const [size, setSize] = useState({ w: 800, h: 700 }), [zoom, setZoom] = useState(.9), [pan, setPan] = useState({ x: 0, y: 0 })
  const [hand, setHand] = useState(false), [space, setSpace] = useState(false), [grid, setGrid] = useState(false), [guide, setGuide] = useState(true)
  const [snapped, setSnapped] = useState(false)
  const viewBefore = useRef<{ zoom: number; pan: { x: number; y: number } } | null>(null)

  // Editing a shape zooms to that part (both sides of a pair) and returns to the previous view afterwards.
  useEffect(() => {
    if (!shaping) { if (viewBefore.current) { setZoom(viewBefore.current.zoom); setPan(viewBefore.current.pan); viewBefore.current = null } return }
    const copies = placed.filter(p => p.layer.id === shaping)
    if (!copies.length) return
    const xs = copies.flatMap(p => [p.abs.x, p.abs.x + p.part.viewBox[2] * p.abs.scaleX]), ys = copies.flatMap(p => [p.abs.y, p.abs.y + p.part.viewBox[3] * p.abs.scaleY])
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
    // Twice the part's size, so the parts around it stay in view; a nose is too small for its points at less than 4x.
    const z = Math.max(.1, Math.min(4, size.w / Math.max(1, (x1 - x0) * 2), size.h / Math.max(1, (y1 - y0) * 2)))
    viewBefore.current ??= { zoom, pan }
    setZoom(z); setPan({ x: -((x0 + x1) / 2 - W / 2) * z, y: -((y0 + y1) / 2 - H / 2) * z })
  }, [shaping]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }))
    observer.observe(host.current!)
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    const down = (e: KeyboardEvent) => { if (e.code === 'Space' && !/INPUT|TEXTAREA/.test((e.target as HTMLElement).tagName)) { e.preventDefault(); setSpace(true) } }
    const up = () => setSpace(false)
    window.addEventListener('keydown', down); window.addEventListener('keyup', up); window.addEventListener('blur', up)
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', up) }
  }, [])
  useEffect(() => {
    const el = svg.current!
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      const next = Math.max(.1, Math.min(4, zoom * Math.exp(-e.deltaY * .0015))), rect = el.getBoundingClientRect()
      const x = e.clientX - rect.left - size.w / 2, y = e.clientY - rect.top - size.h / 2
      setPan({ x: x - (x - pan.x) * next / zoom, y: y - (y - pan.y) * next / zoom }); setZoom(next)
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => el.removeEventListener('wheel', wheel)
  }, [zoom, pan, size])

  const fitView = () => { setZoom(Math.min((size.w - 80) / W, (size.h - 80) / H, 2)); setPan({ x: 0, y: 0 }) }
  const point = (x: number, y: number) => new DOMPoint(x, y).matrixTransform(world.current!.getScreenCTM()!.inverse())

  const start = (e: ReactPointerEvent, p?: Placed, mode: 'move' | 'scale' | 'rotate' = 'move') => {
    if (e.button !== 0 && e.button !== 1) return
    e.stopPropagation(); e.preventDefault()
    svg.current!.setPointerCapture(e.pointerId)
    if (hand || space || e.button === 1) { op.current = { mode: 'pan', x: e.clientX, y: e.clientY, pan }; return }
    if (editingShape) { editingShape.editing.select(null); return }
    if (!p) { select(null); return }
    select(p.layer.id)
    if (p.layer.locked) return
    breakMerge()
    op.current = { mode, placed: p, start: point(e.clientX, e.clientY), t0: { ...p.layer.transform }, left0: p.mirror ? mirrorAbsolute(p.abs, p.part) : p.abs }
  }

  const move = (e: ReactPointerEvent) => {
    const o = op.current
    if (!o) return
    if (o.mode === 'pan') { setPan({ x: o.pan.x + e.clientX - o.x, y: o.pan.y + e.clientY - o.y }); return }
    if (o.mode === 'point') {
      if (!editingShape) return
      const { kind, base, part, editing } = editingShape, q = new DOMPoint(e.clientX, e.clientY).matrixTransform(o.frame.getScreenCTM()!.inverse())
      editing.edit(movePoint(kind, base, editing.shape, o.key, [q.x + o.dx, q.y + o.dy], part.viewBox), 'drag')
      return
    }
    const q = point(e.clientX, e.clientY), { placed: p, t0, left0 } = o, sign = p.mirror ? -1 : 1, id = p.layer.id
    if (o.mode === 'move') {
      let x = t0.x + sign * (q.x - o.start.x)
      // Paired parts are mirrored about the center already; Alt drags without snapping.
      const single = p.layer.slot === 'free' || !slotSpec(p.layer.slot).pair, offset = W / 2 - (center(left0, p).x + x - t0.x)
      const snap = single && !e.altKey && Math.abs(offset) < snapDistance / zoom
      if (snap) x += offset
      setSnapped(snap)
      transform(id, { x, y: t0.y + q.y - o.start.y }, 'drag')
      return
    }
    const c = center(p.abs, p)
    if (o.mode === 'rotate') {
      const delta = (Math.atan2(q.y - c.y, q.x - c.x) - Math.atan2(o.start.y - c.y, o.start.x - c.x)) * 180 / Math.PI
      const angle = t0.rotation + sign * delta
      transform(id, { rotation: e.shiftKey ? Math.round(angle / 15) * 15 : angle }, 'drag')
      return
    }
    // Scale about the left copy's center; a mirrored copy scales by the same ratio.
    const ratio = Math.max(.01, Math.min(100, Math.hypot(q.x - c.x, q.y - c.y) / Math.max(.01, Math.hypot(o.start.x - c.x, o.start.y - c.y))))
    const lc = center(left0, p), sx = left0.scaleX * ratio, sy = left0.scaleY * ratio
    const next = fromAbsolute(p.layer, p.part, { x: lc.x - p.part.viewBox[2] * sx / 2, y: lc.y - p.part.viewBox[3] * sy / 2, scaleX: sx, scaleY: sy, rotation: left0.rotation })
    transform(id, { x: next.x, y: next.y, scaleX: next.scaleX, scaleY: next.scaleY }, 'drag')
  }
  const end = () => { if (op.current?.mode === 'point') breakMerge(); op.current = null; setSnapped(false) }

  // A control point is dragged in the frame of the copy it was grabbed on, so a mirrored copy moves it mirrored.
  const startPoint = (e: ReactPointerEvent<SVGElement>, key: string) => {
    if (e.button !== 0 || hand || space || !editingShape) return
    e.stopPropagation(); e.preventDefault()
    svg.current!.setPointerCapture(e.pointerId)
    const frame = e.currentTarget.parentNode as SVGGElement, q = new DOMPoint(e.clientX, e.clientY).matrixTransform(frame.getScreenCTM()!.inverse())
    const [x, y] = shapedPoints(editingShape.base, editingShape.editing.shape)[key]
    breakMerge(); editingShape.editing.select(key)
    op.current = { mode: 'point', key, frame, dx: x - q.x, dy: y - q.y }
  }
  const handles = (p: Placed) => {
    if (!editingShape || p.layer.id !== editingShape.layer.id) return null
    const { kind, base, editing } = editingShape, points = shapedPoints(base, editing.shape), [vx, vy] = p.part.viewBox
    const rx = 5 / (zoom * p.abs.scaleX), ry = 5 / (zoom * p.abs.scaleY)
    return <g key={`pts-${p.key}`} transform={transformAttr(p.abs, p.part)}><g transform={`translate(${-vx} ${-vy})`}>
      {kind.symmetric && mirroredPoints(kind, base, points).map(([x, y], i) => <ellipse key={i} cx={x} cy={y} rx={rx * .8} ry={ry * .8} fill="none" stroke="#8b5cf6" strokeDasharray="2 2" vectorEffect="non-scaling-stroke" pointerEvents="none" />)}
      {kind.points.map(({ key, label, axis }) => {
        const [x, y] = points[key], active = editing.selected === key
        return <g key={key} data-testid={`point-${key}${p.mirror ? '-mirror' : ''}`} style={{ cursor: axis ? 'ns-resize' : 'move' }} onPointerDown={e => startPoint(e, key)}>
          <title>{label}</title>
          <ellipse cx={x} cy={y} rx={rx * 2.2} ry={ry * 2.2} fill="transparent" />
          <ellipse cx={x} cy={y} rx={rx} ry={ry} fill={active ? '#8b5cf6' : 'white'} stroke="#8b5cf6" strokeWidth={1.5} opacity={p.mirror ? .7 : 1} vectorEffect="non-scaling-stroke" />
        </g>
      })}
    </g></g>
  }

  return (
    <div ref={host} className="relative min-h-0 min-w-0 overflow-hidden bg-muted/40 [background-image:radial-gradient(var(--border)_1px,transparent_1px)] [background-size:16px_16px]">
      <svg ref={svg} aria-label="キャラクターのプレビュー" className={`absolute inset-0 size-full touch-none select-none ${hand || space ? 'cursor-grab' : ''}`} viewBox={`0 0 ${size.w} ${size.h}`}
        onPointerDown={e => start(e)} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end} onContextMenu={e => e.preventDefault()}>
        <defs><pattern id="editor-grid" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="var(--border)" strokeWidth=".7" /></pattern></defs>
        <g ref={world} transform={`translate(${size.w / 2 + pan.x} ${size.h / 2 + pan.y}) scale(${zoom}) translate(${-W / 2} ${-H / 2})`}>
          <rect width={W} height={H} fill="white" stroke="var(--border)" vectorEffect="non-scaling-stroke" />
          {grid && <rect width={W} height={H} fill="url(#editor-grid)" pointerEvents="none" />}
          {guide && !editingShape && <g pointerEvents="none" opacity={.5}>
            {faceTemplate.slots.flatMap(s => {
              const [x, y, w, h] = s.box, boxes = s.pair ? [x, W - x - w] : [x]
              return boxes.map((bx, i) => <g key={`${s.slot}-${i}`}><rect x={bx} y={y} width={w} height={h} fill="none" stroke="#a78bfa" strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />{i === 0 && <text x={bx + 3} y={y + 12} fontSize={10} fill="#8b5cf6">{s.label}</text>}</g>)
            })}
          </g>}
          {placed.map(p => (
            <g key={p.key} transform={transformAttr(p.abs, p.part)} onPointerDown={e => start(e, p)} opacity={editingShape && p.layer.id !== editingShape.layer.id ? .3 : undefined} pointerEvents={editingShape ? 'none' : undefined} style={{ cursor: p.layer.locked ? 'not-allowed' : hand || space ? 'grab' : 'move' }}>
              <Part part={p.part} scope={p.key} /><rect width={p.part.viewBox[2]} height={p.part.viewBox[3]} fill="transparent" />
            </g>
          ))}
          {!reference.moving && <ReferenceLayer reference={reference} />}
          {/* Canvas center lines, above the parts so a filled outline does not hide them. */}
          {(guide || snapped) && <g pointerEvents="none" stroke="#8b5cf6" strokeDasharray="6 4" opacity={.6}>
            <line x1={W / 2} x2={W / 2} y1={0} y2={H} vectorEffect="non-scaling-stroke" {...snapped && { stroke: '#6d28d9', strokeWidth: 2, strokeDasharray: 'none', opacity: 1 / .6 }} />
            {guide && <line x1={0} x2={W} y1={H / 2} y2={H / 2} vectorEffect="non-scaling-stroke" />}
          </g>}
          {placed.map(handles)}
          {!editingShape && placed.filter(p => p.layer.id === selected).map(p => {
            const [, , w, h] = p.part.viewBox, rx = 4 / (zoom * p.abs.scaleX), ry = 4 / (zoom * p.abs.scaleY), stroke = p.layer.locked ? '#a1a1aa' : '#8b5cf6'
            return <g key={`sel-${p.key}`} transform={transformAttr(p.abs, p.part)}>
              <rect width={w} height={h} fill="none" stroke={stroke} strokeWidth={1.2} strokeDasharray={p.mirror ? '4 3' : undefined} vectorEffect="non-scaling-stroke" pointerEvents="none" />
              {!p.layer.locked && <>
                <line x1={w / 2} x2={w / 2} y1={0} y2={-28 / (zoom * p.abs.scaleY)} stroke={stroke} vectorEffect="non-scaling-stroke" />
                <ellipse aria-label="回転ハンドル" cx={w / 2} cy={-28 / (zoom * p.abs.scaleY)} rx={rx * 1.3} ry={ry * 1.3} fill="white" stroke={stroke} vectorEffect="non-scaling-stroke" style={{ cursor: 'grab' }} onPointerDown={e => start(e, p, 'rotate')} />
                {[[0, 0], [w, 0], [0, h], [w, h]].map(([x, y], i) => <rect key={i} x={x - rx} y={y - ry} width={rx * 2} height={ry * 2} fill="white" stroke={stroke} vectorEffect="non-scaling-stroke" style={{ cursor: 'nwse-resize' }} onPointerDown={e => start(e, p, 'scale')} />)}
              </>}
            </g>
          })}
          {/* Above the handles while it is moved, so a drag never catches a part. */}
          {reference.moving && <ReferenceLayer reference={reference} held={hand || space} />}
        </g>
      </svg>
      <ReferenceBar reference={reference} sliders className="absolute top-3 left-3" />
      <div className="absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-0.5 border bg-background px-1.5 py-1 shadow-sm">
        <Button variant="ghost" size="icon-sm" title="元に戻す（Ctrl+Z）" aria-label="元に戻す" disabled={!past.length} onClick={undo}><Undo2 /></Button>
        <Button variant="ghost" size="icon-sm" title="やり直す（Ctrl+Shift+Z）" aria-label="やり直す" disabled={!future.length} onClick={redo}><Redo2 /></Button>
        <span className="mx-1 h-4 w-px bg-border" />
        <Button variant={!(hand || space) ? 'secondary' : 'ghost'} size="icon-sm" title="選択ツール" aria-label="選択ツール" onClick={() => setHand(false)}><MousePointer2 /></Button>
        <Button variant={hand ? 'secondary' : 'ghost'} size="icon-sm" title="手のひらツール（Spaceでも移動）" aria-label="手のひらツール" onClick={() => setHand(true)}><Hand /></Button>
        <span className="mx-1 h-4 w-px bg-border" />
        <Button variant="ghost" size="icon-sm" aria-label="ズームアウト" onClick={() => setZoom(z => Math.max(.1, z - .1))}><Minus /></Button>
        <span className="w-10 text-center text-[10px] tabular-nums text-muted-foreground">{Math.round(zoom * 100)}%</span>
        <Button variant="ghost" size="icon-sm" aria-label="ズームイン" onClick={() => setZoom(z => Math.min(4, z + .1))}><Plus /></Button>
        <Button variant="ghost" size="icon-sm" title="画面に合わせる" aria-label="画面に合わせる" onClick={fitView}><Maximize /></Button>
        <span className="mx-1 h-4 w-px bg-border" />
        <Button variant={guide ? 'secondary' : 'ghost'} size="icon-sm" title="部位の枠と中心線を表示" aria-label="部位の枠を表示" aria-pressed={guide} onClick={() => setGuide(v => !v)}><LayoutTemplate /></Button>
        <Button variant={grid ? 'secondary' : 'ghost'} size="icon-sm" title="グリッド" aria-label="グリッド" aria-pressed={grid} onClick={() => setGrid(v => !v)}><Grid2x2 /></Button>
      </div>
    </div>
  )
}
