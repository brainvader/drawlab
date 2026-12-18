import type { Point } from './path'

/**
 * Line practice: copy a line's angle and its length relative to a base line. The drawing area shows the base line at
 * another scale, so the length has to be judged as a proportion, not copied as a size.
 */

/** A task: the line's angle (degrees, counter-clockwise from horizontal as seen, 0–180), its length, and where it sits in the sample. */
export interface LineTask { angle: number; length: number; center: Point; base: number; scale: number }
/** One graded attempt: errors are signed (drawn minus asked); the length error is a ratio (0.1 = drawn 10% too long). */
export interface LineResult { angle: number; ratio: number; angleError: number; lengthError: number; at: number }

/** A random task in a 100×100 box: a base line of `base` units, and the drawing side scaled by 0.6–1.4 when `vary` is on. */
export function makeTask(vary: boolean, random = Math.random): LineTask {
  const angle = random() * 180, length = 25 + random() * 40, base = 20
  const a = angle * Math.PI / 180, hx = Math.abs(Math.cos(a)) * length / 2, hy = Math.abs(Math.sin(a)) * length / 2
  // Keep the line inside the box and clear of the base line along the bottom.
  const cx = 10 + hx + random() * Math.max(0, 80 - 2 * hx), cy = 8 + hy + random() * Math.max(0, 72 - 2 * hy)
  return { angle, length, center: [cx, cy], base, scale: vary ? .6 + random() * .8 : 1 }
}

/** The ends of a line through `center` at `angle` (screen y down, so counter-clockwise as seen means negative y). */
export function lineEnds(center: Point, angle: number, length: number): [Point, Point] {
  const a = angle * Math.PI / 180, dx = Math.cos(a) * length / 2, dy = -Math.sin(a) * length / 2
  return [[center[0] - dx, center[1] - dy], [center[0] + dx, center[1] + dy]]
}

/**
 * The straight line that best fits a drawn stroke: its direction is the stroke's principal axis (so a wobble or a hook
 * at an end barely moves it), its length the stroke's extent along that axis.
 */
export function fitLine(points: Point[]): { angle: number; length: number; center: Point } | null {
  if (points.length < 2) return null
  const mx = points.reduce((s, p) => s + p[0], 0) / points.length, my = points.reduce((s, p) => s + p[1], 0) / points.length
  let sxx = 0, syy = 0, sxy = 0
  for (const [x, y] of points) { sxx += (x - mx) ** 2; syy += (y - my) ** 2; sxy += (x - mx) * (y - my) }
  const theta = Math.atan2(2 * sxy, sxx - syy) / 2, ux = Math.cos(theta), uy = Math.sin(theta)
  const along = points.map(([x, y]) => (x - mx) * ux + (y - my) * uy), lo = Math.min(...along), hi = Math.max(...along)
  if (hi - lo < 1e-6) return null
  const angle = ((-theta * 180 / Math.PI) % 180 + 180) % 180
  return { angle, length: hi - lo, center: [mx + ux * (lo + hi) / 2, my + uy * (lo + hi) / 2] }
}

/** Signed difference of two line angles, wrapped to (-90, 90]: a line has no direction, so 179° and 1° are 2° apart. */
export function angleDiff(drawn: number, asked: number): number {
  const d = ((drawn - asked) % 180 + 180) % 180
  return d > 90 ? d - 180 : d
}

/** Grades a stroke against a task. */
export function grade(task: LineTask, points: Point[], at = Date.now()): LineResult | null {
  const fit = fitLine(points)
  if (!fit) return null
  return { angle: task.angle, ratio: task.length / task.base, angleError: angleDiff(fit.angle, task.angle), lengthError: fit.length / (task.length * task.scale) - 1, at }
}

/** A habit per range of angles: mean signed errors of the results in each 30° bucket (0–30, 30–60, …). */
export function habits(results: LineResult[]): { from: number; count: number; angleError: number; lengthError: number }[] {
  return Array.from({ length: 6 }, (_, i) => {
    const r = results.filter(x => Math.min(5, Math.floor(x.angle / 30)) === i), n = r.length
    return { from: i * 30, count: n, angleError: n ? r.reduce((s, x) => s + x.angleError, 0) / n : 0, lengthError: n ? r.reduce((s, x) => s + x.lengthError, 0) / n : 0 }
  })
}
