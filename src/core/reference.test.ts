import { describe, it, expect } from 'vitest'
import { dragPhoto, initialPlacement } from './reference'
import type { Placement } from './reference'

/** Where a canvas point lies on the photo. */
const onPhoto = (p: Placement, [x, y]: number[]) => {
  const a = -p.rotation * Math.PI / 180, dx = x - p.x, dy = y - p.y
  return [(dx * Math.cos(a) - dy * Math.sin(a)) / p.scale, (dx * Math.sin(a) + dy * Math.cos(a)) / p.scale]
}

describe('参考写真を指で動かす', () => {
  it('2本指で広げて回しても、指の下の場所が指についてくる', () => {
    const p = { ...initialPlacement(800, 1000), rotation: 20 }, from: [number, number][] = [[200, 250], [380, 300]], to: [number, number][] = [[150, 320], [400, 180]]
    const q = dragPhoto(p, from, to)
    from.forEach((f, i) => { const a = onPhoto(p, f), b = onPhoto(q, to[i]); expect(b[0]).toBeCloseTo(a[0]); expect(b[1]).toBeCloseTo(a[1]) })
  })
})
