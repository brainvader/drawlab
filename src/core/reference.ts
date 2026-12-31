import { faceTemplate } from './template'

/** Where a reference photo lies on the canvas. x and y are its center; width and height are the image's own pixels. */
export interface Placement { x: number; y: number; width: number; height: number; scale: number; rotation: number; opacity: number; visible: boolean }

type Point = [number, number]

const faceHeight = 400

export const initialPlacement = (width: number, height: number): Placement =>
  ({ x: faceTemplate.width / 2, y: faceTemplate.height / 2, width, height, scale: faceHeight / height, rotation: 0, opacity: .4, visible: true })

/** Moves the photo with one finger, or moves, resizes and turns it with two, so that it stays under the fingers. */
export function dragPhoto(p: Placement, from: Point[], to: Point[]): Placement {
  if (from.length < 2) return { ...p, x: p.x + to[0][0] - from[0][0], y: p.y + to[0][1] - from[0][1] }
  const span = ([a, b]: Point[]): Point => [b[0] - a[0], b[1] - a[1]], mid = ([a, b]: Point[]): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]
  const u = span(from), v = span(to), m0 = mid(from), m1 = mid(to)
  const scale = Math.max(.02, Math.min(20, p.scale * Math.hypot(...v) / Math.max(1, Math.hypot(...u)))), k = scale / p.scale
  const turn = Math.atan2(v[1], v[0]) - Math.atan2(u[1], u[0]), cos = Math.cos(turn) * k, sin = Math.sin(turn) * k, dx = p.x - m0[0], dy = p.y - m0[1]
  const degrees = p.rotation + turn * 180 / Math.PI
  return { ...p, scale, rotation: ((degrees + 180) % 360 + 360) % 360 - 180, x: m1[0] + dx * cos - dy * sin, y: m1[1] + dx * sin + dy * cos }
}
