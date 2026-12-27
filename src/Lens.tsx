import { useId, useMemo } from 'react'
import { pack, short } from './logic.ts'

export type Cell = { key: string; label: string; value: number }
/** Cell colours, in the order the cells get them: fill, light side, text-safe dark. */
export const STAINS = [['#93a5ec', '#c6d0fa', '#3a4b9f'], ['#e59db6', '#f7cfdc', '#8d3a59'], ['#78c5c0', '#b9e4e1', '#1f6661'], ['#ae9ce2', '#d9cef6', '#5a459a'], ['#9cadc6', '#d0dae9', '#445470'], ['#80bce4', '#bfe0f5', '#275d82'], ['#c897ca', '#e8cdea', '#744378'], ['#88caa8', '#c5e8d5', '#286846']]

/** The salary under the microscope: one cell for each part, as big as its share. */
export function Lens({ cells, picked, onPick, label }: { cells: Cell[]; picked?: string | null; onPick?: (key: string | null) => void; label: string }) {
  const id = useId()
  const spots = useMemo(() => pack(cells.map((c) => Math.abs(c.value))), [cells])
  return (
    <svg className="lens" viewBox="0 0 440 440" role="group" aria-label={label}>
      <defs>{STAINS.map(([fill, light], i) => <radialGradient key={i} id={`${id}${i}`} cx=".32" cy=".26" r=".85"><stop offset="0" stopColor={light} /><stop offset=".6" stopColor={fill} /></radialGradient>)}</defs>
      <circle cx="220" cy="220" r="220" fill="#101114" /><circle cx="220" cy="220" r="205" fill="#fff" />
      {cells.map((c, i) => {
        const s = spots[i], x = 220 + s.x * 192, y = 220 + s.y * 192, r = s.r * 192, minus = c.value < 0
        const dark = STAINS[i % STAINS.length][2], on = picked === c.key
        const rows: string[] = []
        for (const w of c.label.split(' ')) { const l = rows.length - 1; if (l >= 0 && (rows[l] + ' ' + w).length <= 11) rows[l] += ' ' + w; else rows.push(w) }
        const size = Math.min(24, r / 3.6), full = r > 46 && rows.length <= 3 && Math.max(...rows.map((t) => t.length)) * size * 0.6 < r * 1.8
        const text = onPick ? (full ? rows : []) : full ? rows : []
        const h = size * 1.15, top = y - ((text.length + (onPick ? 1 : 0)) * h) / 2 + size * 0.85
        return (
          <g key={c.key} className="cell" style={{ opacity: picked && !on ? 0.3 : 1, transformOrigin: `${x}px ${y}px`, animationDelay: `${i * 45}ms` }}
            {...(onPick ? { role: 'button', tabIndex: 0, 'aria-pressed': on, 'aria-label': `${c.label}, ${c.value}`, onClick: () => onPick(on ? null : c.key),
              onKeyDown: (e: React.KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onPick(on ? null : c.key) } } } : {})}>
            <title>{c.label}</title>
            <circle cx={x} cy={y} r={minus ? r - 2 : r} fill={minus ? '#fff' : `url(#${id}${i % STAINS.length})`} stroke={minus || on ? dark : 'none'} strokeWidth={on ? 6 : 3} strokeDasharray={minus && !on ? '7 6' : undefined} />
            {!minus && r > 14 && <path d={`M${x - r * 0.74} ${y - r * 0.2}A${r * 0.77} ${r * 0.77} 0 0 1 ${x - r * 0.2} ${y - r * 0.74}`} fill="none" stroke="#fff" strokeOpacity=".75" strokeLinecap="round" strokeWidth={r * 0.07} />}
            <text textAnchor="middle" fill="#101114" fontWeight="600" fontSize={size}>
              {text.map((t, k) => <tspan key={k} x={x} y={top + k * h}>{t}</tspan>)}
              {onPick && r > 20 && <tspan x={x} y={full ? top + text.length * h : y + r * 0.17} fontWeight="800" fontSize={full ? size : Math.max(12, Math.min(22, r * 0.52))}>{short(c.value)}</tspan>}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

/** The lens before a salary is ready: shapes that are not in focus yet. */
export function BlurredLens() {
  const c = [[165, 180, 92, 0], [295, 236, 72, 1], [190, 318, 58, 2], [284, 126, 44, 3]]
  return (
    <svg className="lens" viewBox="0 0 440 440" aria-hidden="true">
      <circle cx="220" cy="220" r="220" fill="#101114" /><circle cx="220" cy="220" r="205" fill="#fff" />
      {c.map(([x, y, r, k]) => <g key={k} fill={STAINS[k][1]}><circle cx={x} cy={y} r={r + 16} opacity=".25" /><circle cx={x} cy={y} r={r + 8} opacity=".35" /><circle cx={x} cy={y} r={r} opacity=".5" /></g>)}
    </svg>
  )
}
