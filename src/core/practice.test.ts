import { describe, it, expect } from 'vitest'
import { angleDiff, fitLine, grade, habits, lineEnds, makeTask } from './practice'
import type { Point } from './path'

const stroke = (a: Point, b: Point, n = 20): Point[] => Array.from({ length: n + 1 }, (_, i) => [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n])

describe('線1本の練習：角度と長さの採点', () => {
  it('角度は見た目どおり反時計回り（画面のyは下向き）', () => {
    expect(fitLine(stroke([0, 50], [40, 10]))!.angle).toBeCloseTo(45)
    expect(fitLine(stroke([0, 10], [40, 50]))!.angle).toBeCloseTo(135)
    expect(fitLine(stroke([0, 50], [40, 50]))!.angle).toBeCloseTo(0)
  })
  it('引く向きが逆でも同じ角度・同じ長さ', () => {
    const a = fitLine(stroke([0, 50], [30, 10]))!, b = fitLine(stroke([30, 10], [0, 50]))!
    expect(a.angle).toBeCloseTo(b.angle); expect(a.length).toBeCloseTo(50); expect(b.length).toBeCloseTo(50)
  })
  it('角度の差は線の向きを問わない：179°と1°は2°差', () => {
    expect(angleDiff(179, 1)).toBeCloseTo(-2); expect(angleDiff(1, 179)).toBeCloseTo(2); expect(angleDiff(100, 10)).toBeCloseTo(90)
  })
  it('お題の線をそのまま縮尺どおりに引けば誤差ゼロ', () => {
    const task = { angle: 30, length: 40, center: [50, 50] as Point, base: 20, scale: .5 }
    const [a, b] = lineEnds([50, 50], 30, 20), r = grade(task, stroke(a, b))!
    expect(r.angleError).toBeCloseTo(0); expect(r.lengthError).toBeCloseTo(0); expect(r.ratio).toBe(2)
  })
  it('長く・傾けすぎると符号つきで出る', () => {
    const task = { angle: 30, length: 40, center: [50, 50] as Point, base: 20, scale: 1 }
    const [a, b] = lineEnds([50, 50], 35, 44), r = grade(task, stroke(a, b))!
    expect(r.angleError).toBeCloseTo(5); expect(r.lengthError).toBeCloseTo(.1)
  })
  it('お題の線は枠からはみ出さない', () => {
    for (let i = 0; i < 200; i++) {
      const t = makeTask(true)
      for (const [x, y] of lineEnds(t.center, t.angle, t.length)) { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(100); expect(y).toBeGreaterThanOrEqual(0); expect(y).toBeLessThanOrEqual(82) }
    }
  })
  it('角度の範囲ごとの癖を平均で出す', () => {
    const r = (angle: number, angleError: number) => ({ angle, ratio: 1, angleError, lengthError: 0, at: 0 })
    const h = habits([r(10, 2), r(20, 4), r(170, -6)])
    expect(h[0]).toMatchObject({ count: 2, angleError: 3 }); expect(h[5]).toMatchObject({ count: 1, angleError: -6 }); expect(h[2].count).toBe(0)
  })
})
