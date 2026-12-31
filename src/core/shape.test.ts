import { describe, it, expect } from 'vitest'
import eye0001 from './fixtures/eye-0001.svg?raw'
import eye0003 from './fixtures/eye-0003.svg?raw'
import { emptyCharacter, setSlotPart } from './character'
import { partSvg } from './export'
import { importSvg } from './import'
import type { VectorNode } from './import'
import { mapPath } from './path'
import { place } from './render'
import { applyShape, openness, readPoints, setOpenness, emptyShape } from './shape'
import brow0001 from '../assets/parts/eyebrow/eyebrow-0001.svg?raw'
import mouth0001 from '../assets/parts/mouth/mouth-0001.svg?raw'
import mouth0003 from '../assets/parts/mouth/mouth-0003.svg?raw'
import nose0003 from '../assets/parts/nose/nose-0003.svg?raw'
import outline0001 from '../assets/parts/outline/outline-0001.svg?raw'

const eye = importSvg(eye0001), base = readPoints(eye.geometry)!.points
const walk = (nodes: VectorNode[]): VectorNode[] => nodes.flatMap(n => [n, ...walk(n.children)])
const role = (nodes: VectorNode[], r: string) => walk(nodes).find(n => n.attributes['data-role'] === r)!.attributes

describe('パスの座標を動かす', () => {
  const shift = (d: string) => mapPath(d, ([x, y]) => [x + 1, y + 2])
  it('相対・省略形の命令も絶対座標にして動かす', () => {
    expect(shift('m10 10 5 5h5v-5z')).toBe('M11,12 L16,17 L21,17 L21,12 Z')
    expect(shift('M0 0C0 5 5 10 10 10S20 5 20 0')).toBe('M1,2 C1,7 6,12 11,12 C16,12 21,7 21,2')
    expect(shift('M0 0Q5 5 10 0T20 0')).toBe('M1,2 Q6,7 11,2 Q16,-3 21,2')
  })
  it('円弧は正しい側を通り、区切りのないフラグも読める', () => {
    expect(mapPath('M0 0A10 10 0 0110 10', p => p)).toBe('M0,0 C5.523,0 10,4.477 10,10')
  })
})

describe('目の制御点を動かして形を変える', () => {
  it('目尻を動かすと、同じ制御点を持つ部品すべてが更新され、目頭は動かない', () => {
    const g = applyShape(eye.geometry, { points: { 'outer-canthus': [2, -8] } })
    expect(role(g, 'upper-lid').d).toBe('M20,50 Q50,25 82,42')
    expect(role(g, 'lower-lid').d).toBe('M20,50 Q50,72 82,42')
    for (const r of ['white-eye', 'upper-lid', 'lower-lid']) expect(role(g, r)).toMatchObject({ 'data-point-inner-canthus': '20,50', 'data-point-outer-canthus': '82,42' })
    expect(role(g, 'white-eye').d).toMatch(/^M20,50 .*82,42/)
  })

  it('瞳孔中心を動かすと虹彩・瞳孔・ハイライトだけがついてくる', () => {
    const g = applyShape(eye.geometry, { points: { 'pupil-center': [5, 1] }, iris: 1.5 })
    expect(role(g, 'iris')).toMatchObject({ cx: '55', cy: '51', r: '21' })
    expect(role(g, 'pupil')).toMatchObject({ cx: '55', cy: '51', r: '8' })
    expect(walk(g).find(n => n.attributes.r === '3.5')!.attributes).toMatchObject({ cx: '62', cy: '45' })
    expect(role(g, 'upper-lid').d).toBe('M20,50 Q50,25 80,50')
  })

  it('目の開閉は0.5が元の形、0で上まぶたが下まぶたに重なる', () => {
    expect(openness(base, emptyShape())).toBe(.5)
    const closed = setOpenness(base, emptyShape(), 0, eye.viewBox)
    expect(openness(base, closed)).toBe(0)
    expect(role(applyShape(eye.geometry, closed), 'upper-lid').d).toBe('M20,50 Q50,72 80,50')
  })

  it('変形した形をSVGにして読み直しても同じ形で、もう一度変形できる', () => {
    const g = applyShape(eye.geometry, { points: { 'upper-apex': [0, 10] } })
    const again = importSvg(partSvg({ viewBox: eye.viewBox, geometry: g })).geometry
    expect(role(again, 'iris')['clip-path']).toBe('url(#eye-opening)')
    expect(readPoints(again)!.points['upper-apex']).toEqual([50, 35])
    const twice = applyShape(again, { points: { 'upper-apex': [0, 5] } })
    expect(role(twice, 'upper-lid').d).toBe('M20,50 Q50,40 80,50')
    expect(walk(twice).filter(n => n.attributes.id === 'eye-opening')).toHaveLength(1)
  })
})

describe('目の向きを顔に合わせる', () => {
  it('目頭が左にある目は、画面左では反転して目頭が鼻側に来る', () => {
    const [left, right] = place(setSlotPart(emptyCharacter(), 'eye', 'e'), () => importSvg(eye0003))
    expect([left.abs.flipX, right.abs.flipX]).toEqual([true, false])
  })
})

