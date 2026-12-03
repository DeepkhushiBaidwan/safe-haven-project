/** FNV-1a hash — turns any string into a stable 32-bit seed. */
export function hashString(input: string): number {
  let h = 2166136261
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/** Deterministic PRNG (mulberry32) so the same seed always draws the same avatar. */
export function seededRandom(seed: string): () => number {
  let a = hashString(seed)
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const ID_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'

/** Unambiguous random code (no 0/O, 1/I) using the browser's crypto RNG. */
export function randomId(length = 6): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length))
  return Array.from(bytes, (b) => ID_CHARS[b % ID_CHARS.length]).join('')
}

export function pick<T>(items: readonly T[]): T {
  const [n] = crypto.getRandomValues(new Uint32Array(1))
  return items[n % items.length]
}
