import { useEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import { Link } from 'react-router'
import { ChevronLeft, RotateCcw, SkipForward } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { fitLine, grade, habits, lineEnds, makeTask } from '@/core/practice'
import type { LineResult, LineTask } from '@/core/practice'
import type { Point } from '@/core/path'
import { confirmDanger } from '@/lib/confirm'

const historyKey = 'drawlab.practice.line'
const varyKey = 'drawlab.practice.line.vary'
const loadHistory = (): LineResult[] => { try { const v = JSON.parse(localStorage.getItem(historyKey) ?? '[]'); return Array.isArray(v) ? v : [] } catch { return [] } }
// Rounded first, so a tiny error shows as 0 and never as -0.
const signed = (v: number, unit: string) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v)}${unit}`
const pct = (v: number) => signed(Math.round(v * 100), '%')
const deg = (v: number) => signed(Math.round(v * 10) / 10, '°')
// Within these the copy counts as good.
const goodAngle = 3, goodLength = .08

/** The base line both sides share, along the bottom-left: the length is judged against it. */
function BaseLine({ length }: { length: number }) {
  return <g pointerEvents="none">
    <line x1={8} y1={92} x2={8 + length} y2={92} stroke="#a1a1aa" strokeWidth={.8} strokeLinecap="round" />
    <text x={8} y={97.5} fontSize={3} fill="#a1a1aa">基準</text>
  </g>
}

/** Practice: copy one line's angle and its length relative to the base line. */
export function LinePracticePage() {
  const [vary, setVary] = useState(() => localStorage.getItem(varyKey) !== 'false')
  const [task, setTask] = useState<LineTask>(() => makeTask(vary))
  const [points, setPoints] = useState<Point[]>([])
  const [drawing, setDrawing] = useState(false)
  const [result, setResult] = useState<LineResult | null>(null)
  const [history, setHistory] = useState(loadHistory)
  const svg = useRef<SVGSVGElement>(null)
  useEffect(() => { localStorage.setItem(historyKey, JSON.stringify(history.slice(-500))) }, [history])
  useEffect(() => { localStorage.setItem(varyKey, String(vary)) }, [vary])

  const next = () => { setTask(makeTask(vary)); setPoints([]); setResult(null) }
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if ((e.key === ' ' || e.key === 'Enter') && result) { e.preventDefault(); next() } }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })

  const at = (e: { clientX: number; clientY: number }): Point => { const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse()); return [p.x, p.y] }
  const down = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (result || e.button !== 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    setDrawing(true); setPoints([at(e)])
  }
  const move = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (!drawing) return
    const events = e.nativeEvent.getCoalescedEvents?.() ?? []
    setPoints(p => [...p, ...(events.length ? events : [e.nativeEvent]).map(at)])
  }
  const up = () => {
    if (!drawing) return
    setDrawing(false)
    const fit = fitLine(points)
    // A tap or a tiny scribble is not an attempt.
    if (!fit || fit.length < 3) { setPoints([]); return }
    const r = grade(task, points)
    if (r) { setResult(r); setHistory(h => [...h, r]) }
  }

  const fit = result ? fitLine(points) : null
  const answer = fit && lineEnds(fit.center, task.angle, task.length * task.scale)
  const [s0, s1] = lineEnds(task.center, task.angle, task.length)
  const recent = history.slice(-20)
  const mean = (f: (r: LineResult) => number) => recent.length ? recent.reduce((s, r) => s + Math.abs(f(r)), 0) / recent.length : 0
  const good = result && Math.abs(result.angleError) <= goodAngle && Math.abs(result.lengthError) <= goodLength

  return (
    <div className="flex h-dvh flex-col bg-background">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b px-3">
        <Button asChild variant="ghost" size="icon-sm"><Link to="/" aria-label="プロジェクト一覧へ" title="プロジェクト一覧へ"><ChevronLeft /></Link></Button>
        <h1 className="shrink-0 text-sm font-semibold">練習：線を写す</h1>
        <label className="ml-4 flex items-center gap-1.5 text-xs" title="右側の基準線の長さを毎回変えます。長さを大きさではなく比で測る練習になります">
          <input type="checkbox" checked={vary} onChange={e => setVary(e.target.checked)} className="accent-violet-500" />基準線の長さを変える
        </label>
        <Button variant="outline" size="sm" className="ml-auto" onClick={next}><SkipForward />{result ? '次へ（Space）' : 'とばす'}</Button>
      </header>
      <main className="flex min-h-0 flex-1 gap-6 p-6">
        <section className="flex min-h-0 flex-1 flex-col gap-2">
          <h2 className="text-xs text-muted-foreground">見本</h2>
          <svg aria-label="見本" viewBox="0 0 100 100" className="aspect-square max-h-full w-full border bg-white">
            <BaseLine length={task.base} />
            <line x1={s0[0]} y1={s0[1]} x2={s1[0]} y2={s1[1]} stroke="#18181b" strokeWidth={.8} strokeLinecap="round" />
          </svg>
        </section>
        <section className="flex min-h-0 flex-1 flex-col gap-2">
          <h2 className="text-xs text-muted-foreground">ここに同じ角度、基準線に対して同じ長さで1本引く（場所はどこでも）</h2>
          <svg ref={svg} aria-label="線を引く" viewBox="0 0 100 100" className={`aspect-square max-h-full w-full touch-none border bg-white select-none ${result ? '' : 'cursor-crosshair'}`}
            onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
            <BaseLine length={task.base * task.scale} />
            {points.length > 1 && <polyline points={points.map(p => p.join(',')).join(' ')} fill="none" stroke="#18181b" strokeWidth={.8} strokeLinecap="round" strokeLinejoin="round" pointerEvents="none" />}
            {answer && <line x1={answer[0][0]} y1={answer[0][1]} x2={answer[1][0]} y2={answer[1][1]} stroke="#10b981" strokeWidth={.6} strokeDasharray="2 1.2" strokeLinecap="round" pointerEvents="none" />}
          </svg>
        </section>
        <aside className="flex w-64 shrink-0 flex-col gap-4 text-xs">
          <div className="border p-3">
            <h2 className="mb-2 font-semibold">今回</h2>
            {result ? <>
              <p className={`mb-1 text-sm font-semibold ${good ? 'text-emerald-600' : ''}`}>{good ? 'ぴったり！' : '緑の点線が正解です'}</p>
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 tabular-nums">
                <dt>角度</dt><dd>{deg(result.angleError)}<span className="ml-1 text-muted-foreground">（お題 {task.angle.toFixed(0)}°）</span></dd>
                <dt>長さ</dt><dd>{pct(result.lengthError)}<span className="ml-1 text-muted-foreground">（基準の {result.ratio.toFixed(2)} 倍）</span></dd>
              </dl>
              <p className="mt-2 text-muted-foreground">角度の＋は反時計回りに傾けすぎ、長さの＋は長すぎです。</p>
            </> : <p className="text-muted-foreground">右の枠に線を引くと採点します。</p>}
          </div>
          <div className="border p-3">
            <h2 className="mb-2 font-semibold">直近{recent.length}回の平均のずれ</h2>
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 tabular-nums">
              <dt>角度</dt><dd>{mean(r => r.angleError).toFixed(1)}°</dd>
              <dt>長さ</dt><dd>{Math.round(mean(r => r.lengthError) * 100)}%</dd>
            </dl>
          </div>
          <div className="border p-3">
            <h2 className="mb-2 font-semibold">角度ごとの癖（全{history.length}回）</h2>
            <table className="w-full tabular-nums">
              <thead><tr className="text-muted-foreground"><th className="text-left font-normal">角度</th><th className="text-right font-normal">回数</th><th className="text-right font-normal">角度</th><th className="text-right font-normal">長さ</th></tr></thead>
              <tbody>{habits(history).map(h => (
                <tr key={h.from}><td>{h.from}〜{h.from + 30}°</td><td className="text-right">{h.count}</td>
                  <td className={`text-right ${h.count && Math.abs(h.angleError) > goodAngle ? 'text-destructive' : ''}`}>{h.count ? deg(h.angleError) : '—'}</td>
                  <td className={`text-right ${h.count && Math.abs(h.lengthError) > goodLength ? 'text-destructive' : ''}`}>{h.count ? pct(h.lengthError) : '—'}</td></tr>
              ))}</tbody>
            </table>
            <p className="mt-2 text-muted-foreground">符号つきの平均なので、同じ向きにずれる癖だけが残ります。</p>
          </div>
          <Button variant="ghost" size="sm" className="self-start text-muted-foreground" disabled={!history.length}
            onClick={async () => { if (await confirmDanger('練習の記録をすべて消します。元に戻せません。', '記録を消しますか？')) setHistory([]) }}><RotateCcw />記録を消す</Button>
        </aside>
      </main>
    </div>
  )
}
