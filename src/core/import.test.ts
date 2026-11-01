import { describe, it, expect } from 'vitest'
import eye0001 from '../assets/parts/eye/eye-0001.svg?raw'
import { importSvg, safeAttribute } from './import'
import type { VectorNode } from './import'

const walk = (nodes: VectorNode[]): VectorNode[] => nodes.flatMap(n => [n, ...walk(n.children)])

describe('SVGパーツを安全に取り込む', () => {
  it('グループ・パス・transform・viewBox・インラインスタイルを保持する', () => {
    const { viewBox, geometry } = importSvg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="-10 5 200 100"><g transform="translate(10 20)"><path d="M0 0C10 20 30 40 50 60" fill="blue" style="fill:red;stroke:#123;stroke-width:2"/><ellipse cx="20" cy="30" rx="4" ry="8"/></g></svg>')
    expect(viewBox).toEqual([-10, 5, 200, 100])
    expect(geometry[0].children[0].attributes.transform).toBe('translate(10 20)')
    expect(geometry[0].children[0].children[0].attributes).toMatchObject({ fill: 'red', stroke: '#123', 'stroke-width': '2', d: 'M0 0C10 20 30 40 50 60' })
  })

  it('スクリプト・イベント属性・外部参照を取り除く', () => {
    const { geometry } = importSvg('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" onload="alert(1)"><script>alert(1)</script><foreignObject/><image href="https://bad.test/a"/><a href="javascript:alert(1)"><rect width="10" height="10" onclick="alert(1)" fill="url(https://bad.test/x)"/></a><path d="M0 0L10 10" style="stroke:url(//bad.test/x);fill:#fff"/></svg>')
    const data = JSON.stringify(geometry)
    expect(data).not.toMatch(/script|onload|onclick|foreignObject|href|bad\.test/i)
    expect(data).toContain('#fff')
  })

  it('不正なSVGやサイズの曖昧なSVGを拒否する', () => {
    for (const svg of ['<svg><path></svg>', '<html/>', '<svg viewBox="0 0 0 20"/>', '<svg width="100%" height="100%"><path d="M0 0"/></svg>']) expect(() => importSvg(svg)).toThrow()
    expect(importSvg('<svg width="80px" height="60"><circle r="20"/></svg>').viewBox).toEqual([0, 0, 80, 60])
  })
})

describe('DrawLabのパーツの意味情報を保持して取り込む', () => {
  it('data-part・data-side・data-roleが残り、描画順もSVGの文書順のまま', () => {
    const nodes = walk(importSvg(eye0001).geometry)
    expect(nodes.find(n => n.attributes['data-part'])?.attributes).toMatchObject({ 'data-part': 'eye', 'data-side': 'left' })
    expect(nodes.map(n => n.attributes['data-role']).filter(Boolean)).toEqual(['white-eye', 'lower-lid', 'iris', 'pupil', 'highlight', 'upper-lid'])
  })

  it('制御点data-point-*の座標が元のSVGと同じ値で残る', () => {
    const whiteEye = walk(importSvg(eye0001).geometry).find(n => n.attributes['data-role'] === 'white-eye')!
    expect(whiteEye.attributes).toMatchObject({ 'data-point-inner-canthus': '20,50', 'data-point-outer-canthus': '80,50', 'data-point-upper-apex': '50,25', 'data-point-lower-nadir': '50,72', 'data-point-pupil-center': '50,50' })
  })

  it('意味情報の属性でも、知らない名前や座標でない値は捨てる', () => {
    expect(safeAttribute('data-point-outer-canthus', '80,50')).toBe(true)
    expect(safeAttribute('data-point-outer-canthus', '-1.5,2e1')).toBe(false)
    expect(safeAttribute('data-point-outer-canthus', 'javascript:alert(1)')).toBe(false)
    expect(safeAttribute('data-role', 'upper lid')).toBe(false)
    expect(safeAttribute('data-onclick', 'x')).toBe(false)
    expect(safeAttribute('data-point-', '1,2')).toBe(false)
  })
})
