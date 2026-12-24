import type { Pad } from '../core/input'

export const T = 16
export const PW = 8 // body width
export const PH = 13 // body height, feet at y
export interface Body { x: number; y: number; vx: number; vy: number; ground: boolean; coyote: number; buffer: number; held: boolean }
export const body = (x: number, y: number): Body => ({ x, y, vx: 0, vy: 0, ground: false, coyote: 0, buffer: 0, held: false })

export const tile = (map: string[], tx: number, ty: number) => (ty < 0 ? '.' : map[ty]?.[tx] ?? '.')
const RUN = 1.85
const G = 0.32

/** One 1/60 s step for the player against the tiles. Returns what happened. */
export function move(map: string[], b: Body, pad: Pick<Pad, 'left' | 'right' | 'a'>): 'jump' | 'spring' | 'land' | null {
  const dir = Number(pad.right) - Number(pad.left)
  b.vx += Math.max(-1, Math.min(1, dir * RUN - b.vx)) * (b.ground ? 0.24 : 0.16)
  if (!dir && Math.abs(b.vx) < 0.05) b.vx = 0
  // Forgiving jumps: a little early or a little late still counts.
  b.buffer = pad.a && !b.held ? 7 : Math.max(0, b.buffer - 1)
  b.held = pad.a
  let event: 'jump' | 'spring' | 'land' | null = null
  if (b.buffer && b.coyote) { b.vy = -5.7; b.buffer = b.coyote = 0; b.ground = false; event = 'jump' }
  // Letting go early makes a shorter hop; springs always give their full bounce.
  if (!pad.a && b.vy < -2.4 && b.vy > -5.8) b.vy = -2.4
  b.vy = Math.min(5.5, b.vy + G * (Math.abs(b.vy) < 0.7 && pad.a ? 0.55 : 1))

  const solid = (x: number, y: number) => tile(map, Math.floor(x / T), Math.floor(y / T)) === '#'
  b.x += b.vx
  const side = b.vx > 0 ? b.x + PW / 2 : b.x - PW / 2
  if (b.vx && [1, PH / 2, PH - 1].some((h) => solid(side, b.y - h))) {
    b.x = b.vx > 0 ? Math.floor(side / T) * T - PW / 2 - 0.01 : (Math.floor(side / T) + 1) * T + PW / 2 + 0.01
    b.vx = 0
  }
  b.x = Math.max(PW / 2, Math.min(map[0].length * T - PW / 2, b.x))

  const before = b.y
  b.y += b.vy
  const was = b.ground
  b.ground = false
  const feet = [b.x - PW / 2 + 1, b.x + PW / 2 - 1]
  if (b.vy < 0 && feet.some((x) => solid(x, b.y - PH))) {
    b.y = (Math.floor((b.y - PH) / T) + 1) * T + PH
    b.vy = 0
  } else if (b.vy >= 0) {
    const row = Math.floor(b.y / T)
    const under = feet.map((x) => tile(map, Math.floor(x / T), row))
    const edge = row * T
    if (under.includes('S') && b.y >= edge + 8 && before <= edge + 14) { b.vy = -8.4; b.coyote = 0; return 'spring' }
    if (under.includes('#') || (under.includes('=') && before <= edge + 0.01)) {
      b.y = edge
      b.vy = 0
      b.ground = true
      if (!was && event === null) event = 'land'
    }
  }
  b.coyote = b.ground ? 7 : Math.max(0, b.coyote - 1)
  return event
}

export const onThorns = (map: string[], b: Body) =>
  [b.x - 2, b.x + 2].some((x) => { const ty = Math.floor((b.y - 1) / T); return tile(map, Math.floor(x / T), ty) === '^' && b.y - ty * T > 8 })
export const fellOut = (map: string[], b: Body) => b.y > map.length * T + 30
export const touches = (b: Body, tx: number, ty: number, r = 11) => Math.abs(b.x - (tx * T + 8)) < r && Math.abs(b.y - PH / 2 - (ty * T + 8)) < r + 1

export function findAll(map: string[], ch: string) {
  return map.flatMap((row, y) => [...row].flatMap((c, x) => (c === ch ? [{ x, y }] : [])))
}
