import { useMemo } from 'react'
import { seededRandom } from '../lib/random'

// Background + two shape colours from the lilac / light-orange / ink palette.
const PALETTES: [string, string, string][] = [
  ['#DDD0F5', '#1E1A2B', '#FFB27A'],
  ['#FFB27A', '#1E1A2B', '#F5F1FC'],
  ['#1E1A2B', '#FFB27A', '#DDD0F5'],
  ['#B8A2EC', '#FFE9D9', '#1E1A2B'],
  ['#FFE9D9', '#B8A2EC', '#1E1A2B'],
  ['#F5F1FC', '#B8A2EC', '#FFB27A'],
]

type Cell = { kind: 'quarter' | 'half' | 'triangle' | 'dot' | 'none'; rotate: number; color: string }

function cellPath(kind: Cell['kind'], x: number, y: number): string | null {
  switch (kind) {
    case 'quarter':
      return `M${x} ${y}h50a50 50 0 0 1-50 50z`
    case 'half':
      return `M${x} ${y + 50}a25 25 0 0 1 50 0z`
    case 'triangle':
      return `M${x} ${y}h50L${x} ${y + 50}z`
    default:
      return null
  }
}

/** A 2×2 tile of simple geometric shapes, generated from the seed. No faces, no photos. */
function buildAvatar(seed: string) {
  const rand = seededRandom(seed)
  const [bg, a, b] = PALETTES[Math.floor(rand() * PALETTES.length)]
  const kinds: Cell['kind'][] = ['quarter', 'quarter', 'half', 'triangle', 'dot', 'none']
  const cells: Cell[] = Array.from({ length: 4 }, () => ({
    kind: kinds[Math.floor(rand() * kinds.length)],
    rotate: Math.floor(rand() * 4) * 90,
    color: rand() < 0.5 ? a : b,
  }))
  // Make sure every avatar has at least two visible shapes.
  if (cells.filter((c) => c.kind !== 'none').length < 2) cells[0] = { ...cells[0], kind: 'quarter' }
  return { bg, cells }
}

type AvatarProps = {
  seed: string
  size?: number
  /** Accessible name, e.g. the alias. Omit for purely decorative avatars. */
  label?: string
  speaking?: boolean
  className?: string
}

export function Avatar({ seed, size = 48, label, speaking = false, className = '' }: AvatarProps) {
  const { bg, cells } = useMemo(() => buildAvatar(seed), [seed])

  return (
    <span
      className={`avatar${speaking ? ' is-speaking' : ''} ${className}`}
      style={{ width: size, height: size }}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <svg viewBox="0 0 100 100" width={size} height={size}>
        <rect width="100" height="100" fill={bg} />
        {cells.map((c, i) => {
          const x = (i % 2) * 50
          const y = Math.floor(i / 2) * 50
          const transform = `rotate(${c.rotate} ${x + 25} ${y + 25})`
          if (c.kind === 'dot') return <circle key={i} cx={x + 25} cy={y + 25} r="15" fill={c.color} />
          const d = cellPath(c.kind, x, y)
          return d ? <path key={i} d={d} fill={c.color} transform={transform} /> : null
        })}
      </svg>
    </span>
  )
}
