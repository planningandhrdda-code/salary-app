import { useEffect, type ReactNode, type RefObject } from 'react'

// The little cells around the sign-in form. They look at the pointer or at what is being typed, and close
// their eyes while a hidden password is written (that part is in the CSS).

const INK = '#26230f'
type Look = { x: number; y: number; s?: number; fill: string; shape?: 'cell' | 'flower' | 'square' | 'hill' }

function Buddy({ x, y, s = 1, fill, shape = 'cell' }: Look) {
  const body = shape === 'flower' ? Array.from({ length: 8 }, (_, i) => <circle key={i} cx={Math.cos((i * Math.PI) / 4) * 38} cy={Math.sin((i * Math.PI) / 4) * 38} r="21" />)
    : shape === 'square' ? <rect x="-50" y="-50" width="100" height="100" rx="30" transform="rotate(-9)" />
      : shape === 'hill' ? <path d="M-86 130V10a86 86 0 0 1 172 0v120z" /> : <circle r="54" />
  return <g transform={`translate(${x} ${y}) scale(${s})`}><g className="bob" style={{ animationDelay: `${-((x * 7 + y * 3) % 40) / 10}s` }}>
    <g fill={fill}>{body}{shape === 'flower' && <circle r="40" />}</g>
    {(shape === 'cell' || shape === 'hill') && <path d={shape === 'cell' ? 'M-38 -14A40 40 0 0 1 -14 -38' : 'M-68 0A68 68 0 0 1 -34 -58'} fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth="8" strokeLinecap="round" />}
    <g className="eyes">{[-17, 17].map((cx) => <g key={cx}><g className="open"><circle cx={cx} cy="-6" r="14" fill="#fff" /><circle className="pupil" cx={cx} cy="-6" r="7.5" fill={INK} /></g>
      <path className="closed" d={`M${cx - 11} -7q11 11 22 0`} /></g>)}</g>
    <path className="smile" d="M-11 18q11 12 22 0" /><path className="sad" d="M-10 26q10 -11 20 0" />
  </g></g>
}

/** fit: meet shows the whole drawing, slice fills the tile. */
const Tile = ({ hue, big, fit = 'xMidYMid meet', children }: { hue: string; big?: boolean; fit?: string; children: ReactNode }) => <div className={`${hue}${big ? ' big-tile' : ''}`}><svg viewBox="0 0 200 200" preserveAspectRatio={fit}>{children}</svg></div>

export function CrowdStart() {
  return <div className="crowd start" aria-hidden="true">
    <Tile hue="orange" big><circle cx="100" cy="100" r="86" fill={INK} /><circle cx="100" cy="100" r="77" fill="#fff" /><Buddy x={80} y={88} s={0.78} fill="#ff7fa8" /><Buddy x={139} y={104} s={0.38} fill="#43cfbc" /><Buddy x={106} y={146} s={0.4} fill="#ffd02e" /><circle cx="129" cy="62" r="9" fill="#9a86ff" /><circle cx="56" cy="140" r="7" fill="#58b4ff" /></Tile>
    <Tile hue="teal"><g className="spin-slow"><circle cx="100" cy="100" r="58" fill="#ffd640" /><circle cx="100" cy="100" r="45" fill="none" stroke={INK} strokeWidth="5" strokeDasharray="3 9" strokeLinecap="round" /></g><text x="100" y="111" textAnchor="middle" fontSize="31" fontWeight="800" fill={INK}>EGP</text></Tile>
    <Tile hue="violet"><Buddy x={100} y={100} s={1.1} fill="#ff947a" shape="flower" /></Tile>
    <Tile hue="yellow" fit="xMidYMid slice"><path d="M0 0h100a100 100 0 0 1-100 100z" fill="#ff8fb3" /><path d="M200 200h-100a100 100 0 0 1 100-100z" fill="#5440c4" /><path d="M100 100h100V0A100 100 0 0 0 100 100z" fill="#fff" /><path d="M100 100H0v100a100 100 0 0 0 100-100z" fill="#0f6f63" /></Tile>
    <Tile hue="pink"><Buddy x={100} y={104} s={1.15} fill="#ffd640" shape="square" /></Tile>
  </div>
}

export function CrowdEnd() {
  return <div className="crowd end" aria-hidden="true">
    <Tile hue="blue"><Buddy x={100} y={104} s={1.15} fill="#ff9c23" /></Tile>
    <Tile hue="coral"><g className="spin-slow"><path d="M100 28l18 34 37-11-11 37 34 18-34 18 11 37-37-11-18 34-18-34-37 11 11-37-34-18 34-18-11-37 37 11z" fill="#fff" /></g><circle cx="100" cy="106" r="19" fill={INK} /></Tile>
    <Tile hue="green">{[[46, 74], [84, 44], [122, 100], [160, 24]].map(([x, y], i) => <rect key={x} className="grow" style={{ animationDelay: `${i * 0.35}s` }} x={x - 15} y={y} width="30" height={176 - y} rx="15" fill={['#0f6f63', '#fff', '#ff7fa8', INK][i]} />)}</Tile>
    <Tile hue="violet"><Buddy x={100} y={100} s={1.1} fill="#43cfbc" shape="flower" /></Tile>
    <Tile hue="pink" big fit="xMidYMax slice"><circle cx="164" cy="34" r="19" fill="#ffd640" /><circle cx="33" cy="52" r="11" fill="#fff" /><Buddy x={100} y={122} s={0.98} fill="#5fb6ff" shape="hill" /></Tile>
  </div>
}

/** Turns every pair of eyes to the pointer, or to the end of the text in the field that has the focus. */
export function useEyes(page: RefObject<HTMLElement | null>) {
  useEffect(() => {
    let frame = 0
    const look = (x: number, y: number) => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => page.current?.querySelectorAll<SVGGElement>('.eyes').forEach((e) => {
        const b = e.getBoundingClientRect(), dx = x - b.x - b.width / 2, dy = y - b.y - b.height / 2, d = Math.hypot(dx, dy) || 1, far = Math.min(1, d / 120) * 6
        e.style.setProperty('--ex', `${(dx / d) * far}px`); e.style.setProperty('--ey', `${(dy / d) * far}px`)
      }))
    }
    const move = (e: PointerEvent) => look(e.clientX, e.clientY)
    const type = (e: Event) => { if (e.target instanceof HTMLInputElement) { const b = e.target.getBoundingClientRect(); look(b.x + Math.min(b.width, 16 + e.target.value.length * 10), b.y + b.height / 2) } }
    addEventListener('pointermove', move); addEventListener('focusin', type); addEventListener('input', type)
    return () => { cancelAnimationFrame(frame); removeEventListener('pointermove', move); removeEventListener('focusin', type); removeEventListener('input', type) }
  }, [page])
}
