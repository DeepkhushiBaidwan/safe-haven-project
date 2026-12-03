import { pick, randomId } from './random'

const ADJECTIVES = [
  'Moonlit', 'Quiet', 'Gentle', 'Amber', 'Misty', 'Velvet', 'Starlit', 'Hazel',
  'Cozy', 'Dusky', 'Silver', 'Mellow', 'Drifting', 'Soft', 'Golden', 'Hushed',
] as const

const NOUNS = [
  'Fox', 'Otter', 'Heron', 'Moth', 'Fern', 'Wren', 'Lark', 'Hare',
  'Finch', 'Koi', 'Willow', 'Robin', 'Clover', 'Sparrow', 'Maple', 'Seal',
] as const

/** A friendly, human-sounding alias, e.g. "Moonlit Fox". */
export function makeAlias(): string {
  return `${pick(ADJECTIVES)} ${pick(NOUNS)}`
}

/** A forwarding address so the real email is never shown to anyone. */
export function makeRelayEmail(alias: string): string {
  const local = alias.toLowerCase().replace(/\s+/g, '.')
  return `${local}.${randomId(4).toLowerCase()}@relay.safehaven.app`
}
