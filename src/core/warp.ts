import type { Point, PointMap } from './path'

const kernel = (a: Point, b: Point) => {
  const r2 = (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2
  return r2 ? r2 * Math.log(r2) / 2 : 0
}

/** Solves Ax = b in place with partial pivoting; null if A is singular. */
function solve(A: number[][], b: number[][]): number[][] | null {
  const n = A.length
  for (let c = 0; c < n; c++) {
    let pivot = c
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[pivot][c])) pivot = r
    if (Math.abs(A[pivot][c]) < 1e-9) return null
    ;[A[c], A[pivot]] = [A[pivot], A[c]]; [b[c], b[pivot]] = [b[pivot], b[c]]
    for (let r = c + 1; r < n; r++) {
      const f = A[r][c] / A[c][c]
      for (let k = c; k < n; k++) A[r][k] -= f * A[c][k]
      for (let k = 0; k < b[r].length; k++) b[r][k] -= f * b[c][k]
    }
  }
  const x = b.map(row => row.map(() => 0))
  for (let r = n - 1; r >= 0; r--) for (let k = 0; k < b[r].length; k++) {
    let s = b[r][k]
    for (let c = r + 1; c < n; c++) s -= A[r][c] * x[c][k]
    x[r][k] = s / A[r][r]
  }
  return x
}

/** Rotation, uniform scale and translation taking a→A and b→B. */
function similarity(a: Point, b: Point, A: Point, B: Point): PointMap {
  const dx = b[0] - a[0], dy = b[1] - a[1], d2 = dx * dx + dy * dy
  if (!d2) return p => [p[0] + A[0] - a[0], p[1] + A[1] - a[1]]
  const Dx = B[0] - A[0], Dy = B[1] - A[1]
  const re = (Dx * dx + Dy * dy) / d2, im = (Dy * dx - Dx * dy) / d2
  return p => { const x = p[0] - a[0], y = p[1] - a[1]; return [A[0] + re * x - im * y, A[1] + im * x + re * y] }
}

/**
 * Thin-plate spline: the smoothest deformation of the plane that takes every `from` point exactly to its `to` point.
 * With three points it is the affine map through them; with fewer it falls back to a similarity.
 */
export function thinPlate(from: Point[], to: Point[]): PointMap {
  const n = from.length
  if (n === 0) return p => p
  if (n === 1) return p => [p[0] + to[0][0] - from[0][0], p[1] + to[0][1] - from[0][1]]
  const fallback = () => {
    let i = 0, j = 1, best = -1
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
      const d = (from[a][0] - from[b][0]) ** 2 + (from[a][1] - from[b][1]) ** 2
      if (d > best) { best = d; i = a; j = b }
    }
    return similarity(from[i], from[j], to[i], to[j])
  }
  if (n === 2) return fallback()
  const size = n + 3, A = Array.from({ length: size }, () => new Array<number>(size).fill(0)), b = Array.from({ length: size }, () => [0, 0])
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) A[i][j] = kernel(from[i], from[j])
    const row = [1, from[i][0], from[i][1]]
    for (let k = 0; k < 3; k++) { A[i][n + k] = row[k]; A[n + k][i] = row[k] }
    b[i] = [to[i][0], to[i][1]]
  }
  const w = solve(A, b)
  if (!w) return fallback()
  return p => {
    let x = w[n][0] + w[n + 1][0] * p[0] + w[n + 2][0] * p[1], y = w[n][1] + w[n + 1][1] * p[0] + w[n + 2][1] * p[1]
    for (let i = 0; i < n; i++) { const k = kernel(p, from[i]); x += w[i][0] * k; y += w[i][1] * k }
    return [x, y]
  }
}
