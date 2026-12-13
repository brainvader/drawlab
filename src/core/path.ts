export type Point = [number, number]
export type PointMap = (p: Point) => Point

const round = (n: number) => Math.round(n * 1000) / 1000 || 0
export const formatPoint = (p: Point) => `${round(p[0])},${round(p[1])}`

type Segment = { cmd: 'M' | 'L' | 'C' | 'Q' | 'Z'; points: Point[] }

const argCount: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 }

function tokenize(d: string): { cmd: string; args: number[] }[] {
  const out: { cmd: string; args: number[] }[] = []
  for (const [, cmd, body] of d.matchAll(/([MLHVCSQTAZ])([^MLHVCSQTAZ]*)/gi)) {
    const n = argCount[cmd.toUpperCase()], args: number[] = []
    let rest = body
    for (;;) {
      rest = rest.replace(/^[\s,]+/, '')
      // Arc flags may be written without separators ("a5 5 0 0110 10").
      const flag = n === 7 && (args.length % 7 === 3 || args.length % 7 === 4)
      const m = (flag ? /^[01]/ : /^[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/i).exec(rest)
      if (!m) break
      args.push(Number(m[0])); rest = rest.slice(m[0].length)
    }
    if (n === 0) { out.push({ cmd, args: [] }); continue }
    for (let i = 0; i + n <= args.length; i += n) {
      // Coordinate pairs after the first one of a moveto are linetos.
      const c = i > 0 && cmd === 'M' ? 'L' : i > 0 && cmd === 'm' ? 'l' : cmd
      out.push({ cmd: c, args: args.slice(i, i + n) })
    }
  }
  return out
}

/** SVG spec F.6.5: endpoint arc to cubic curves of at most 90 degrees each. */
function arcToCubics(p0: Point, rx: number, ry: number, rotation: number, large: boolean, sweep: boolean, p1: Point): Point[][] {
  rx = Math.abs(rx); ry = Math.abs(ry)
  if (!rx || !ry || (p0[0] === p1[0] && p0[1] === p1[1])) return [[p0, p1, p1]]
  const phi = rotation * Math.PI / 180, cos = Math.cos(phi), sin = Math.sin(phi)
  const dx = (p0[0] - p1[0]) / 2, dy = (p0[1] - p1[1]) / 2
  const x = cos * dx + sin * dy, y = cos * dy - sin * dx
  const grow = Math.sqrt(Math.max(1, (x / rx) ** 2 + (y / ry) ** 2))
  rx *= grow; ry *= grow
  const k = Math.sqrt(Math.max(0, (rx * ry) ** 2 / ((rx * y) ** 2 + (ry * x) ** 2) - 1)) * (large === sweep ? -1 : 1)
  const cx = k * rx * y / ry, cy = -k * ry * x / rx
  const a0 = Math.atan2((y - cy) / ry, (x - cx) / rx)
  let sweepAngle = Math.atan2((-y - cy) / ry, (-x - cx) / rx) - a0
  if (sweep && sweepAngle < 0) sweepAngle += 2 * Math.PI
  if (!sweep && sweepAngle > 0) sweepAngle -= 2 * Math.PI
  const n = Math.max(1, Math.ceil(Math.abs(sweepAngle) / (Math.PI / 2) - 1e-9)), step = sweepAngle / n, t = 4 / 3 * Math.tan(step / 4)
  const at = (u: number, v: number): Point => [
    cos * rx * u - sin * ry * v + cos * cx - sin * cy + (p0[0] + p1[0]) / 2,
    sin * rx * u + cos * ry * v + sin * cx + cos * cy + (p0[1] + p1[1]) / 2,
  ]
  return Array.from({ length: n }, (_, i) => {
    const a = a0 + i * step, b = a + step
    return [
      at(Math.cos(a) - t * Math.sin(a), Math.sin(a) + t * Math.cos(a)),
      at(Math.cos(b) + t * Math.sin(b), Math.sin(b) - t * Math.cos(b)),
      i === n - 1 ? p1 : at(Math.cos(b), Math.sin(b)),
    ]
  })
}

/** Absolute M/L/C/Q/Z segments, so every remaining number is a coordinate that can be moved on its own. */
function parsePath(d: string): Segment[] {
  const out: Segment[] = []
  let cur: Point = [0, 0], start: Point = [0, 0], handle: Point = cur, last = ''
  for (const { cmd, args } of tokenize(d)) {
    const C = cmd.toUpperCase(), o: Point = cmd === C ? [0, 0] : cur
    const pts: Point[] = []
    if (C !== 'A' && C !== 'H' && C !== 'V') for (let i = 0; i + 1 < args.length; i += 2) pts.push([args[i] + o[0], args[i + 1] + o[1]])
    const reflected = (kinds: string): Point => kinds.includes(last) ? [2 * cur[0] - handle[0], 2 * cur[1] - handle[1]] : cur
    const push = (c: Segment['cmd'], points: Point[]) => {
      out.push({ cmd: c, points })
      if (points.length > 1) handle = points[points.length - 2]
      if (points.length) cur = points[points.length - 1]
    }
    if (C === 'M') { push('M', pts); start = cur }
    else if (C === 'L') push('L', pts)
    else if (C === 'H') push('L', [[args[0] + o[0], cur[1]]])
    else if (C === 'V') push('L', [[cur[0], args[0] + o[1]]])
    else if (C === 'C') push('C', pts)
    else if (C === 'S') push('C', [reflected('CS'), ...pts])
    else if (C === 'Q') push('Q', pts)
    else if (C === 'T') push('Q', [reflected('QT'), ...pts])
    else if (C === 'A') for (const c of arcToCubics(cur, args[0], args[1], args[2], !!args[3], !!args[4], [args[5] + o[0], args[6] + o[1]])) push('C', c)
    else { push('Z', []); cur = start }
    last = C
  }
  return out
}

export function mapPath(d: string, f: PointMap): string {
  return parsePath(d).map(s => s.cmd + s.points.map(p => formatPoint(f(p))).join(' ')).join(' ')
}

export function ellipsePath(cx: number, cy: number, rx: number, ry: number): string {
  return `M${cx - rx},${cy} A${rx},${ry} 0 0 1 ${cx},${cy - ry} A${rx},${ry} 0 0 1 ${cx + rx},${cy} A${rx},${ry} 0 0 1 ${cx},${cy + ry} A${rx},${ry} 0 0 1 ${cx - rx},${cy} Z`
}