describe('鼻と口の制御点を動かして形を変える', () => {
  const moved = (svg: string, points: Record<string, [number, number]>) => {
    const { geometry } = importSvg(svg), out = applyShape(geometry, { points }), d = walk(out).find(n => n.attributes.d)!.attributes.d
    return { geometry: out, ends: [...d.matchAll(/(-?[\d.]+),(-?[\d.]+)(?= [CZ]|$)/g)].map(m => [Number(m[1]), Number(m[2])]) }
  }
  const near = (ends: number[][], [x, y]: [number, number]) => Math.min(...ends.map(p => Math.hypot(p[0] - x, p[1] - y)))

  it('一本線の口も、口角と中央を動かした先を通る曲線になる', () => {
    const { geometry, ends } = moved(mouth0001, { 'mouth-left': [-4, -3], 'mouth-right': [2, 1], 'mouth-center': [5, 8] })
    for (const p of [[8, 17], [70, 21], [45, 28]] as [number, number][]) expect(near(ends, p)).toBeLessThan(.01)
    expect(readPoints(geometry)!.points['mouth-center']).toEqual([45, 28])
  })
  it('下の線がある口だけ、開き具合を変えられる', () => {
    expect(readPoints(importSvg(mouth0001).geometry)!.kind.points.map(p => p.key)).not.toContain('mouth-lower')
    const { ends } = moved(mouth0003, { 'mouth-lower': [0, 6] })
    expect(near(ends, [40, 44])).toBeLessThan(.01); expect(near(ends, [15, 11])).toBeLessThan(.01)
  })
  it('鼻筋のある鼻は、鼻先を動かさずに鼻筋だけ伸ばせる', () => {
    const { ends } = moved(nose0003, { 'nose-bridge': [0, -8] })
    expect(near(ends, [18, -3])).toBeLessThan(.01); expect(near(ends, [10, 22])).toBeLessThan(.01); expect(near(ends, [21, 24])).toBeLessThan(.01)
  })
})

describe('眉と輪郭の制御点を動かして形を変える', () => {
  it('眉山だけを動かすと、眉頭と眉尻はそのままで弧の高さが変わる', () => {
    const brow = importSvg(brow0001), g = applyShape(brow.geometry, { points: { 'brow-peak': [0, -4] } }), d = role(g, 'brow').d
    expect(d).toMatch(/^M6,15 /); expect(d).toMatch(/68,12$/)
    expect(role(g, 'brow')['data-point-brow-peak']).toBe('32.5,3.5')
    expect(role(applyShape(brow.geometry, { points: {}, weight: 2 }), 'brow')['stroke-width']).toBe('7')
  })

  it('輪郭の頬を外へ出すと、反対側の頬も同じだけ外へ出て、頭頂とあご先は動かない', () => {
    const face = importSvg(outline0001), d = role(applyShape(face.geometry, { points: { cheek: [-10, 0] } }), 'face').d
    expect(d).toMatch(/^M18,150 /)
    expect(d).toContain('282,150'); expect(d).toContain('150,16'); expect(d).toContain('150,286')
  })

  it('輪郭をどの形に変えても、曲線のつなぎ目に角ができない', () => {
    const { geometry, viewBox } = importSvg(outline0001), { kind, points } = readPoints(geometry)!
    for (const preset of kind.presets) {
      const d = role(applyShape(geometry, preset.shape(points, viewBox)), 'face').d
      const curves = [...mapPath(d, p => p).matchAll(/C([^C Z]+) ([^C Z]+) ([^C Z]+)/g)].map(m => m.slice(1).map(p => p.split(',').map(Number)))
      curves.forEach(([, h, p], i) => {
        const n = curves[(i + 1) % curves.length][0], a = [p[0] - h[0], p[1] - h[1]], b = [n[0] - p[0], n[1] - p[1]]
        const degrees = Math.abs(Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1])) * 180 / Math.PI
        expect(degrees, `${preset.label} ${i}`).toBeLessThan(3) // The drawing itself turns 1.7 degrees at the cheek.
      })
    }
  })

  it('眉頭が左にある眉は、目と同じく画面左では反転して眉頭が鼻側に来る', () => {
    const [left, right] = place(setSlotPart(emptyCharacter(), 'eyebrow', 'b'), () => importSvg(brow0001))
    expect([left.abs.flipX, right.abs.flipX]).toEqual([true, false])
  })
})

describe('目は元の形でもまぶたの内側だけに描く', () => {
  const clipped = (nodes: VectorNode[]): string[] => nodes.flatMap(n => [...n.attributes['clip-path'] ? [n.attributes['data-role']] : [], ...clipped(n.children)])
  it('形を変えていない目でも、白目・虹彩・瞳孔・ハイライトを切り抜く', () => {
    expect(clipped(applyShape(eye.geometry)).sort()).toEqual(['highlight', 'iris', 'pupil', 'white-eye'])
    expect(clipped(applyShape(eye.geometry, emptyShape()))).toHaveLength(4)
  })
  it('眉は形を変えていなければそのまま', () => {
    const brow = importSvg(brow0001).geometry
    expect(applyShape(brow)).toBe(brow)
  })
})
