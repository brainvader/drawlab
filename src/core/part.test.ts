import { describe, it, expect } from 'vitest'
import catalog from '../data/parts-catalog.json'
import eye0001 from '../assets/parts/eye/eye-0001.svg?raw'
import { definePart, bundledParts, searchParts } from './part'
import type { CatalogEntry } from './part'

const entries = catalog as CatalogEntry[]

describe('パーツを検索する', () => {
  const parts = entries
  it('ラベル・説明・印象・タグ・部位名のどれかに含まれる語で探せ、#はあってもなくてもよい', () => {
    expect(searchParts(parts, '猫目').map(p => p.id)).toEqual(['eye-0004'])
    expect(searchParts(parts, '#たれ目').map(p => p.id)).toEqual(['eye-0002'])
    expect(searchParts(parts, 'やさしい').map(p => p.id)).toEqual(['eye-0001', 'eye-0002', 'eyebrow-0001', 'outline-0001', 'hair-back-0002', 'mouth-0002', 'nose-0004'])
    expect(searchParts(parts, '輪郭').map(p => p.id)).toEqual(['outline-0001'])
  })
  it('空白で区切った語はすべて含むものだけが残り、空なら全件', () => {
    expect(searchParts(parts, 'クール　目').map(p => p.id)).toEqual(['eye-0003', 'eye-0004'])
    expect(searchParts(parts, '  ')).toHaveLength(parts.length)
  })
})

describe('カタログのパーツを読み込む', () => {
  it('カタログの全エントリが、同梱SVGの形状つきで読み込まれる', () => {
    const parts = bundledParts(entries)
    expect(parts.map(p => p.id)).toEqual(entries.map(e => e.id))
    parts.forEach((p, i) => {
      expect(p.viewBox.join(' ')).toBe(entries[i].normalizedViewBox)
      expect(JSON.stringify(p.geometry)).toContain(`"data-part":"${entries[i].partType}"`)
    })
    expect(parts[1]).toMatchObject({ label: 'たれ目', impressions: ['やさしい', 'かわいい', 'おっとり'], tags: ['#たれ目'] })
  })

  it('カタログのviewBoxとSVGのviewBoxが食い違うと読み込まない', () => {
    expect(() => definePart({ ...entries[0], normalizedViewBox: '0 0 200 100' }, eye0001)).toThrow(/viewBox/)
  })

  it('カタログのpartTypeとSVGのdata-partが食い違うと読み込まない', () => {
    expect(() => definePart({ ...entries[0], partType: 'mouth' }, eye0001)).toThrow(/data-part/)
  })

  it('カタログが指すSVGファイルが同梱されていなければ読み込まない', () => {
    expect(() => bundledParts([{ ...entries[0], svgPath: 'src/assets/parts/eye/eye-9999.svg' }])).toThrow(/eye-9999/)
  })
})
