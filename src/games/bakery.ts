// Levels and movement for Biscuit Run, free of drawing.
import type { Pad } from '../core/input'

export const T = 16
export const ROWS = 13

/** A level is laid out left to right in stretches: [width, ground height, things].
 *  Things are "x,y,tile" or "x,y,tile*n" for a row of n; y counts up from the ground (1 = standing on it).
 *  T tin of cookies  U tin with a hot bun  B crate  = shelf  o cookie  J jam tart  S jam jar (bounces)
 *  e burnt bun  n cinnamon snail  C checkpoint  F bakery  P start  # ground */
type Stretch = [number, number, string?]
const lay = (parts: Stretch[]) => {
  const rows = Array.from({ length: ROWS }, () => '')
  for (const [w, h, things = ''] of parts) {
    const cells = rows.map((_, y) => Array.from({ length: w }, (): string => (y >= ROWS - h ? '#' : '.')))
    for (const thing of things.split(' ').filter(Boolean)) {
      const [x, y, what] = thing.split(',')
      const [ch, n = '1'] = what.split('*')
      // Over a gap, measure from ordinary ground.
      for (let i = 0; i < +n; i++) cells[ROWS - (h || 2) - +y][+x + i] = ch
    }
    cells.forEach((c, y) => { rows[y] += c.join('') })
  }
  return rows
}

export const BAKES: { name: string; look: 'day' | 'dusk' | 'cellar' | 'night'; map: string[] }[] = [
  { name: 'Market morning', look: 'day', map: lay([
    [14, 2, '2,1,P 9,4,T'], [12, 2, '1,4,B 2,4,U 3,4,B 7,1,e'], [3, 4], [7, 2, '2,1,o*3 5,1,e'], [3, 5, '1,2,o'], [3, 0, '0,5,o*3'],
    [15, 2, '3,4,B 4,4,T 5,4,B 6,4,T 7,4,B 5,8,J 10,1,e 13,1,e'], [3, 0, '0,4,o*3'], [10, 3, '1,1,C 5,1,n'], [5, 3, '0,4,T*3'],
    [4, 0, '0,4,o*4'], [12, 2, '4,1,e 6,1,e 3,4,=*5 4,5,o*3 5,8,J'], [2, 3], [2, 4], [2, 5], [2, 6, '0,3,J'], [10, 2, '3,3,o 4,2,o'], [10, 2, '5,1,F'],
  ]) },
  { name: 'Rooftop washing', look: 'dusk', map: lay([
    [10, 3, '2,1,P 7,4,U'], [3, 0, '0,4,o*3'], [6, 4, '3,1,e'], [4, 0, '1,3,=*2 1,4,o*2'], [7, 5, '2,4,T 3,4,B 4,4,T 5,1,n'], [3, 0], [5, 3, '2,1,S 2,8,J 1,6,o*3'],
    [4, 6, '1,1,o*2'], [5, 0, '1,4,=*3 1,5,o*3'], [9, 4, '1,1,C 5,1,e 7,1,e 4,4,T'], [4, 0, '0,4,o*4'], [4, 5, '2,1,n'], [6, 0, '1,5,=*2 4,7,=*2 4,8,J'], [8, 3, '3,4,B 4,4,U 5,4,B 6,1,e'],
    [3, 0], [3, 5], [3, 0, '0,7,o*3'], [3, 6], [5, 0, '1,3,=*3'], [7, 3, '1,1,e 4,1,e'], [3, 5, '1,4,J'], [12, 2, '6,1,F'],
  ]) },
  { name: 'Under the ovens', look: 'cellar', map: lay([
    [12, 2, '2,1,P 7,4,T*2'], [10, 2, '0,4,B*6 1,5,o*4 4,1,n 8,1,e'], [2, 4], [8, 2, '1,1,e 3,4,U 6,1,e'], [2, 5], [4, 0, '0,6,o*4'], [8, 4, '1,4,B*4 2,7,J 5,1,e'],
    [4, 0, '1,2,=*2'], [9, 2, '1,1,C 4,1,S 4,7,=*4 5,8,o*3 6,1,o'], [3, 6], [9, 2, '2,1,n 5,4,T 6,4,T 7,1,e'], [5, 0, '1,3,=*3 1,4,o*3'], [6, 3, '1,1,e 3,4,B 4,4,B 3,8,J'],
    [4, 0], [4, 3], [5, 0, '0,2,=*2 3,5,=*2'], [6, 5, '1,1,n 3,4,U'], [8, 2, '1,1,o*4 2,2,o*2'], [3, 4, '1,4,J'], [12, 2, '3,1,e 7,1,F'],
  ]) },
  { name: 'The moonlit mill', look: 'night', map: lay([
    [10, 2, '2,1,P 6,4,B 7,4,U 8,4,B'], [4, 0, '0,4,o*4'], [5, 3, '2,1,e'], [3, 0], [5, 5, '2,1,e 1,4,T*2'], [5, 0, '1,2,=*3'], [6, 3, '1,1,n 4,1,e'], [6, 0, '1,4,=*1 4,6,=*1 4,8,J'],
    [8, 5, '1,1,C 4,4,T 6,1,e'], [5, 0, '0,5,o*5'], [3, 3, '1,1,S'], [4, 8, '1,1,o*2'], [5, 0], [7, 4, '1,1,e 3,1,e 5,1,e 2,4,B 3,4,U 4,4,B 3,8,J'], [4, 0, '1,3,=*2'], [3, 6], [4, 0, '1,3,=*2'], [3, 6, '1,1,n'],
    [5, 0, '0,6,o*5'], [6, 4, '2,1,n 4,4,T'], [2, 5], [2, 6], [2, 7], [2, 8, '0,3,J'], [10, 2, '4,1,e 6,1,e'], [12, 2, '6,1,F'],
  ]) },
]

