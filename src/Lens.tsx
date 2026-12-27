import { useId, useMemo } from 'react'
import { pack, short } from './logic.ts'

export type Cell = { key: string; label: string; value: number }
/** Cell colours, in the order the cells get them: fill, light side, text-safe dark. */
export const STAINS = [['#ff9c23', '#ffc46b', '#a85800'], ['#ff7fa8', '#ffb3cb', '#a82b5a'], ['#2ec4b0', '#86e6d8', '#0f6f63'], ['#9a86ff', '#c9bdff', '#5440c4'], ['#ffd02e', '#ffe88a', '#8a6a00'], ['#58b4ff', '#a6d7ff', '#17609c'], ['#ff7a59', '#ffb29d', '#a83616'], ['#a4d43f', '#d0ee8e', '#557a08']]

/** The salary under the microscope: one cell for each part, as big as its share. */
export function Lens({ cells, picked, onPick, label }: { cells: Cell[]; picked?: string | null; onPick?: (key: string | null) => void; label: string }) {
  const id = useId()
  const spots = useMemo(() => pack(cells.map((c) => Math.abs(c.value))), [cells])
  return (
    <svg className="lens" viewBox="0 0 440 440" role="group" aria-label={label}>
      <defs>{STAINS.map(([fill, light], i) => <radialGradient key={i} id={`${id}${i}`} cx=".32" cy=".26" r=".85"><stop offset="0" stopColor={light} /><stop offset=".6" stopColor={fill} /></radialGradient>)}</defs>
      <circle cx="220" cy="220" r="220" fill="#26230f" /><circle cx="220" cy="220" r="205" fill="#fff" />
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
            <text textAnchor="middle" fill="#26230f" fontWeight="600" fontSize={size}>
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
      <circle cx="220" cy="220" r="220" fill="#26230f" /><circle cx="220" cy="220" r="205" fill="#fff" />
      {c.map(([x, y, r, k]) => <g key={k} fill={STAINS[k][1]}><circle cx={x} cy={y} r={r + 16} opacity=".25" /><circle cx={x} cy={y} r={r + 8} opacity=".35" /><circle cx={x} cy={y} r={r} opacity=".5" /></g>)}
    </svg>
  )
}
