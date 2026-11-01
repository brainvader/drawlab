import { describe, it, expect } from 'vitest'
import { emptyCharacter, setSlotPart, updateLayer } from './character'
import { place, toAbsolute, fromAbsolute, mirrorAbsolute } from './render'
import type { PartShape } from './render'

const eye: PartShape = { viewBox: [0, 0, 64, 44], geometry: [{ type: 'path', attributes: { d: 'M0 0H64', stroke: '#000' }, children: [] }] }

describe('キャラクターのレイヤーをキャンバスに配置する', () => {
  it('目は左の枠に収まり、右はキャンバス中央を軸に反転して描かれる', () => {
    const c = setSlotPart(emptyCharacter(), 'eye', 'e')
    const [left, right] = place(c, () => eye)
    expect(left.abs).toMatchObject({ x: 203, y: 272, scaleX: 1, flipX: false })
    expect(right).toMatchObject({ mirror: true, abs: { x: 333, y: 272, flipX: true } })
  })

  it('眉間の幅を広げると左右が同じだけ外へ開き、回転は左右で逆になる', () => {
    let c = setSlotPart(emptyCharacter(), 'eye', 'e')
    c = updateLayer(c, c.layers[0].id, { spacing: 20, transform: { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 10 } })
    const [left, right] = place(c, () => eye)
    expect(left.abs.x).toBe(193); expect(right.abs.x).toBe(343)
    expect(right.abs.rotation).toBe(-10)
  })

  it('キャンバス上の位置から相対値へ戻すと元の調整値に一致し、反転は2回で元に戻る', () => {
    let c = setSlotPart(emptyCharacter(), 'eye', 'e')
    const t = { x: 7, y: -3, scaleX: 1.5, scaleY: .8, rotation: 12 }
    c = updateLayer(c, c.layers[0].id, { spacing: 6, transform: t })
    const abs = toAbsolute(c.layers[0], eye)
    expect(fromAbsolute(c.layers[0], eye, abs)).toEqual(t)
    expect(mirrorAbsolute(mirrorAbsolute(abs, eye), eye)).toEqual(abs)
  })

  it('非表示のレイヤーと見つからないパーツは描かない', () => {
    let c = setSlotPart(setSlotPart(emptyCharacter(), 'eye', 'e'), 'nose', 'missing')
    expect(place(c, id => id === 'e' ? eye : undefined).map(p => p.key)).toHaveLength(2)
    c = updateLayer(c, c.layers[0].id, { visible: false })
    expect(place(c, () => eye).map(p => p.layer.slot)).toEqual(['nose'])
  })
})
