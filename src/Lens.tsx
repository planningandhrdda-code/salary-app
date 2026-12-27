import { useMemo, type ReactNode } from 'react'
import { pack } from './logic.ts'

export type Cell = { key: string; label: string; value: number; hollow?: boolean }
/** Slide stains, in the order the cells get them. */
export const STAINS = [['#ff9c23', '#c96a00'], ['#f2789f', '#b03a66'], ['#45b7aa', '#14766c'], ['#9b8be0', '#5a48ad'], ['#e8cf3a', '#978200'], ['#79b8ea', '#2c6ea6'], ['#e9805d', '#a3401f'], ['#a9c25a', '#64791c']]

// A cell is a slightly uneven circle; the same key always gives the same shape.
function wobble(cx: number, cy: number, r: number, seed: number) {
  const n = 40, pts: string[] = []
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2
    const k = r * (0.965 + 0.022 * Math.sin(3 * t + seed) + 0.013 * Math.sin(5 * t + seed * 2.3))
    pts.push(`${(cx + Math.cos(t) * k).toFixed(1)} ${(cy + Math.sin(t) * k).toFixed(1)}`)
  }
  return `M${pts.join('L')}Z`
}
const seedOf = (s: string) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 997, 7) / 40

export function Lens({ cells, picked, onPick, format, children }: { cells: Cell[]; picked?: string | null; onPick?: (key: string | null) => void; format?: (n: number) => string; children?: ReactNode }) {
  const spots = useMemo(() => pack(cells.map((c) => Math.abs(c.value))), [cells])
  return (
    <svg className="lens" viewBox="0 0 440 440" role="group" aria-label="Your salary, one cell for each part">
      <circle cx="220" cy="220" r="218" fill="#33301a" />
      <circle cx="220" cy="220" r="200" fill="#fff" />
      {/* eyepiece scale */}
      <g stroke="#33301a" strokeOpacity=".28" strokeWidth="1.5">
        {Array.from({ length: 60 }, (_, i) => {
          const t = (i / 60) * Math.PI * 2, a = i % 5 ? 194 : 188
          return <line key={i} x1={220 + Math.cos(t) * a} y1={220 + Math.sin(t) * a} x2={220 + Math.cos(t) * 200} y2={220 + Math.sin(t) * 200} />
        })}
      </g>
      {cells.map((c, i) => {
        const s = spots[i], x = 220 + s.x * 182, y = 220 + s.y * 182, r = s.r * 182, seed = seedOf(c.key)
        const [fill, dark] = STAINS[i % STAINS.length], on = picked === c.key, dim = picked && !on
        const nx = x + Math.cos(seed * 5) * r * 0.42, ny = y - Math.abs(Math.sin(seed * 3) * r * 0.3) - r * 0.28
        const words = c.label.split(' '), rows: string[] = []
        for (const w of words) { const l = rows.length - 1; if (l >= 0 && (rows[l] + ' ' + w).length <= 11) rows[l] += ' ' + w; else rows.push(w) }
        const size = Math.min(21, r / 4), text = r > 44 && Math.max(...rows.map((t) => t.length)) * size * 0.62 < r * 1.75 && rows.length <= 3
        return (
          <g key={c.key} className="cell" style={{ opacity: dim ? 0.35 : 1, transformOrigin: `${x}px ${y}px`, animationDelay: `${-seed}s` }}
            {...(onPick ? { role: 'button', tabIndex: 0, 'aria-pressed': on, 'aria-label': `${c.label}, ${format?.(c.value) ?? c.value}`,
              onClick: () => onPick(on ? null : c.key), onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(on ? null : c.key) } } } : {})}>
            <path d={wobble(x, y, r, seed)} fill={c.hollow ? '#fff' : fill} stroke={dark} strokeWidth={on ? 6 : 3} strokeDasharray={c.hollow ? '7 6' : undefined} />
            {!c.hollow && <>
              <path d={wobble(x, y, r * 0.9, seed)} fill="none" stroke="#fff" strokeOpacity=".5" strokeWidth={Math.max(1, r * 0.03)} />
              <circle cx={nx} cy={ny} r={r * 0.2} fill={dark} /><circle cx={nx - r * 0.05} cy={ny - r * 0.05} r={r * 0.07} fill="#fff" fillOpacity=".55" />
              {[1, 2, 3, 4].map((k) => <ellipse key={k} cx={x + Math.cos(seed + k * 1.5) * r * 0.7} cy={y + Math.sin(seed + k * 1.5) * r * 0.7} rx={r * 0.07} ry={r * 0.035} transform={`rotate(${k * 47} ${x + Math.cos(seed + k * 1.5) * r * 0.7} ${y + Math.sin(seed + k * 1.5) * r * 0.7})`} fill={dark} fillOpacity=".45" />)}
            </>}
            {text && <text textAnchor="middle" fontSize={size} fontWeight="650" fill="#2a2713">
              {rows.map((t, k) => <tspan key={k} x={x} y={y + r * 0.2 + k * size * 1.12}>{t}</tspan>)}
              <tspan x={x} y={y + r * 0.2 + rows.length * size * 1.12} fontWeight="800">{format?.(c.value) ?? c.value}</tspan>
            </text>}
          </g>
        )
      })}
      {children}
    </svg>
  )
}

/** The lens before a salary is ready: shapes that are not in focus yet. */
export function BlurredLens() {
  const c = [[170, 180, 92, '#ffd9a6'], [292, 232, 70, '#fbd0de'], [196, 312, 56, '#c5e7e3'], [280, 128, 42, '#dcd6f5']] as const
  return (
    <svg className="lens" viewBox="0 0 440 440" aria-hidden="true">
      <circle cx="220" cy="220" r="218" fill="#33301a" /><circle cx="220" cy="220" r="200" fill="#fff" />
      {c.map(([x, y, r, f], i) => <g key={i} fill={f}>
        <circle cx={x} cy={y} r={r + 16} opacity=".3" /><circle cx={x} cy={y} r={r + 8} opacity=".45" /><circle cx={x} cy={y} r={r} opacity=".7" /></g>)}
    </svg>
  )
}