export type Grid = ArrayLike<ArrayLike<string>>
export const at = (g: Grid, tx: number, ty: number) => (ty < 0 ? '.' : g[ty]?.[tx] ?? '.')
/** Emptied tins become X. */
export const hard = (c: string) => c === '#' || c === 'B' || c === 'T' || c === 'U' || c === 'X'

export interface Runner { x: number; y: number; vx: number; vy: number; ground: boolean; coyote: number; buffer: number; held: boolean }
export const runner = (x: number, y: number): Runner => ({ x, y, vx: 0, vy: 0, ground: false, coyote: 0, buffer: 0, held: false })
const HALF = 5

/** One 1/60 s step. `tall` is the body height in pixels. Reports a jump, a bounce, or the tile bumped from below. */
export function run(g: Grid, b: Runner, pad: Pick<Pad, 'left' | 'right' | 'a' | 'b'>, tall = 13): { jump?: boolean; bounce?: boolean; bump?: [number, number] } {
  const out: ReturnType<typeof run> = {}
  const dir = Number(pad.right) - Number(pad.left)
  // Speed builds, so a run-up matters, but letting go stops you at once.
  const want = dir * (pad.b ? 2.5 : 1.6)
  const grip = b.ground ? (dir && dir * b.vx < 0 ? 0.3 : dir ? 0.07 : 0.35) : dir ? 0.065 : 0.09
  b.vx += Math.max(-grip, Math.min(grip, want - b.vx))
  b.buffer = pad.a && !b.held ? 7 : Math.max(0, b.buffer - 1)
  b.held = pad.a
  if (b.buffer && b.coyote) { b.vy = -5.5 - Math.abs(b.vx) * 0.22; b.buffer = b.coyote = 0; b.ground = false; out.jump = true }
  b.vy = Math.min(5.6, b.vy + (b.vy < 0 && pad.a ? 0.27 : 0.46))

  const solid = (x: number, y: number) => hard(at(g, Math.floor(x / T), Math.floor(y / T)))
  b.x += b.vx
  const side = b.x + Math.sign(b.vx) * HALF
  if (b.vx && [1, 7, tall - 1].some((h) => solid(side, b.y - h))) {
    b.x = b.vx > 0 ? Math.floor(side / T) * T - HALF - 0.01 : (Math.floor(side / T) + 1) * T + HALF + 0.01
    b.vx = 0
  }
  b.x = Math.max(HALF, Math.min(g[0].length * T - HALF, b.x))

  const before = b.y
  b.y += b.vy
  b.ground = false
  const feet = [b.x - HALF + 1, b.x + HALF - 1]
  if (b.vy < 0) {
    const row = Math.floor((b.y - tall) / T)
    // The block over the middle is the one that gets bumped.
    const hit = [b.x, ...feet].find((x) => hard(at(g, Math.floor(x / T), row)))
    if (hit !== undefined) { b.y = (row + 1) * T + tall; b.vy = 0.5; out.bump = [Math.floor(hit / T), row] }
  } else {
    const row = Math.floor(b.y / T)
    const edge = row * T
    const under = feet.map((x) => at(g, Math.floor(x / T), row))
    if (under.includes('S') && b.y >= edge + 5 && before <= edge + 12) { b.vy = -8.3; b.coyote = 0; out.bounce = true }
    else if (under.some(hard) || (under.includes('=') && before <= edge + 0.01)) { b.y = edge; b.vy = 0; b.ground = true }
  }
  b.coyote = b.ground ? 6 : Math.max(0, b.coyote - 1)
  return out
}
export const near = (b: { x: number; y: number }, tx: number, ty: number, tall = 13, r = 12) =>
  Math.abs(b.x - (tx * T + 8)) < r && b.y > ty * T + 1 && b.y - tall < ty * T + 15
export const findIn = (g: Grid, ch: string) => Array.from(g).flatMap((row, y) => Array.from(row).flatMap((c, x) => (c === ch ? [{ x, y }] : [])))
