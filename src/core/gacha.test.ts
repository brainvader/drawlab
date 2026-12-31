import { describe, it, expect } from 'vitest'
import catalog from '@/data/parts-catalog.json'
import { bundledParts } from './part'
import type { CatalogEntry } from './part'
import { emptyCharacter, setSlotPart } from './character'
import { gachaRanges, irisColors, rollCharacter } from './gacha'
import { resize } from './render'
import { validShape } from './shape'
import { faceTemplate } from './template'

const parts = bundledParts(catalog as CatalogEntry[])
// A small seeded generator, so a failure can be replayed.
const seeded = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) % 2 ** 32; return seed / 2 ** 32 }

describe('ガチャで顔を作る', () => {
  it('図鑑にパーツがある部位はすべて埋まり、部位に合う種類のパーツが入る', () => {
    const c = rollCharacter(emptyCharacter(), parts, new Set(), seeded(1))
    for (const spec of faceTemplate.slots) {
      const layer = c.layers.find(l => l.slot === spec.slot), fits = parts.some(p => spec.accepts.includes(p.partType))
      expect(!!layer).toBe(fits)
      if (layer) expect(spec.accepts).toContain(parts.find(p => p.id === layer.partId)!.partType)
    }
  })
  it('鍵をかけた部位はそのまま残る', () => {
    const first = rollCharacter(emptyCharacter(), parts, new Set(), seeded(2))
    const again = rollCharacter(first, parts, new Set(['eye', 'mouth']), seeded(3))
    for (const slot of ['eye', 'mouth'] as const) expect(again.layers.find(l => l.slot === slot)).toEqual(first.layers.find(l => l.slot === slot))
  })
  it('位置・大きさ・間隔は決めた範囲に収まり、形はプリセットの混ぜ合わせ、瞳の色は色見本から', () => {
    for (let seed = 0; seed < 50; seed++) {
      const c = rollCharacter(emptyCharacter(), parts, new Set(), seeded(seed))
      for (const l of c.layers) {
        const r = gachaRanges[l.slot as keyof typeof gachaRanges]!
        const at = resize(l, parts.find(p => p.id === l.partId)!, l.transform, 1, 1)
        expect(at.x).toBeCloseTo(0); expect(at.y).toBeGreaterThanOrEqual(r.y[0] - 1e-9); expect(at.y).toBeLessThanOrEqual(r.y[1] + 1e-9)
        expect(l.transform.scaleX).toBeGreaterThanOrEqual(r.scale[0]); expect(l.transform.scaleX).toBeLessThanOrEqual(r.scale[1])
        if (r.spacing) { expect(l.spacing!).toBeGreaterThanOrEqual(r.spacing[0]); expect(l.spacing!).toBeLessThanOrEqual(r.spacing[1]) }
        if (l.shape) expect(validShape(l.shape)).toBe(true)
        if (l.slot === 'eye') expect(irisColors).toContain(l.color?.iris)
      }
    }
  })
  it('前髪と後ろ髪は同じ色になり、片方に鍵をかけるともう片方がその色に合う', () => {
    const fill = (c: ReturnType<typeof emptyCharacter>, slot: string) => c.layers.find(l => l.slot === slot)!.color?.fill
    const first = rollCharacter(emptyCharacter(), parts, new Set(), seeded(5)), again = rollCharacter(first, parts, new Set(['hair_front']), seeded(6))
    expect(fill(first, 'hair_back')).toBe(fill(first, 'hair_front'))
    expect(fill(again, 'hair_back')).toBe(fill(first, 'hair_front'))
  })
  it('同じ乱数なら同じ顔になる', () => {
    expect(rollCharacter(emptyCharacter(), parts, new Set(), seeded(7))).toMatchObject({ layers: rollCharacter(emptyCharacter(), parts, new Set(), seeded(7)).layers.map(l => ({ ...l, id: expect.any(String) })) })
  })
  it('合うパーツが図鑑にない部位は手を付けない', () => {
    const withHair = setSlotPart(emptyCharacter(), 'hair_front', 'my-hair')
    expect(rollCharacter(withHair, parts.filter(p => !p.partType.startsWith('hair')), new Set(), seeded(4)).layers.find(l => l.slot === 'hair_front')?.partId).toBe('my-hair')
  })
})
