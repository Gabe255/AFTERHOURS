import { describe, expect, it } from 'vitest'
import { LEVELS } from '../src/games/levels'
import { body, fellOut, findAll, move, onThorns, T, touches, type Body } from '../src/games/physics'

/** Explore every position the real physics can reach, trying all inputs, and note what gets touched. */
function explore(map: string[]) {
  const goals = [...findAll(map, '*'), ...findAll(map, 'C'), ...findAll(map, 'F')]
  const left = new Set(goals.map((_, i) => i))
  const p = findAll(map, 'P')[0]
  const seen = new Set<number>()
  const queue: Body[] = [body(p.x * T + 8, (p.y + 1) * T)]
  const pads = [-1, 0, 1].flatMap((d) => [true, false].map((a) => ({ left: d < 0, right: d > 0, a })))
  while (queue.length && left.size) {
    const from = queue.pop()!
    for (const pad of pads) {
      const b = { ...from }
      let ok = true
      for (let i = 0; i < 6 && ok; i++) {
        move(map, b, pad)
        ok = !onThorns(map, b) && !fellOut(map, b)
        if (ok) for (const g of left) if (touches(b, goals[g].x, goals[g].y)) left.delete(g)
      }
      const q = (v: number, k: number, base: number, size: number) => { key = key * size + Math.round(v * k) + base }
      let key = 0
      q(b.x, 0.25, 0, 300); q(b.y, 0.25, 40, 200); q(b.vx, 2, 5, 11); q(b.vy, 1, 10, 20); q(+b.held, 1, 0, 2); q(Math.sign(b.coyote), 1, 0, 2)
      if (ok && !seen.has(key)) { seen.add(key); queue.push(b) }
    }
  }
  return [...left].map((i) => goals[i])
}

describe('Skybound levels', () => {
  it.each(LEVELS)('$name: every star, checkpoint and the finish can be reached', ({ map }) => {
    expect(findAll(map, 'P')).toHaveLength(1)
    expect(findAll(map, 'F')).toHaveLength(1)
    expect(explore(map)).toEqual([])
  }, 60_000)
})
