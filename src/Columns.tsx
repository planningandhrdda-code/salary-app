import { money } from './logic.ts'

/** One column for each month, oldest first. */
export function Columns({ rows, onPick }: { rows: { key: string; n: number; sub?: string; on?: boolean }[]; onPick?: (key: string) => void }) {
  const max = Math.max(1, ...rows.map((r) => r.n))
  return <ul className="columns">{rows.map((r) => {
    const inner = <><span className="bar"><b>{money(r.n)}</b><i style={{ height: `${Math.max(6, (r.n / max) * 140)}px` }} /></span><span>{r.key}</span>{r.sub && <small>{r.sub}</small>}</>
    return <li key={r.key}>{onPick ? <button aria-current={r.on ? 'true' : undefined} onClick={() => onPick(r.key)}>{inner}</button> : <div aria-current={r.on ? 'true' : undefined}>{inner}</div>}</li>
  })}</ul>
}
