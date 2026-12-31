import { describe, it, expect } from 'vitest'
import withIris from '../assets/parts/eye/eye-0001.svg?raw'
import pupilOnly from '../assets/parts/eye/eye-0004.svg?raw'
import { importSvg } from './import'
import type { VectorNode } from './import'
import { recolor } from './render'

const fill = (nodes: VectorNode[], role: string): string | undefined => {
  for (const n of nodes) { const f = n.attributes['data-role'] === role ? n.attributes.fill : fill(n.children, role); if (f) return f }
}

describe('瞳の色', () => {
  it('虹彩のある目は虹彩だけ、ない目は瞳孔に色が付く', () => {
    const a = recolor(importSvg(withIris).geometry, { iris: '#123456' }), b = recolor(importSvg(pupilOnly).geometry, { iris: '#123456' })
    expect([fill(a, 'iris'), fill(a, 'pupil')]).toEqual(['#123456', '#111'])
    expect(fill(b, 'pupil')).toBe('#123456')
  })
})
